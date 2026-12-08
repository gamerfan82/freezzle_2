import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { emptyListingFilter, fingerprintFilter } from '../src/marketplace/listings/listing-cursor';
import { MarketplaceFixtures, type ListingSeed, type TaxonomySet } from './marketplace.fixtures';

/**
 * Public marketplace read API (P3-03).
 *
 * Runs against the dedicated `*_test` database, seeds only what it needs and
 * removes it again. Every assertion is scoped to rows this run created, so the
 * suite stays valid even if other rows exist.
 */
describe('Public marketplace API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let apiPrefix: string;

  let fixtures: MarketplaceFixtures;
  let sellerId: string;
  let set: TaxonomySet;
  let base: string;

  const DAY = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);
  const unique = (): string => randomUUID().slice(0, 8);

  async function createPublished(overrides: Partial<ListingSeed> = {}) {
    return fixtures.listing({
      sellerId,
      taxonomy: set,
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-1),
      expiresAt: daysFromNow(10),
      ...overrides,
    });
  }

  const get = (path: string) => request(app.getHttpServer()).get(`${base}${path}`);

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
      throw new Error(`Marketplace e2e must run against a *_test database (got "${databaseName}")`);
    }

    apiPrefix = config.apiPrefix;
    base = `/${apiPrefix}`;

    app.setGlobalPrefix(apiPrefix, {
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
    sellerId = await fixtures.user();
    set = await fixtures.taxonomy();
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  // -------------------------------------------------------------------------
  // Taxonomy
  // -------------------------------------------------------------------------

  describe('GET /taxonomy/categories', () => {
    it('returns active categories in stable order without audit fields', async () => {
      const inactive = await prisma.vehicleCategory.create({
        data: { slug: `inactive-${unique()}`, name: `Hidden ${unique()}`, isActive: false },
        select: { id: true },
      });
      fixtures.categoryIds.push(inactive.id);

      const response = await get('/taxonomy/categories').expect(200);

      const ids = response.body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(set.category.id);
      expect(ids).toContain(set.otherCategory.id);
      expect(ids).not.toContain(inactive.id);

      for (const item of response.body.items) {
        expect(Object.keys(item).sort()).toEqual(['id', 'name', 'slug', 'sortOrder']);
      }

      const sortKeys = response.body.items.map(
        (item: { sortOrder: number; name: string }) => `${item.sortOrder}\u0000${item.name}`,
      );
      expect(sortKeys).toEqual([...sortKeys].sort());
    });
  });

  describe('GET /taxonomy/types', () => {
    it('returns active types of the requested category only', async () => {
      const inactive = await prisma.vehicleType.create({
        data: {
          categoryId: set.category.id,
          slug: `inactive-type-${unique()}`,
          name: 'Hidden type',
          isActive: false,
        },
        select: { id: true },
      });
      fixtures.typeIds.push(inactive.id);

      const response = await get('/taxonomy/types')
        .query({ categoryId: set.category.id })
        .expect(200);

      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([set.type.id]);
    });

    it('rejects a malformed parent identifier', async () => {
      const response = await get('/taxonomy/types').query({ categoryId: 'not-a-uuid' }).expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body.path.startsWith(`${base}/taxonomy/types`)).toBe(true);
    });

    it('requires the parent identifier', async () => {
      await get('/taxonomy/types').expect(400);
    });

    it('returns an empty list for an unknown category instead of disclosing existence', async () => {
      const response = await get('/taxonomy/types').query({ categoryId: randomUUID() }).expect(200);

      expect(response.body.items).toEqual([]);
    });
  });

  describe('GET /taxonomy/makes and /taxonomy/models', () => {
    it('filters models by make and hides inactive rows', async () => {
      const inactiveMake = await prisma.vehicleMake.create({
        data: { slug: `inactive-make-${unique()}`, name: 'Hidden make', isActive: false },
        select: { id: true },
      });
      fixtures.makeIds.push(inactiveMake.id);

      const inactiveModel = await prisma.vehicleModel.create({
        data: {
          makeId: set.make.id,
          categoryId: set.category.id,
          slug: `inactive-model-${unique()}`,
          name: 'Hidden model',
          isActive: false,
        },
        select: { id: true },
      });
      fixtures.modelIds.push(inactiveModel.id);

      const makes = await get('/taxonomy/makes').expect(200);
      const makeIds = makes.body.items.map((item: { id: string }) => item.id);
      expect(makeIds).toContain(set.make.id);
      expect(makeIds).not.toContain(inactiveMake.id);

      const models = await get('/taxonomy/models').query({ makeId: set.make.id }).expect(200);
      expect(models.body.items.map((item: { id: string }) => item.id)).toEqual([set.model.id]);
      expect(Object.keys(models.body.items[0]).sort()).toEqual([
        'categoryId',
        'id',
        'name',
        'slug',
      ]);
    });

    it('requires a makeId for models', async () => {
      await get('/taxonomy/models').expect(400);
    });
  });

  describe('GET /taxonomy/body-types', () => {
    it('returns category-scoped and global body types, excluding inactive ones', async () => {
      const globalBodyType = await prisma.vehicleBodyType.create({
        data: { slug: `global-body-${unique()}`, name: 'Global body', categoryId: null },
        select: { id: true },
      });
      const inactive = await prisma.vehicleBodyType.create({
        data: { slug: `inactive-body-${unique()}`, name: 'Hidden body', isActive: false },
        select: { id: true },
      });
      const foreign = await prisma.vehicleBodyType.create({
        data: {
          slug: `foreign-body-${unique()}`,
          name: 'Foreign body',
          categoryId: set.otherCategory.id,
        },
        select: { id: true },
      });
      fixtures.bodyTypeIds.push(globalBodyType.id, inactive.id, foreign.id);

      const response = await get('/taxonomy/body-types')
        .query({ categoryId: set.category.id })
        .expect(200);

      const ids = response.body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(set.bodyType.id);
      expect(ids).toContain(globalBodyType.id);
      expect(ids).not.toContain(inactive.id);
      expect(ids).not.toContain(foreign.id);
    });
  });

  describe('GET /taxonomy/attributes', () => {
    it('returns category and global attributes with ordered options and public fields only', async () => {
      const globalDefinition = await prisma.vehicleAttributeDefinition.create({
        data: {
          key: `global_${unique()}`,
          label: 'Global attribute',
          dataType: 'BOOLEAN',
        },
        select: { id: true },
      });
      const inactiveDefinition = await prisma.vehicleAttributeDefinition.create({
        data: {
          key: `inactive_${unique()}`,
          label: 'Hidden attribute',
          dataType: 'STRING',
          isActive: false,
        },
        select: { id: true },
      });
      const option = await prisma.vehicleAttributeOption.create({
        data: { attributeId: set.attributeId, value: 'maybe', label: 'Maybe', sortOrder: -1 },
        select: { id: true },
      });
      fixtures.definitionIds.push(globalDefinition.id, inactiveDefinition.id);

      const response = await get('/taxonomy/attributes')
        .query({ categoryId: set.category.id })
        .expect(200);

      const ids = response.body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(set.attributeId);
      expect(ids).toContain(globalDefinition.id);
      expect(ids).not.toContain(inactiveDefinition.id);

      const attribute = response.body.items.find(
        (item: { id: string }) => item.id === set.attributeId,
      );
      expect(Object.keys(attribute).sort()).toEqual([
        'dataType',
        'id',
        'isFilterable',
        'key',
        'label',
        'options',
        'sortOrder',
        'unit',
      ]);
      expect(attribute.options.map((item: { value: string }) => item.value)).toEqual([
        'maybe',
        'no',
        'yes',
      ]);
      expect(Object.keys(attribute.options[0]).sort()).toEqual(['label', 'sortOrder', 'value']);
      expect(attribute.options[0].value).toBe('maybe');
      expect(option.id).toBeDefined();

      const globalAttribute = response.body.items.find(
        (item: { id: string }) => item.id === globalDefinition.id,
      );
      expect(globalAttribute.options).toEqual([]);
    });

    it('rejects an unknown query parameter', async () => {
      await get('/taxonomy/attributes').query({ includeInactive: 'true' }).expect(400);
      await get('/listings').query({ includeInactive: 'true' }).expect(400);
    });
  });

  // -------------------------------------------------------------------------
  // Public visibility
  // -------------------------------------------------------------------------

  describe('taxonomy pickers with an inactive parent', () => {
    it('returns no types for an inactive category', async () => {
      await prisma.vehicleCategory.update({
        where: { id: set.category.id },
        data: { isActive: false },
      });

      const response = await get(`/taxonomy/types?categoryId=${set.category.id}`).expect(200);
      expect(response.body.items).toEqual([]);
    });

    it('returns no models for an inactive make', async () => {
      await prisma.vehicleMake.update({ where: { id: set.make.id }, data: { isActive: false } });

      const response = await get(`/taxonomy/models?makeId=${set.make.id}`).expect(200);
      expect(response.body.items).toEqual([]);
    });

    it('keeps global body types but hides category body types for an inactive category', async () => {
      const scoped = await prisma.vehicleBodyType.create({
        data: { slug: `scoped-${unique()}`, name: 'Scoped', categoryId: set.category.id },
        select: { id: true },
      });
      fixtures.bodyTypeIds.push(scoped.id);
      await prisma.vehicleCategory.update({
        where: { id: set.category.id },
        data: { isActive: false },
      });

      const response = await get(`/taxonomy/body-types?categoryId=${set.category.id}`).expect(200);
      const ids = response.body.items.map((item: { id: string }) => item.id);

      expect(ids).not.toContain(scoped.id);
      // The fixture body type has no category, so it is global, not a child.
      expect(ids).toContain(set.bodyType.id);
    });

    it('keeps global attributes but hides category attributes for an inactive category', async () => {
      const global = await prisma.vehicleAttributeDefinition.create({
        data: {
          key: `global_${unique()}`,
          label: 'Global attribute',
          dataType: 'STRING',
          categoryId: null,
        },
        select: { id: true },
      });
      fixtures.definitionIds.push(global.id);
      await prisma.vehicleCategory.update({
        where: { id: set.category.id },
        data: { isActive: false },
      });

      const response = await get(`/taxonomy/attributes?categoryId=${set.category.id}`).expect(200);
      const ids = response.body.items.map((item: { id: string }) => item.id);

      expect(ids).not.toContain(set.attributeId);
      expect(ids).toContain(global.id);
    });

    it('still returns active children while the parent is active', async () => {
      const types = await get(`/taxonomy/types?categoryId=${set.category.id}`).expect(200);
      expect(types.body.items.map((item: { id: string }) => item.id)).toContain(set.type.id);

      const models = await get(`/taxonomy/models?makeId=${set.make.id}`).expect(200);
      expect(models.body.items.map((item: { id: string }) => item.id)).toContain(set.model.id);
    });
  });

  describe('GET /listings visibility', () => {
    it('never returns a listing that is not currently published', async () => {
      const visible = await createPublished({ title: 'Visible listing' });
      const draft = await fixtures.listing({ sellerId, taxonomy: set, status: 'DRAFT' });
      const pending = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'PENDING_REVIEW',
      });
      const rejected = await fixtures.listing({ sellerId, taxonomy: set, status: 'REJECTED' });
      const suspended = await fixtures.listing({ sellerId, taxonomy: set, status: 'SUSPENDED' });
      const sold = await fixtures.listing({ sellerId, taxonomy: set, status: 'SOLD' });
      const archived = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'ARCHIVED',
        archiveReason: 'SELLER',
        archivedAt: daysFromNow(-1),
      });
      const expired = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-20),
        expiresAt: daysFromNow(-10),
      });
      // A published row can never be soft-deleted (CHECK): it must leave the
      // published state first. The `deletedAt` predicate is therefore
      // defence-in-depth, exercised here with a draft row.
      const deleted = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'DRAFT',
        deletedAt: new Date(),
      });

      const response = await get('/listings').query({ makeId: set.make.id }).expect(200);

      const ids = response.body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(visible.id);
      for (const hidden of [
        draft,
        pending,
        rejected,
        suspended,
        sold,
        archived,
        expired,
        deleted,
      ]) {
        expect(ids).not.toContain(hidden.id);
      }
      for (const item of response.body.items) {
        expect(item.status).toBe('PUBLISHED');
      }
    });

    it('rejects client-supplied visibility and status parameters', async () => {
      const byStatus = await get('/listings').query({ status: 'DRAFT' }).expect(400);
      expect(byStatus.body.statusCode).toBe(400);

      const byScope = await get('/listings').query({ visibilityScope: 'OWNER' }).expect(400);
      expect(byScope.body.statusCode).toBe(400);

      await get('/listings').query({ sellerId: randomUUID() }).expect(400);
    });
  });

  // -------------------------------------------------------------------------
  // Search filters
  // -------------------------------------------------------------------------

  describe('GET /listings search', () => {
    it('filters by normalized Persian title', async () => {
      const match = await createPublished({ title: 'پژو 206 سفید' });
      await createPublished({ title: 'سمند سورن' });

      const response = await get('/listings').query({ makeId: set.make.id, q: 'پژو' }).expect(200);

      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([match.id]);
    });

    it('rejects a query term shorter than three characters after normalization', async () => {
      const response = await get('/listings').query({ q: 'پژ' }).expect(400);
      expect(response.body.code).toBe('TOO_SHORT');
    });

    it('filters by taxonomy, condition, transmission and fuel type', async () => {
      const target = await createPublished({
        condition: 'NEW',
        title: 'target',
      });
      await prisma.listing.update({
        where: { id: target.id },
        data: { transmission: 'AUTOMATIC', fuelType: 'HYBRID' },
      });
      const other = await createPublished({ condition: 'USED', title: 'other' });
      await prisma.listing.update({
        where: { id: other.id },
        data: { transmission: 'MANUAL', fuelType: 'PETROL' },
      });

      const byCondition = await get('/listings')
        .query({ makeId: set.make.id, condition: 'NEW' })
        .expect(200);
      expect(byCondition.body.items.map((item: { id: string }) => item.id)).toEqual([target.id]);

      const byGearbox = await get('/listings')
        .query({ makeId: set.make.id, transmission: 'AUTOMATIC,MANUAL' })
        .expect(200);
      expect(byGearbox.body.items).toHaveLength(2);

      const byFuel = await get('/listings')
        .query({ makeId: set.make.id, fuelType: ['HYBRID'] })
        .expect(200);
      expect(byFuel.body.items.map((item: { id: string }) => item.id)).toEqual([target.id]);

      const byTaxonomy = await get('/listings')
        .query({
          categoryId: set.category.id,
          typeId: set.type.id,
          modelId: set.model.id,
          bodyTypeId: set.bodyType.id,
        })
        .expect(200);
      expect(byTaxonomy.body.items).toHaveLength(2);
    });

    it('rejects invalid enum values', async () => {
      await get('/listings').query({ condition: 'BROKEN' }).expect(400);
      await get('/listings').query({ transmission: 'CVT' }).expect(400);
      await get('/listings').query({ fuelType: 'PLUTONIUM' }).expect(400);
      await get('/listings').query({ sort: 'cheapest' }).expect(400);
      await get('/listings').query({ currency: 'EUR' }).expect(400);
    });

    it('filters by year range and rejects inverted or non-numeric ranges', async () => {
      const older = await createPublished({ year: 1395 });
      const newer = await createPublished({ year: 1402 });

      const ranged = await get('/listings')
        .query({ makeId: set.make.id, yearMin: 1400, yearMax: 1405 })
        .expect(200);
      expect(ranged.body.items.map((item: { id: string }) => item.id)).toEqual([newer.id]);

      const fromOnly = await get('/listings')
        .query({ makeId: set.make.id, yearMin: 1390 })
        .expect(200);
      expect(fromOnly.body.items.map((item: { id: string }) => item.id).sort()).toEqual(
        [older.id, newer.id].sort(),
      );

      await get('/listings').query({ yearMin: 1410, yearMax: 1400 }).expect(400);
      await get('/listings').query({ yearMin: '14o2' }).expect(400);
      await get('/listings').query({ yearMin: '' }).expect(400);
      await get('/listings').query({ yearMin: '1.5' }).expect(400);
    });

    it('filters by price in atomic units and requires an explicit currency', async () => {
      const cheap = await createPublished({ priceAtomicUnits: 5_000_000n, priceCurrency: 'TOMAN' });
      const dear = await createPublished({ priceAtomicUnits: 50_000_000n, priceCurrency: 'TOMAN' });
      await createPublished({ priceAtomicUnits: null });

      const ranged = await get('/listings')
        .query({
          makeId: set.make.id,
          priceMin: '1000000',
          priceMax: '10000000',
          currency: 'TOMAN',
        })
        .expect(200);
      expect(ranged.body.items.map((item: { id: string }) => item.id)).toEqual([cheap.id]);

      const above = await get('/listings')
        .query({ makeId: set.make.id, priceMin: '10000000', currency: 'TOMAN' })
        .expect(200);
      expect(above.body.items.map((item: { id: string }) => item.id)).toEqual([dear.id]);

      const missingCurrency = await get('/listings').query({ priceMin: '1000000' }).expect(400);
      expect(missingCurrency.body.code).toBe('PRICE_CURRENCY_REQUIRED');

      await get('/listings').query({ priceMin: '5000', priceMax: '1000' }).expect(400);
      await get('/listings').query({ priceMin: '1.5', currency: 'TOMAN' }).expect(400);
      await get('/listings').query({ priceMin: '-1', currency: 'TOMAN' }).expect(400);
      await get('/listings').query({ priceMin: 'abc', currency: 'TOMAN' }).expect(400);
      await get('/listings').query({ priceMin: '9999999999999999', currency: 'TOMAN' }).expect(400);
    });

    it('filters negotiable-only listings', async () => {
      const negotiable = await createPublished({ priceAtomicUnits: null });
      await prisma.listing.update({
        where: { id: negotiable.id },
        data: { priceNegotiable: true },
      });
      await createPublished({});

      const response = await get('/listings')
        .query({ makeId: set.make.id, negotiable: 'true' })
        .expect(200);
      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([negotiable.id]);
    });

    it('counts only approved, non-purged media for hasPhotos', async () => {
      const withPhoto = await createPublished({});
      await fixtures.media(withPhoto.id, { status: 'APPROVED', isPrimary: true });

      const purgedOnly = await createPublished({});
      await fixtures.media(purgedOnly.id, {
        status: 'APPROVED',
        isPrimary: true,
        purgedAt: new Date(),
      });

      const pendingOnly = await createPublished({});
      await fixtures.media(pendingOnly.id, { status: 'PENDING', isPrimary: true });

      const response = await get('/listings')
        .query({ makeId: set.make.id, hasPhotos: 'true' })
        .expect(200);

      const ids = response.body.items.map((item: { id: string }) => item.id);
      expect(ids).toEqual([withPhoto.id]);
      expect(ids).not.toContain(purgedOnly.id);
      expect(ids).not.toContain(pendingOnly.id);
    });

    it('rejects ambiguous boolean and pagination values', async () => {
      await get('/listings').query({ hasPhotos: '1' }).expect(400);
      await get('/listings').query({ negotiable: 'yes' }).expect(400);
      await get('/listings').query({ limit: '' }).expect(400);
      await get('/listings').query({ limit: '1.5' }).expect(400);
      await get('/listings').query({ limit: 0 }).expect(400);
      await get('/listings').query({ limit: 51 }).expect(400);
    });

    it('orders results deterministically for the requested sort', async () => {
      const first = await createPublished({ priceAtomicUnits: 1_000_000n });
      const second = await createPublished({ priceAtomicUnits: 3_000_000n });
      const third = await createPublished({ priceAtomicUnits: 2_000_000n });

      const ascending = await get('/listings')
        .query({ makeId: set.make.id, sort: 'price_asc' })
        .expect(200);
      expect(ascending.body.items.map((item: { id: string }) => item.id)).toEqual([
        first.id,
        third.id,
        second.id,
      ]);

      const descending = await get('/listings')
        .query({ makeId: set.make.id, sort: 'price_desc' })
        .expect(200);
      expect(descending.body.items.map((item: { id: string }) => item.id)).toEqual([
        second.id,
        third.id,
        first.id,
      ]);
    });

    it('serializes money as a decimal string, including beyond 2^53', async () => {
      const huge = 9_007_199_254_740_993n; // 2^53 + 1
      await createPublished({ priceAtomicUnits: huge, priceCurrency: 'TOMAN' });

      const response = await get('/listings').query({ makeId: set.make.id }).expect(200);
      const item = response.body.items[0];

      expect(item.price.amount).toBe('9007199254740993');
      expect(typeof item.price.amount).toBe('string');
      expect(item.price.currency).toBe('TOMAN');
      expect(typeof item.price.negotiable).toBe('boolean');
      expect(response.text).not.toContain('"amount":9007199254740993');

      const unpriced = await createPublished({ priceAtomicUnits: null });
      const unpricedResponse = await get('/listings')
        .query({ makeId: set.make.id, sort: 'newest' })
        .expect(200);
      const unpricedItem = unpricedResponse.body.items.find(
        (row: { id: string }) => row.id === unpriced.id,
      );
      expect(unpricedItem.price).toEqual({ amount: null, currency: null, negotiable: false });
    });

    it('never exposes internal, moderation or storage fields', async () => {
      const listing = await createPublished({});
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      await fixtures.media(listing.id, { status: 'PENDING' });

      const response = await get('/listings').query({ makeId: set.make.id }).expect(200);
      const payload = response.text;

      for (const forbidden of [
        'storageKey',
        'purgedAt',
        'archiveReason',
        'contentApprovedAt',
        'contentUpdatedAt',
        'deletedAt',
        'searchTitle',
        'passwordHash',
        'sellerId',
        'moderationActions',
        'tokenHash',
      ]) {
        expect(payload).not.toContain(forbidden);
      }

      expect(Object.keys(response.body.items[0]).sort()).toEqual([
        'attributes',
        'bodyTypeId',
        'categoryId',
        'cityId',
        'color',
        'condition',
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
        'slug',
        'status',
        'title',
        'transmission',
        'typeId',
        'viewsCount',
        'year',
      ]);
    });

    it('serializes only approved and non-purged media', async () => {
      const listing = await createPublished({});
      const approved = await fixtures.media(listing.id, {
        status: 'APPROVED',
        isPrimary: true,
        sortOrder: 1,
      });
      const approvedSecondary = await fixtures.media(listing.id, {
        status: 'APPROVED',
        sortOrder: 2,
      });
      await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 0 });
      await fixtures.media(listing.id, { status: 'REJECTED', sortOrder: 0 });
      await fixtures.media(listing.id, {
        status: 'APPROVED',
        sortOrder: 0,
        purgedAt: new Date(),
      });

      const response = await get('/listings').query({ makeId: set.make.id }).expect(200);
      const media = response.body.items[0].media;

      expect(media.map((item: { id: string }) => item.id)).toEqual([approved, approvedSecondary]);
      expect(Object.keys(media[0]).sort()).toEqual(['id', 'isPrimary', 'sortOrder', 'url']);
      expect(media[0].url).toBe(`/${apiPrefix}/listings/${listing.slug}/media/${media[0].id}`);
    });
  });

  // -------------------------------------------------------------------------
  // Cursor pagination
  // -------------------------------------------------------------------------

  describe('GET /listings pagination', () => {
    it('paginates with a stable cursor and terminates', async () => {
      const oldest = await createPublished({ publishedAt: daysFromNow(-3) });
      const middle = await createPublished({ publishedAt: daysFromNow(-2) });
      const newest = await createPublished({ publishedAt: daysFromNow(-1) });

      const first = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'newest' })
        .expect(200);
      expect(first.body.items.map((item: { id: string }) => item.id)).toEqual([newest.id]);
      expect(typeof first.body.nextCursor).toBe('string');

      const second = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'newest', cursor: first.body.nextCursor })
        .expect(200);
      expect(second.body.items.map((item: { id: string }) => item.id)).toEqual([middle.id]);

      const third = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'newest', cursor: second.body.nextCursor })
        .expect(200);
      expect(third.body.items.map((item: { id: string }) => item.id)).toEqual([oldest.id]);
      expect(third.body.nextCursor).toBeNull();

      const full = await get('/listings')
        .query({ makeId: set.make.id, limit: 50, sort: 'newest' })
        .expect(200);
      expect(full.body.items.map((item: { id: string }) => item.id)).toEqual([
        newest.id,
        middle.id,
        oldest.id,
      ]);
    });

    it('rejects a cursor issued for a different filter set', async () => {
      await createPublished({});
      await createPublished({});

      const first = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'newest' })
        .expect(200);

      const mismatch = await get('/listings')
        .query({
          makeId: set.otherCategory.id,
          limit: 1,
          sort: 'newest',
          cursor: first.body.nextCursor,
        })
        .expect(400);
      expect(mismatch.body.code).toBe('FILTER_MISMATCH');
    });

    it('rejects a cursor issued for a different sort', async () => {
      await createPublished({});
      await createPublished({});

      const first = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'newest' })
        .expect(200);

      const mismatch = await get('/listings')
        .query({ makeId: set.make.id, limit: 1, sort: 'year_desc', cursor: first.body.nextCursor })
        .expect(400);
      expect(mismatch.body.code).toBe('SORT_MISMATCH');
    });

    it('rejects a malformed cursor', async () => {
      const garbage = await get('/listings').query({ cursor: '!!!not-a-cursor!!!' }).expect(400);
      expect(garbage.body.code).toBe('INVALID');

      // Correct version, sort and fingerprint, but an empty key tuple: only the
      // structural check can reject this cursor.
      const wrongShape = await get('/listings')
        .query({
          cursor: Buffer.from(
            JSON.stringify({
              v: 1,
              s: 'newest',
              f: fingerprintFilter(emptyListingFilter()),
              k: [],
            }),
          ).toString('base64url'),
        })
        .expect(400);
      expect(wrongShape.body.code).toBe('INVALID');

      const unsupportedVersion = await get('/listings')
        .query({
          cursor: Buffer.from(JSON.stringify({ v: 9, s: 'newest', f: 'x', k: [] })).toString(
            'base64url',
          ),
        })
        .expect(400);
      expect(unsupportedVersion.body.code).toBe('INVALID');
    });
  });

  // -------------------------------------------------------------------------
  // Detail
  // -------------------------------------------------------------------------

  describe('GET /listings/:slug', () => {
    it('returns a public listing with the public seller name only', async () => {
      const sellerWithProfile = await fixtures.user({ name: 'Account name' });
      await prisma.sellerProfile.create({
        data: { userId: sellerWithProfile, displayName: 'نمایشگاه آزادی' },
      });
      const listing = await createPublished({ sellerId: sellerWithProfile });

      const response = await get(`/listings/${listing.slug}`).expect(200);

      expect(response.body).toMatchObject({
        id: listing.id,
        slug: listing.slug,
        status: 'PUBLISHED',
        seller: { displayName: 'نمایشگاه آزادی' },
        price: { amount: '12500000', currency: 'TOMAN', negotiable: false },
      });
      expect(Object.keys(response.body.seller)).toEqual(['displayName']);
      expect(response.text).not.toContain('@example.test');
      expect(response.text).not.toContain(sellerWithProfile);
    });

    it('does not expose the private account name when no seller profile exists', async () => {
      const sellerIdWithName = await fixtures.user({ name: 'علی رضایی' });
      const listing = await createPublished({ sellerId: sellerIdWithName });

      const response = await get(`/listings/${listing.slug}`).expect(200);

      // `User.name` is the account name, not published seller data.
      expect(response.body.seller).toEqual({ displayName: null });
      expect(response.text).not.toContain('علی رضایی');
      expect(response.text).not.toContain(sellerIdWithName);
    });

    it('returns null seller display name when the account has no name', async () => {
      const listing = await createPublished({});

      const response = await get(`/listings/${listing.slug}`).expect(200);
      expect(response.body.seller).toEqual({ displayName: null });
    });

    it('exposes only approved, non-purged media', async () => {
      const listing = await createPublished({});
      const approved = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      await fixtures.media(listing.id, { status: 'REJECTED' });
      await fixtures.media(listing.id, { status: 'PENDING' });
      await fixtures.media(listing.id, { status: 'APPROVED', purgedAt: new Date() });

      const response = await get(`/listings/${listing.slug}`).expect(200);

      expect(response.body.media).toEqual([
        {
          id: approved,
          sortOrder: 0,
          isPrimary: true,
          url: `/${apiPrefix}/listings/${listing.slug}/media/${approved}`,
        },
      ]);
    });

    it('returns the same 404 for every non-public listing', async () => {
      const draft = await fixtures.listing({ sellerId, taxonomy: set, status: 'DRAFT' });
      const expired = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-20),
        expiresAt: daysFromNow(-10),
      });
      const archived = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'ARCHIVED',
        archiveReason: 'ADMIN',
        archivedAt: daysFromNow(-1),
      });
      const sold = await fixtures.listing({ sellerId, taxonomy: set, status: 'SOLD' });
      const deleted = await fixtures.listing({
        sellerId,
        taxonomy: set,
        status: 'DRAFT',
        deletedAt: new Date(),
      });

      const responses = await Promise.all(
        [draft, expired, archived, sold, deleted].map((listing) =>
          get(`/listings/${listing.slug}`).expect(404),
        ),
      );
      const missingSlug = `does-not-exist-${unique()}`;
      const missing = await get(`/listings/${missingSlug}`).expect(404);

      for (const response of [...responses, missing]) {
        expect(response.body).toMatchObject({
          statusCode: 404,
          error: 'Not Found',
          message: 'Listing not found',
        });
        expect(typeof response.body.path).toBe('string');
        expect(response.body.path.startsWith(`${base}/listings/`)).toBe(true);
      }
      expect(missing.body.path).toBe(`${base}/listings/${missingSlug}`);
    });

    it('rejects an over-long slug with 400', async () => {
      const response = await get(`/listings/${'a'.repeat(181)}`).expect(400);
      expect(response.body.statusCode).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // Authentication regression
  // -------------------------------------------------------------------------

  describe('route protection', () => {
    it('serves public marketplace and health routes without a token', async () => {
      await get('/taxonomy/categories').expect(200);
      await get('/listings').expect(200);
      await request(app.getHttpServer()).get('/health').expect(200);
    });

    it('keeps authenticated routes protected', async () => {
      const me = await get('/auth/me').expect(401);
      expect(me.body).toMatchObject({ statusCode: 401, path: `${base}/auth/me` });

      await get('/auth/sessions').expect(401);
    });
  });
});
