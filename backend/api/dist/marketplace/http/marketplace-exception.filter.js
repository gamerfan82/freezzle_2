"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketplaceExceptionFilter = void 0;
exports.toMarketplaceHttpException = toMarketplaceHttpException;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const all_exceptions_filter_1 = require("../../common/filters/all-exceptions.filter");
const listing_cursor_1 = require("../listings/listing-cursor");
const money_1 = require("../money/money");
const marketplace_errors_1 = require("../marketplace.errors");
const persian_normalizer_1 = require("../search/persian-normalizer");
function toMarketplaceHttpException(exception) {
    if (exception instanceof marketplace_errors_1.TaxonomyValidationError) {
        return badRequest(exception.message, exception.code, exception.field);
    }
    if (exception instanceof listing_cursor_1.ListingCursorError) {
        return badRequest(exception.message, exception.code);
    }
    if (exception instanceof marketplace_errors_1.ListingInputError) {
        return badRequest(exception.message, exception.code);
    }
    if (exception instanceof persian_normalizer_1.InvalidSearchQueryError) {
        return badRequest(exception.message, exception.code);
    }
    if (exception instanceof money_1.InvalidMoneyError) {
        return badRequest(exception.message, exception.code);
    }
    if (exception instanceof marketplace_errors_1.TaxonomyNotFoundError) {
        return new common_1.NotFoundException({
            message: exception.message,
            error: 'Not Found',
            code: 'TAXONOMY_NOT_FOUND',
        });
    }
    if (exception instanceof marketplace_errors_1.TaxonomyParentImmutableError) {
        return new common_1.BadRequestException({
            message: exception.message,
            error: 'Bad Request',
            code: 'TAXONOMY_PARENT_IMMUTABLE',
            field: exception.field,
        });
    }
    if (exception instanceof marketplace_errors_1.TaxonomyConflictError) {
        return new common_1.ConflictException({
            message: exception.message,
            error: 'Conflict',
            code: exception.code,
            ...(exception.field ? { field: exception.field } : {}),
        });
    }
    if (exception instanceof marketplace_errors_1.SellerProfileValidationError) {
        return badRequest(exception.message, exception.code, exception.field);
    }
    if (exception instanceof marketplace_errors_1.LocationValidationError) {
        return badRequest(exception.message, exception.code, exception.field);
    }
    if (exception instanceof marketplace_errors_1.LocationNotFoundError) {
        return new common_1.NotFoundException({
            message: exception.message,
            error: 'Not Found',
            code: 'LOCATION_NOT_FOUND',
        });
    }
    if (exception instanceof marketplace_errors_1.LocationParentImmutableError) {
        return new common_1.BadRequestException({
            message: exception.message,
            error: 'Bad Request',
            code: 'LOCATION_PARENT_IMMUTABLE',
            field: exception.field,
        });
    }
    if (exception instanceof marketplace_errors_1.LocationConflictError) {
        return new common_1.ConflictException({
            message: exception.message,
            error: 'Conflict',
            code: exception.code,
            ...(exception.field ? { field: exception.field } : {}),
        });
    }
    if (exception instanceof marketplace_errors_1.ListingStateError) {
        if (exception.code === 'NOT_FOUND' || exception.code === 'NOT_OWNED') {
            return new common_1.NotFoundException({
                message: 'Listing not found',
                error: 'Not Found',
                code: 'LISTING_NOT_FOUND',
            });
        }
        if (exception.code === 'SELF_MODERATION_FORBIDDEN') {
            return new common_1.ForbiddenException({
                message: exception.message,
                error: 'Forbidden',
                code: exception.code,
            });
        }
        return new common_1.ConflictException({
            message: exception.message,
            error: 'Conflict',
            code: exception.code,
        });
    }
    if (exception instanceof marketplace_errors_1.MediaPolicyViolationError) {
        if (exception.code === 'MEDIA_FILE_REQUIRED') {
            return badRequest(exception.message, exception.code);
        }
        return new common_1.ConflictException({
            message: exception.message,
            error: 'Conflict',
            code: exception.code,
        });
    }
    if (exception instanceof marketplace_errors_1.MediaImageValidationError) {
        return badRequest(exception.message, exception.code);
    }
    if (exception instanceof marketplace_errors_1.MediaStorageError) {
        if (exception.code === 'INVALID_STORAGE_KEY') {
            return badRequest(exception.message, 'MEDIA_STORAGE_KEY_INVALID');
        }
        return new common_1.InternalServerErrorException({
            message: 'Media storage is temporarily unavailable',
            error: 'Internal Server Error',
            code: 'MEDIA_STORAGE_UNAVAILABLE',
        });
    }
    if (exception instanceof common_1.PayloadTooLargeException) {
        return new common_1.PayloadTooLargeException({
            message: 'The image must be at most 8 MiB',
            error: 'Payload Too Large',
            code: 'MEDIA_FILE_TOO_LARGE',
        });
    }
    if (isMulterError(exception)) {
        if (exception.code === 'LIMIT_FILE_SIZE') {
            return new common_1.PayloadTooLargeException({
                message: 'The image must be at most 8 MiB',
                error: 'Payload Too Large',
                code: 'MEDIA_FILE_TOO_LARGE',
            });
        }
        return badRequest('The upload must contain exactly one image in the `file` field', 'MEDIA_UPLOAD_INVALID');
    }
    if (exception instanceof marketplace_errors_1.RenewalNotAllowedError) {
        return new common_1.ConflictException({
            message: exception.message,
            error: 'Conflict',
            code: exception.reason,
        });
    }
    if (exception instanceof client_1.Prisma.PrismaClientKnownRequestError) {
        if (exception.code === 'P2002') {
            const target = exception.meta?.target;
            const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
            if (fields.includes('slug')) {
                return new common_1.ConflictException({
                    message: 'That slug is already in use',
                    error: 'Conflict',
                    code: 'SLUG_TAKEN',
                });
            }
            return new common_1.ConflictException({
                message: 'The record conflicts with an existing one',
                error: 'Conflict',
                code: 'CONFLICT',
            });
        }
        if (exception.code === 'P2003') {
            return new common_1.BadRequestException({
                message: 'A referenced record does not exist',
                error: 'Bad Request',
                code: 'REFERENCE_NOT_FOUND',
            });
        }
        if (exception.code === 'P2025') {
            return new common_1.NotFoundException({
                message: 'Record not found',
                error: 'Not Found',
                code: 'NOT_FOUND',
            });
        }
    }
    return exception;
}
function isMulterError(exception) {
    return (typeof exception === 'object' &&
        exception !== null &&
        exception.name === 'MulterError' &&
        typeof exception.code === 'string');
}
function badRequest(message, code, field) {
    return new common_1.BadRequestException({
        message,
        error: 'Bad Request',
        code,
        ...(field ? { field } : {}),
    });
}
let MarketplaceExceptionFilter = class MarketplaceExceptionFilter extends all_exceptions_filter_1.AllExceptionsFilter {
    catch(exception, host) {
        super.catch(toMarketplaceHttpException(exception), host);
    }
};
exports.MarketplaceExceptionFilter = MarketplaceExceptionFilter;
exports.MarketplaceExceptionFilter = MarketplaceExceptionFilter = __decorate([
    (0, common_1.Catch)()
], MarketplaceExceptionFilter);
//# sourceMappingURL=marketplace-exception.filter.js.map