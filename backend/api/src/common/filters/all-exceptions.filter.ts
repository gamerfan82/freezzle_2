import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  method: string;
  timestamp: string;
  requestId?: string;
}

function isHttpException(exception: unknown): exception is HttpException {
  return exception instanceof HttpException;
}

/**
 * Converts every thrown value into one predictable JSON error shape so API
 * clients (and the future Persian-first frontend adapter) can rely on it.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    const status = isHttpException(exception)
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    let error = HttpStatus[status] ?? 'Error';
    // Extra payload keys thrown by domain-aware filters (for example a stable
    // machine-readable `code` and the offending `field`) are kept, so clients
    // never have to parse English messages.
    let details: Record<string, unknown> = {};

    if (isHttpException(exception)) {
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        message = payload;
      } else if (payload && typeof payload === 'object') {
        const typed = payload as {
          message?: string | string[];
          error?: string;
          statusCode?: number;
        };
        const isStandardErrorBody = typed.message !== undefined || typed.statusCode !== undefined;

        // A custom object passed to an HttpException (for example the health
        // payload) replaces the whole body and must not be flattened here.
        if (!isStandardErrorBody) {
          response.status(status).json(payload);
          return;
        }

        if (typed.message !== undefined) message = typed.message;
        if (typed.error !== undefined) error = typed.error;

        const rest = Object.fromEntries(
          Object.entries(payload as Record<string, unknown>).filter(
            ([key]) => key !== 'message' && key !== 'error' && key !== 'statusCode',
          ),
        );
        if (Object.keys(rest).length > 0) details = rest;
      }
    } else if (exception instanceof Error) {
      // Unknown failures are logged in full but never leaked to the client.
      this.logger.error(
        `${request.method} ${request.originalUrl} failed: ${exception.message}`,
        exception.stack,
      );
    }

    const body: ErrorResponseBody = {
      statusCode: status,
      error,
      message,
      path: request.originalUrl,
      method: request.method,
      timestamp: new Date().toISOString(),
      ...details,
    };

    const requestId = request.headers['x-request-id'];
    if (typeof requestId === 'string' && requestId.length > 0) {
      body.requestId = requestId;
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(`${request.method} ${request.originalUrl} -> ${status}`);
    }

    response.status(status).json(body);
  }
}
