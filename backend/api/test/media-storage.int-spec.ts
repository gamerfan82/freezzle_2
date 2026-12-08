import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { ListingMediaStorageService } from '../src/marketplace/media/listing-media-storage.service';
import { ListingMediaUploadService } from '../src/marketplace/media/listing-media-upload.service';
import { ListingMediaService } from '../src/marketplace/listings/listing-media.service';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';
import { fakePng, pngWithSize, uniquePng } from './media-fixtures';

const prisma = new PrismaService();
const storageRoot = resolve(process.env.MEDIA_STORAGE_DIR as string);
const storage = new ListingMediaStorageService({
  mediaStorageDir: storageRoot,
} as unknown as AppConfigService);
const mediaService = new ListingMediaService(prisma);
const uploads = new ListingMediaUploadService(mediaService, storage);

let fixtures: MarketplaceFixtures;
let set: TaxonomySet;
let sellerId: string;
let otherSellerId: string;

jest.setTimeout(60_000);

const DAY = 24 * 60 * 60 * 1000;

function listingDir(listingId: string): string {
  return join(storageRoot, 'listings', listingId);
}

function filesIn(listingId: string): string[] {
  if (!existsSync(listingDir(listingId))) return [];
  return readdirSync(listingDir(listingId));
}

beforeAll(async () => {
  await storage.onModuleInit();
  fixtures = new MarketplaceFixtures(prisma);
  set = await fixtures.taxonomy();
  sellerId = await fixtures.user();
  otherSellerId = await fixtures.user();
});

afterAll(async () => {
  await fixtures.cleanup();
  await prisma.$disconnect();
});

describe('ListingMediaStorageService (integration)', () => {
  it('creates the storage root during initialization', () => {
    expect(existsSync(storageRoot)).toBe(true);
  });
});

describe('ListingMediaUploadService', () => {
  it('stores a real file and creates a PENDING, primary row', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    const bytes = uniquePng(320, 240);

    const media = await uploads.upload(listing.id, sellerId, { buffer: bytes });

    expect(media.status).toBe('PENDING');
    expect(media.isPrimary).toBe(true);
    expect(media.mimeType).toBe('image/png');
    expect(media.byteSize).toBe(bytes.length);
    expect(media.width).toBe(320);
    expect(media.height).toBe(240);
    expect(media.uploadedAt).not.toBeNull();

    const stored = await storage.stat(media.storageKey as string);
    expect(stored).not.toBeNull();
    expect(stored?.byteSize).toBe(bytes.length);

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
  });

  it('creates exactly one primary image when two first uploads race', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });

    const results = await Promise.all([
      uploads.upload(listing.id, sellerId, { buffer: uniquePng() }),
      uploads.upload(listing.id, sellerId, { buffer: uniquePng() }),
    ]);

    const rows = await prisma.listingMedia.findMany({ where: { listingId: listing.id } });
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.isPrimary)).toHaveLength(1);
    expect(results.filter((media) => media.isPrimary)).toHaveLength(1);
    expect(filesIn(listing.id)).toHaveLength(2);
  });

  it('never silently replaces the existing primary image', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    const first = await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });
    const second = await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });

    expect(first.isPrimary).toBe(true);
    expect(second.isPrimary).toBe(false);

    const rows = await prisma.listingMedia.findMany({ where: { listingId: listing.id } });
    expect(rows.filter((row) => row.isPrimary)).toHaveLength(1);
  });

  it('creates neither a file nor a row for a listing the seller does not own', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });

    await expect(
      uploads.upload(listing.id, otherSellerId, { buffer: uniquePng() }),
    ).rejects.toMatchObject({ code: 'NOT_OWNED' });

    expect(filesIn(listing.id)).toHaveLength(0);
    expect(await prisma.listingMedia.count({ where: { listingId: listing.id } })).toBe(0);
  });

  it.each(['SUSPENDED', 'SOLD', 'ARCHIVED'] as const)(
    'creates neither a file nor a row for a %s listing',
    async (status) => {
      const listing = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status,
        ...(status === 'ARCHIVED'
          ? { archiveReason: 'SELLER' as const, archivedAt: new Date(Date.now() - DAY) }
          : {}),
      });

      await expect(
        uploads.upload(listing.id, sellerId, { buffer: uniquePng() }),
      ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

      expect(filesIn(listing.id)).toHaveLength(0);
      expect(await prisma.listingMedia.count({ where: { listingId: listing.id } })).toBe(0);
    },
  );

  it('enforces the per-listing image limit without leaving a file behind', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    for (let index = 0; index < 20; index += 1) {
      await fixtures.media(listing.id, { sortOrder: index });
    }
    const filesBefore = filesIn(listing.id);

    await expect(
      uploads.upload(listing.id, sellerId, { buffer: uniquePng() }),
    ).rejects.toMatchObject({ code: 'UNEXPECTED_MEDIA_STATUS' });

    expect(filesIn(listing.id)).toHaveLength(filesBefore.length);
    expect(await prisma.listingMedia.count({ where: { listingId: listing.id } })).toBe(20);
  });

  it('removes the written file when the database write fails', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    const spy = jest
      .spyOn(mediaService, 'addMedia')
      .mockRejectedValueOnce(new Error('database is unavailable'));

    await expect(uploads.upload(listing.id, sellerId, { buffer: uniquePng() })).rejects.toThrow(
      'database is unavailable',
    );

    spy.mockRestore();
    expect(filesIn(listing.id)).toHaveLength(0);
  });

  it('rejects unsupported bytes before touching the disk', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });

    await expect(uploads.upload(listing.id, sellerId, { buffer: fakePng() })).rejects.toMatchObject(
      { code: 'UNSUPPORTED_MEDIA_TYPE' },
    );

    expect(filesIn(listing.id)).toHaveLength(0);
  });

  it('rejects an image below the minimum dimensions', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });

    await expect(
      uploads.upload(listing.id, sellerId, { buffer: pngWithSize(20, 20) }),
    ).rejects.toMatchObject({ code: 'INVALID_IMAGE_DIMENSIONS' });

    expect(filesIn(listing.id)).toHaveLength(0);
  });

  it('rejects a request without a file', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });

    await expect(uploads.upload(listing.id, sellerId, undefined)).rejects.toMatchObject({
      code: 'MEDIA_FILE_REQUIRED',
    });
  });
});

describe('media deletion', () => {
  it('deletes the row first and only then removes the file', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    // The first upload is the (undeletable) primary; the second is removable.
    await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });
    const media = await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });
    const storageKey = media.storageKey as string;

    const returnedKey = await mediaService.removeMedia(listing.id, sellerId, media.id);

    expect(returnedKey).toBe(storageKey);
    expect(await prisma.listingMedia.count({ where: { id: media.id } })).toBe(0);
    // The file is untouched until the caller removes it after the commit.
    await expect(storage.stat(storageKey)).resolves.not.toBeNull();

    await expect(storage.remove(storageKey)).resolves.toBe(true);
    await expect(storage.stat(storageKey)).resolves.toBeNull();
  });

  it('tolerates a file that is already missing', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });
    const media = await uploads.upload(listing.id, sellerId, { buffer: uniquePng() });
    const storageKey = media.storageKey as string;

    rmSync(join(storageRoot, ...storageKey.split('/')), { force: true });

    const returnedKey = await mediaService.removeMedia(listing.id, sellerId, media.id);
    expect(returnedKey).toBe(storageKey);
    await expect(storage.remove(storageKey as string)).resolves.toBe(true);
  });

  it('never touches another listing’s file', async () => {
    const first = await fixtures.listing({ sellerId, taxonomy: set });
    const second = await fixtures.listing({ sellerId, taxonomy: set });
    const firstMedia = await uploads.upload(first.id, sellerId, { buffer: uniquePng() });
    const secondMedia = await uploads.upload(second.id, sellerId, { buffer: uniquePng() });

    await expect(
      mediaService.removeMedia(first.id, sellerId, secondMedia.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(storage.stat(secondMedia.storageKey as string)).resolves.not.toBeNull();
    await expect(storage.stat(firstMedia.storageKey as string)).resolves.not.toBeNull();
  });
});
