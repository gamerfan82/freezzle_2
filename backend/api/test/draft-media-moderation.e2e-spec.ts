import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import {
  MarketplaceFixtures,
  mediaStoragePath,
  type TaxonomySet,
} from './marketplace.fixtures';
import { uniquePng } from './media-fixtures';

/**
 * Unified moderation workflow (P4-UNIFIED): one decision per listing.
 *
 * Exercises only the public HTTP surface (no direct media seeding) so the real
 * order is what is under test: create draft, upload several photos, submit,
 * inspect every photo as an administrator, then approve or reject the listing
 * as a whole. Runs against the dedicated `*_test` database and the throwaway
 * media root configured by `media-storage.setup.ts`.
 */
describe('Unified listing moderation workflow (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let fixtures: MarketplaceFixtures;
  let taxonomy: TaxonomySet;
  let seller: Account;
  let otherSeller: Account;
  let admin: Account;

  interface Account {
    id: string;
    token: string;
    email: string;
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function registerAccount(label: string): Promise<Account> {
    const email = `unified-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const id = response.body.user.id as string;
    fixtures.userIds.push(id);
    return { id, token: response.body.accessToken as string, email };
  }

  function draftBody(): Record<string, unknown> {
    return {
      slug: `unified-${randomUUID().slice(0, 8)}`,
      title: 'پژو 206 مدل 1402',
      description: 'خودرو در حد نو، بدون رنگ‌شدگی.',
      condition: 'USED',
      categoryId: taxonomy.category.id,
      typeId: taxonomy.type.id,
      makeId: taxonomy.make.id,
      modelId: taxonomy.model.id,
      bodyTypeId: taxonomy.bodyType.id,
      year: 1402,
      mileageKm: 40_000,
      transmission: 'AUTOMATIC',
      fuelType: 'PETROL',
      color: 'سفید',
      price: { amount: '12500000', currency: 'TOMAN', negotiable: false },
    };
  }

  async function createDraft(account = seller): Promise<{ id: string; slug: string }> {
    const response = await request(app.getHttpServer())
      .post(`${base}/seller/listings`)
      .set(auth(account.token))
      .send(draftBody())
      .expect(201);

    return { id: response.body.id as string, slug: response.body.slug as string };
  }

  function uploadPhoto(listingId: string, name: string, token = seller.token) {
    return request(app.getHttpServer())
      .post(`${base}/seller/listings/${listingId}/media`)
      .set(auth(token))
      .attach('file', uniquePng(320, 240), name);
  }

  async function uploadPhotos(listingId: string, count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const uploaded = await uploadPhoto(listingId, `photo-${index}.png`).expect(201);
      ids.push(uploaded.body.id as string);
    }
    return ids;
  }

  function submit(listingId: string, token = seller.token) {
    return request(app.getHttpServer())
      .post(`${base}/seller/listings/${listingId}/submit`)
      .set(auth(token));
  }

  async function adminDetail(listingId: string) {
    const response = await request(app.getHttpServer())
      .get(`${base}/admin/listings/${listingId}`)
      .set(auth(admin.token))
      .expect(200);
    return response.body;
  }

  function approveListing(listingId: string, expectedContentUpdatedAt: string) {
    return request(app.getHttpServer())
      .post(`${base}/admin/listings/${listingId}/approve`)
      .set(auth(admin.token))
      .send({ expectedContentUpdatedAt });
  }

  function rejectListing(listingId: string, expectedContentUpdatedAt: string, reason: string) {
    return request(app.getHttpServer())
      .post(`${base}/admin/listings/${listingId}/reject`)
      .set(auth(admin.token))
      .send({ expectedContentUpdatedAt, reason });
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
      throw new Error(`Unified moderation e2e must run against a *_test database (got "${databaseName}")`);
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
    seller = await registerAccount('seller');
    otherSeller = await registerAccount('other');
    admin = await registerAccount('admin');
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  it('carries several photos from upload to the public gallery with one decision', async () => {
    const draft = await createDraft();

    // No photo yet: submission is refused by the media policy.
    const withoutMedia = await submit(draft.id).expect(409);
    expect(withoutMedia.body.code).toBe('NO_MEDIA');

    const mediaIds = await uploadPhotos(draft.id, 3);
    expect(mediaIds).toHaveLength(3);

    // The moderator can inspect every uploaded photo while the listing is
    // still a draft, including its not-yet-approved primary image.
    const draftDetail = await adminDetail(draft.id);
    expect(draftDetail.status).toBe('DRAFT');
    expect(draftDetail.mediaList.map((media: { id: string }) => media.id).sort()).toEqual(
      [...mediaIds].sort(),
    );
    for (const media of draftDetail.mediaList) {
      expect(media).toMatchObject({
        status: 'PENDING',
        purged: false,
        url: `${base}/admin/media/${media.id}/file`,
      });
      expect(JSON.stringify(media)).not.toContain('storageKey');

      const file = await request(app.getHttpServer())
        .get(`${base}/admin/media/${media.id}/file`)
        .set(auth(admin.token))
        .expect(200);
      expect(file.headers['content-type']).toBe('image/png');
    }

    await submit(draft.id).expect(200);
    await request(app.getHttpServer()).get(`${base}/listings/${draft.slug}`).expect(404);

    const submitted = await adminDetail(draft.id);
    expect(submitted.status).toBe('PENDING_REVIEW');
    expect(submitted.media.pending).toBe(3);

    // One decision: the listing and its whole gallery become public together.
    const approved = await approveListing(draft.id, submitted.contentUpdatedAt).expect(200);
    expect(approved.body.status).toBe('PUBLISHED');
    expect(approved.body.rejection).toBeNull();
    expect(approved.body.mediaList).toHaveLength(3);
    for (const media of approved.body.mediaList) {
      expect(media.status).toBe('APPROVED');
    }

    const publicDetail = await request(app.getHttpServer())
      .get(`${base}/listings/${draft.slug}`)
      .expect(200);
    expect(publicDetail.body.media).toHaveLength(3);
    expect(publicDetail.body.media.map((media: { id: string }) => media.id).sort()).toEqual(
      [...mediaIds].sort(),
    );

    for (const mediaId of mediaIds) {
      await request(app.getHttpServer())
        .get(`${base}/listings/${draft.slug}/media/${mediaId}`)
        .expect(200);
    }

    // Exactly one audit row, and it is the listing decision.
    const actions = await prisma.moderationAction.findMany({
      where: { listingId: draft.id },
    });
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      action: 'APPROVE',
      fromStatus: 'PENDING_REVIEW',
      toStatus: 'PUBLISHED',
      mediaId: null,
      adminUserId: admin.id,
    });
  });

  it('rejects the whole listing, leaving every photo undecided and private', async () => {
    const draft = await createDraft();
    const mediaIds = await uploadPhotos(draft.id, 2);
    await submit(draft.id).expect(200);

    const submitted = await adminDetail(draft.id);
    const rejected = await rejectListing(
      draft.id,
      submitted.contentUpdatedAt,
      '  the photos do not show the car  ',
    ).expect(200);

    expect(rejected.body.status).toBe('REJECTED');
    expect(rejected.body.rejection).toMatchObject({ reason: 'the photos do not show the car' });

    // Nothing of it is public, images included.
    await request(app.getHttpServer()).get(`${base}/listings/${draft.slug}`).expect(404);
    for (const mediaId of mediaIds) {
      await request(app.getHttpServer())
        .get(`${base}/listings/${draft.slug}/media/${mediaId}`)
        .expect(404);
    }

    // Rejection is a listing decision: no photo changed status, and no photo
    // decision was recorded.
    const rows = await prisma.listingMedia.findMany({ where: { listingId: draft.id } });
    expect(rows.map((row) => row.status)).toEqual(['PENDING', 'PENDING']);

    const actions = await prisma.moderationAction.findMany({
      where: { listingId: draft.id },
    });
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ action: 'REJECT', mediaId: null });

    // The seller can still inspect the rejected listing and resubmit it.
    await submit(draft.id).expect(200);
    const resubmitted = await adminDetail(draft.id);
    expect(resubmitted.status).toBe('PENDING_REVIEW');
    expect(resubmitted.rejection).toBeNull();
  });

  it('returns a published listing to review when the seller adds a photo', async () => {
    const draft = await createDraft();
    await uploadPhotos(draft.id, 2);
    await submit(draft.id).expect(200);

    const submitted = await adminDetail(draft.id);
    await approveListing(draft.id, submitted.contentUpdatedAt).expect(200);
    await request(app.getHttpServer()).get(`${base}/listings/${draft.slug}`).expect(200);

    const extra = await uploadPhoto(draft.id, 'extra.png').expect(201);
    expect(extra.body).toMatchObject({ status: 'PENDING' });

    // The new photo is not public under the previous approval: the listing goes
    // back to review as a whole.
    await request(app.getHttpServer()).get(`${base}/listings/${draft.slug}`).expect(404);

    const detail = await adminDetail(draft.id);
    expect(detail.status).toBe('PENDING_REVIEW');
    expect(detail.mediaList).toHaveLength(3);
    expect(detail.mediaList.find((media: { id: string }) => media.id === extra.body.id)).toMatchObject(
      { status: 'PENDING' },
    );
  });

  it('refuses to approve a listing whose photo file vanished', async () => {
    const draft = await createDraft();
    await uploadPhotos(draft.id, 1);
    await submit(draft.id).expect(200);

    const media = await prisma.listingMedia.findFirstOrThrow({
      where: { listingId: draft.id },
      select: { id: true, storageKey: true },
    });

    // Remove only the exact file this test created, in the isolated test root.
    rmSync(mediaStoragePath(media.storageKey as string), { force: true });

    const detail = await adminDetail(draft.id);
    const response = await approveListing(draft.id, detail.contentUpdatedAt).expect(409);
    expect(response.body.code).toBe('MEDIA_UNAVAILABLE');

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: draft.id } });
    expect(row.status).toBe('PENDING_REVIEW');
    expect(await prisma.moderationAction.count({ where: { listingId: draft.id } })).toBe(0);

    const stored = await prisma.listingMedia.findUniqueOrThrow({ where: { id: media.id } });
    expect(stored.status).toBe('PENDING');

    // The moderator sees an explicit failure rather than an empty image.
    await request(app.getHttpServer())
      .get(`${base}/admin/media/${media.id}/file`)
      .set(auth(admin.token))
      .expect(404);
  });

  it('exposes pending photos to administrators only', async () => {
    const draft = await createDraft();
    const [mediaId] = await uploadPhotos(draft.id, 1);

    await request(app.getHttpServer()).get(`${base}/admin/media/${mediaId}/file`).expect(401);
    await request(app.getHttpServer())
      .get(`${base}/admin/media/${mediaId}/file`)
      .set(auth(seller.token))
      .expect(403);
    await request(app.getHttpServer())
      .get(`${base}/admin/media/${mediaId}/file`)
      .set(auth(otherSeller.token))
      .expect(403);

    await request(app.getHttpServer())
      .get(`${base}/admin/media/${mediaId}/file`)
      .set(auth(admin.token))
      .expect(200);
  });

  it('no longer exposes a per-photo moderation route', async () => {
    const draft = await createDraft();
    const [mediaId] = await uploadPhotos(draft.id, 1);

    await request(app.getHttpServer())
      .post(`${base}/admin/media/${mediaId}/approve`)
      .set(auth(admin.token))
      .expect(404);
    await request(app.getHttpServer())
      .post(`${base}/admin/media/${mediaId}/reject`)
      .set(auth(admin.token))
      .send({ reason: 'no' })
      .expect(404);

    const stored = await prisma.listingMedia.findUniqueOrThrow({ where: { id: mediaId } });
    expect(stored.status).toBe('PENDING');
  });
});
