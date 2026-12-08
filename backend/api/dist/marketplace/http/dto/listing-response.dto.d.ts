import { Currency, FuelType, ListingCondition, ListingStatus, Transmission } from '@prisma/client';
import type { PublicListing, PublicListingDetail, PublicListingMedia } from '../../listings/listing.mapper';
export declare class ListingMediaDto implements PublicListingMedia {
    id: string;
    sortOrder: number;
    isPrimary: boolean;
    url: string;
}
export declare class ListingPriceDto {
    amount: string | null;
    currency: Currency | null;
    negotiable: boolean;
}
export declare class ListingSummaryDto implements PublicListing {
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
    publishedAt: string | null;
    expiresAt: string | null;
    media: ListingMediaDto[];
}
export declare class PublicSellerDto {
    displayName: string | null;
}
export declare class ListingDetailDto extends ListingSummaryDto implements PublicListingDetail {
    seller: PublicSellerDto;
}
export declare class ListingPageDto {
    items: ListingSummaryDto[];
    nextCursor: string | null;
}
