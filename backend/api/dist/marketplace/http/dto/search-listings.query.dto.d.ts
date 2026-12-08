import { Currency, FuelType, ListingCondition, Transmission } from '@prisma/client';
import { type ListingFilter, type ListingSort } from '../../listings/listing-cursor';
export declare class SearchListingsQueryDto {
    q?: string;
    categoryId?: string;
    typeId?: string;
    makeId?: string;
    modelId?: string;
    bodyTypeId?: string;
    cityId?: string;
    provinceId?: string;
    freeZoneId?: string;
    condition?: ListingCondition;
    transmission?: Transmission[];
    fuelType?: FuelType[];
    yearMin?: number;
    yearMax?: number;
    priceMin?: string;
    priceMax?: string;
    currency?: Currency;
    negotiable?: boolean;
    hasPhotos?: boolean;
    sort?: ListingSort;
    limit?: number;
    cursor?: string;
    toFilter(): ListingFilter;
}
export declare class ListingSlugParamDto {
    slug: string;
}
export declare class ListingMediaParamDto extends ListingSlugParamDto {
    mediaId: string;
}
