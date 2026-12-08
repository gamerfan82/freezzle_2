import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MAX_MEDIA_BYTES } from '../src/marketplace/listings/listing.constants';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';
import { fakePng, pngWithSize, uniquePng } from './media-fixtures';

/**
 * P3-05: seller multipart upload and controlled public delivery.
 *
 * Files land in the isolated temporary directory configured by
 * `media-storage.setup.ts`; only the dedicated `*_test` database is used.
 */
describe('Seller media upload and public delivery (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);
  const DAY = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);
  const storageRoot = resolve(process.env.MEDIA_STORAGE_DIR as string);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;

  let fixtures: MarketplaceFixtures;
  let seller: Seller;
  let otherSeller: Seller;
  let taxonomy: TaxonomySet;

  interface Seller {
    id: string;
    token: string;
    email: string;
  }

  async function registerSeller(label: string): Promise<Seller> {
    const email = `media-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const id = response.body.user.id as string;
    fixtures.userIds.push(id);

    return { id, token: response.body.accessToken as string, email };
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  function upload(listingId: string, token: string | null, bytes: Buffer, filename = 'photo.png') {
    const call = request(app.getHttpServer()).post(`${base}/seller/listings/${listingId}/media`);
    if (token) call.set(auth(token));
    return call.attach('file', bytes, filename);
  }

  function filesFor(listingId: string): string[] {
    const directory = join(storageRoot, 'listings', listingId);
    return existsSync(directory) ? readdirSync(directory) : [];
  }

  function draftListing(overrides: Record<string, unknown> = {}) {
    return fixtures.listing({ sellerId: seller.id, taxonomy, ...overrides });
  }

  function publishedListing(overrides: Record<string, unknown> = {}) {
    return fixtures.listing({
      sellerId: seller.id,
      taxonomy,
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-1),
      expiresAt: daysFromNow(10),
      ...overrides,
    });
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    const config = app.get(AppConfigService);

    const databaseName = decodeURIComponent(
      new URL(config.databaseUrl).pathname.replace(/^\//, ''),
    );
    if (!databaseName.endsWith('_test')) {
      throw new Error(`Media e2e must run against a *_test database (got "${databaseName}")`);
    }

    base = `/${config.apiPrefix}`;

    app.setGlobalPrefix(config.apiPrefix, {
      exclude: [{ path: 'health', method: RequestMethod.GET }],
    });
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    taxonomy = await fixtures.taxonomy();
    seller = await registerSeller('owner');
    otherSeller = await registerSeller('other');
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  // -------------------------------------------------------------------------
  // Upload
  // -------------------------------------------------------------------------

  describe('POST /seller/listings/:id/media', () => {
    it('stores a real file and returns the pending media record', async () => {
      const listing = await draftListing();
      const bytes = uniquePng(320, 240);

      const response = await upload(listing.id, seller.token, bytes).expect(201);

      expect(response.body).toMatchObject({
        status: 'PENDING',
        isPrimary: true,
        mimeType: 'image/png',
        byteSize: bytes.length,
        width: 320,
        height: 240,
      });
      expect(Object.keys(response.body)).not.toContain('storageKey');
      expect(Object.keys(response.body)).not.toContain('url');
      expect(JSON.stringify(response.body)).not.toContain(storageRoot);

      const row = await prisma.listingMedia.findUniqueOrThrow({
        where: { id: response.body.id as string },
      });
      expect(row.isPrimary).toBe(true);
      expect(row.uploadedAt).not.toBeNull();
      expect(filesFor(listing.id)).toHaveLength(1);
    });

    it('rejects an unauthenticated upload', async () => {
      const listing = await draftListing();

      await upload(listing.id, null, uniquePng()).expect(401);
      expect(filesFor(listing.id)).toHaveLength(0);
    });

    it("returns the uniform 404 for another seller's listing", async () => {
      const listing = await draftListing();

      const response = await upload(listing.id, otherSeller.token, uniquePng()).expect(404);

      expect(response.body.code).toBe('LISTING_NOT_FOUND');
      expect(filesFor(listing.id)).toHaveLength(0);
      expect(await prisma.listingMedia.count({ where: { listingId: listing.id } })).toBe(0);
    });

    it.each([
      ['ARCHIVED', { archiveReason: 'SELLER' as const, archivedAt: new Date() }],
      ['SOLD', {}],
      ['SUSPENDED', {}],
    ])('refuses a %s listing', async (status, extra) => {
      const listing = await draftListing({ status, ...extra });

      const response = await upload(listing.id, seller.token, uniquePng()).expect(409);

      expect(response.body.code).toBe('INVALID_TRANSITION');
      expect(filesFor(listing.id)).toHaveLength(0);
    });

    it('rejects content that is not a supported image', async () => {
      const listing = await draftListing();

      const response = await upload(listing.id, seller.token, fakePng()).expect(400);

      expect(response.body.code).toBe('UNSUPPORTED_MEDIA_TYPE');
      expect(filesFor(listing.id)).toHaveLength(0);
    });

    it('rejects an image with illegal dimensions', async () => {
      const listing = await draftListing();

      const response = await upload(listing.id, seller.token, pngWithSize(32, 32)).expect(400);

      expect(response.body.code).toBe('INVALID_IMAGE_DIMENSIONS');
      expect(filesFor(listing.id)).toHaveLength(0);
    });

    it('rejects an oversized file with 413', async () => {
      const listing = await draftListing();

      const response = await upload(
        listing.id,
        seller.token,
        Buffer.alloc(MAX_MEDIA_BYTES + 1),
      ).expect(413);

      expect(response.body.code).toBe('MEDIA_FILE_TOO_LARGE');
      expect(filesFor(listing.id)).toHaveLength(0);
    });

    it('rejects a request without a file', async () => {
      const listing = await draftListing();

      const response = await request(app.getHttpServer())
        .post(`${base}/seller/listings/${listing.id}/media`)
        .set(auth(seller.token))
        .field('note', 'no file attached')
        .expect(400);

      expect(response.body.code).toBe('MEDIA_FILE_REQUIRED');
    });
  });

  // -------------------------------------------------------------------------
  // Public delivery
  // -------------------------------------------------------------------------

  describe('GET /listings/:slug/media/:mediaId', () => {
    async function uploadAndApprove(listingId: string, bytes: Buffer) {
      const before = await prisma.listing.findUniqueOrThrow({
        where: { id: listingId },
        select: { status: true },
      });
      const uploaded = await upload(listingId, seller.token, bytes).expect(201);
      await prisma.listingMedia.update({
        where: { id: uploaded.body.id as string },
        data: { status: 'APPROVED' },
      });
      // A new photo correctly returns a published listing to review, so restore
      // the published state these delivery tests are about (in the real flow
      // the photo was uploaded before the listing decision). A listing that was
      // not published stays exactly as it was.
      if (before.status === 'PUBLISHED') {
        await prisma.listing.update({ where: { id: listingId }, data: { status: 'PUBLISHED' } });
      }
      return uploaded.body.id as string;
    }

    it('serves an approved image of a published listing with safe headers', async () => {
      const listing = await publishedListing();
      const mediaId = await uploadAndApprove(listing.id, uniquePng(200, 200));

      const response = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${mediaId}`)
        .expect(200);

      expect(response.headers['content-type']).toBe('image/png');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['cache-control']).toBe('public, max-age=60');
      expect(response.headers['content-disposition']).toContain('inline');
      expect(response.headers.etag).toMatch(/^"media-/);
      expect(JSON.stringify(response.headers)).not.toContain(storageRoot);
      expect(response.body).toBeInstanceOf(Buffer);
    });

    it('answers a matching If-None-Match with 304 and no body', async () => {
      const listing = await publishedListing();
      const mediaId = await uploadAndApprove(listing.id, uniquePng(200, 200));

      const first = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${mediaId}`)
        .expect(200);

      const response = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${mediaId}`)
        .set('If-None-Match', first.headers.etag as string)
        .expect(304);

      expect(response.text).toBe('');
    });

    it('exposes the delivery URL in the public listing payload', async () => {
      const listing = await publishedListing();
      const mediaId = await uploadAndApprove(listing.id, uniquePng(200, 200));

      const detail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(200);

      expect(detail.body.media).toHaveLength(1);
      expect(detail.body.media[0]).toMatchObject({
        id: mediaId,
        url: `${base}/listings/${listing.slug}/media/${mediaId}`,
      });

      await request(app.getHttpServer())
        .get(detail.body.media[0].url as string)
        .expect(200);
    });

    it('keeps the first upload primary but publicly invisible while pending', async () => {
      const listing = await draftListing();
      const uploaded = await upload(listing.id, seller.token, uniquePng()).expect(201);

      expect(uploaded.body.isPrimary).toBe(true);

      await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${uploaded.body.id as string}`)
        .expect(404);
    });

    it.each(['PENDING', 'REJECTED'] as const)(
      'returns the uniform 404 for a %s image',
      async (status) => {
        const listing = await publishedListing();
        const uploaded = await upload(listing.id, seller.token, uniquePng()).expect(201);
        await prisma.listingMedia.update({
          where: { id: uploaded.body.id as string },
          data: { status },
        });

        const response = await request(app.getHttpServer())
          .get(`${base}/listings/${listing.slug}/media/${uploaded.body.id as string}`)
          .expect(404);

        expect(response.body.message).toBe('Image not found');
      },
    );

    it('returns the uniform 404 for a purged image', async () => {
      const listing = await publishedListing();
      const mediaId = await uploadAndApprove(listing.id, uniquePng());
      await prisma.listingMedia.update({
        where: { id: mediaId },
        data: { purgedAt: new Date(), storageKey: null },
      });

      const response = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${mediaId}`)
        .expect(404);
      expect(response.body.message).toBe('Image not found');
    });

    it('returns the uniform 404 when the stored file is missing', async () => {
      const listing = await publishedListing();
      const mediaId = await uploadAndApprove(listing.id, uniquePng());
      const row = await prisma.listingMedia.findUniqueOrThrow({ where: { id: mediaId } });
      rmSync(join(storageRoot, ...(row.storageKey as string).split('/')), { force: true });

      const response = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${mediaId}`)
        .expect(404);
      expect(response.body.message).toBe('Image not found');
    });

    it('returns the uniform 404 for a hidden or expired listing', async () => {
      const hidden = await draftListing({ status: 'PENDING_REVIEW' });
      const hiddenMedia = await uploadAndApprove(hidden.id, uniquePng());

      await request(app.getHttpServer())
        .get(`${base}/listings/${hidden.slug}/media/${hiddenMedia}`)
        .expect(404);

      const expired = await publishedListing({
        expiresAt: daysFromNow(-1),
        publishedAt: daysFromNow(-40),
      });
      const expiredMedia = await uploadAndApprove(expired.id, uniquePng());

      await request(app.getHttpServer())
        .get(`${base}/listings/${expired.slug}/media/${expiredMedia}`)
        .expect(404);
    });

    it('rejects a non-UUID media id before touching the filesystem', async () => {
      const listing = await publishedListing();

      await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/..%2F..%2F.env`)
        .expect(400);
    });
  });

  // -------------------------------------------------------------------------
  // PUBLISHED listing maintenance
  // -------------------------------------------------------------------------

  describe('secondary media on a PUBLISHED listing', () => {
    async function publishedWithHero() {
      const listing = await publishedListing({ contentApprovedAt: new Date() });
      const hero = await upload(listing.id, seller.token, uniquePng()).expect(201);
      await prisma.listingMedia.update({
        where: { id: hero.body.id as string },
        data: { status: 'APPROVED' },
      });
      return { listing, heroId: hero.body.id as string };
    }

    async function publicMediaIds(slug: string): Promise<string[]> {
      const detail = await request(app.getHttpServer()).get(`${base}/listings/${slug}`).expect(200);
      return detail.body.media.map((item: { id: string }) => item.id);
    }

    it('returns a published listing to review when a secondary photo is uploaded', async () => {
      const { listing } = await publishedWithHero();
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

      const uploaded = await upload(listing.id, seller.token, uniquePng(300, 200)).expect(201);
      expect(uploaded.body).toMatchObject({ status: 'PENDING', isPrimary: false });

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(after.status).toBe('PENDING_REVIEW');
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt?.getTime() ?? null).toBe(
        before.contentApprovedAt?.getTime() ?? null,
      );

      // The whole listing, gallery included, is hidden until the new photo has
      // been reviewed with it.
      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
      await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${uploaded.body.id as string}`)
        .expect(404);
    });

    it('deletes a pending secondary image before review without publishing anything', async () => {
      const { listing } = await publishedWithHero();
      const secondary = await upload(listing.id, seller.token, uniquePng(300, 200)).expect(201);
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

      await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/${secondary.body.id as string}`)
        .set(auth(seller.token))
        .expect(204);

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      // The listing stays in review: the upload already invalidated the old
      // approval, and removing a never-reviewed photo does not restore it.
      expect(after.status).toBe('PENDING_REVIEW');
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt?.getTime() ?? null).toBe(
        before.contentApprovedAt?.getTime() ?? null,
      );
      expect(await prisma.listingMedia.count({ where: { listingId: listing.id } })).toBe(1);
      expect(filesFor(listing.id)).toHaveLength(1);

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('still returns a PUBLISHED listing to review when the hero image changes', async () => {
      const { listing, heroId } = await publishedWithHero();
      const secondary = await upload(listing.id, seller.token, uniquePng(300, 200)).expect(201);
      await prisma.listingMedia.update({
        where: { id: secondary.body.id as string },
        data: { status: 'APPROVED' },
      });
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

      await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/${secondary.body.id as string}/primary`)
        .set(auth(seller.token))
        .expect(200);

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(after.status).toBe('PENDING_REVIEW');
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt?.getTime() ?? null).toBe(
        before.contentApprovedAt?.getTime() ?? null,
      );
      expect(
        (await prisma.listingMedia.findUniqueOrThrow({ where: { id: heroId } })).isPrimary,
      ).toBe(false);

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });
  });

  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------

  describe('restart persistence', () => {
    it('serves the same image from a fresh application instance', async () => {
      const listing = await publishedListing();
      const bytes = uniquePng(200, 200);
      const uploaded = await upload(listing.id, seller.token, bytes).expect(201);
      await prisma.listingMedia.update({
        where: { id: uploaded.body.id as string },
        data: { status: 'APPROVED' },
      });
      // A new photo returns the listing to review; restore the published state
      // so the restart proves the stored file itself survived.
      await prisma.listing.update({ where: { id: listing.id }, data: { status: 'PUBLISHED' } });

      const restarted = await Test.createTestingModule({ imports: [AppModule] }).compile();
      const secondApp = restarted.createNestApplication();
      secondApp.setGlobalPrefix(base.replace(/^\//, ''));
      secondApp.useGlobalPipes(
        new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
      );
      secondApp.useGlobalFilters(new AllExceptionsFilter());

      try {
        await secondApp.init();

        const response = await request(secondApp.getHttpServer())
          .get(`${base}/listings/${listing.slug}/media/${uploaded.body.id as string}`)
          .expect(200);

        expect(response.body).toEqual(bytes);
      } finally {
        await secondApp.close();
      }
    });
  });
});
