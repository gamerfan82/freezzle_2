import type { Listing, ListingMedia } from '@prisma/client';

import { serializeAtomicAmount } from '../money/money';
import { selectPublicMedia } from './listing-media.policy';

export interface PublicListingMedia {
  id: string;
  sortOrder: number;
  isPrimary: boolean;
  /** Same-origin path of the controlled delivery endpoint for this image. */
  url: string;
}

/** Builds the public delivery path for one image. */
export function publicMediaUrl(slug: string, mediaId: string, apiPrefix: string): string {
  return `/${apiPrefix}/listings/${encodeURIComponent(slug)}/media/${mediaId}`;
}

export interface PublicListing {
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
  price: {
    /** Decimal string of atomic units: TOMAN/IRR whole, USD cents, AED fils. */
    amount: string | null;
    currency: Listing['priceCurrency'];
    negotiable: boolean;
  };
  cityId: string | null;
  freeZoneId: string | null;
  attributes: Record<string, unknown>;
  viewsCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  media: PublicListingMedia[];
}

export interface PublicListingSeller {
  /**
   * Public display name taken from `SellerProfile.displayName` only.
   *
   * The account's `User.name` is not public product data: it is the name the
   * person registered with, and it may be personal (a full legal name) rather
   * than the name they chose to publish. A seller without a seller profile is
   * therefore represented as `null`, never by the account name.
   */
  displayName: string | null;
}

export interface PublicListingDetail extends PublicListing {
  seller: PublicListingSeller;
}

type ListingWithMedia = Listing & { media?: ListingMedia[] };

/** Seller fields that may be read for a public response — nothing else is selected. */
export interface ListingSellerSource {
  sellerProfile: { displayName: string | null } | null;
}

type ListingDetailRow = ListingWithMedia & { seller: ListingSellerSource };

/**
 * Public representation of a listing.
 *
 * Two invariants are enforced here rather than in each controller:
 * - money is a string (BigInt is not JSON-serializable and must never be a float);
 * - only approved, non-purged media is exposed, and no storage key leaks.
 */
export function toPublicListing(listing: ListingWithMedia, apiPrefix: string): PublicListing {
  const media = selectPublicMedia(listing.media ?? []);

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
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    expiresAt: listing.expiresAt?.toISOString() ?? null,
    media: media.map((item) => ({
      id: item.id,
      sortOrder: item.sortOrder,
      isPrimary: item.isPrimary,
      url: publicMediaUrl(listing.slug, item.id, apiPrefix),
    })),
  };
}

/**
 * Detail representation: the public listing plus the only seller field that is
 * public. The seller's account name, email, role, status and identifier are
 * never selected, so they cannot leak through this path.
 */
export function toPublicListingDetail(
  row: ListingDetailRow,
  apiPrefix: string,
): PublicListingDetail {
  const { seller, ...listing } = row;

  return {
    ...toPublicListing(listing, apiPrefix),
    seller: { displayName: seller.sellerProfile?.displayName ?? null },
  };
}
