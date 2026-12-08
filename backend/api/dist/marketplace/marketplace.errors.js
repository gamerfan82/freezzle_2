"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MediaStorageError = exports.MediaImageValidationError = exports.MediaPolicyViolationError = exports.RenewalNotAllowedError = exports.ListingInputError = exports.ListingStateError = exports.SellerProfileValidationError = exports.LocationConflictError = exports.LocationParentImmutableError = exports.LocationNotFoundError = exports.LocationValidationError = exports.TaxonomyConflictError = exports.TaxonomyNotFoundError = exports.TaxonomyParentImmutableError = exports.TaxonomyValidationError = void 0;
class TaxonomyValidationError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'TaxonomyValidationError';
    }
}
exports.TaxonomyValidationError = TaxonomyValidationError;
class TaxonomyParentImmutableError extends Error {
    field;
    referencingListings;
    constructor(field, referencingListings) {
        super(`${field} cannot change while ${referencingListings} listing(s) reference this taxonomy row`);
        this.field = field;
        this.referencingListings = referencingListings;
        this.name = 'TaxonomyParentImmutableError';
    }
}
exports.TaxonomyParentImmutableError = TaxonomyParentImmutableError;
class TaxonomyNotFoundError extends Error {
    entity;
    constructor(entity) {
        super(`${entity} not found`);
        this.entity = entity;
        this.name = 'TaxonomyNotFoundError';
    }
}
exports.TaxonomyNotFoundError = TaxonomyNotFoundError;
class TaxonomyConflictError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'TaxonomyConflictError';
    }
}
exports.TaxonomyConflictError = TaxonomyConflictError;
class LocationValidationError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'LocationValidationError';
    }
}
exports.LocationValidationError = LocationValidationError;
class LocationNotFoundError extends Error {
    entity;
    constructor(entity) {
        super(`${entity} not found`);
        this.entity = entity;
        this.name = 'LocationNotFoundError';
    }
}
exports.LocationNotFoundError = LocationNotFoundError;
class LocationParentImmutableError extends Error {
    field;
    references;
    constructor(field, references) {
        super(`${field} cannot change while ${references} record(s) reference this location row`);
        this.field = field;
        this.references = references;
        this.name = 'LocationParentImmutableError';
    }
}
exports.LocationParentImmutableError = LocationParentImmutableError;
class LocationConflictError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'LocationConflictError';
    }
}
exports.LocationConflictError = LocationConflictError;
class SellerProfileValidationError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'SellerProfileValidationError';
    }
}
exports.SellerProfileValidationError = SellerProfileValidationError;
class ListingStateError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'ListingStateError';
    }
}
exports.ListingStateError = ListingStateError;
class ListingInputError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'ListingInputError';
    }
}
exports.ListingInputError = ListingInputError;
class RenewalNotAllowedError extends Error {
    reason;
    constructor(reason, message) {
        super(message);
        this.reason = reason;
        this.name = 'RenewalNotAllowedError';
    }
}
exports.RenewalNotAllowedError = RenewalNotAllowedError;
class MediaPolicyViolationError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'MediaPolicyViolationError';
    }
}
exports.MediaPolicyViolationError = MediaPolicyViolationError;
class MediaImageValidationError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'MediaImageValidationError';
    }
}
exports.MediaImageValidationError = MediaImageValidationError;
class MediaStorageError extends Error {
    code;
    cause;
    constructor(code, message, cause) {
        super(message);
        this.code = code;
        this.cause = cause;
        this.name = 'MediaStorageError';
    }
}
exports.MediaStorageError = MediaStorageError;
//# sourceMappingURL=marketplace.errors.js.map