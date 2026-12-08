import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';
import { uniquePng } from './media-fixtures';

/**
 * Admin moderation end to end (P3-06).
 *
 * Uses the real auth stack: the administrator is a normally registered account
 * whose role is promoted in the test database, which is exactly how local
 * provisioning works. No production seed data is involved.
 */
describe('Admin moderation API (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);
  const DAY = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let fixtures: MarketplaceFixtures;
  let taxonomy: TaxonomySet;
  let admin: Account;
  let seller: Account;
  let stranger: Account;

  interface Account {
    id: string;
    token: string;
    email: string;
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
      throw new Error(`Admin e2e must run against a *_test database (got "${databaseName}")`);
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

  async function registerAccount(label: string): Promise<Account> {
    const email = `admin-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const id = response.body.user.id as string;
    fixtures.userIds.push(id);

    return { id, token: response.body.accessToken as string, email };
  }

  async function promoteToAdmin(account: Account): Promise<void> {
    await prisma.user.update({ where: { id: account.id }, data: { role: 'ADMIN' } });
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const adminGet = (path: string, token = admin.token) =>
    request(app.getHttpServer()).get(`${base}/admin${path}`).set(auth(token));

  const adminPost = (path: string, body?: object, token = admin.token) => {
    const call = request(app.getHttpServer()).post(`${base}/admin${path}`).set(auth(token));
    return body === undefined ? call : call.send(body);
  };

  /** The reviewed content version, taken from the same detail the UI renders. */
  async function contentVersion(listingId: string, token = admin.token): Promise<string> {
    const detail = await adminGet(`/listings/${listingId}`, token).expect(200);
    return detail.body.contentUpdatedAt as string;
  }

  async function approveListing(listingId: string, token = admin.token) {
    return adminPost(
      `/listings/${listingId}/approve`,
      { expectedContentUpdatedAt: await contentVersion(listingId, token) },
      token,
    );
  }

  async function rejectListing(listingId: string, reason: string, token = admin.token) {
    return adminPost(
      `/listings/${listingId}/reject`,
      { reason, expectedContentUpdatedAt: await contentVersion(listingId, token) },
      token,
    );
  }

  function listingFor(sellerId: string, overrides: Record<string, unknown> = {}) {
    return fixtures.listing({ sellerId, taxonomy, ...overrides });
  }

  async function submittedListing(sellerId = seller.id) {
    const listing = await listingFor(sellerId, { status: 'PENDING_REVIEW' });
    // Photos are pending until the listing itself is approved.
    await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    return listing;
  }

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    taxonomy = await fixtures.taxonomy();
    seller = await registerAccount('seller');
    stranger = await registerAccount('stranger');
    admin = await registerAccount('admin');
    await promoteToAdmin(admin);
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  // ---------------------------------------------------------------------------
  // Authorization
  // ---------------------------------------------------------------------------

  describe('authorization', () => {
    it('rejects anonymous access to every admin route', async () => {
      const listing = await submittedListing();
      const mediaId = (
        await prisma.listingMedia.findFirstOrThrow({ where: { listingId: listing.id } })
      ).id;

      const calls = [
        adminGet('/listings', ''),
        adminGet(`/listings/${listing.id}`, ''),
        adminPost(`/listings/${listing.id}/approve`, undefined, ''),
        adminPost(`/listings/${listing.id}/reject`, { reason: 'no' }, ''),
        adminGet(`/media/${mediaId}/file`, ''),
      ];

      for (const call of calls) {
        await call.expect(401);
      }
    });

    it('forbids an authenticated non-administrator on every admin route', async () => {
      const listing = await submittedListing();
      const mediaId = (
        await prisma.listingMedia.findFirstOrThrow({ where: { listingId: listing.id } })
      ).id;

      const responses = await Promise.all([
        adminGet('/listings', stranger.token).expect(403),
        adminGet(`/listings/${listing.id}`, stranger.token).expect(403),
        adminPost(`/listings/${listing.id}/approve`, undefined, stranger.token).expect(403),
        adminPost(`/listings/${listing.id}/reject`, { reason: 'no' }, stranger.token).expect(403),
        adminGet(`/media/${mediaId}/file`, stranger.token).expect(403),
      ]);

      for (const response of responses) {
        expect(response.body.code).toBe('FORBIDDEN');
      }
    });

    it('reflects a role change immediately, without a new token', async () => {
      const listing = await submittedListing();
      await adminGet(`/listings/${listing.id}`, stranger.token).expect(403);

      await prisma.user.update({ where: { id: stranger.id }, data: { role: 'ADMIN' } });
      await adminGet(`/listings/${listing.id}`, stranger.token).expect(200);

      // …and demotion takes effect immediately too.
      await prisma.user.update({ where: { id: stranger.id }, data: { role: 'USER' } });
      await adminGet(`/listings/${listing.id}`, stranger.token).expect(403);
    });
  });

  // ---------------------------------------------------------------------------
  // Queue
  // ---------------------------------------------------------------------------

  describe('GET /admin/listings', () => {
    it('defaults to PENDING_REVIEW and honours the approved status filters', async () => {
      const submitted = await submittedListing();
      const rejected = await listingFor(seller.id, {
        status: 'REJECTED',
        rejectionReason: 'not eligible',
        rejectionReasonAt: new Date(),
      });
      const draft = await listingFor(seller.id, { status: 'DRAFT' });

      const queue = await adminGet('/listings').expect(200);
      const ids = queue.body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(submitted.id);
      expect(ids).not.toContain(rejected.id);
      for (const item of queue.body.items) {
        expect(item.status).toBe('PENDING_REVIEW');
      }

      const rejectedQueue = await adminGet('/listings?status=REJECTED').expect(200);
      const rejectedIds = rejectedQueue.body.items.map((item: { id: string }) => item.id);
      expect(rejectedIds).toContain(rejected.id);
      expect(rejectedIds).not.toContain(submitted.id);

      // Draft listings are inspectable so their pending images can be reviewed
      // before submission, but they never appear in the default queue.
      const draftQueue = await adminGet('/listings?status=DRAFT').expect(200);
      const draftIds = draftQueue.body.items.map((item: { id: string }) => item.id);
      expect(draftIds).toContain(draft.id);
      for (const item of draftQueue.body.items) {
        expect(item.status).toBe('DRAFT');
      }
      expect(ids).not.toContain(draft.id);

      await adminGet('/listings?limit=51').expect(400);
      await adminGet('/listings?limit=1.5').expect(400);
    });

    it('binds the cursor to the status filter', async () => {
      await submittedListing();
      await submittedListing();
      await listingFor(seller.id, {
        status: 'REJECTED',
        rejectionReason: 'not eligible',
        rejectionReasonAt: new Date(),
      });

      const first = await adminGet('/listings?limit=1').expect(200);
      const cursor = first.body.nextCursor as string;
      expect(cursor).toBeTruthy();

      const mismatch = await adminGet(`/listings?status=REJECTED&cursor=${cursor}`).expect(400);
      expect(mismatch.body.code).toBe('FILTER_MISMATCH');

      await adminGet(`/listings?cursor=${cursor}`).expect(200);
    });

    it('reports media counts and never leaks storage keys or paths', async () => {
      const listing = await listingFor(seller.id, { status: 'PENDING_REVIEW' });
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });
      await fixtures.media(listing.id, { status: 'REJECTED', sortOrder: 2 });

      const response = await adminGet('/listings').expect(200);
      const item = response.body.items.find((row: { id: string }) => row.id === listing.id);

      expect(item.media).toEqual({
        total: 3,
        approved: 1,
        pending: 1,
        rejected: 1,
        primaryApproved: true,
      });
      expect(item.seller.email).toBe(seller.email);
      expect(item.rejection).toBeNull();

      const serialized = JSON.stringify(response.body);
      expect(serialized).not.toContain('storageKey');
      expect(serialized).not.toContain('listings/');
      expect(serialized).not.toContain('passwordHash');
      expect(serialized).not.toContain('refreshToken');
    });
  });

  // ---------------------------------------------------------------------------
  // Detail
  // ---------------------------------------------------------------------------

  describe('GET /admin/listings/:id', () => {
    it('returns media states, admin image URLs and the moderation history', async () => {
      const listing = await submittedListing();
      const pending = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

      expect((await rejectListing(listing.id, 'photos are unclear')).status).toBe(200);

      const detail = await adminGet(`/listings/${listing.id}`).expect(200);

      expect(detail.body.status).toBe('REJECTED');
      expect(detail.body.rejection).toEqual({
        reason: 'photos are unclear',
        rejectedAt: expect.any(String),
      });
      expect(detail.body.seller).toMatchObject({ id: seller.id, email: seller.email });
      expect(detail.body.mediaList).toHaveLength(2);

      const pendingMedia = detail.body.mediaList.find(
        (media: { id: string }) => media.id === pending,
      );
      expect(pendingMedia).toMatchObject({
        status: 'PENDING',
        purged: false,
        url: `${base}/admin/media/${pending}/file`,
      });

      expect(detail.body.moderationActions).toHaveLength(1);
      expect(detail.body.moderationActions[0]).toMatchObject({
        action: 'REJECT',
        fromStatus: 'PENDING_REVIEW',
        toStatus: 'REJECTED',
        reason: 'photos are unclear',
        administratorId: admin.id,
      });
      expect(detail.body.moderationActions[0]).not.toHaveProperty('administrator');

      const serialized = JSON.stringify(detail.body);
      expect(serialized).not.toContain('storageKey');
      expect(serialized).not.toContain(process.env.MEDIA_STORAGE_DIR as string);
    });

    it('returns 404 for an unknown listing', async () => {
      const response = await adminGet(`/listings/${randomUUID()}`).expect(404);
      expect(response.body.message).toBe('Listing not found');
    });
  });

  // ---------------------------------------------------------------------------
  // Approve / reject
  // ---------------------------------------------------------------------------

  describe('POST /admin/listings/:id/approve', () => {
    it('publishes the listing and exposes it publicly', async () => {
      const listing = await submittedListing();

      const approved = await approveListing(listing.id);
      expect(approved.status).toBe(200);
      expect(approved.body.status).toBe('PUBLISHED');
      expect(approved.body.publishedAt).toEqual(expect.any(String));
      expect(approved.body.expiresAt).toEqual(expect.any(String));

      const detail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(200);
      expect(detail.body.id).toBe(listing.id);
    });

    it('refuses a listing that is not awaiting review', async () => {
      const listing = await listingFor(seller.id, { status: 'DRAFT' });

      const response = await approveListing(listing.id);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');
    });

    it('requires the reviewed content version', async () => {
      const listing = await submittedListing();

      await adminPost(`/listings/${listing.id}/approve`, {}).expect(400);
      await adminPost(`/listings/${listing.id}/approve`, {
        expectedContentUpdatedAt: 'not-a-date',
      }).expect(400);

      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe('PENDING_REVIEW');
    });

    it('refuses a stale content version and writes nothing', async () => {
      const listing = await submittedListing();
      const reviewedVersion = await contentVersion(listing.id);

      await prisma.listing.update({
        where: { id: listing.id },
        data: { contentUpdatedAt: new Date(Date.now() + 1_000) },
      });

      const response = await adminPost(`/listings/${listing.id}/approve`, {
        expectedContentUpdatedAt: reviewedVersion,
      }).expect(409);

      expect(response.body.code).toBe('CONTENT_CHANGED');
      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe('PENDING_REVIEW');
      expect(
        await prisma.moderationAction.count({ where: { listingId: listing.id } }),
      ).toBe(0);
    });

    it("refuses approving the administrator's own listing", async () => {
      const listing = await submittedListing(admin.id);

      const response = await approveListing(listing.id);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('SELF_MODERATION_FORBIDDEN');
    });
  });

  describe('POST /admin/listings/:id/reject', () => {
    it('stores the reason, hides the listing and shows it to the seller', async () => {
      const listing = await submittedListing();

      const response = await rejectListing(
        listing.id,
        '  The listing does not meet the publication requirements.  ',
      );
      expect(response.status).toBe(200);

      expect(response.body.status).toBe('REJECTED');
      expect(response.body.rejection.reason).toBe(
        'The listing does not meet the publication requirements.',
      );

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);

      const sellerView = await request(app.getHttpServer())
        .get(`${base}/seller/listings/${listing.id}`)
        .set(auth(seller.token))
        .expect(200);

      expect(sellerView.body.status).toBe('REJECTED');
      expect(sellerView.body.rejection).toEqual({
        reason: 'The listing does not meet the publication requirements.',
        rejectedAt: expect.any(String),
      });
      expect(Object.keys(sellerView.body)).not.toContain('moderationActions');
      expect(JSON.stringify(sellerView.body)).not.toContain(admin.email);
      expect(JSON.stringify(sellerView.body)).not.toContain('storageKey');
    });

    it('lets the seller resubmit, clearing the current rejection', async () => {
      const listing = await submittedListing();
      expect((await rejectListing(listing.id, 'photos are unclear')).status).toBe(200);

      const resubmitted = await request(app.getHttpServer())
        .post(`${base}/seller/listings/${listing.id}/submit`)
        .set(auth(seller.token))
        .expect(200);

      expect(resubmitted.body.status).toBe('PENDING_REVIEW');
      expect(resubmitted.body.rejection).toBeNull();

      const actions = await prisma.moderationAction.findMany({ where: { listingId: listing.id } });
      expect(actions).toHaveLength(1);
      expect(actions[0]?.reason).toBe('photos are unclear');
    });

    it('validates the reason', async () => {
      const listing = await submittedListing();

      const version = await contentVersion(listing.id);
      await adminPost(`/listings/${listing.id}/reject`, {
        expectedContentUpdatedAt: version,
      }).expect(400);
      await adminPost(`/listings/${listing.id}/reject`, {
        expectedContentUpdatedAt: version,
        reason: '   ',
      }).expect(400);
      await adminPost(`/listings/${listing.id}/reject`, {
        expectedContentUpdatedAt: version,
        reason: 'x'.repeat(1001),
      }).expect(400);
    });

    it('refuses a stale content version without writing a rejection', async () => {
      const listing = await submittedListing();
      const reviewedVersion = await contentVersion(listing.id);

      await prisma.listing.update({
        where: { id: listing.id },
        data: { contentUpdatedAt: new Date(Date.now() + 1_000) },
      });

      const response = await adminPost(`/listings/${listing.id}/reject`, {
        reason: 'stale review',
        expectedContentUpdatedAt: reviewedVersion,
      }).expect(409);

      expect(response.body.code).toBe('CONTENT_CHANGED');
      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe('PENDING_REVIEW');
      expect(row.rejectionReason).toBeNull();
      expect(
        await prisma.moderationAction.count({ where: { listingId: listing.id } }),
      ).toBe(0);
    });

    it('refuses rejecting a listing that is not awaiting review', async () => {
      const listing = await listingFor(seller.id, { status: 'DRAFT' });

      const response = await rejectListing(listing.id, 'no');
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');
    });
  });

  // ---------------------------------------------------------------------------
  // Listing photos
  //
  // Photos are never decided on their own: they are inspected here and made
  // public (or kept private) by the single listing decision.
  // ---------------------------------------------------------------------------

  describe('listing photos', () => {
    it('serves pending images to the administrator only, with private caching', async () => {
      const listing = await submittedListing();
      const pending = await prisma.listingMedia.findFirstOrThrow({
        where: { listingId: listing.id },
      });

      const response = await adminGet(`/media/${pending.id}/file`).expect(200);

      expect(response.headers['content-type']).toBe('image/jpeg');
      expect(response.headers['cache-control']).toBe('private, no-store');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['content-disposition']).toContain('inline');
      expect(JSON.stringify(response.headers)).not.toContain(
        process.env.MEDIA_STORAGE_DIR as string,
      );

      // The same pending image is not public.
      await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}/media/${pending.id}`)
        .expect(404);
    });

    it('approving the listing publishes its whole gallery', async () => {
      const listing = await submittedListing();
      const second = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });
      const third = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 2 });

      const approved = await approveListing(listing.id);
      expect(approved.status).toBe(200);
      expect(approved.body.status).toBe('PUBLISHED');
      expect(approved.body.mediaList).toHaveLength(3);
      for (const media of approved.body.mediaList) {
        expect(media.status).toBe('APPROVED');
      }

      const publicDetail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(200);
      expect(publicDetail.body.media).toHaveLength(3);

      for (const media of publicDetail.body.media as Array<{ id: string }>) {
        await request(app.getHttpServer())
          .get(`${base}/listings/${listing.slug}/media/${media.id}`)
          .expect(200);
      }
      expect(publicDetail.body.media.map((media: { id: string }) => media.id)).toEqual(
        expect.arrayContaining([second, third]),
      );

      const actions = await prisma.moderationAction.findMany({
        where: { listingId: listing.id },
      });
      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({ action: 'APPROVE', mediaId: null });
    });

    it('rejecting the listing keeps its gallery private without deciding photos', async () => {
      const listing = await submittedListing();
      const extra = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

      expect((await rejectListing(listing.id, 'photos are unclear')).status).toBe(200);

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
      const rows = await prisma.listingMedia.findMany({ where: { listingId: listing.id } });
      for (const row of rows) {
        expect(row.status).toBe('PENDING');
        await request(app.getHttpServer())
          .get(`${base}/listings/${listing.slug}/media/${row.id}`)
          .expect(404);
      }
      expect(rows.map((row) => row.id)).toContain(extra);

      const actions = await prisma.moderationAction.findMany({
        where: { listingId: listing.id },
      });
      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({ action: 'REJECT', mediaId: null });
    });

    it('refuses approval when an attached photo file is missing', async () => {
      const listing = await submittedListing();
      await fixtures.media(listing.id, {
        status: 'PENDING',
        sortOrder: 1,
        writeFile: false,
      });

      const response = await approveListing(listing.id);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('MEDIA_UNAVAILABLE');

      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe('PENDING_REVIEW');
      expect(
        await prisma.moderationAction.count({ where: { listingId: listing.id } }),
      ).toBe(0);
    });

    it('refuses approval when the listing has no photos', async () => {
      const listing = await listingFor(seller.id, { status: 'PENDING_REVIEW' });

      const response = await approveListing(listing.id);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('NO_MEDIA');

      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe('PENDING_REVIEW');
      expect(
        await prisma.moderationAction.count({ where: { listingId: listing.id } }),
      ).toBe(0);
    });

    it('never serves purged media through the admin file route', async () => {
      const listing = await submittedListing();
      const purged = await fixtures.media(listing.id, {
        status: 'REJECTED',
        purgedAt: new Date(),
      });

      await adminGet(`/media/${purged}/file`).expect(404);
    });

    it('no longer exposes per-photo moderation routes', async () => {
      const listing = await submittedListing();
      const mediaId = (
        await prisma.listingMedia.findFirstOrThrow({ where: { listingId: listing.id } })
      ).id;

      await adminPost(`/media/${mediaId}/approve`).expect(404);
      await adminPost(`/media/${mediaId}/reject`, { reason: 'no' }).expect(404);

      const row = await prisma.listingMedia.findUniqueOrThrow({ where: { id: mediaId } });
      expect(row.status).toBe('PENDING');
    });
  });
});
