import { Injectable } from '@nestjs/common';
import type { ListingStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { ListingCursorError } from './listing-cursor';
import {
  toSellerListing,
  type SellerListing,
  type SellerListingPage,
} from './listing.seller.mapper';

export const DEFAULT_SELLER_PAGE_SIZE = 20;
export const MAX_SELLER_PAGE_SIZE = 50;

const STATUS_FILTERS = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'REJECTED',
  'SUSPENDED',
  'SOLD',
  'ARCHIVED',
] as const satisfies readonly ListingStatus[];

export type SellerStatusFilter = (typeof STATUS_FILTERS)[number];

interface SellerCursorEnvelope {
  v: 1;
  /** Status filter the page was issued for (`null` = every status). */
  s: SellerStatusFilter | null;
  k: [string, string];
}

const CURSOR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Seller-side reads.
 *
 * Ownership is part of every query (`sellerId` is a WHERE condition, not a
 * post-filter), so a foreign listing is simply not found: the caller cannot
 * distinguish "does not exist" from "belongs to someone else".
 */
@Injectable()
export class SellerListingQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async listOwned(
    sellerId: string,
    options: { status?: SellerStatusFilter | null; cursor?: string | null; limit?: number } = {},
  ): Promise<SellerListingPage> {
    const status = options.status ?? null;
    const limit = Math.min(
      Math.max(options.limit ?? DEFAULT_SELLER_PAGE_SIZE, 1),
      MAX_SELLER_PAGE_SIZE,
    );

    const keys = options.cursor ? decodeSellerCursor(options.cursor, status) : null;

    const where: Prisma.ListingWhereInput = {
      sellerId,
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(keys
        ? {
            OR: [
              { updatedAt: { lt: new Date(keys[0]) } },
              { updatedAt: new Date(keys[0]), id: { lt: keys[1] } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.listing.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { media: true },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];

    return {
      items: page.map(toSellerListing),
      nextCursor:
        rows.length > limit && last ? encodeSellerCursor(status, last.updatedAt, last.id) : null,
    };
  }

  /** One owned listing by id. Returns `null` for foreign or missing listings. */
  async findOwned(sellerId: string, listingId: string): Promise<SellerListing | null> {
    const row = await this.prisma.listing.findFirst({
      where: { id: listingId, sellerId, deletedAt: null },
      include: { media: true },
    });

    return row ? toSellerListing(row) : null;
  }
}

/** Opaque cursor bound to the status filter so pages cannot mix result sets. */
export function encodeSellerCursor(
  status: SellerStatusFilter | null,
  updatedAt: Date,
  id: string,
): string {
  const envelope: SellerCursorEnvelope = { v: 1, s: status, k: [updatedAt.toISOString(), id] };
  return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}

export function decodeSellerCursor(
  raw: string,
  status: SellerStatusFilter | null,
): [string, string] {
  let envelope: SellerCursorEnvelope;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    envelope = parsed as SellerCursorEnvelope;
  } catch {
    throw new ListingCursorError('INVALID', 'Cursor is not readable');
  }

  if (envelope.v !== 1 || !Array.isArray(envelope.k) || envelope.k.length !== 2) {
    throw new ListingCursorError('INVALID', 'Cursor is not supported');
  }
  if (envelope.s !== status) {
    throw new ListingCursorError('FILTER_MISMATCH', 'Cursor belongs to a different filter set');
  }

  const [updatedAt, id] = envelope.k;
  if (
    typeof updatedAt !== 'string' ||
    !CURSOR_DATE_PATTERN.test(updatedAt) ||
    Number.isNaN(Date.parse(updatedAt))
  ) {
    throw new ListingCursorError('INVALID', 'Cursor key has the wrong type');
  }
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    throw new ListingCursorError('INVALID', 'Cursor key has the wrong type');
  }

  return [updatedAt, id];
}

export { STATUS_FILTERS as SELLER_STATUS_FILTERS };
