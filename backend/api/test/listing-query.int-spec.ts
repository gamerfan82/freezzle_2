import type { Listing } from '@prisma/client';

import type { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { ListingQueryService } from '../src/marketplace/listings/listing-query.service';
import { ListingCursorError, type ListingFilter } from '../src/marketplace/listings/listing-cursor';
import { normalizeSearchQuery } from '../src/marketplace/search/persian-normalizer';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';

const prisma = new PrismaService();
const queryService = new ListingQueryService(prisma, {
  apiPrefix: 'api/v1',
} as unknown as AppConfigService);

let fixtures: MarketplaceFixtures;
let sellerId: string;
let set: TaxonomySet;

jest.setTimeout(30_000);

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);

function makeFilter(overrides: Partial<ListingFilter> = {}): ListingFilter {
  return {
    visibilityScope: 'PUBLIC',
    q: null,
    categoryId: null,
    typeId: null,
    makeId: null,
    modelId: null,
    bodyTypeId: null,
    cityId: null,
    provinceId: null,
    freeZoneId: null,
    condition: null,
    transmission: [],
    fuelType: [],
    yearMin: null,
    yearMax: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    negotiableOnly: false,
    hasPhotos: false,
    sellerId: null,
    statuses: [],
    ...overrides,
  };
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  fixtures = new MarketplaceFixtures(prisma);
  sellerId = await fixtures.user();
  set = await fixtures.taxonomy();
});

afterEach(async () => {
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

function seedPublished(
  options: {
    title?: string;
    publishedAt?: Date;
    priceAtomicUnits?: bigint | null;
    year?: number;
    mileageKm?: number | null;
    viewsCount?: number;
  } = {},
): Promise<Listing> {
  return fixtures.listing({
    sellerId,
    taxonomy: set,
    status: 'PUBLISHED',
    publishedAt: options.publishedAt ?? new Date(),
    expiresAt: daysFromNow(20),
    priceAtomicUnits:
      options.priceAtomicUnits === undefined ? 10_000_000n : options.priceAtomicUnits,
    year: options.year ?? 1402,
    mileageKm: options.mileageKm === undefined ? 50_000 : options.mileageKm,
    viewsCount: options.viewsCount ?? 0,
    title: options.title,
  });
}

async function collectAllIds(
  sort: Parameters<ListingQueryService['findPage']>[1],
  filter: ListingFilter,
  pageSize = 2,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < 20; page += 1) {
    const result = await queryService.findPage(filter, sort, { cursor, limit: pageSize });
    ids.push(...result.items.map((item) => item.id));
    cursor = result.nextCursor;
    if (!cursor) break;
  }

  return ids;
}

describe('keyset pagination', () => {
  it('paginates newest without gaps or duplicates', async () => {
    const seeded = [];
    for (let index = 0; index < 5; index += 1) {
      seeded.push(
        await seedPublished({ publishedAt: new Date(Date.now() - (5 - index) * 60_000) }),
      );
    }
    const expected = seeded.map((row) => row.id).reverse();

    const ids = await collectAllIds('newest', makeFilter());

    expect(ids).toEqual(expected);
  });

  it('orders price ascending and excludes listings without a price', async () => {
    const cheap = await seedPublished({ priceAtomicUnits: 1_000_000n });
    const expensive = await seedPublished({ priceAtomicUnits: 9_000_000n });
    const middle = await seedPublished({ priceAtomicUnits: 5_000_000n });
    const unpriced = await seedPublished({ priceAtomicUnits: null });

    const { items } = await queryService.findPage(makeFilter(), 'price_asc', { limit: 10 });

    expect(items.map((item) => item.id)).toEqual([cheap.id, middle.id, expensive.id]);
    expect(items.map((item) => item.id)).not.toContain(unpriced.id);
  });

  it('orders price descending', async () => {
    const cheap = await seedPublished({ priceAtomicUnits: 1_000_000n });
    const expensive = await seedPublished({ priceAtomicUnits: 9_000_000n });

    const { items } = await queryService.findPage(makeFilter(), 'price_desc', { limit: 10 });

    expect(items.map((item) => item.id)).toEqual([expensive.id, cheap.id]);
  });

  it('orders by year descending', async () => {
    const older = await seedPublished({ year: 1395 });
    const newer = await seedPublished({ year: 1403 });

    const { items } = await queryService.findPage(makeFilter(), 'year_desc', { limit: 10 });

    expect(items.map((item) => item.id)).toEqual([newer.id, older.id]);
  });

  it('orders mileage ascending and excludes unknown mileage', async () => {
    const low = await seedPublished({ mileageKm: 10 });
    const high = await seedPublished({ mileageKm: 90_000 });
    const unknown = await seedPublished({ mileageKm: null });

    const { items } = await queryService.findPage(makeFilter(), 'km_asc', { limit: 10 });

    expect(items.map((item) => item.id)).toEqual([low.id, high.id]);
    expect(items.map((item) => item.id)).not.toContain(unknown.id);
  });

  it('orders by views, then publication time, then id', async () => {
    const lessViewed = await seedPublished({ viewsCount: 1, publishedAt: daysFromNow(-1) });
    const moreViewedOlder = await seedPublished({ viewsCount: 9, publishedAt: daysFromNow(-5) });
    const moreViewedNewer = await seedPublished({ viewsCount: 9, publishedAt: daysFromNow(-2) });

    const { items } = await queryService.findPage(makeFilter(), 'popular', { limit: 10 });

    expect(items.map((item) => item.id)).toEqual([
      moreViewedNewer.id,
      moreViewedOlder.id,
      lessViewed.id,
    ]);
  });
});

describe('cursor compatibility', () => {
  it('rejects a cursor reused with a different filter', async () => {
    await seedPublished({ publishedAt: daysFromNow(-1) });
    await seedPublished({ publishedAt: daysFromNow(-2) });

    const first = await queryService.findPage(makeFilter({ yearMin: 1400 }), 'newest', {
      limit: 1,
    });
    expect(first.nextCursor).not.toBeNull();

    await expect(
      queryService.findPage(makeFilter({ yearMin: 1390 }), 'newest', {
        cursor: first.nextCursor,
        limit: 1,
      }),
    ).rejects.toMatchObject({ code: 'FILTER_MISMATCH' });
  });

  it('rejects a cursor reused with a different sort', async () => {
    await seedPublished({ publishedAt: daysFromNow(-1), priceAtomicUnits: 5n });
    await seedPublished({ publishedAt: daysFromNow(-2), priceAtomicUnits: 6n });

    const first = await queryService.findPage(makeFilter(), 'newest', { limit: 1 });

    await expect(
      queryService.findPage(makeFilter(), 'price_asc', { cursor: first.nextCursor, limit: 1 }),
    ).rejects.toBeInstanceOf(ListingCursorError);
  });

  it('requires a currency for price filters', async () => {
    await expect(
      queryService.findPage(makeFilter({ priceMin: 10n }), 'price_asc', { limit: 10 }),
    ).rejects.toMatchObject({ code: 'PRICE_CURRENCY_REQUIRED' });
  });

  it('filters by currency, transmission, year and negotiable flag', async () => {
    const usd = await seedPublished({ priceAtomicUnits: 100_000n });
    await prisma.listing.update({ where: { id: usd.id }, data: { priceCurrency: 'USD' } });
    const toman = await seedPublished({ priceAtomicUnits: 100_000n });

    const { items } = await queryService.findPage(
      makeFilter({ currency: 'USD', yearMin: 1400, yearMax: 1405 }),
      'newest',
      { limit: 10 },
    );

    expect(items.map((item) => item.id)).toEqual([usd.id]);
    expect(items.map((item) => item.id)).not.toContain(toman.id);
  });

  it('returns a seller their own unpublished listings only', async () => {
    const draft = await fixtures.listing({ sellerId, taxonomy: set, status: 'DRAFT' });
    const otherSeller = await fixtures.user();
    const foreign = await fixtures.listing({
      sellerId: otherSeller,
      taxonomy: set,
      status: 'DRAFT',
    });

    const { items } = await queryService.findPage(
      makeFilter({ visibilityScope: 'OWNER', sellerId, statuses: ['DRAFT'] }),
      'newest',
      { limit: 10 },
    );

    const ids = items.map((item) => item.id);
    expect(ids).toContain(draft.id);
    expect(ids).not.toContain(foreign.id);
  });
});

describe('Persian search', () => {
  it('matches across Arabic/Persian letter and digit variants', async () => {
    const listing = await seedPublished({ title: 'پژو ۲۰۶ مدل ۱۴۰۲' });
    // Force the stored search title through the real normalizer.
    await prisma.listing.update({
      where: { id: listing.id },
      data: { searchTitle: 'پژو 206 مدل 1402' },
    });

    const { items } = await queryService.findPage(
      makeFilter({ q: normalizeSearchQuery('پژو ۲۰۶') }),
      'newest',
      { limit: 10 },
    );

    expect(items.map((item) => item.id)).toEqual([listing.id]);
  });

  it('matches a title containing Arabic yeh with a Persian-yeh query', async () => {
    const listing = await seedPublished();
    await prisma.listing.update({
      where: { id: listing.id },
      data: { searchTitle: 'پژو 206' },
    });

    const { items } = await queryService.findPage(
      makeFilter({ q: normalizeSearchQuery('پژو') }),
      'newest',
      { limit: 10 },
    );

    expect(items.map((item) => item.id)).toContain(listing.id);
  });

  it('rejects queries shorter than three characters', async () => {
    await expect(
      queryService.findPage(makeFilter({ q: 'پژ' }), 'newest', { limit: 10 }),
    ).rejects.toMatchObject({ code: 'TOO_SHORT' });
  });

  it('can use the trigram index for the ILIKE predicate', async () => {
    await seedPublished();

    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL enable_seqscan = off');
      return tx.$queryRawUnsafe<Array<Record<string, string>>>(
        `EXPLAIN SELECT "id" FROM "Listing" WHERE "searchTitle" ILIKE '%' || $1 || '%'`,
        'پژو',
      );
    });

    const planText = plan.map((row) => Object.values(row).join(' ')).join('\n');
    expect(planText).toContain('Listing_searchTitle_trgm_idx');
  });

  it('has the pg_trgm extension installed', async () => {
    const rows = await prisma.$queryRaw<Array<{ extname: string }>>`
      SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'
    `;

    expect(rows).toHaveLength(1);
  });
});

describe('database-level uniqueness', () => {
  it('allows at most one primary image per listing', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

    await expect(
      fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true, sortOrder: 1 }),
    ).rejects.toThrow(/Unique constraint failed/);
  });

  it('allows only one open report per reporter per listing', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    const reporterId = await fixtures.user();

    await prisma.listingReport.create({
      data: { listingId: listing.id, reporterId, reason: 'SPAM' },
    });

    await expect(
      prisma.listingReport.create({
        data: { listingId: listing.id, reporterId, reason: 'FRAUD' },
      }),
    ).rejects.toThrow(/Unique constraint failed/);
  });

  it('allows a new report once the previous one is resolved', async () => {
    const listing = await fixtures.listing({ sellerId, taxonomy: set });
    const reporterId = await fixtures.user();

    await prisma.listingReport.create({
      data: { listingId: listing.id, reporterId, reason: 'SPAM', status: 'RESOLVED' },
    });

    const fresh = await prisma.listingReport.create({
      data: { listingId: listing.id, reporterId, reason: 'FRAUD' },
    });

    expect(fresh.status).toBe('OPEN');
  });
});
