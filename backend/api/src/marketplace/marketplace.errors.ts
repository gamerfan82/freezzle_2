/**
 * Domain errors for the marketplace layer.
 *
 * Each error carries a stable machine-readable code so the HTTP layer (a later
 * phase) can map them to 400/403/404/409 without string matching.
 */

export type TaxonomyValidationCode =
  | 'CATEGORY_NOT_FOUND'
  | 'CATEGORY_INACTIVE'
  | 'TYPE_NOT_FOUND'
  | 'TYPE_INACTIVE'
  | 'TYPE_CATEGORY_MISMATCH'
  | 'MAKE_NOT_FOUND'
  | 'MAKE_INACTIVE'
  | 'MODEL_NOT_FOUND'
  | 'MODEL_INACTIVE'
  | 'MODEL_MAKE_MISMATCH'
  | 'MODEL_CATEGORY_MISMATCH'
  | 'BODY_TYPE_NOT_FOUND'
  | 'BODY_TYPE_INACTIVE'
  | 'BODY_TYPE_CATEGORY_MISMATCH'
  | 'ATTRIBUTE_UNKNOWN'
  | 'ATTRIBUTE_INACTIVE'
  | 'ATTRIBUTE_CATEGORY_MISMATCH'
  | 'ATTRIBUTE_TYPE_MISMATCH'
  | 'ATTRIBUTE_VALUE_NOT_ALLOWED';

export class TaxonomyValidationError extends Error {
  constructor(
    readonly code: TaxonomyValidationCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'TaxonomyValidationError';
  }
}

/** A taxonomy parent association is frozen because listings reference the row. */
export class TaxonomyParentImmutableError extends Error {
  constructor(
    readonly field: string,
    readonly referencingListings: number,
  ) {
    super(
      `${field} cannot change while ${referencingListings} listing(s) reference this taxonomy row`,
    );
    this.name = 'TaxonomyParentImmutableError';
  }
}

export class TaxonomyNotFoundError extends Error {
  constructor(readonly entity: string) {
    super(`${entity} not found`);
    this.name = 'TaxonomyNotFoundError';
  }
}

/**
 * A taxonomy write collided with an existing natural key (slug, key or option value).
 *
 * The database unique index is the authoritative guard; this error only gives
 * the HTTP layer a stable, entity-specific code instead of a generic P2002.
 */
export type TaxonomyConflictCode =
  | 'CATEGORY_SLUG_TAKEN'
  | 'TYPE_SLUG_TAKEN'
  | 'MAKE_SLUG_TAKEN'
  | 'MODEL_SLUG_TAKEN'
  | 'BODY_TYPE_SLUG_TAKEN'
  | 'ATTRIBUTE_KEY_TAKEN'
  | 'ATTRIBUTE_OPTION_TAKEN';

export class TaxonomyConflictError extends Error {
  constructor(
    readonly code: TaxonomyConflictCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'TaxonomyConflictError';
  }
}

// ---------------------------------------------------------------------------
// Location catalog
// ---------------------------------------------------------------------------

export type LocationValidationCode =
  | 'PROVINCE_NOT_FOUND'
  | 'CITY_NOT_FOUND'
  | 'CITY_INACTIVE'
  | 'FREE_ZONE_NOT_FOUND'
  | 'FREE_ZONE_INACTIVE';

export class LocationValidationError extends Error {
  constructor(
    readonly code: LocationValidationCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'LocationValidationError';
  }
}

export class LocationNotFoundError extends Error {
  constructor(readonly entity: string) {
    super(`${entity} not found`);
    this.name = 'LocationNotFoundError';
  }
}

/** A location parent or slug is frozen because rows already depend on it. */
export class LocationParentImmutableError extends Error {
  constructor(
    readonly field: string,
    readonly references: number,
  ) {
    super(`${field} cannot change while ${references} record(s) reference this location row`);
    this.name = 'LocationParentImmutableError';
  }
}

export type LocationConflictCode =
  'PROVINCE_SLUG_TAKEN' | 'CITY_SLUG_TAKEN' | 'FREE_ZONE_SLUG_TAKEN';

export class LocationConflictError extends Error {
  constructor(
    readonly code: LocationConflictCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'LocationConflictError';
  }
}

// ---------------------------------------------------------------------------
// Seller profile
// ---------------------------------------------------------------------------

export type SellerProfileValidationCode =
  | 'INVALID_DISPLAY_NAME'
  | 'INVALID_BIO'
  | 'INVALID_CITY'
  | 'INVALID_PHONE'
  | 'PHONE_REQUIRED'
  | 'INVALID_KIND';

/** A seller-profile input broke a product rule; the HTTP layer maps it to 400. */
export class SellerProfileValidationError extends Error {
  constructor(
    readonly code: SellerProfileValidationCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'SellerProfileValidationError';
  }
}

export type ListingStateErrorCode =
  | 'INVALID_TRANSITION'
  | 'NOT_OWNED'
  | 'NOT_FOUND'
  | 'SELF_MODERATION_FORBIDDEN'
  | 'CONTENT_CHANGED';

export class ListingStateError extends Error {
  constructor(
    readonly code: ListingStateErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ListingStateError';
  }
}

export type ListingInputErrorCode =
  | 'TITLE_TOO_LONG'
  | 'SLUG_TOO_LONG'
  | 'COLOR_TOO_LONG'
  | 'INVALID_SEARCH_QUERY'
  | 'INVALID_CONTENT_VERSION'
  | 'PRICE_CURRENCY_REQUIRED'
  | 'PRICE_RANGE_INVALID'
  | 'YEAR_RANGE_INVALID'
  | 'REJECTION_REASON_REQUIRED'
  | 'REJECTION_REASON_TOO_LONG';

export class ListingInputError extends Error {
  constructor(
    readonly code: ListingInputErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ListingInputError';
  }
}

export type RenewalRefusalReason =
  | 'CONTENT_NOT_APPROVED'
  | 'SELLER_ARCHIVED'
  | 'ADMIN_ARCHIVED'
  | 'STATUS_NOT_RENEWABLE'
  | 'MEDIA_REQUIRED';

/** Renewal never bypasses a moderation decision or unpublished content edits. */
export class RenewalNotAllowedError extends Error {
  constructor(
    readonly reason: RenewalRefusalReason,
    message: string,
  ) {
    super(message);
    this.name = 'RenewalNotAllowedError';
  }
}

export type MediaPolicyCode =
  | 'NO_MEDIA'
  | 'PRIMARY_MISSING'
  | 'PRIMARY_NOT_APPROVED'
  | 'UNEXPECTED_MEDIA_STATUS'
  | 'MEDIA_NOT_REMOVABLE'
  | 'MEDIA_UNAVAILABLE'
  | 'MEDIA_FILE_REQUIRED';

export class MediaPolicyViolationError extends Error {
  constructor(
    readonly code: MediaPolicyCode,
    message: string,
  ) {
    super(message);
    this.name = 'MediaPolicyViolationError';
  }
}

/** Content-based image validation failed before anything touched the disk. */
export type MediaImageErrorCode =
  'UNSUPPORTED_MEDIA_TYPE' | 'INVALID_IMAGE_DATA' | 'INVALID_IMAGE_DIMENSIONS';

export class MediaImageValidationError extends Error {
  constructor(
    readonly code: MediaImageErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MediaImageValidationError';
  }
}

/** A storage key was unsafe, or the local filesystem operation failed. */
export type MediaStorageErrorCode = 'INVALID_STORAGE_KEY' | 'STORAGE_FAILURE';

export class MediaStorageError extends Error {
  constructor(
    readonly code: MediaStorageErrorCode,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'MediaStorageError';
  }
}
