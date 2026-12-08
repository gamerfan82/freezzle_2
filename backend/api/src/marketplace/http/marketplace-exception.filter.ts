import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { ListingCursorError } from '../listings/listing-cursor';
import { InvalidMoneyError } from '../money/money';
import {
  ListingInputError,
  ListingStateError,
  LocationConflictError,
  LocationNotFoundError,
  LocationParentImmutableError,
  LocationValidationError,
  MediaImageValidationError,
  MediaPolicyViolationError,
  MediaStorageError,
  RenewalNotAllowedError,
  SellerProfileValidationError,
  TaxonomyConflictError,
  TaxonomyNotFoundError,
  TaxonomyParentImmutableError,
  TaxonomyValidationError,
} from '../marketplace.errors';
import { InvalidSearchQueryError } from '../search/persian-normalizer';

/**
 * Translates marketplace domain errors into HTTP exceptions.
 *
 * Domain services deliberately throw typed errors with stable codes instead of
 * HTTP exceptions, so the mapping lives in exactly one place. Anything that is
 * not a known domain error is passed through untouched.
 */
export function toMarketplaceHttpException(exception: unknown): unknown {
  if (exception instanceof TaxonomyValidationError) {
    return badRequest(exception.message, exception.code, exception.field);
  }
  if (exception instanceof ListingCursorError) {
    return badRequest(exception.message, exception.code);
  }
  if (exception instanceof ListingInputError) {
    return badRequest(exception.message, exception.code);
  }
  if (exception instanceof InvalidSearchQueryError) {
    return badRequest(exception.message, exception.code);
  }
  if (exception instanceof InvalidMoneyError) {
    return badRequest(exception.message, exception.code);
  }
  if (exception instanceof TaxonomyNotFoundError) {
    return new NotFoundException({
      message: exception.message,
      error: 'Not Found',
      code: 'TAXONOMY_NOT_FOUND',
    });
  }
  if (exception instanceof TaxonomyParentImmutableError) {
    return new BadRequestException({
      message: exception.message,
      error: 'Bad Request',
      code: 'TAXONOMY_PARENT_IMMUTABLE',
      field: exception.field,
    });
  }
  if (exception instanceof TaxonomyConflictError) {
    return new ConflictException({
      message: exception.message,
      error: 'Conflict',
      code: exception.code,
      ...(exception.field ? { field: exception.field } : {}),
    });
  }
  if (exception instanceof SellerProfileValidationError) {
    return badRequest(exception.message, exception.code, exception.field);
  }
  if (exception instanceof LocationValidationError) {
    return badRequest(exception.message, exception.code, exception.field);
  }
  if (exception instanceof LocationNotFoundError) {
    return new NotFoundException({
      message: exception.message,
      error: 'Not Found',
      code: 'LOCATION_NOT_FOUND',
    });
  }
  if (exception instanceof LocationParentImmutableError) {
    return new BadRequestException({
      message: exception.message,
      error: 'Bad Request',
      code: 'LOCATION_PARENT_IMMUTABLE',
      field: exception.field,
    });
  }
  if (exception instanceof LocationConflictError) {
    return new ConflictException({
      message: exception.message,
      error: 'Conflict',
      code: exception.code,
      ...(exception.field ? { field: exception.field } : {}),
    });
  }

  // Ownership failures are reported exactly like a missing row: a seller must
  // not be able to tell whether another seller's listing exists.
  if (exception instanceof ListingStateError) {
    if (exception.code === 'NOT_FOUND' || exception.code === 'NOT_OWNED') {
      return new NotFoundException({
        message: 'Listing not found',
        error: 'Not Found',
        code: 'LISTING_NOT_FOUND',
      });
    }
    if (exception.code === 'SELF_MODERATION_FORBIDDEN') {
      return new ForbiddenException({
        message: exception.message,
        error: 'Forbidden',
        code: exception.code,
      });
    }

    return new ConflictException({
      message: exception.message,
      error: 'Conflict',
      code: exception.code,
    });
  }

  if (exception instanceof MediaPolicyViolationError) {
    // Bad input, not a state conflict: the request simply carried no image.
    if (exception.code === 'MEDIA_FILE_REQUIRED') {
      return badRequest(exception.message, exception.code);
    }

    return new ConflictException({
      message: exception.message,
      error: 'Conflict',
      code: exception.code,
    });
  }

  if (exception instanceof MediaImageValidationError) {
    return badRequest(exception.message, exception.code);
  }

  if (exception instanceof MediaStorageError) {
    if (exception.code === 'INVALID_STORAGE_KEY') {
      return badRequest(exception.message, 'MEDIA_STORAGE_KEY_INVALID');
    }
    return new InternalServerErrorException({
      message: 'Media storage is temporarily unavailable',
      error: 'Internal Server Error',
      code: 'MEDIA_STORAGE_UNAVAILABLE',
    });
  }

  // Multer rejects the request before any handler runs; without this mapping an
  // oversized upload would surface as a generic 500 instead of a 413.
  // Nest converts multer's `LIMIT_FILE_SIZE` into a bare 413; give it the
  // same stable code as every other upload failure.
  if (exception instanceof PayloadTooLargeException) {
    return new PayloadTooLargeException({
      message: 'The image must be at most 8 MiB',
      error: 'Payload Too Large',
      code: 'MEDIA_FILE_TOO_LARGE',
    });
  }

  if (isMulterError(exception)) {
    if (exception.code === 'LIMIT_FILE_SIZE') {
      return new PayloadTooLargeException({
        message: 'The image must be at most 8 MiB',
        error: 'Payload Too Large',
        code: 'MEDIA_FILE_TOO_LARGE',
      });
    }

    return badRequest(
      'The upload must contain exactly one image in the `file` field',
      'MEDIA_UPLOAD_INVALID',
    );
  }

  if (exception instanceof RenewalNotAllowedError) {
    return new ConflictException({
      message: exception.message,
      error: 'Conflict',
      code: exception.reason,
    });
  }

  // Integrity errors raised by the database are translated rather than leaked
  // as 500s: a duplicate slug is a client conflict, a bad reference a 400.
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002') {
      const target = exception.meta?.target;
      const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
      if (fields.includes('slug')) {
        return new ConflictException({
          message: 'That slug is already in use',
          error: 'Conflict',
          code: 'SLUG_TAKEN',
        });
      }
      return new ConflictException({
        message: 'The record conflicts with an existing one',
        error: 'Conflict',
        code: 'CONFLICT',
      });
    }
    if (exception.code === 'P2003') {
      return new BadRequestException({
        message: 'A referenced record does not exist',
        error: 'Bad Request',
        code: 'REFERENCE_NOT_FOUND',
      });
    }
    if (exception.code === 'P2025') {
      return new NotFoundException({
        message: 'Record not found',
        error: 'Not Found',
        code: 'NOT_FOUND',
      });
    }
  }

  return exception;
}

interface MulterLikeError {
  name: string;
  code: string;
}

/** Structural check: multer's own error class is not a Nest exception. */
function isMulterError(exception: unknown): exception is MulterLikeError {
  return (
    typeof exception === 'object' &&
    exception !== null &&
    (exception as { name?: unknown }).name === 'MulterError' &&
    typeof (exception as { code?: unknown }).code === 'string'
  );
}

function badRequest(message: string, code: string, field?: string): BadRequestException {
  return new BadRequestException({
    message,
    error: 'Bad Request',
    code,
    ...(field ? { field } : {}),
  });
}

/**
 * Controller-scoped filter that reuses the shared error envelope.
 *
 * Extending — rather than reimplementing — `AllExceptionsFilter` keeps the
 * `statusCode/error/message/path/method/timestamp/requestId` shape identical to
 * every other route, and guarantees an unexpected failure is still logged and
 * hidden behind a generic 500.
 */
@Catch()
export class MarketplaceExceptionFilter extends AllExceptionsFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    super.catch(toMarketplaceHttpException(exception), host);
  }
}
