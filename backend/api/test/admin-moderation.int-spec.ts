import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

import type { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { AdminMediaDeliveryService } from '../src/marketplace/media/admin-media-delivery.service';
import { ListingMediaStorageService } from '../src/marketplace/media/listing-media-storage.service';
import { ListingMediaService } from '../src/marketplace/listings/listing-media.service';
import { ListingPublicationService } from '../src/marketplace/listings/listing-publication.service';
import { ListingQueryService } from '../src/marketplace/listings/listing-query.service';
import type { ListingSeed, TaxonomySet } from './marketplace.fixtures';
import { MarketplaceFixtures } from './marketplace.fixtures';

const prisma = new PrismaService();
const storage = new ListingMediaStorageService({
  mediaStorageDir: process.env.MEDIA_STORAGE_DIR as string,
} as unknown as AppConfigService);
const publication = new ListingPublicationService(prisma, storage);
const mediaService = new ListingMediaService(prisma);
const adminMedia = new AdminMediaDeliveryService(prisma, storage);
const publicQuery = new ListingQueryService(prisma, {
  apiPrefix: 'api/v1',
} as unknown as AppConfigService);

let fixtures: MarketplaceFixtures;
let set: TaxonomySet;
let sellerId: string;
let adminId: string;

jest.setTimeout(60_000);

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);

function seed(overrides: Partial<ListingSeed> = {}) {
  return fixtures.listing({ sellerId, taxonomy: set, ...overrides });
}

async function seedSubmitted(overrides: Partial<ListingSeed> = {}) {
  const listing = await seed({ status: 'PENDING_REVIEW', ...overrides });
  // Photos stay pending: the listing decision is what makes them public.
  await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
  return listing;
}

async function seedPublished(overrides: Partial<ListingSeed> = {}) {
  const listing = await seed({
    status: 'PUBLISHED',
    publishedAt: daysFromNow(-1),
    expiresAt: daysFromNow(10),
    contentApprovedAt: new Date(),
    ...overrides,
  });
  await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
  return listing;
}

async function actionsFor(listingId: string) {
  return prisma.moderationAction.findMany({
    where: { listingId },
    orderBy: { createdAt: 'asc' },
  });
}

/** The exact version marker the admin client echoes from the detail response. */
const expectedVersion = (listing: { contentUpdatedAt: Date }) =>
  listing.contentUpdatedAt.toISOString();

beforeAll(async () => {
  await storage.onModuleInit();
});

beforeEach(async () => {
  fixtures = new MarketplaceFixtures(prisma);
  set = await fixtures.taxonomy();
  sellerId = await fixtures.user();
  adminId = await fixtures.user({ role: 'ADMIN' });
});

afterEach(async () => {
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('listing approval', () => {
  it('publishes a submitted listing and writes exactly one APPROVE action', async () => {
    const listing = await seedSubmitted();

    const approved = await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    expect(approved.status).toBe('PUBLISHED');
    expect(approved.publishedAt).not.toBeNull();
    expect(approved.expiresAt).not.toBeNull();
    expect(approved.contentApprovedAt?.getTime()).toBe(approved.contentUpdatedAt.getTime());

    const actions = await actionsFor(listing.id);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      action: 'APPROVE',
      fromStatus: 'PENDING_REVIEW',
      toStatus: 'PUBLISHED',
      adminUserId: adminId,
    });
  });

  it('approves a listing whose photos are still pending', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const hero = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });

    // There is no separate photo approval to satisfy first.
    const approved = await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    expect(approved.status).toBe('PUBLISHED');
    const row = await prisma.listingMedia.findUniqueOrThrow({ where: { id: hero } });
    expect(row.status).toBe('APPROVED');
    expect(await actionsFor(listing.id)).toHaveLength(1);
  });

  it('clears a previous rejection when approving', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
    await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'bad photos',
    });
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: 'PENDING_REVIEW', rejectionReason: null, rejectionReasonAt: null },
    });

    const approved = await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    expect(approved.status).toBe('PUBLISHED');
    expect(approved.rejectionReason).toBeNull();
    expect(approved.rejectionReasonAt).toBeNull();
  });
});

describe('listing rejection', () => {
  it('stores the reason and timestamp and writes exactly one REJECT action', async () => {
    const listing = await seedSubmitted();

    const rejected = await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: '  The price does not match the description.  ',
    });

    expect(rejected.status).toBe('REJECTED');
    expect(rejected.rejectionReason).toBe('The price does not match the description.');
    expect(rejected.rejectionReasonAt).toBeInstanceOf(Date);

    const actions = await actionsFor(listing.id);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      action: 'REJECT',
      fromStatus: 'PENDING_REVIEW',
      toStatus: 'REJECTED',
      reason: 'The price does not match the description.',
      adminUserId: adminId,
    });
  });

  it('preserves historical publication timestamps', async () => {
    const publishedAt = daysFromNow(-20);
    const expiresAt = daysFromNow(10);
    const listing = await seedSubmitted({ publishedAt, expiresAt });

    const rejected = await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'content changed',
    });

    expect(rejected.publishedAt?.getTime()).toBe(publishedAt.getTime());
    expect(rejected.expiresAt?.getTime()).toBe(expiresAt.getTime());
  });

  it('refuses every status other than PENDING_REVIEW', async () => {
    const draft = await seed();
    await expect(
      publication.reject(draft.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(draft),
        reason: 'no',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    const published = await seedPublished();
    await expect(
      publication.reject(published.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(published),
        reason: 'no',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    expect(await actionsFor(draft.id)).toHaveLength(0);
    expect(await actionsFor(published.id)).toHaveLength(0);
  });

  it('forbids moderating your own listing', async () => {
    const listing = await fixtures.listing({
      sellerId: adminId,
      taxonomy: set,
      status: 'PENDING_REVIEW',
    });
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

    await expect(
      publication.reject(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
        reason: 'own',
      }),
    ).rejects.toMatchObject({ code: 'SELF_MODERATION_FORBIDDEN' });
    await expect(
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
    ).rejects.toMatchObject({
      code: 'SELF_MODERATION_FORBIDDEN',
    });
  });

  it('keeps a rejected listing invisible publicly', async () => {
    const listing = await seedSubmitted();

    await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'not eligible',
    });

    await expect(publicQuery.findPublicDetail(listing.slug)).resolves.toBeNull();
  });

  it('clears the current rejection on resubmission and keeps the audit history', async () => {
    const listing = await seedSubmitted();
    await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'bad photos',
    });

    const resubmitted = await publication.submitForReview(listing.id, sellerId);

    expect(resubmitted.status).toBe('PENDING_REVIEW');
    expect(resubmitted.rejectionReason).toBeNull();
    expect(resubmitted.rejectionReasonAt).toBeNull();

    const actions = await actionsFor(listing.id);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ action: 'REJECT', reason: 'bad photos' });
  });

  it('clears the current rejection when an archived listing leaves REJECTED', async () => {
    const listing = await seedSubmitted();
    await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'bad photos',
    });

    const archived = await publication.archiveBySeller(listing.id, sellerId);

    expect(archived.status).toBe('ARCHIVED');
    expect(archived.rejectionReason).toBeNull();
    expect(archived.rejectionReasonAt).toBeNull();
    // History survives the transition.
    expect(await actionsFor(listing.id)).toHaveLength(1);
  });
});

describe('unified listing decision', () => {
  it('publishes every pending photo together with the listing', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const hero = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    const second = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });
    const third = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 2 });

    const approved = await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    expect(approved.status).toBe('PUBLISHED');

    const rows = await prisma.listingMedia.findMany({
      where: { id: { in: [hero, second, third] } },
      orderBy: { sortOrder: 'asc' },
    });
    expect(rows.map((row) => row.status)).toEqual(['APPROVED', 'APPROVED', 'APPROVED']);

    // One listing decision; no photo was decided on its own.
    const actions = await actionsFor(listing.id);
    expect(actions.map((action) => action.action)).toEqual(['APPROVE']);
    expect(
      await prisma.moderationAction.count({
        where: { listingId: listing.id, mediaId: { not: null } },
      }),
    ).toBe(0);
  });

  it('makes the approved gallery public on the listing detail', async () => {
    const listing = await seedSubmitted();
    const second = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

    await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    const detail = await publicQuery.findPublicDetail(listing.slug);
    expect(detail).not.toBeNull();
    expect(detail!.media.map((item) => item.id).sort()).toEqual(
      [second, detail!.media.find((item) => item.isPrimary)?.id].sort(),
    );
    expect(detail!.media).toHaveLength(2);
    expect(detail!.media.find((item) => item.isPrimary)).toBeTruthy();
  });

  it('keeps working when the hero is pending rather than pre-approved', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const hero = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });

    await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    const row = await prisma.listingMedia.findUniqueOrThrow({ where: { id: hero } });
    expect(row.status).toBe('APPROVED');
    expect(row.isPrimary).toBe(true);
  });

  it('refuses a listing without any uploaded photo', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });

    await expect(
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
    ).rejects.toMatchObject({ code: 'NO_MEDIA' });

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe('PENDING_REVIEW');
    expect(await actionsFor(listing.id)).toHaveLength(0);
  });

  it('does not count a purged row as an uploaded photo', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const purged = await fixtures.media(listing.id, {
      status: 'PENDING',
      isPrimary: true,
      purgedAt: new Date(),
    });

    await expect(
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
    ).rejects.toMatchObject({ code: 'NO_MEDIA' });

    expect((await prisma.listingMedia.findUniqueOrThrow({ where: { id: purged } })).status).toBe(
      'PENDING',
    );
    expect(await actionsFor(listing.id)).toHaveLength(0);
  });

  it('refuses approval when an attached photo file vanished', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const valid = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    const missing = await fixtures.media(listing.id, {
      status: 'PENDING',
      sortOrder: 1,
      writeFile: false,
    });

    await expect(
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE' });

    // Nothing was approved blind, and the decision was not recorded.
    const rows = await prisma.listingMedia.findMany({
      where: { id: { in: [valid, missing] } },
      select: { status: true },
    });
    expect(rows.map((row) => row.status)).toEqual(['PENDING', 'PENDING']);
    expect(
      (await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status,
    ).toBe('PENDING_REVIEW');
    expect(await actionsFor(listing.id)).toHaveLength(0);
  });

  it('publishes the valid photos and leaves a purged row untouched', async () => {
    const listing = await seed({ status: 'PENDING_REVIEW' });
    const valid = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    const purged = await fixtures.media(listing.id, {
      status: 'PENDING',
      sortOrder: 1,
      purgedAt: new Date(),
    });

    await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    expect((await prisma.listingMedia.findUniqueOrThrow({ where: { id: valid } })).status).toBe(
      'APPROVED',
    );
    // A purged row is audit evidence, not a photo to publish.
    expect((await prisma.listingMedia.findUniqueOrThrow({ where: { id: purged } })).status).toBe(
      'PENDING',
    );
  });

  it('leaves every photo untouched when the listing is rejected', async () => {
    const listing = await seedSubmitted();
    const extra = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

    const rejected = await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'photos are unclear',
    });

    expect(rejected.status).toBe('REJECTED');
    const rows = await prisma.listingMedia.findMany({ where: { listingId: listing.id } });
    expect(rows.map((row) => row.status)).toEqual(['PENDING', 'PENDING']);
    expect(rows.map((row) => row.id)).toContain(extra);

    // Only the listing decision was recorded.
    const actions = await actionsFor(listing.id);
    expect(actions.map((action) => action.action)).toEqual(['REJECT']);
    expect(actions[0]!.mediaId).toBeNull();
  });

  it('keeps the photos of a rejected listing off the public surface', async () => {
    const listing = await seedSubmitted();
    await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
      reason: 'not eligible',
    });

    expect(await publicQuery.findPublicDetail(listing.slug)).toBeNull();
  });

  it('forces a new review when the seller adds a photo to a published listing', async () => {
    const listing = await seedSubmitted();
    await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: expectedVersion(listing),
    });

    await mediaService.addMedia(listing.id, sellerId, {
      storageKey: `listings/${listing.id}/${randomUUID()}.jpg`,
      mimeType: 'image/jpeg',
      byteSize: 1024,
    });

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe('PENDING_REVIEW');
    expect(await publicQuery.findPublicDetail(listing.slug)).toBeNull();
  });
});

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('concurrent moderation', () => {
  it('records exactly one approval when two admins race', async () => {
    const listing = await seedSubmitted();
    const secondAdmin = await fixtures.user({ role: 'ADMIN' });

    const results = await Promise.allSettled([
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
      publication.approve(listing.id, {
        adminUserId: secondAdmin,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const actions = await actionsFor(listing.id);
    expect(actions).toHaveLength(1);
    expect(actions[0]?.action).toBe('APPROVE');
  });

  it('serializes a racing approval and rejection into one listing decision', async () => {
    const listing = await seedSubmitted();
    const secondAdmin = await fixtures.user({ role: 'ADMIN' });

    const results = await Promise.allSettled([
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: expectedVersion(listing),
      }),
      publication.reject(listing.id, {
        adminUserId: secondAdmin,
        expectedContentUpdatedAt: expectedVersion(listing),
        reason: 'ineligible',
      }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const actions = await actionsFor(listing.id);
    expect(actions).toHaveLength(1);
    expect(['APPROVE', 'REJECT']).toContain(actions[0]!.action);

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe(actions[0]!.action === 'APPROVE' ? 'PUBLISHED' : 'REJECTED');
  });

  it('refuses an approval for a content version the moderator did not review', async () => {
    const listing = await seedSubmitted();
    const reviewedVersion = expectedVersion(listing);

    await prisma.listing.update({
      where: { id: listing.id },
      data: { contentUpdatedAt: new Date(Date.now() + 5_000) },
    });

    await expect(
      publication.approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: reviewedVersion,
      }),
    ).rejects.toMatchObject({ code: 'CONTENT_CHANGED' });

    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
      'PENDING_REVIEW',
    );
    expect(await actionsFor(listing.id)).toHaveLength(0);
  });

  it('cannot approve a seller edit that lands while moderation is waiting for the lock', async () => {
    const listing = await seedSubmitted();
    const reviewedVersion = expectedVersion(listing);

    const sellerEdit = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listing.id}::uuid FOR UPDATE`;
      await sleep(150);
      await tx.listing.update({
        where: { id: listing.id },
        data: { contentUpdatedAt: new Date(Date.now() + 5_000) },
      });
      await sleep(150);
    });
    await sleep(50);

    const decision = publication
      .approve(listing.id, {
        adminUserId: adminId,
        expectedContentUpdatedAt: reviewedVersion,
      })
      .then(
        () => null,
        (error: unknown) => error,
      );

    const [error] = await Promise.all([decision, sellerEdit]);
    expect(error).toMatchObject({ code: 'CONTENT_CHANGED' });

    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).status).toBe(
      'PENDING_REVIEW',
    );
    expect(await actionsFor(listing.id)).toHaveLength(0);
  });
});

describe('admin image delivery', () => {
  it('serves pending and rejected media, but never purged or missing files', async () => {
    const listing = await seedSubmitted();
    const pending = await fixtures.media(listing.id, { status: 'PENDING' });

    // A moderator must be able to inspect every uploaded photo of a pending
    // listing, whether or not it was ever approved.
    const found = await adminMedia.findReviewableMedia(pending);
    expect(found).not.toBeNull();
    expect(existsSync(found!.absolutePath)).toBe(true);
    expect(found!.absolutePath).toContain('listings');

    const rejected = await fixtures.media(listing.id, { status: 'REJECTED' });
    await expect(adminMedia.findReviewableMedia(rejected)).resolves.not.toBeNull();

    const purged = await fixtures.media(listing.id, {
      status: 'REJECTED',
      purgedAt: new Date(),
    });
    await expect(adminMedia.findReviewableMedia(purged)).resolves.toBeNull();

    const missing = await fixtures.media(listing.id, {
      status: 'PENDING',
      writeFile: false,
    });
    await expect(adminMedia.findReviewableMedia(missing)).resolves.toBeNull();
  });
});
