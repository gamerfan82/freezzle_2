import {
  buildCursorKeys,
  buildKeysetWhere,
  buildOrderBy,
  buildSortPredicate,
  decodeListingCursor,
  encodeListingCursor,
  fingerprintFilter,
  ListingCursorError,
  type ListingFilter,
} from './listing-cursor';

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

describe('cursor fingerprint — canonical serialization', () => {
  it('is stable for equivalent filter sets regardless of set ordering', () => {
    const a = makeFilter({ transmission: ['AUTOMATIC', 'MANUAL'], fuelType: ['PETROL', 'HYBRID'] });
    const b = makeFilter({ transmission: ['MANUAL', 'AUTOMATIC'], fuelType: ['HYBRID', 'PETROL'] });

    expect(fingerprintFilter(a)).toBe(fingerprintFilter(b));
  });

  it('is stable across repeated calls', () => {
    const filter = makeFilter({ q: 'پژو 206', priceMin: 1_000_000n });

    expect(fingerprintFilter(filter)).toBe(fingerprintFilter(filter));
    expect(fingerprintFilter(filter)).toHaveLength(22);
  });

  it.each<[string, Partial<ListingFilter>]>([
    ['visibilityScope', { visibilityScope: 'OWNER' }],
    ['q', { q: 'پژو' }],
    ['categoryId', { categoryId: '11111111-1111-4111-8111-111111111111' }],
    ['typeId', { typeId: '11111111-1111-4111-8111-111111111111' }],
    ['makeId', { makeId: '11111111-1111-4111-8111-111111111111' }],
    ['modelId', { modelId: '11111111-1111-4111-8111-111111111111' }],
    ['bodyTypeId', { bodyTypeId: '11111111-1111-4111-8111-111111111111' }],
    ['cityId', { cityId: '11111111-1111-4111-8111-111111111111' }],
    ['provinceId', { provinceId: '11111111-1111-4111-8111-111111111111' }],
    ['freeZoneId', { freeZoneId: '11111111-1111-4111-8111-111111111111' }],
    ['condition', { condition: 'USED' }],
    ['transmission', { transmission: ['AUTOMATIC'] }],
    ['fuelType', { fuelType: ['PETROL'] }],
    ['yearMin', { yearMin: 1395 }],
    ['yearMax', { yearMax: 1403 }],
    ['priceMin', { priceMin: 1n }],
    ['priceMax', { priceMax: 2n }],
    ['currency', { currency: 'USD' }],
    ['negotiableOnly', { negotiableOnly: true }],
    ['hasPhotos', { hasPhotos: true }],
    ['sellerId', { sellerId: '11111111-1111-4111-8111-111111111111' }],
    ['statuses', { statuses: ['PUBLISHED'] }],
  ])('changes when %s changes', (_label, overrides) => {
    const base = fingerprintFilter(makeFilter());
    const changed = fingerprintFilter(makeFilter(overrides));

    expect(changed).not.toBe(base);
  });

  it('distinguishes price bounds that differ only in value', () => {
    expect(fingerprintFilter(makeFilter({ priceMin: 1n, currency: 'USD' }))).not.toBe(
      fingerprintFilter(makeFilter({ priceMin: 2n, currency: 'USD' })),
    );
  });
});

describe('cursor encoding', () => {
  const filter = makeFilter({ makeId: '11111111-1111-4111-8111-111111111111' });
  const keys = ['2026-01-01T00:00:00.000Z', '22222222-2222-4222-8222-222222222222'] as const;

  it('round-trips a cursor for the same sort and filter', () => {
    const cursor = encodeListingCursor('newest', filter, [...keys]);

    expect(decodeListingCursor(cursor, { sort: 'newest', filter })).toEqual([...keys]);
  });

  it('rejects a cursor from another sort', () => {
    const cursor = encodeListingCursor('newest', filter, [...keys]);

    expect(() => decodeListingCursor(cursor, { sort: 'price_asc', filter })).toThrow(
      ListingCursorError,
    );
    try {
      decodeListingCursor(cursor, { sort: 'price_asc', filter });
    } catch (error) {
      expect((error as ListingCursorError).code).toBe('SORT_MISMATCH');
    }
  });

  it('rejects a cursor when any effective filter differs', () => {
    const cursor = encodeListingCursor('newest', filter, [...keys]);
    const changed = makeFilter({
      makeId: '11111111-1111-4111-8111-111111111111',
      yearMin: 1400,
    });

    try {
      decodeListingCursor(cursor, { sort: 'newest', filter: changed });
      throw new Error('expected a cursor rejection');
    } catch (error) {
      expect((error as ListingCursorError).code).toBe('FILTER_MISMATCH');
    }
  });

  it.each([
    ['garbage', 'not-a-cursor'],
    [
      'wrong version',
      Buffer.from(JSON.stringify({ v: 2, s: 'newest', f: 'x', k: keys })).toString('base64url'),
    ],
    [
      'missing keys',
      Buffer.from(JSON.stringify({ v: 1, s: 'newest', f: 'x' })).toString('base64url'),
    ],
  ])('rejects an invalid cursor: %s', (_label, raw) => {
    expect(() => decodeListingCursor(raw, { sort: 'newest', filter })).toThrow(ListingCursorError);
  });

  it('rejects a cursor whose keys are the wrong type', () => {
    const cursor = encodeListingCursor('price_asc', filter, ['not-a-number', keys[1]]);

    expect(() => decodeListingCursor(cursor, { sort: 'price_asc', filter })).toThrow(
      ListingCursorError,
    );
  });
});

describe('cursor keys and keyset predicates', () => {
  const listing = {
    id: '22222222-2222-4222-8222-222222222222',
    publishedAt: new Date('2026-02-03T04:05:06.789Z'),
    year: 1402,
    priceAtomicUnits: 125_000n,
    mileageKm: 40_000,
    viewsCount: 17,
  };

  it('builds the documented tuple per sort', () => {
    expect(buildCursorKeys('newest', listing)).toEqual(['2026-02-03T04:05:06.789Z', listing.id]);
    expect(buildCursorKeys('price_asc', listing)).toEqual(['125000', listing.id]);
    expect(buildCursorKeys('year_desc', listing)).toEqual([1402, listing.id]);
    expect(buildCursorKeys('km_asc', listing)).toEqual([40_000, listing.id]);
    expect(buildCursorKeys('popular', listing)).toEqual([
      17,
      '2026-02-03T04:05:06.789Z',
      listing.id,
    ]);
  });

  it('refuses to build a priced cursor for a listing without a price', () => {
    expect(() => buildCursorKeys('price_asc', { ...listing, priceAtomicUnits: null })).toThrow(
      ListingCursorError,
    );
    expect(() => buildCursorKeys('km_asc', { ...listing, mileageKm: null })).toThrow(
      ListingCursorError,
    );
  });

  it('emits ascending keyset predicates for ascending sorts', () => {
    expect(buildKeysetWhere('price_asc', ['125000', listing.id])).toEqual({
      OR: [
        { priceAtomicUnits: { gt: 125_000n } },
        { priceAtomicUnits: 125_000n, id: { gt: listing.id } },
      ],
    });
    expect(buildKeysetWhere('km_asc', [40_000, listing.id])).toEqual({
      OR: [{ mileageKm: { gt: 40_000 } }, { mileageKm: 40_000, id: { gt: listing.id } }],
    });
  });

  it('emits descending keyset predicates for descending sorts', () => {
    expect(buildKeysetWhere('price_desc', ['125000', listing.id])).toEqual({
      OR: [
        { priceAtomicUnits: { lt: 125_000n } },
        { priceAtomicUnits: 125_000n, id: { lt: listing.id } },
      ],
    });
    expect(buildKeysetWhere('year_desc', [1402, listing.id])).toEqual({
      OR: [{ year: { lt: 1402 } }, { year: 1402, id: { lt: listing.id } }],
    });
    expect(buildKeysetWhere('newest', ['2026-02-03T04:05:06.789Z', listing.id])).toEqual({
      OR: [
        { publishedAt: { lt: new Date('2026-02-03T04:05:06.789Z') } },
        { publishedAt: new Date('2026-02-03T04:05:06.789Z'), id: { lt: listing.id } },
      ],
    });
  });

  it('uses all three popular sort keys in the predicate', () => {
    const where = buildKeysetWhere('popular', [17, '2026-02-03T04:05:06.789Z', listing.id]);

    expect(where).toEqual({
      OR: [
        { viewsCount: { lt: 17 } },
        {
          viewsCount: 17,
          OR: [
            { publishedAt: { lt: new Date('2026-02-03T04:05:06.789Z') } },
            { publishedAt: new Date('2026-02-03T04:05:06.789Z'), id: { lt: listing.id } },
          ],
        },
      ],
    });
  });

  it('returns no predicate for the first page', () => {
    expect(buildKeysetWhere('newest', null)).toBeNull();
  });

  it('documents ordering for every sort', () => {
    expect(buildOrderBy('newest')).toEqual([{ publishedAt: 'desc' }, { id: 'desc' }]);
    expect(buildOrderBy('price_asc')).toEqual([{ priceAtomicUnits: 'asc' }, { id: 'asc' }]);
    expect(buildOrderBy('price_desc')).toEqual([{ priceAtomicUnits: 'desc' }, { id: 'desc' }]);
    expect(buildOrderBy('year_desc')).toEqual([{ year: 'desc' }, { id: 'desc' }]);
    expect(buildOrderBy('km_asc')).toEqual([{ mileageKm: 'asc' }, { id: 'asc' }]);
    expect(buildOrderBy('popular')).toEqual([
      { viewsCount: 'desc' },
      { publishedAt: 'desc' },
      { id: 'desc' },
    ]);
  });

  it('excludes NULL values from nullable sorts instead of using NULLS LAST', () => {
    expect(buildSortPredicate('price_asc')).toEqual({ priceAtomicUnits: { not: null } });
    expect(buildSortPredicate('price_desc')).toEqual({ priceAtomicUnits: { not: null } });
    expect(buildSortPredicate('km_asc')).toEqual({ mileageKm: { not: null } });
    expect(buildSortPredicate('newest')).toBeNull();
    expect(buildSortPredicate('year_desc')).toBeNull();
    expect(buildSortPredicate('popular')).toBeNull();
  });
});
