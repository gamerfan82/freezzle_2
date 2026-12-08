import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { AppConfigService } from '../../config/app-config.service';

function parseOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Rejects state-changing requests that arrive from a foreign origin.
 *
 * The refresh cookie is `SameSite=Lax`, which already blocks cross-site
 * POSTs; this is the matching server-side check. Browsers send `Origin` (and
 * `Referer` as a fallback) on cross-origin submissions. Requests without any
 * origin information come from non-browser clients and are allowed — they do
 * not carry ambient cookies.
 */
@Injectable()
export class CsrfOriginGuard implements CanActivate {
  constructor(private readonly appConfig: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const originHeader = request.headers.origin;
    const refererHeader = request.headers.referer;

    const candidate =
      (typeof originHeader === 'string' ? originHeader : undefined) ??
      (typeof refererHeader === 'string' ? parseOrigin(refererHeader) : undefined);

    if (!candidate) return true;

    if (this.appConfig.corsOrigins.includes(candidate)) return true;

    // Same-origin requests (the API's own pages, Swagger, tests).
    const host = request.headers.host;
    if (host) {
      const protocol = request.protocol ?? 'http';
      if (candidate === `${protocol}://${host}`) return true;
    }

    throw new ForbiddenException('Request origin is not allowed');
  }
}
