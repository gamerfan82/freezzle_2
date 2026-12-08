import type { Listing, ListingMedia } from '@prisma/client';
export interface PublicListingMedia {
    id: string;
    sortOrder: number;
    isPrimary: boolean;
    url: string;
}
export declare function publicMediaUrl(slug: string, mediaId: string, apiPrefix: string): string;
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
    displayName: string | null;
}
export interface PublicListingDetail extends PublicListing {
    seller: PublicListingSeller;
}
type ListingWithMedia = Listing & {
    media?: ListingMedia[];
};
export interface ListingSellerSource {
    sellerProfile: {
        displayName: string | null;
    } | null;
}
type ListingDetailRow = ListingWithMedia & {
    seller: ListingSellerSource;
};
export declare function toPublicListing(listing: ListingWithMedia, apiPrefix: string): PublicListing;
export declare function toPublicListingDetail(row: ListingDetailRow, apiPrefix: string): PublicListingDetail;
export {};
