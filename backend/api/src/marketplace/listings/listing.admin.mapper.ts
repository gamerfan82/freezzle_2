import type {
  Listing,
  ListingMedia,
  ModerationAction,
  ModerationActionType,
  MediaStatus,
} from '@prisma/client';

import { serializeAtomicAmount } from '../money/money';

/**
 * Administrative projections for moderation.
 *
 * These are deliberately separate from the seller and public mappers: a
 * moderator needs every media status, the purge state and the audit trail, while
 * a public response must never see any of it. Neither mapper ever serializes a
 * `storageKey` or an absolute filesystem path.
 */

export interface AdminListingSeller {
  id: string;
  email: string;
  displayName: string | null;
}

export interface AdminListingMediaCounts {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  primaryApproved: boolean;
}

export interface AdminListingRejection {
  reason: string;
  rejectedAt: string;
}

export interface AdminListingSummary {
  id: string;
  slug: string;
  title: string;
  status: Listing['status'];
  seller: AdminListingSeller;
  categoryId: string;
  typeId: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId: string | null;
  year: number;
  condition: Listing['condition'];
  mileageKm: number | null;
  price: {
    amount: string | null;
    currency: Listing['priceCurrency'];
    negotiable: boolean;
  };
  /** Current rejection, only while `status = REJECTED`; never public. */
  rejection: AdminListingRejection | null;
  media: AdminListingMediaCounts;
  contentUpdatedAt: string;
  /**
   * No submission timestamp exists in the schema. The queue is ordered by
   * `updatedAt`, which is the latest persisted signal and is labelled as such.
   */
  updatedAt: string;
  createdAt: string;
}

export interface AdminMedia {
  id: string;
  status: MediaStatus;
  isPrimary: boolean;
  sortOrder: number;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  uploadedAt: string | null;
  purged: boolean;
  /** Admin-only delivery path; `null` for purged or storage-less rows. */
  url: string | null;
}

export interface AdminModerationAction {
  id: string;
  action: ModerationActionType;
  fromStatus: Listing['status'] | null;
  toStatus: Listing['status'] | null;
  reason: string | null;
  mediaId: string | null;
  administratorId: string;
  createdAt: string;
}

export interface AdminListingDetail extends AdminListingSummary {
  description: string;
  attributes: Record<string, unknown>;
  cityId: string | null;
  freeZoneId: string | null;
  transmission: Listing['transmission'];
  fuelType: Listing['fuelType'];
  color: string | null;
  viewsCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  archiveReason: Listing['archiveReason'];
  soldAt: string | null;
  mediaList: AdminMedia[];
  moderationActions: AdminModerationAction[];
}

export interface AdminListingRow extends Listing {
  seller: {
    id: string;
    email: string;
    sellerProfile: { displayName: string | null } | null;
  };
  media: ListingMedia[];
}

export type AdminListingDetailRow = AdminListingRow & {
  moderationActions: ModerationAction[];
};

/** Builds the authenticated admin image path; never a storage key. */
export function adminMediaUrl(mediaId: string, apiPrefix: string): string {
  return `/${apiPrefix}/admin/media/${mediaId}/file`;
}

function toRejection(listing: Listing): AdminListingRejection | null {
  if (listing.status !== 'REJECTED' || !listing.rejectionReason || !listing.rejectionReasonAt) {
    return null;
  }

  return {
    reason: listing.rejectionReason,
    rejectedAt: listing.rejectionReasonAt.toISOString(),
  };
}

function countMedia(media: readonly ListingMedia[]): AdminListingMediaCounts {
  // Purged rows are audit placeholders with no object behind them; they are not
  // images a moderator can act on, so they never inflate the queue counts.
  const active = media.filter((item) => item.purgedAt === null);

  return {
    total: active.length,
    approved: active.filter((item) => item.status === 'APPROVED').length,
    pending: active.filter((item) => item.status === 'PENDING').length,
    rejected: active.filter((item) => item.status === 'REJECTED').length,
    primaryApproved: active.some((item) => item.isPrimary && item.status === 'APPROVED'),
  };
}

export function toAdminMedia(media: ListingMedia, apiPrefix: string): AdminMedia {
  return {
    id: media.id,
    status: media.status,
    isPrimary: media.isPrimary,
    sortOrder: media.sortOrder,
    mimeType: media.mimeType,
    byteSize: media.byteSize,
    width: media.width,
    height: media.height,
    uploadedAt: media.uploadedAt?.toISOString() ?? null,
    purged: media.purgedAt !== null,
    url:
      media.purgedAt === null && media.storageKey !== null
        ? adminMediaUrl(media.id, apiPrefix)
        : null,
  };
}

function toAction(action: ModerationAction): AdminModerationAction {
  return {
    id: action.id,
    action: action.action,
    fromStatus: action.fromStatus,
    toStatus: action.toStatus,
    reason: action.reason,
    mediaId: action.mediaId,
    administratorId: action.adminUserId,
    createdAt: action.createdAt.toISOString(),
  };
}

export function toAdminListingSummary(row: AdminListingRow): AdminListingSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    seller: {
      id: row.seller.id,
      email: row.seller.email,
      displayName: row.seller.sellerProfile?.displayName ?? null,
    },
    categoryId: row.categoryId,
    typeId: row.typeId,
    makeId: row.makeId,
    modelId: row.modelId,
    bodyTypeId: row.bodyTypeId,
    year: row.year,
    condition: row.condition,
    mileageKm: row.mileageKm,
    price: {
      amount: serializeAtomicAmount(row.priceAtomicUnits),
      currency: row.priceCurrency,
      negotiable: row.priceNegotiable,
    },
    rejection: toRejection(row),
    media: countMedia(row.media),
    contentUpdatedAt: row.contentUpdatedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAdminListingDetail(
  row: AdminListingDetailRow,
  apiPrefix: string,
): AdminListingDetail {
  return {
    ...toAdminListingSummary(row),
    description: row.description,
    attributes: (row.attributes ?? {}) as Record<string, unknown>,
    cityId: row.cityId,
    freeZoneId: row.freeZoneId,
    transmission: row.transmission,
    fuelType: row.fuelType,
    color: row.color,
    viewsCount: row.viewsCount,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    archiveReason: row.archiveReason,
    soldAt: row.soldAt?.toISOString() ?? null,
    mediaList: [...row.media]
      .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
      .map((item) => toAdminMedia(item, apiPrefix)),
    moderationActions: row.moderationActions.map(toAction),
  };
}
