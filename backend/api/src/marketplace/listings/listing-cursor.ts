import { createHash } from 'node:crypto';

import type {
  Currency,
  FuelType,
  ListingCondition,
  ListingStatus,
  Transmission,
} from '@prisma/client';
import type { Prisma } from '@prisma/client';

/**
 * Filter set that participates in the cursor fingerprint.
 *
 * Every field that can change the result set must be present here. The
 * fingerprint is computed from the canonical serialization below, so two
 * requests that produce the same rows always produce the same hash.
 */
export interface ListingFilter {
  /** `PUBLIC` for the public feed, `OWNER` for a seller's own listings. */
  visibilityScope: 'PUBLIC' | 'OWNER';
  q: string | null;
  categoryId: string | null;
  typeId: string | null;
  makeId: string | null;
  modelId: string | null;
  bodyTypeId: string | null;
  cityId: string | null;
  provinceId: string | null;
  freeZoneId: string | null;
  condition: ListingCondition | null;
  transmission: Transmission[];
  fuelType: FuelType[];
  yearMin: number | null;
  yearMax: number | null;
  priceMin: bigint | null;
  priceMax: bigint | null;
  currency: Currency | null;
  negotiableOnly: boolean;
  hasPhotos: boolean;
  sellerId: string | null;
  statuses: ListingStatus[];
}

/**
 * A filter with no constraints beyond its visibility scope.
 *
 * Every caller starts from this and overrides what it accepts, so a new filter
 * field can never be silently forgotten (it defaults to "no constraint") and
 * the cursor fingerprint stays in sync with the query that produced it.
 */
export function emptyListingFilter(
  visibilityScope: ListingFilter['visibilityScope'] = 'PUBLIC',
): ListingFilter {
  return {
    visibilityScope,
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
  };
}

export const LISTING_SORTS = [
  'newest',
  'price_asc',
  'price_desc',
  'year_desc',
  'km_asc',
  'popular',
] as const;

export type ListingSort = (typeof LISTING_SORTS)[number];

export type ListingCursorErrorCode = 'INVALID' | 'SORT_MISMATCH' | 'FILTER_MISMATCH';

export class ListingCursorError extends Error {
  constructor(
    readonly code: ListingCursorErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ListingCursorError';
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_VERSION = 1;

/** Canonical, order-independent serialization of a filter set. */
export function canonicalFilterInput(filter: ListingFilter): string {
  return JSON.stringify([
    filter.visibilityScope,
    filter.q,
    filter.categoryId,
    filter.typeId,
    filter.makeId,
    filter.modelId,
    filter.bodyTypeId,
    filter.cityId,
    filter.provinceId,
    filter.freeZoneId,
    filter.condition,
    [...filter.transmission].sort(),
    [...filter.fuelType].sort(),
    filter.yearMin,
    filter.yearMax,
    filter.priceMin === null ? null : filter.priceMin.toString(),
    filter.priceMax === null ? null : filter.priceMax.toString(),
    filter.currency,
    filter.negotiableOnly ? 1 : 0,
    filter.hasPhotos ? 1 : 0,
    filter.sellerId,
    [...filter.statuses].sort(),
  ]);
}

/** Stable 22-character hash of the canonical filter set. */
export function fingerprintFilter(filter: ListingFilter): string {
  return createHash('sha256').update(canonicalFilterInput(filter)).digest('base64url').slice(0, 22);
}

type CursorKey = string | number;

interface CursorEnvelope {
  v: number;
  s: ListingSort;
  f: string;
  k: CursorKey[];
}

const CURSOR_KEY_TYPES: Readonly<
  Record<ListingSort, readonly ('int' | 'bigint' | 'date' | 'uuid')[]>
> = Object.freeze({
  newest: ['date', 'uuid'],
  price_asc: ['bigint', 'uuid'],
  price_desc: ['bigint', 'uuid'],
  year_desc: ['int', 'uuid'],
  km_asc: ['int', 'uuid'],
  popular: ['int', 'date', 'uuid'],
});

/** Values that make up a cursor key for one listing row. */
export interface ListingCursorSource {
  id: string;
  publishedAt: Date | null;
  year: number;
  priceAtomicUnits: bigint | null;
  mileageKm: number | null;
  viewsCount: number;
}

export function buildCursorKeys(sort: ListingSort, listing: ListingCursorSource): CursorKey[] {
  switch (sort) {
    case 'newest':
      return [publishedAtOrThrow(listing.publishedAt).toISOString(), listing.id];
    case 'year_desc':
      return [listing.year, listing.id];
    case 'price_asc':
    case 'price_desc':
      if (listing.priceAtomicUnits === null) {
        throw new ListingCursorError('INVALID', 'Priced sorts require a price');
      }
      return [listing.priceAtomicUnits.toString(), listing.id];
    case 'km_asc':
      if (listing.mileageKm === null) {
        throw new ListingCursorError('INVALID', 'Mileage sort requires a mileage');
      }
      return [listing.mileageKm, listing.id];
    case 'popular':
      return [
        listing.viewsCount,
        publishedAtOrThrow(listing.publishedAt).toISOString(),
        listing.id,
      ];
    default:
      throw new ListingCursorError('INVALID', 'Unsupported sort');
  }
}

export function encodeListingCursor(
  sort: ListingSort,
  filter: ListingFilter,
  keys: CursorKey[],
): string {
  const envelope: CursorEnvelope = {
    v: CURSOR_VERSION,
    s: sort,
    f: fingerprintFilter(filter),
    k: keys,
  };
  return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}

/**
 * Decodes and validates a cursor against the current request.
 *
 * A cursor is rejected when the sort or any effective filter differs, so a
 * client can never reuse a page position from a different result set.
 */
export function decodeListingCursor(
  raw: string,
  expected: { sort: ListingSort; filter: ListingFilter },
): CursorKey[] {
  let envelope: CursorEnvelope;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    envelope = parsed as CursorEnvelope;
  } catch {
    throw new ListingCursorError('INVALID', 'Cursor is not readable');
  }

  if (envelope.v !== CURSOR_VERSION || !Array.isArray(envelope.k)) {
    throw new ListingCursorError('INVALID', 'Cursor version is not supported');
  }
  if (!LISTING_SORTS.includes(envelope.s)) {
    throw new ListingCursorError('INVALID', 'Cursor sort is not supported');
  }
  if (envelope.s !== expected.sort) {
    throw new ListingCursorError('SORT_MISMATCH', 'Cursor belongs to a different sort');
  }
  if (envelope.f !== fingerprintFilter(expected.filter)) {
    throw new ListingCursorError('FILTER_MISMATCH', 'Cursor belongs to a different filter set');
  }

  assertKeyShape(expected.sort, envelope.k);
  return envelope.k;
}

/**
 * Keyset predicate for one page: strictly after the cursor in the sort's total
 * ordering. `null` means "first page" (no predicate).
 */
export function buildKeysetWhere(
  sort: ListingSort,
  keys: CursorKey[] | null,
): Prisma.ListingWhereInput | null {
  if (!keys) return null;
  assertKeyShape(sort, keys);

  switch (sort) {
    case 'newest': {
      const [publishedAt, id] = [new Date(keys[0] as string), keys[1] as string];
      return {
        OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
      };
    }
    case 'year_desc': {
      const [year, id] = keys as [number, string];
      return { OR: [{ year: { lt: year } }, { year, id: { lt: id } }] };
    }
    case 'price_asc': {
      const [price, id] = [BigInt(keys[0] as string), keys[1] as string];
      return {
        OR: [{ priceAtomicUnits: { gt: price } }, { priceAtomicUnits: price, id: { gt: id } }],
      };
    }
    case 'price_desc': {
      const [price, id] = [BigInt(keys[0] as string), keys[1] as string];
      return {
        OR: [{ priceAtomicUnits: { lt: price } }, { priceAtomicUnits: price, id: { lt: id } }],
      };
    }
    case 'km_asc': {
      const [mileage, id] = keys as [number, string];
      return { OR: [{ mileageKm: { gt: mileage } }, { mileageKm: mileage, id: { gt: id } }] };
    }
    case 'popular': {
      const [views, publishedAtRaw, id] = keys as [number, string, string];
      const publishedAt = new Date(publishedAtRaw);
      return {
        OR: [
          { viewsCount: { lt: views } },
          {
            viewsCount: views,
            OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
          },
        ],
      };
    }
    default:
      throw new ListingCursorError('INVALID', 'Unsupported sort');
  }
}

/** Sort-specific `orderBy` plus the predicates that make the tuple total. */
export function buildOrderBy(sort: ListingSort): Prisma.ListingOrderByWithRelationInput[] {
  switch (sort) {
    case 'newest':
      return [{ publishedAt: 'desc' }, { id: 'desc' }];
    case 'price_asc':
      return [{ priceAtomicUnits: 'asc' }, { id: 'asc' }];
    case 'price_desc':
      return [{ priceAtomicUnits: 'desc' }, { id: 'desc' }];
    case 'year_desc':
      return [{ year: 'desc' }, { id: 'desc' }];
    case 'km_asc':
      return [{ mileageKm: 'asc' }, { id: 'asc' }];
    case 'popular':
      return [{ viewsCount: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }];
    default:
      throw new ListingCursorError('INVALID', 'Unsupported sort');
  }
}

/**
 * Predicates required by a sort on top of the visibility filter.
 * Nullable sorts exclude NULL values entirely instead of relying on NULLS LAST.
 */
export function buildSortPredicate(sort: ListingSort): Prisma.ListingWhereInput | null {
  switch (sort) {
    case 'price_asc':
    case 'price_desc':
      return { priceAtomicUnits: { not: null } };
    case 'km_asc':
      return { mileageKm: { not: null } };
    default:
      return null;
  }
}

function publishedAtOrThrow(value: Date | null): Date {
  if (!value) {
    throw new ListingCursorError('INVALID', 'Published listings always carry publishedAt');
  }
  return value;
}

function assertKeyShape(sort: ListingSort, keys: CursorKey[]): void {
  const expected = CURSOR_KEY_TYPES[sort];
  if (!Array.isArray(keys) || keys.length !== expected.length) {
    throw new ListingCursorError('INVALID', 'Cursor key has the wrong shape');
  }

  expected.forEach((type, index) => {
    const key = keys[index];
    if (!isKeyOfType(key, type)) {
      throw new ListingCursorError('INVALID', 'Cursor key has the wrong type');
    }
  });
}

function isKeyOfType(key: unknown, type: 'int' | 'bigint' | 'date' | 'uuid'): boolean {
  switch (type) {
    case 'uuid':
      return typeof key === 'string' && UUID_PATTERN.test(key);
    case 'date':
      return (
        typeof key === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(key) &&
        !Number.isNaN(Date.parse(key))
      );
    case 'int':
      return typeof key === 'number' && Number.isInteger(key) && key >= 0;
    case 'bigint':
      return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key);
    default:
      return false;
  }
}
