import { ArchiveReason, FuelType, ListingCondition, ListingStatus, MediaStatus, Transmission } from '@prisma/client';
import type { SellerListing, SellerListingMedia, SellerListingRejection } from '../../listings/listing.seller.mapper';
import { ListingPriceDto } from './listing-response.dto';
export declare class SellerListingMediaDto implements SellerListingMedia {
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
export declare class SellerListingRejectionDto implements SellerListingRejection {
    reason: string;
    rejectedAt: string;
}
export declare class SellerListingDto implements SellerListing {
    id: string;
    slug: string;
    title: string;
    description: string;
    status: ListingStatus;
    condition: ListingCondition;
    categoryId: string;
    typeId: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId: string | null;
    year: number;
    mileageKm: number | null;
    transmission: Transmission | null;
    fuelType: FuelType | null;
    color: string | null;
    price: ListingPriceDto;
    cityId: string | null;
    freeZoneId: string | null;
    attributes: Record<string, unknown>;
    viewsCount: number;
    media: SellerListingMediaDto[];
    publishedAt: string | null;
    expiresAt: string | null;
    archivedAt: string | null;
    archiveReason: ArchiveReason | null;
    soldAt: string | null;
    rejection: SellerListingRejection | null;
    createdAt: string;
    updatedAt: string;
}
export declare class SellerListingPageDto {
    items: SellerListingDto[];
    nextCursor: string | null;
}
