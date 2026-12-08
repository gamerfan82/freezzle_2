import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { ListingInputError } from '../marketplace.errors';
import { normalizeSearchQuery } from '../search/persian-normalizer';
import {
  buildCursorKeys,
  buildKeysetWhere,
  buildOrderBy,
  buildSortPredicate,
  decodeListingCursor,
  emptyListingFilter,
  encodeListingCursor,
  type ListingFilter,
  type ListingSort,
} from './listing-cursor';
import {
  toPublicListing,
  toPublicListingDetail,
  type PublicListing,
  type PublicListingDetail,
} from './listing.mapper';

export interface ListingPage {
  items: PublicListing[];
  nextCursor: string | null;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/**
 * Builds the `WHERE` clause for a listing page.
 *
 * Public visibility is strict: a listing is visible only while published,
 * not deleted and not expired. There is no `expiresAt IS NULL` escape hatch,
 * which is why every publication path must stamp an expiry.
 */
export function buildListingWhere(
  filter: ListingFilter,
  sort: ListingSort,
  keys: Array<string | number> | null,
  now: Date = new Date(),
): Prisma.ListingWhereInput {
  const conditions: Prisma.ListingWhereInput[] = [];

  if (filter.visibilityScope === 'PUBLIC') {
    conditions.push({ status: 'PUBLISHED', deletedAt: null, expiresAt: { gt: now } });
  } else {
    conditions.push({
      deletedAt: null,
      ...(filter.statuses.length > 0 ? { status: { in: filter.statuses } } : {}),
    });
    if (filter.sellerId) conditions.push({ sellerId: filter.sellerId });
  }

  if (filter.q) {
    // `contains` + `mode: 'insensitive'` compiles to `ILIKE '%…%'` on the plain
    // column, exactly the shape the pg_trgm GIN index supports.
    conditions.push({ searchTitle: { contains: filter.q, mode: 'insensitive' } });
  }
  if (filter.categoryId) conditions.push({ categoryId: filter.categoryId });
  if (filter.typeId) conditions.push({ typeId: filter.typeId });
  if (filter.makeId) conditions.push({ makeId: filter.makeId });
  if (filter.modelId) conditions.push({ modelId: filter.modelId });
  if (filter.bodyTypeId) conditions.push({ bodyTypeId: filter.bodyTypeId });
  if (filter.cityId) conditions.push({ cityId: filter.cityId });
  if (filter.provinceId) conditions.push({ city: { provinceId: filter.provinceId } });
  if (filter.freeZoneId) conditions.push({ freeZoneId: filter.freeZoneId });
  if (filter.condition) conditions.push({ condition: filter.condition });
  if (filter.transmission.length > 0)
    conditions.push({ transmission: { in: filter.transmission } });
  if (filter.fuelType.length > 0) conditions.push({ fuelType: { in: filter.fuelType } });

  if (filter.yearMin !== null || filter.yearMax !== null) {
    conditions.push({
      year: {
        ...(filter.yearMin !== null ? { gte: filter.yearMin } : {}),
        ...(filter.yearMax !== null ? { lte: filter.yearMax } : {}),
      },
    });
  }

  if (filter.priceMin !== null || filter.priceMax !== null) {
    conditions.push({
      priceAtomicUnits: {
        ...(filter.priceMin !== null ? { gte: filter.priceMin } : {}),
        ...(filter.priceMax !== null ? { lte: filter.priceMax } : {}),
      },
      ...(filter.currency ? { priceCurrency: filter.currency } : {}),
    });
  } else if (filter.currency) {
    conditions.push({ priceCurrency: filter.currency });
  }

  if (filter.negotiableOnly) conditions.push({ priceNegotiable: true });
  // Must match `selectPublicMedia`: an approved image whose stored object was
  // purged is not shown publicly, so it cannot make a listing count as "has
  // photos" either — otherwise the filter and the response disagree.
  if (filter.hasPhotos) {
    conditions.push({ media: { some: { status: 'APPROVED', purgedAt: null } } });
  }
  if (filter.sellerId && filter.visibilityScope === 'PUBLIC') {
    conditions.push({ sellerId: filter.sellerId });
  }

  const sortPredicate = buildSortPredicate(sort);
  if (sortPredicate) conditions.push(sortPredicate);

  const keyset = buildKeysetWhere(sort, keys);
  if (keyset) conditions.push(keyset);

  return conditions.length === 1
    ? (conditions[0] as Prisma.ListingWhereInput)
    : { AND: conditions };
}

@Injectable()
export class ListingQueryService {
  private readonly apiPrefix: string;

  constructor(
    private readonly prisma: PrismaService,
    config: AppConfigService,
  ) {
    this.apiPrefix = config.apiPrefix;
  }

  /**
   * One page of listings for the given filter/sort.
   *
   * The cursor is rejected if it was issued for a different sort or a different
   * effective filter set, so pagination can never mix result sets.
   */
  async findPage(
    filter: ListingFilter,
    sort: ListingSort,
    options: { cursor?: string | null; limit?: number } = {},
  ): Promise<ListingPage> {
    const normalizedQ = filter.q === null ? null : normalizeSearchQuery(filter.q);
    const effectiveFilter: ListingFilter = { ...filter, q: normalizedQ };

    const keys = options.cursor
      ? decodeListingCursor(options.cursor, { sort, filter: effectiveFilter })
      : null;

    if (
      effectiveFilter.currency === null &&
      (effectiveFilter.priceMin !== null || effectiveFilter.priceMax !== null)
    ) {
      throw new ListingInputError(
        'PRICE_CURRENCY_REQUIRED',
        'Price filters require an explicit currency',
      );
    }

    const limit = Math.min(Math.max(options.limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);

    const rows = await this.prisma.listing.findMany({
      where: buildListingWhere(effectiveFilter, sort, keys),
      orderBy: buildOrderBy(sort),
      take: limit + 1,
      include: { media: true },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const nextCursor =
      rows.length > limit && last
        ? encodeListingCursor(sort, effectiveFilter, buildCursorKeys(sort, last))
        : null;

    return { items: page.map((item) => toPublicListing(item, this.apiPrefix)), nextCursor };
  }

  /**
   * The public detail view of one listing, addressed by its unique slug.
   *
   * It reuses the same visibility predicate as the feed (published, not
   * deleted, not expired), so a listing can never be reachable by URL while it
   * is absent from search. `null` means "not public", and the controller turns
   * every such case into the same 404 — drafts, archived, sold, expired and
   * unknown slugs are indistinguishable to a client.
   */
  async findPublicDetail(slug: string): Promise<PublicListingDetail | null> {
    const filter = emptyListingFilter('PUBLIC');

    const row = await this.prisma.listing.findFirst({
      where: { AND: [buildListingWhere(filter, 'newest', null), { slug }] },
      include: {
        media: true,
        // Only the public seller field is read. `User.name` is deliberately
        // not selected: it is the account name, not a published display name.
        seller: {
          select: { sellerProfile: { select: { displayName: true } } },
        },
      },
    });

    return row ? toPublicListingDetail(row, this.apiPrefix) : null;
  }
}
