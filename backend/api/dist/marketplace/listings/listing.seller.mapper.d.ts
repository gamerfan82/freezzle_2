import type { Listing, ListingMedia, MediaStatus } from '@prisma/client';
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
    rejection: SellerListingRejection | null;
    createdAt: string;
    updatedAt: string;
}
type ListingWithMedia = Listing & {
    media?: ListingMedia[];
};
export declare function toSellerMedia(media: ListingMedia): SellerListingMedia;
export declare function toSellerListing(listing: ListingWithMedia): SellerListing;
export interface SellerListingPage {
    items: SellerListing[];
    nextCursor: string | null;
}
export {};
