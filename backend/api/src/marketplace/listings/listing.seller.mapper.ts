import type { Listing, ListingMedia, MediaStatus } from '@prisma/client';

import { serializeAtomicAmount } from '../money/money';

/**
 * Seller-facing representation of an owned listing.
 *
 * It is deliberately different from `PublicListing`: the owner sees lifecycle
 * state (`status`, `expiresAt`, `archiveReason`), the per-image moderation
 * status of their own uploads and their own counters, but never storage keys,
 * another seller's identity or internal review timestamps.
 */
export interface SellerListingMedia {
  id: string;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isPrimary: boolean;
  status: MediaStatus;
  uploadedAt: string | null;
}

export interface SellerListingRejection {
  reason: string;
  rejectedAt: string;
}

export interface SellerListing {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: Listing['status'];
  condition: Listing['condition'];
  categoryId: string;
  typeId: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId: string | null;
  year: number;
  mileageKm: number | null;
  transmission: Listing['transmission'];
  fuelType: Listing['fuelType'];
  color: string | null;
  /** `amount` is an atomic-unit decimal string, exactly like the public API. */
  price: {
    amount: string | null;
    currency: Listing['priceCurrency'];
    negotiable: boolean;
  };
  cityId: string | null;
  freeZoneId: string | null;
  attributes: Record<string, unknown>;
  viewsCount: number;
  media: SellerListingMedia[];
  publishedAt: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  archiveReason: Listing['archiveReason'];
  soldAt: string | null;
  /**
   * Current rejection, only while the listing is REJECTED. The seller sees the
   * reason and when it was decided; the reviewing administrator never.
   */
  rejection: SellerListingRejection | null;
  createdAt: string;
  updatedAt: string;
}

type ListingWithMedia = Listing & { media?: ListingMedia[] };

/** Seller view of one image: moderation state yes, storage key never. */
export function toSellerMedia(media: ListingMedia): SellerListingMedia {
  return {
    id: media.id,
    mimeType: media.mimeType,
    byteSize: media.byteSize,
    width: media.width,
    height: media.height,
    sortOrder: media.sortOrder,
    isPrimary: media.isPrimary,
    status: media.status,
    uploadedAt: media.uploadedAt?.toISOString() ?? null,
  };
}

/**
 * Maps an owned listing. Purged media rows are audit placeholders with no
 * object behind them, so they are omitted here; the seller sees the images they
 * actually still have.
 */
export function toSellerListing(listing: ListingWithMedia): SellerListing {
  const media = (listing.media ?? [])
    .filter((item) => item.purgedAt === null)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));

  return {
    id: listing.id,
    slug: listing.slug,
    title: listing.title,
    description: listing.description,
    status: listing.status,
    condition: listing.condition,
    categoryId: listing.categoryId,
    typeId: listing.typeId,
    makeId: listing.makeId,
    modelId: listing.modelId,
    bodyTypeId: listing.bodyTypeId,
    year: listing.year,
    mileageKm: listing.mileageKm,
    transmission: listing.transmission,
    fuelType: listing.fuelType,
    color: listing.color,
    price: {
      amount: serializeAtomicAmount(listing.priceAtomicUnits),
      currency: listing.priceCurrency,
      negotiable: listing.priceNegotiable,
    },
    cityId: listing.cityId,
    freeZoneId: listing.freeZoneId,
    attributes: (listing.attributes ?? {}) as Record<string, unknown>,
    viewsCount: listing.viewsCount,
    media: media.map(toSellerMedia),
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    expiresAt: listing.expiresAt?.toISOString() ?? null,
    archivedAt: listing.archivedAt?.toISOString() ?? null,
    archiveReason: listing.archiveReason,
    soldAt: listing.soldAt?.toISOString() ?? null,
    rejection:
      listing.status === 'REJECTED' && listing.rejectionReason && listing.rejectionReasonAt
        ? {
            reason: listing.rejectionReason,
            rejectedAt: listing.rejectionReasonAt.toISOString(),
          }
        : null,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  };
}

/** One page of a seller's own listings, newest update first. */
export interface SellerListingPage {
  items: SellerListing[];
  nextCursor: string | null;
}
