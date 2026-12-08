import { Injectable } from '@nestjs/common';
import type { ListingStatus } from '@prisma/client';

import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import {
  toAdminListingDetail,
  toAdminListingSummary,
  type AdminListingDetail,
  type AdminListingSummary,
} from './listing.admin.mapper';
import { ListingCursorError } from './listing-cursor';

export const DEFAULT_ADMIN_PAGE_SIZE = 20;
export const MAX_ADMIN_PAGE_SIZE = 50;

/**
 * Statuses the moderation queue may inspect.
 *
 * `DRAFT` and `REJECTED` stay inspectable so a moderator can look at a seller's
 * photos and listing copy at any point, but decisions only ever apply to a
 * `PENDING_REVIEW` listing: that is where the single moderation decision lives.
 */
export const ADMIN_QUEUE_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'REJECTED',
  'PUBLISHED',
  'SUSPENDED',
  'ARCHIVED',
] as const satisfies readonly ListingStatus[];

export type AdminQueueStatus = (typeof ADMIN_QUEUE_STATUSES)[number];

export interface AdminListingPage {
  items: AdminListingSummary[];
  nextCursor: string | null;
}

interface AdminCursorEnvelope {
  v: 1;
  /** Status filter the page was issued for. */
  s: AdminQueueStatus;
  k: [string, string];
}

const CURSOR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SELLER_INCLUDE = {
  select: {
    id: true,
    email: true,
    sellerProfile: { select: { displayName: true } },
  },
} as const;

/**
 * Admin-side moderation reads.
 *
 * There is intentionally no seller or visibility filter: a moderator sees every
 * listing, but the projection (`listing.admin.mapper.ts`) never includes storage
 * keys, paths or identity secrets.
 */
@Injectable()
export class AdminListingQueryService {
  private readonly apiPrefix: string;

  constructor(
    private readonly prisma: PrismaService,
    config: AppConfigService,
  ) {
    this.apiPrefix = config.apiPrefix;
  }

  async list(
    options: { status?: AdminQueueStatus; cursor?: string | null; limit?: number } = {},
  ): Promise<AdminListingPage> {
    const status = options.status ?? 'PENDING_REVIEW';
    const limit = Math.min(
      Math.max(options.limit ?? DEFAULT_ADMIN_PAGE_SIZE, 1),
      MAX_ADMIN_PAGE_SIZE,
    );
    const keys = options.cursor ? decodeAdminCursor(options.cursor, status) : null;

    const rows = await this.prisma.listing.findMany({
      where: {
        deletedAt: null,
        status,
        ...(keys
          ? {
              OR: [
                { updatedAt: { lt: new Date(keys[0]) } },
                { updatedAt: new Date(keys[0]), id: { lt: keys[1] } },
              ],
            }
          : {}),
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { seller: SELLER_INCLUDE, media: true },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];

    return {
      items: page.map(toAdminListingSummary),
      nextCursor:
        rows.length > limit && last ? encodeAdminCursor(status, last.updatedAt, last.id) : null,
    };
  }

  async findDetail(listingId: string): Promise<AdminListingDetail | null> {
    const row = await this.prisma.listing.findFirst({
      where: { id: listingId, deletedAt: null },
      include: {
        seller: SELLER_INCLUDE,
        media: true,
        moderationActions: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });

    return row ? toAdminListingDetail(row, this.apiPrefix) : null;
  }

  mediaUrl(mediaId: string): string {
    return `/${this.apiPrefix}/admin/media/${mediaId}/file`;
  }
}

/** Opaque cursor bound to the status filter so pages cannot mix result sets. */
export function encodeAdminCursor(status: AdminQueueStatus, updatedAt: Date, id: string): string {
  const envelope: AdminCursorEnvelope = { v: 1, s: status, k: [updatedAt.toISOString(), id] };
  return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}

export function decodeAdminCursor(raw: string, status: AdminQueueStatus): [string, string] {
  let envelope: AdminCursorEnvelope;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    envelope = parsed as AdminCursorEnvelope;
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
