import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';

/**
 * Minimal request logging: method, path, status code and duration.
 * Deliberately avoids third-party logger dependencies in Phase 1.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const startedAt = Date.now();
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId =
      typeof request.headers['x-request-id'] === 'string' ? request.headers['x-request-id'] : '-';

    return next.handle().pipe(
      finalize(() => {
        const duration = Date.now() - startedAt;
        this.logger.log(
          `${request.method} ${request.originalUrl} ${response.statusCode} ${duration}ms [${requestId}]`,
        );
      }),
    );
  }
}
