import type { Currency, FuelType, ListingCondition, ListingStatus, Transmission } from '@prisma/client';
import type { Prisma } from '@prisma/client';
export interface ListingFilter {
    visibilityScope: 'PUBLIC' | 'OWNER';
    q: string | null;
    categoryId: string | null;
    typeId: string | null;
    makeId: string | null;
    modelId: string | null;
    bodyTypeId: string | null;
    cityId: string | null;
    provinceId: string | null;
    freeZoneId: string | null;
    condition: ListingCondition | null;
    transmission: Transmission[];
    fuelType: FuelType[];
    yearMin: number | null;
    yearMax: number | null;
    priceMin: bigint | null;
    priceMax: bigint | null;
    currency: Currency | null;
    negotiableOnly: boolean;
    hasPhotos: boolean;
    sellerId: string | null;
    statuses: ListingStatus[];
}
export declare function emptyListingFilter(visibilityScope?: ListingFilter['visibilityScope']): ListingFilter;
export declare const LISTING_SORTS: readonly ["newest", "price_asc", "price_desc", "year_desc", "km_asc", "popular"];
export type ListingSort = (typeof LISTING_SORTS)[number];
export type ListingCursorErrorCode = 'INVALID' | 'SORT_MISMATCH' | 'FILTER_MISMATCH';
export declare class ListingCursorError extends Error {
    readonly code: ListingCursorErrorCode;
    constructor(code: ListingCursorErrorCode, message: string);
}
export declare function canonicalFilterInput(filter: ListingFilter): string;
export declare function fingerprintFilter(filter: ListingFilter): string;
type CursorKey = string | number;
export interface ListingCursorSource {
    id: string;
    publishedAt: Date | null;
    year: number;
    priceAtomicUnits: bigint | null;
    mileageKm: number | null;
    viewsCount: number;
}
export declare function buildCursorKeys(sort: ListingSort, listing: ListingCursorSource): CursorKey[];
export declare function encodeListingCursor(sort: ListingSort, filter: ListingFilter, keys: CursorKey[]): string;
export declare function decodeListingCursor(raw: string, expected: {
    sort: ListingSort;
    filter: ListingFilter;
}): CursorKey[];
export declare function buildKeysetWhere(sort: ListingSort, keys: CursorKey[] | null): Prisma.ListingWhereInput | null;
export declare function buildOrderBy(sort: ListingSort): Prisma.ListingOrderByWithRelationInput[];
export declare function buildSortPredicate(sort: ListingSort): Prisma.ListingWhereInput | null;
export {};
