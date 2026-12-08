export type TaxonomyValidationCode = 'CATEGORY_NOT_FOUND' | 'CATEGORY_INACTIVE' | 'TYPE_NOT_FOUND' | 'TYPE_INACTIVE' | 'TYPE_CATEGORY_MISMATCH' | 'MAKE_NOT_FOUND' | 'MAKE_INACTIVE' | 'MODEL_NOT_FOUND' | 'MODEL_INACTIVE' | 'MODEL_MAKE_MISMATCH' | 'MODEL_CATEGORY_MISMATCH' | 'BODY_TYPE_NOT_FOUND' | 'BODY_TYPE_INACTIVE' | 'BODY_TYPE_CATEGORY_MISMATCH' | 'ATTRIBUTE_UNKNOWN' | 'ATTRIBUTE_INACTIVE' | 'ATTRIBUTE_CATEGORY_MISMATCH' | 'ATTRIBUTE_TYPE_MISMATCH' | 'ATTRIBUTE_VALUE_NOT_ALLOWED';
export declare class TaxonomyValidationError extends Error {
    readonly code: TaxonomyValidationCode;
    readonly field?: string | undefined;
    constructor(code: TaxonomyValidationCode, message: string, field?: string | undefined);
}
export declare class TaxonomyParentImmutableError extends Error {
    readonly field: string;
    readonly referencingListings: number;
    constructor(field: string, referencingListings: number);
}
export declare class TaxonomyNotFoundError extends Error {
    readonly entity: string;
    constructor(entity: string);
}
export type TaxonomyConflictCode = 'CATEGORY_SLUG_TAKEN' | 'TYPE_SLUG_TAKEN' | 'MAKE_SLUG_TAKEN' | 'MODEL_SLUG_TAKEN' | 'BODY_TYPE_SLUG_TAKEN' | 'ATTRIBUTE_KEY_TAKEN' | 'ATTRIBUTE_OPTION_TAKEN';
export declare class TaxonomyConflictError extends Error {
    readonly code: TaxonomyConflictCode;
    readonly field?: string | undefined;
    constructor(code: TaxonomyConflictCode, message: string, field?: string | undefined);
}
export type LocationValidationCode = 'PROVINCE_NOT_FOUND' | 'CITY_NOT_FOUND' | 'CITY_INACTIVE' | 'FREE_ZONE_NOT_FOUND' | 'FREE_ZONE_INACTIVE';
export declare class LocationValidationError extends Error {
    readonly code: LocationValidationCode;
    readonly field?: string | undefined;
    constructor(code: LocationValidationCode, message: string, field?: string | undefined);
}
export declare class LocationNotFoundError extends Error {
    readonly entity: string;
    constructor(entity: string);
}
export declare class LocationParentImmutableError extends Error {
    readonly field: string;
    readonly references: number;
    constructor(field: string, references: number);
}
export type LocationConflictCode = 'PROVINCE_SLUG_TAKEN' | 'CITY_SLUG_TAKEN' | 'FREE_ZONE_SLUG_TAKEN';
export declare class LocationConflictError extends Error {
    readonly code: LocationConflictCode;
    readonly field?: string | undefined;
    constructor(code: LocationConflictCode, message: string, field?: string | undefined);
}
export type SellerProfileValidationCode = 'INVALID_DISPLAY_NAME' | 'INVALID_BIO' | 'INVALID_CITY' | 'INVALID_PHONE' | 'PHONE_REQUIRED' | 'INVALID_KIND';
export declare class SellerProfileValidationError extends Error {
    readonly code: SellerProfileValidationCode;
    readonly field?: string | undefined;
    constructor(code: SellerProfileValidationCode, message: string, field?: string | undefined);
}
export type ListingStateErrorCode = 'INVALID_TRANSITION' | 'NOT_OWNED' | 'NOT_FOUND' | 'SELF_MODERATION_FORBIDDEN' | 'CONTENT_CHANGED';
export declare class ListingStateError extends Error {
    readonly code: ListingStateErrorCode;
    constructor(code: ListingStateErrorCode, message: string);
}
export type ListingInputErrorCode = 'TITLE_TOO_LONG' | 'SLUG_TOO_LONG' | 'COLOR_TOO_LONG' | 'INVALID_SEARCH_QUERY' | 'INVALID_CONTENT_VERSION' | 'PRICE_CURRENCY_REQUIRED' | 'PRICE_RANGE_INVALID' | 'YEAR_RANGE_INVALID' | 'REJECTION_REASON_REQUIRED' | 'REJECTION_REASON_TOO_LONG';
export declare class ListingInputError extends Error {
    readonly code: ListingInputErrorCode;
    constructor(code: ListingInputErrorCode, message: string);
}
export type RenewalRefusalReason = 'CONTENT_NOT_APPROVED' | 'SELLER_ARCHIVED' | 'ADMIN_ARCHIVED' | 'STATUS_NOT_RENEWABLE' | 'MEDIA_REQUIRED';
export declare class RenewalNotAllowedError extends Error {
    readonly reason: RenewalRefusalReason;
    constructor(reason: RenewalRefusalReason, message: string);
}
export type MediaPolicyCode = 'NO_MEDIA' | 'PRIMARY_MISSING' | 'PRIMARY_NOT_APPROVED' | 'UNEXPECTED_MEDIA_STATUS' | 'MEDIA_NOT_REMOVABLE' | 'MEDIA_UNAVAILABLE' | 'MEDIA_FILE_REQUIRED';
export declare class MediaPolicyViolationError extends Error {
    readonly code: MediaPolicyCode;
    constructor(code: MediaPolicyCode, message: string);
}
export type MediaImageErrorCode = 'UNSUPPORTED_MEDIA_TYPE' | 'INVALID_IMAGE_DATA' | 'INVALID_IMAGE_DIMENSIONS';
export declare class MediaImageValidationError extends Error {
    readonly code: MediaImageErrorCode;
    constructor(code: MediaImageErrorCode, message: string);
}
export type MediaStorageErrorCode = 'INVALID_STORAGE_KEY' | 'STORAGE_FAILURE';
export declare class MediaStorageError extends Error {
    readonly code: MediaStorageErrorCode;
    readonly cause?: unknown | undefined;
    constructor(code: MediaStorageErrorCode, message: string, cause?: unknown | undefined);
}
