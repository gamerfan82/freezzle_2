import { Currency, FuelType, ListingCondition, Transmission } from '@prisma/client';
import type { CreateListingInput, UpdateCommercialInput, UpdateContentInput } from '../../listings/listing.service';
import { type SellerStatusFilter } from '../../listings/seller-listing-query.service';
export declare const LISTING_DESCRIPTION_MAX_LENGTH = 5000;
export declare class ListingPriceInputDto {
    amount: string;
    currency: Currency;
    negotiable?: boolean;
}
declare class ListingSpecFieldsDto {
    condition: ListingCondition;
    year: number;
}
export declare class CreateListingDraftDto extends ListingSpecFieldsDto {
    slug: string;
    title: string;
    description: string;
    categoryId: string;
    typeId?: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId?: string | null;
    mileageKm?: number | null;
    transmission?: Transmission | null;
    fuelType?: FuelType | null;
    color?: string | null;
    price?: ListingPriceInputDto;
    cityId?: string | null;
    freeZoneId?: string | null;
    attributes?: Record<string, unknown>;
    toInput(sellerId: string): CreateListingInput;
}
export declare class UpdateListingContentDto {
    title?: string;
    description?: string;
    condition?: ListingCondition;
    year?: number;
    transmission?: Transmission | null;
    fuelType?: FuelType | null;
    color?: string | null;
    categoryId?: string;
    typeId?: string | null;
    makeId?: string;
    modelId?: string;
    bodyTypeId?: string | null;
    attributes?: Record<string, unknown>;
    toInput(): UpdateContentInput;
}
export declare class UpdateListingCommercialDto {
    price?: ListingPriceInputDto | null;
    priceNegotiable?: boolean;
    mileageKm?: number | null;
    toInput(): UpdateCommercialInput;
}
export declare class SellerListingsQueryDto {
    status?: SellerStatusFilter;
    limit?: number;
    cursor?: string;
}
export declare class SellerListingIdParamDto {
    id: string;
}
export declare class SellerListingMediaParamDto extends SellerListingIdParamDto {
    mediaId: string;
}
export {};
