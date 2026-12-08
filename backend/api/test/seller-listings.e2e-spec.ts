import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';

/**
 * Seller listing management (P3-04).
 *
 * Uses the real identity stack: every seller is registered through the auth
 * endpoints, so the access token and the `JwtAuthGuard` lookup are exercised
 * exactly as in production. Seed rows are removed afterwards.
 */
describe('Seller listing API (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);
  const DAY = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let cookieName: string;

  let fixtures: MarketplaceFixtures;
  let seller: Seller;
  let taxonomy: TaxonomySet;

  interface Seller {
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
      throw new Error(`Seller e2e must run against a *_test database (got "${databaseName}")`);
    }

    base = `/${config.apiPrefix}`;
    cookieName = config.auth.cookie.name;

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

  async function registerSeller(label: string): Promise<Seller> {
    const email = `seller-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const id = response.body.user.id as string;
    fixtures.userIds.push(id);

    return { id, token: response.body.accessToken as string, email };
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const sellerGet = (token: string, path: string) =>
    request(app.getHttpServer()).get(`${base}/seller/listings${path}`).set(auth(token));

  const sellerPost = (token: string, path: string, body?: object) => {
    const call = request(app.getHttpServer())
      .post(`${base}/seller/listings${path}`)
      .set(auth(token));
    return body === undefined ? call : call.send(body);
  };

  const sellerPatch = (token: string, path: string, body: object) =>
    request(app.getHttpServer())
      .patch(`${base}/seller/listings${path}`)
      .set(auth(token))
      .send(body);

  function draftBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      slug: `draft-${randomUUID().slice(0, 8)}`,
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
      ...overrides,
    };
  }

  async function createDraft(sellerFor: Seller, overrides: Record<string, unknown> = {}) {
    const response = await sellerPost(sellerFor.token, '', draftBody(overrides)).expect(201);
    return response.body as { id: string; slug: string; status: string };
  }

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    taxonomy = await fixtures.taxonomy();
    seller = await registerSeller('owner');
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  // -------------------------------------------------------------------------
  // Authentication
  // -------------------------------------------------------------------------

  describe('authentication', () => {
    it('rejects every seller route without an access token', async () => {
      const id = randomUUID();
      const calls = [
        request(app.getHttpServer()).post(`${base}/seller/listings`).send(draftBody()),
        request(app.getHttpServer()).get(`${base}/seller/listings`),
        request(app.getHttpServer()).get(`${base}/seller/listings/${id}`),
        request(app.getHttpServer())
          .patch(`${base}/seller/listings/${id}/content`)
          .send({ title: 'x' }),
        request(app.getHttpServer())
          .patch(`${base}/seller/listings/${id}/commercial`)
          .send({ priceNegotiable: true }),
        request(app.getHttpServer()).put(
          `${base}/seller/listings/${id}/media/${randomUUID()}/primary`,
        ),
        request(app.getHttpServer()).delete(`${base}/seller/listings/${id}/media/${randomUUID()}`),
        request(app.getHttpServer()).post(`${base}/seller/listings/${id}/submit`),
        request(app.getHttpServer()).post(`${base}/seller/listings/${id}/archive`),
      ];

      for (const call of calls) {
        const response = await call.expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('still rejects a revoked access token', async () => {
      const login = await request(app.getHttpServer())
        .post(`${base}/auth/login`)
        .send({ email: seller.email, password: PASSWORD })
        .expect(200);

      // Logout revokes the session behind the refresh cookie, so the access
      // token of that session stops working immediately.
      const rawCookies = login.headers['set-cookie'] as unknown;
      const cookie = (Array.isArray(rawCookies) ? rawCookies : [String(rawCookies)])
        .find((entry) => entry.startsWith(`${cookieName}=`))
        ?.split(';')[0];
      expect(cookie).toBeDefined();

      await request(app.getHttpServer())
        .post(`${base}/auth/logout`)
        .set('Cookie', cookie as string)
        .set('Origin', 'http://localhost:3000')
        .expect(204);

      await sellerGet(login.body.accessToken as string, '').expect(401);
    });
  });

  // -------------------------------------------------------------------------
  // Draft creation
  // -------------------------------------------------------------------------

  describe('POST /seller/listings', () => {
    it('creates a DRAFT owned by the authenticated seller', async () => {
      const response = await sellerPost(seller.token, '', draftBody()).expect(201);

      expect(response.body).toMatchObject({
        status: 'DRAFT',
        condition: 'USED',
        title: 'پژو 206 مدل 1402',
        year: 1402,
        price: { amount: '12500000', currency: 'TOMAN', negotiable: false },
        media: [],
        publishedAt: null,
        archiveReason: null,
      });
      expect(response.body.id).toMatch(/^[0-9a-f-]{36}$/i);

      const stored = await prisma.listing.findUniqueOrThrow({
        where: { id: response.body.id as string },
        select: { sellerId: true, status: true, contentApprovedAt: true },
      });
      expect(stored).toEqual({ sellerId: seller.id, status: 'DRAFT', contentApprovedAt: null });

      const payload = JSON.stringify(response.body);
      for (const forbidden of [
        'storageKey',
        'sellerId',
        'searchTitle',
        'contentApprovedAt',
        'deletedAt',
      ]) {
        expect(payload).not.toContain(forbidden);
      }
    });

    it('rejects client-supplied ownership, status and audit fields', async () => {
      for (const forbidden of [
        { sellerId: seller.id },
        { userId: seller.id },
        { status: 'PUBLISHED' },
        { archiveReason: 'SELLER' },
        { contentApprovedAt: new Date().toISOString() },
        { viewsCount: 100 },
        { deletedAt: new Date().toISOString() },
      ]) {
        const response = await sellerPost(seller.token, '', draftBody(forbidden)).expect(400);
        expect(response.body.statusCode).toBe(400);
      }
    });

    it('validates required fields and formats', async () => {
      await sellerPost(seller.token, '', {}).expect(400);
      await sellerPost(seller.token, '', draftBody({ categoryId: 'not-a-uuid' })).expect(400);
      await sellerPost(seller.token, '', draftBody({ title: '' })).expect(400);
      await sellerPost(seller.token, '', draftBody({ title: 'x'.repeat(141) })).expect(400);
      await sellerPost(seller.token, '', draftBody({ year: 1200 })).expect(400);
      await sellerPost(seller.token, '', draftBody({ mileageKm: -1 })).expect(400);
      await sellerPost(seller.token, '', draftBody({ slug: 'Not A Slug' })).expect(400);
      await sellerPost(seller.token, '', draftBody({ description: 'x'.repeat(5001) })).expect(400);
    });

    it('requires the price pair and never defaults a currency', async () => {
      const missingCurrency = await sellerPost(
        seller.token,
        '',
        draftBody({ price: { amount: '1000' } }),
      ).expect(400);
      expect(missingCurrency.body.statusCode).toBe(400);

      const missingAmount = await sellerPost(
        seller.token,
        '',
        draftBody({ price: { currency: 'USD' } }),
      ).expect(400);
      expect(missingAmount.body.statusCode).toBe(400);

      await sellerPost(
        seller.token,
        '',
        draftBody({ price: { amount: '1.5', currency: 'USD' } }),
      ).expect(400);

      const unpriced = await sellerPost(seller.token, '', draftBody({ price: undefined })).expect(
        201,
      );
      expect(unpriced.body.price).toEqual({ amount: null, currency: null, negotiable: false });
    });

    it('validates attributes against the taxonomy catalog', async () => {
      const unknown = await sellerPost(
        seller.token,
        '',
        draftBody({ attributes: { not_a_real_attribute: 'x' } }),
      ).expect(400);
      expect(unknown.body.code).toBe('ATTRIBUTE_UNKNOWN');

      const allowed = await sellerPost(
        seller.token,
        '',
        draftBody({ attributes: { [taxonomy.attributeKey]: 'yes' } }),
      ).expect(201);
      expect(allowed.body.attributes[taxonomy.attributeKey]).toBe('yes');

      const notAllowed = await sellerPost(
        seller.token,
        '',
        draftBody({ attributes: { [taxonomy.attributeKey]: 'maybe-not' } }),
      ).expect(400);
      expect(notAllowed.body.code).toBe('ATTRIBUTE_VALUE_NOT_ALLOWED');
    });

    it('rejects an inactive taxonomy entry and a mismatched type', async () => {
      await prisma.vehicleCategory.update({
        where: { id: taxonomy.otherCategory.id },
        data: { isActive: false },
      });
      const inactive = await sellerPost(
        seller.token,
        '',
        draftBody({
          categoryId: taxonomy.otherCategory.id,
          typeId: null,
          modelId: taxonomy.model.id,
        }),
      ).expect(400);
      expect(inactive.body.code).toBe('CATEGORY_INACTIVE');

      const activeCategory = await prisma.vehicleCategory.create({
        data: { slug: `active-${randomUUID().slice(0, 8)}`, name: 'Active category' },
        select: { id: true },
      });
      fixtures.categoryIds.push(activeCategory.id);

      // Active category, but the type still belongs to the original category.
      const mismatch = await sellerPost(
        seller.token,
        '',
        draftBody({ categoryId: activeCategory.id, typeId: taxonomy.type.id }),
      ).expect(400);
      expect(mismatch.body.code).toBe('TYPE_CATEGORY_MISMATCH');
    });

    it('rejects a duplicate slug with 409', async () => {
      const slug = `duplicate-${randomUUID().slice(0, 8)}`;
      await sellerPost(seller.token, '', draftBody({ slug })).expect(201);

      const response = await sellerPost(seller.token, '', draftBody({ slug })).expect(409);
      expect(response.body.code).toBe('SLUG_TAKEN');
    });
  });

  // -------------------------------------------------------------------------
  // Ownership
  // -------------------------------------------------------------------------

  describe('ownership', () => {
    it('hides another seller’s listing behind the same 404', async () => {
      const other = await registerSeller('other');
      const listing = await createDraft(seller);

      await sellerGet(seller.token, `/${listing.id}`).expect(200);
      const foreign = await sellerGet(other.token, `/${listing.id}`).expect(404);
      expect(foreign.body).toMatchObject({ statusCode: 404, message: 'Listing not found' });

      await sellerPatch(other.token, `/${listing.id}/content`, { title: 'hijack' }).expect(404);
      await sellerPatch(other.token, `/${listing.id}/commercial`, { priceNegotiable: true }).expect(
        404,
      );
      await sellerPost(other.token, `/${listing.id}/submit`).expect(404);
      await sellerPost(other.token, `/${listing.id}/archive`).expect(404);
    });

    it('lists only the authenticated seller’s own listings', async () => {
      const other = await registerSeller('other');
      const first = await createDraft(seller);
      const second = await createDraft(seller);
      const foreign = await createDraft(other);

      const response = await sellerGet(seller.token, '?limit=50').expect(200);
      const ids = response.body.items.map((item: { id: string }) => item.id);

      expect(ids).toEqual(expect.arrayContaining([first.id, second.id]));
      expect(ids).not.toContain(foreign.id);
    });

    it('rejects a malformed listing id with 400', async () => {
      await sellerGet(seller.token, '/not-a-uuid').expect(400);
      await sellerPatch(seller.token, '/not-a-uuid/content', { title: 'x' }).expect(400);
    });

    it('returns 404 for an id that does not exist at all', async () => {
      await sellerGet(seller.token, `/${randomUUID()}`).expect(404);
    });
  });

  // -------------------------------------------------------------------------
  // Read endpoints
  // -------------------------------------------------------------------------

  describe('GET /seller/listings', () => {
    it('returns owned listings newest-updated first with a cursor', async () => {
      const first = await createDraft(seller);
      // Distinct `updatedAt` so the (updatedAt, id) keyset is unambiguous.
      await new Promise((resolve) => setTimeout(resolve, 10));
      const second = await createDraft(seller);

      const page1 = await sellerGet(seller.token, '?limit=1').expect(200);
      expect(page1.body.items).toHaveLength(1);
      expect(page1.body.items[0].id).toBe(second.id);
      expect(typeof page1.body.nextCursor).toBe('string');

      const page2 = await sellerGet(
        seller.token,
        `?limit=1&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`,
      ).expect(200);
      expect(page2.body.items[0].id).toBe(first.id);
      expect(page2.body.nextCursor).toBeNull();
    });

    it('filters by status and binds the cursor to that filter', async () => {
      const draft = await createDraft(seller);
      const secondDraft = await createDraft(seller);
      const published = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
      });

      const drafts = await sellerGet(seller.token, '?status=DRAFT').expect(200);
      expect(drafts.body.items.map((item: { id: string }) => item.id).sort()).toEqual(
        [draft.id, secondDraft.id].sort(),
      );

      const publishedOnly = await sellerGet(seller.token, '?status=PUBLISHED').expect(200);
      expect(publishedOnly.body.items.map((item: { id: string }) => item.id)).toEqual([
        published.id,
      ]);

      const page = await sellerGet(seller.token, '?status=DRAFT&limit=1').expect(200);
      expect(typeof page.body.nextCursor).toBe('string');
      const mismatch = await sellerGet(
        seller.token,
        `?status=PUBLISHED&limit=1&cursor=${encodeURIComponent(page.body.nextCursor as string)}`,
      ).expect(400);
      expect(mismatch.body.code).toBe('FILTER_MISMATCH');
    });

    it('rejects an invalid status filter and bad pagination values', async () => {
      await sellerGet(seller.token, '?status=BANANA').expect(400);
      await sellerGet(seller.token, '?limit=0').expect(400);
      await sellerGet(seller.token, '?limit=51').expect(400);
      await sellerGet(seller.token, '?limit=1.5').expect(400);
      await sellerGet(seller.token, '?cursor=!!!').expect(400);
      await sellerGet(seller.token, '?includeArchived=true').expect(400);
    });

    it('never exposes storage keys or internal review timestamps', async () => {
      const listing = await createDraft(seller);
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      await fixtures.media(listing.id, { status: 'PENDING' });

      const response = await sellerGet(seller.token, `/${listing.id}`).expect(200);

      expect(Object.keys(response.body).sort()).toEqual([
        'archiveReason',
        'archivedAt',
        'attributes',
        'bodyTypeId',
        'categoryId',
        'cityId',
        'color',
        'condition',
        'createdAt',
        'description',
        'expiresAt',
        'freeZoneId',
        'fuelType',
        'id',
        'makeId',
        'media',
        'mileageKm',
        'modelId',
        'price',
        'publishedAt',
        'rejection',
        'slug',
        'soldAt',
        'status',
        'title',
        'transmission',
        'typeId',
        'updatedAt',
        'viewsCount',
        'year',
      ]);
      expect(response.body.media).toHaveLength(2);
      expect(Object.keys(response.body.media[0]).sort()).toEqual([
        'byteSize',
        'height',
        'id',
        'isPrimary',
        'mimeType',
        'sortOrder',
        'status',
        'uploadedAt',
        'width',
      ]);

      const payload = JSON.stringify(response.body);
      for (const forbidden of [
        'storageKey',
        'sellerId',
        'searchTitle',
        'contentApprovedAt',
        'contentUpdatedAt',
        'passwordHash',
      ]) {
        expect(payload).not.toContain(forbidden);
      }
    });

    it('serializes large prices as exact decimal strings', async () => {
      const huge = 9_007_199_254_740_993n;
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        priceAtomicUnits: huge,
        priceCurrency: 'TOMAN',
      });

      const response = await sellerGet(seller.token, `/${listing.id}`).expect(200);

      expect(response.body.price.amount).toBe('9007199254740993');
      expect(typeof response.body.price.amount).toBe('string');
      expect(response.text).not.toContain('"amount":9007199254740993');
    });
  });

  // -------------------------------------------------------------------------
  // Editing
  // -------------------------------------------------------------------------

  describe('PATCH /seller/listings/:id/content', () => {
    it('updates content and bumps the content version without touching approval', async () => {
      const created = await createDraft(seller);
      const before = await prisma.listing.findUniqueOrThrow({
        where: { id: created.id },
        select: { contentUpdatedAt: true, contentApprovedAt: true, priceAtomicUnits: true },
      });

      await new Promise((resolve) => setTimeout(resolve, 10));

      const response = await sellerPatch(seller.token, `/${created.id}/content`, {
        title: 'پژو 206 مدل 1403',
        color: 'مشکی',
        transmission: 'MANUAL',
      }).expect(200);

      expect(response.body.title).toBe('پژو 206 مدل 1403');
      expect(response.body.color).toBe('مشکی');
      expect(response.body.transmission).toBe('MANUAL');
      expect(response.body.status).toBe('DRAFT');

      const after = await prisma.listing.findUniqueOrThrow({
        where: { id: created.id },
        select: {
          contentUpdatedAt: true,
          contentApprovedAt: true,
          priceAtomicUnits: true,
          searchTitle: true,
        },
      });
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt).toBeNull();
      expect(after.priceAtomicUnits).toBe(before.priceAtomicUnits);
      expect(after.searchTitle).toBe('پژو 206 مدل 1403');
    });

    it('returns a published listing to review and hides it publicly', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
      });

      const response = await sellerPatch(seller.token, `/${listing.id}/content`, {
        description: 'توضیحات تازه',
      }).expect(200);
      expect(response.body.status).toBe('PENDING_REVIEW');

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('rejects an empty patch and forbidden status fields', async () => {
      const created = await createDraft(seller);

      const empty = await sellerPatch(seller.token, `/${created.id}/content`, {}).expect(400);
      expect(empty.body.code).toBe('EMPTY_UPDATE');

      for (const forbidden of [
        { status: 'PUBLISHED' },
        { archiveReason: 'ADMIN' },
        { sellerId: seller.id },
      ]) {
        await sellerPatch(seller.token, `/${created.id}/content`, forbidden).expect(400);
      }
    });

    it('validates taxonomy consistency on update', async () => {
      const created = await createDraft(seller);
      const otherMake = await prisma.vehicleMake.create({
        data: { slug: `make-${randomUUID().slice(0, 8)}`, name: 'Other make' },
        select: { id: true },
      });
      fixtures.makeIds.push(otherMake.id);

      const mismatch = await sellerPatch(seller.token, `/${created.id}/content`, {
        makeId: otherMake.id,
      }).expect(400);
      expect(mismatch.body.code).toBe('MODEL_MAKE_MISMATCH');

      await sellerPatch(seller.token, `/${created.id}/content`, {
        categoryId: 'not-a-uuid',
      }).expect(400);
    });

    it('refuses content edits in a non-editable state', async () => {
      const suspended = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'SUSPENDED',
      });

      const response = await sellerPatch(seller.token, `/${suspended.id}/content`, {
        title: 'new title',
      }).expect(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');
    });

    it('keeps an archived listing immutable and preserves its provenance', async () => {
      const archivedAt = daysFromNow(-5);
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'ARCHIVED',
        archiveReason: 'SELLER',
        archivedAt,
        title: 'archived title',
      });
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

      const content = await sellerPatch(seller.token, `/${listing.id}/content`, {
        title: 'relist attempt',
      }).expect(409);
      expect(content.body.code).toBe('INVALID_TRANSITION');

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(after.status).toBe('ARCHIVED');
      expect(after.archiveReason).toBe('SELLER');
      expect(after.archivedAt?.getTime()).toBe(archivedAt.getTime());
      expect(after.title).toBe(before.title);
      expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt?.getTime()).toBe(
        before.contentApprovedAt?.getTime() ?? undefined,
      );

      // Still absent from the public API and still absent from any relist path.
      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
      await sellerPost(seller.token, `/${listing.id}/submit`).expect(409);
    });
  });

  describe('PATCH /seller/listings/:id/commercial', () => {
    it('changes the price without re-review or a content-version bump', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
        priceAtomicUnits: 1_000_000n,
        priceCurrency: 'TOMAN',
      });
      const before = await prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        select: { contentUpdatedAt: true },
      });

      const response = await sellerPatch(seller.token, `/${listing.id}/commercial`, {
        price: { amount: '2000000', currency: 'TOMAN', negotiable: true },
        mileageKm: 55_000,
      }).expect(200);

      expect(response.body.status).toBe('PUBLISHED');
      expect(response.body.price).toEqual({
        amount: '2000000',
        currency: 'TOMAN',
        negotiable: true,
      });
      expect(response.body.mileageKm).toBe(55_000);

      const after = await prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        select: { contentUpdatedAt: true },
      });
      expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());

      // Still public: a commercial change is not review-gated.
      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(200);
    });

    it('clears the price pair together with null', async () => {
      const created = await createDraft(seller);

      const cleared = await sellerPatch(seller.token, `/${created.id}/commercial`, {
        price: null,
      }).expect(200);
      expect(cleared.body.price).toEqual({ amount: null, currency: null, negotiable: false });

      const stored = await prisma.listing.findUniqueOrThrow({
        where: { id: created.id },
        select: { priceAtomicUnits: true, priceCurrency: true },
      });
      expect(stored).toEqual({ priceAtomicUnits: null, priceCurrency: null });
    });

    it('rejects half a price pair and empty payloads', async () => {
      const created = await createDraft(seller);

      await sellerPatch(seller.token, `/${created.id}/commercial`, {
        price: { amount: '1000' },
      }).expect(400);
      await sellerPatch(seller.token, `/${created.id}/commercial`, {
        price: { currency: 'TOMAN' },
      }).expect(400);

      const empty = await sellerPatch(seller.token, `/${created.id}/commercial`, {}).expect(400);
      expect(empty.body.code).toBe('EMPTY_UPDATE');

      await sellerPatch(seller.token, `/${created.id}/commercial`, { status: 'PUBLISHED' }).expect(
        400,
      );
    });

    it('freezes a sold listing against commercial edits', async () => {
      const sold = await fixtures.listing({ sellerId: seller.id, taxonomy, status: 'SOLD' });
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: sold.id } });

      const response = await sellerPatch(seller.token, `/${sold.id}/commercial`, {
        price: { amount: '1', currency: 'USD', negotiable: true },
        priceNegotiable: true,
        mileageKm: 1,
      }).expect(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: sold.id } });
      expect(after.status).toBe('SOLD');
      expect(after.priceAtomicUnits).toBe(before.priceAtomicUnits);
      expect(after.priceCurrency).toBe(before.priceCurrency);
      expect(after.priceNegotiable).toBe(before.priceNegotiable);
      expect(after.mileageKm).toBe(before.mileageKm);
      expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
    });

    it('refuses commercial edits on a suspended listing', async () => {
      const suspended = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'SUSPENDED',
      });
      const response = await sellerPatch(seller.token, `/${suspended.id}/commercial`, {
        priceNegotiable: true,
      }).expect(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');
    });

    it('refuses commercial edits on an archived listing', async () => {
      const archived = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'ARCHIVED',
        archiveReason: 'AUTO_EXPIRED',
        archivedAt: new Date(),
      });

      const response = await sellerPatch(seller.token, `/${archived.id}/commercial`, {
        priceNegotiable: true,
      }).expect(409);
      expect(response.body.code).toBe('INVALID_TRANSITION');
    });
  });

  // -------------------------------------------------------------------------
  // Media metadata
  // -------------------------------------------------------------------------

  describe('media metadata', () => {
    it('promotes an approved image and clears the previous primary', async () => {
      const listing = await createDraft(seller);
      const first = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      const second = await fixtures.media(listing.id, { status: 'APPROVED', sortOrder: 1 });

      const response = await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/${second}/primary`)
        .set(auth(seller.token))
        .expect(200);

      expect(response.body).toMatchObject({ id: second, isPrimary: true, status: 'APPROVED' });
      expect(Object.keys(response.body)).not.toContain('storageKey');

      const stored = await prisma.listingMedia.findMany({
        where: { id: { in: [first, second] } },
        select: { id: true, isPrimary: true },
      });
      expect(stored.find((row) => row.id === first)?.isPrimary).toBe(false);
      expect(stored.find((row) => row.id === second)?.isPrimary).toBe(true);
    });

    it('promotes a pending image as primary without changing the listing status', async () => {
      const listing = await createDraft(seller);
      const approved = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      const pending = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

      // Photos are not approved one by one, so the hero may itself be pending.
      const response = await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/${pending}/primary`)
        .set(auth(seller.token))
        .expect(200);
      expect(response.body).toMatchObject({ id: pending, isPrimary: true, status: 'PENDING' });

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(after.status).toBe('DRAFT');
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(
        (await prisma.listingMedia.findUniqueOrThrow({ where: { id: approved } })).isPrimary,
      ).toBe(false);
      expect(
        (await prisma.listingMedia.findUniqueOrThrow({ where: { id: pending } })).isPrimary,
      ).toBe(true);
    });

    it('takes a published listing back to review when its hero image changes', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
        contentApprovedAt: new Date(),
      });
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      const secondary = await fixtures.media(listing.id, { status: 'APPROVED', sortOrder: 1 });

      const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      await new Promise((resolve) => setTimeout(resolve, 10));

      await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/${secondary}/primary`)
        .set(auth(seller.token))
        .expect(200);

      const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(after.status).toBe('PENDING_REVIEW');
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
      expect(after.contentApprovedAt?.getTime()).toBe(
        before.contentApprovedAt?.getTime() ?? undefined,
      );

      // Not reachable publicly under the previous approval.
      const detail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(404);
      expect(detail.body.message).toBe('Listing not found');

      const feed = await request(app.getHttpServer())
        .get(`${base}/listings`)
        .query({ makeId: taxonomy.make.id })
        .expect(200);
      expect(feed.body.items.map((item: { id: string }) => item.id)).not.toContain(listing.id);
    });

    it('refuses primary changes on suspended, sold and archived listings', async () => {
      for (const status of ['SUSPENDED', 'SOLD', 'ARCHIVED'] as const) {
        const listing = await fixtures.listing({
          sellerId: seller.id,
          taxonomy,
          status,
          ...(status === 'ARCHIVED'
            ? { archiveReason: 'SELLER' as const, archivedAt: new Date() }
            : {}),
        });
        const primary = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
        const other = await fixtures.media(listing.id, { status: 'APPROVED', sortOrder: 1 });

        const response = await request(app.getHttpServer())
          .put(`${base}/seller/listings/${listing.id}/media/${other}/primary`)
          .set(auth(seller.token))
          .expect(409);
        expect(response.body.code).toBe('INVALID_TRANSITION');

        expect(
          (await prisma.listingMedia.findUniqueOrThrow({ where: { id: primary } })).isPrimary,
        ).toBe(true);
        expect(
          (await prisma.listingMedia.findUniqueOrThrow({ where: { id: other } })).isPrimary,
        ).toBe(false);

        const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
        expect(row.status).toBe(status);
        expect(row.contentUpdatedAt.getTime()).toBe(listing.contentUpdatedAt.getTime());
      }
    });

    it('refuses an image that belongs to another listing of the same seller', async () => {
      const listing = await createDraft(seller);
      const other = await createDraft(seller);
      const foreignMedia = await fixtures.media(other.id, { status: 'APPROVED' });

      await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/${foreignMedia}/primary`)
        .set(auth(seller.token))
        .expect(404);
    });

    it('deletes a pending, non-primary image and bumps the content version', async () => {
      const listing = await createDraft(seller);
      const mediaId = await fixtures.media(listing.id, { status: 'PENDING' });
      const before = await prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        select: { contentUpdatedAt: true },
      });

      await new Promise((resolve) => setTimeout(resolve, 10));

      await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/${mediaId}`)
        .set(auth(seller.token))
        .expect(204);

      expect(await prisma.listingMedia.findUnique({ where: { id: mediaId } })).toBeNull();

      const after = await prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        select: { contentUpdatedAt: true },
      });
      expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
    });

    it('keeps approved and primary images, and refuses foreign media', async () => {
      const listing = await createDraft(seller);
      const approved = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      const pendingPrimary = await fixtures.media(listing.id, {
        status: 'PENDING',
        isPrimary: false,
      });

      const approvedResponse = await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/${approved}`)
        .set(auth(seller.token))
        .expect(409);
      expect(approvedResponse.body.code).toBe('MEDIA_NOT_REMOVABLE');

      await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/${pendingPrimary}`)
        .set(auth(seller.token))
        .expect(204);

      const other = await registerSeller('media-other');
      const foreign = await fixtures.media(listing.id, { status: 'PENDING' });
      await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/${foreign}`)
        .set(auth(other.token))
        .expect(404);
    });

    it('rejects a non-uuid media id', async () => {
      const listing = await createDraft(seller);
      await request(app.getHttpServer())
        .put(`${base}/seller/listings/${listing.id}/media/not-a-uuid/primary`)
        .set(auth(seller.token))
        .expect(400);
      await request(app.getHttpServer())
        .delete(`${base}/seller/listings/${listing.id}/media/not-a-uuid`)
        .set(auth(seller.token))
        .expect(400);
    });
  });

  // -------------------------------------------------------------------------
  // Submission and archive
  // -------------------------------------------------------------------------

  describe('POST /seller/listings/:id/submit', () => {
    it('refuses submission without any image', async () => {
      const listing = await createDraft(seller);

      const response = await sellerPost(seller.token, `/${listing.id}/submit`).expect(409);
      expect(response.body.code).toBe('NO_MEDIA');
    });

    it('submits a draft whose photos are still pending', async () => {
      const listing = await createDraft(seller);
      await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });

      // The moderator reviews the listing and its photos together, so a pending
      // photo no longer blocks submission.
      const response = await sellerPost(seller.token, `/${listing.id}/submit`).expect(200);
      expect(response.body.status).toBe('PENDING_REVIEW');

      const stored = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(stored.status).toBe('PENDING_REVIEW');
      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('submits a draft with an approved primary image for review', async () => {
      const listing = await createDraft(seller);
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

      const response = await sellerPost(seller.token, `/${listing.id}/submit`).expect(200);
      expect(response.body.status).toBe('PENDING_REVIEW');

      const stored = await prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        select: { status: true, publishedAt: true },
      });
      expect(stored).toEqual({ status: 'PENDING_REVIEW', publishedAt: null });

      // Not public while awaiting review.
      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('allows resubmission after a rejection', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'REJECTED',
      });
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

      const response = await sellerPost(seller.token, `/${listing.id}/submit`).expect(200);
      expect(response.body.status).toBe('PENDING_REVIEW');
    });

    it('refuses submission from states the seller cannot resubmit', async () => {
      for (const status of ['PUBLISHED', 'SUSPENDED', 'ARCHIVED'] as const) {
        const listing = await fixtures.listing({
          sellerId: seller.id,
          taxonomy,
          status,
          archiveReason: status === 'ARCHIVED' ? 'ADMIN' : undefined,
          archivedAt: status === 'ARCHIVED' ? new Date() : undefined,
          publishedAt: status === 'PUBLISHED' ? daysFromNow(-1) : undefined,
          expiresAt: status === 'PUBLISHED' ? daysFromNow(10) : undefined,
        });
        await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

        const response = await sellerPost(seller.token, `/${listing.id}/submit`).expect(409);
        expect(response.body.code).toBe('INVALID_TRANSITION');
      }
    });

    it('refuses submission of a sold listing', async () => {
      const listing = await fixtures.listing({ sellerId: seller.id, taxonomy, status: 'SOLD' });
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

      await sellerPost(seller.token, `/${listing.id}/submit`).expect(409);
    });
  });

  describe('POST /seller/listings/:id/archive', () => {
    it('archives a published listing with the seller reason and hides it publicly', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
      });

      const response = await sellerPost(seller.token, `/${listing.id}/archive`).expect(200);
      expect(response.body).toMatchObject({ status: 'ARCHIVED', archiveReason: 'SELLER' });
      expect(typeof response.body.archivedAt).toBe('string');

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('archives a draft and refuses an already archived listing', async () => {
      const listing = await createDraft(seller);
      await sellerPost(seller.token, `/${listing.id}/archive`).expect(200);

      const again = await sellerPost(seller.token, `/${listing.id}/archive`).expect(409);
      expect(again.body.code).toBe('INVALID_TRANSITION');
    });

    it('refuses archiving a suspended listing', async () => {
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'SUSPENDED',
      });
      await sellerPost(seller.token, `/${listing.id}/archive`).expect(409);
    });
  });

  // -------------------------------------------------------------------------
  // Public API regression
  // -------------------------------------------------------------------------

  describe('public API regression', () => {
    it('keeps drafts out of the public feed and detail', async () => {
      const listing = await createDraft(seller);

      const feed = await request(app.getHttpServer())
        .get(`${base}/listings`)
        .query({ makeId: taxonomy.make.id })
        .expect(200);
      expect(feed.body.items.map((item: { id: string }) => item.id)).not.toContain(listing.id);

      await request(app.getHttpServer()).get(`${base}/listings/${listing.slug}`).expect(404);
    });

    it('exposes a listing once it is published through the moderation path', async () => {
      const listing = await createDraft(seller);
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true, sortOrder: 0 });
      await prisma.listing.update({
        where: { id: listing.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: daysFromNow(-1),
          expiresAt: daysFromNow(10),
          contentApprovedAt: new Date(),
        },
      });

      const detail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(200);
      expect(detail.body).not.toHaveProperty('storageKey');
      expect(detail.body.media).toHaveLength(1);

      // The seller endpoint keeps working for the same listing.
      await sellerGet(seller.token, `/${listing.id}`).expect(200);
    });
  });
});
