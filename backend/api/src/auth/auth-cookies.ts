import type { CookieOptions, Request, Response } from 'express';

import type { AuthCookieSettings } from '../config/configuration';

/**
 * Single source of truth for refresh-cookie attributes.
 *
 * `HttpOnly`, `SameSite=Lax` and the auth path are fixed by the auth design;
 * `secure` and `domain` come from configuration. `maxAge` is only added when
 * known, so clearing a cookie uses exactly the same attributes minus lifetime.
 */
export function buildRefreshCookieOptions(
  cookie: AuthCookieSettings,
  maxAgeMs?: number,
): CookieOptions {
  const options: CookieOptions = {
    httpOnly: true,
    secure: cookie.secure,
    sameSite: 'lax',
    path: cookie.path,
  };

  if (cookie.domain) options.domain = cookie.domain;
  if (maxAgeMs !== undefined) options.maxAge = Math.max(0, Math.floor(maxAgeMs));

  return options;
}

export function setRefreshCookie(
  response: Response,
  cookie: AuthCookieSettings,
  token: string,
  expiresAt: Date,
): void {
  response.cookie(
    cookie.name,
    token,
    buildRefreshCookieOptions(cookie, expiresAt.getTime() - Date.now()),
  );
}

export function clearRefreshCookie(response: Response, cookie: AuthCookieSettings): void {
  response.clearCookie(cookie.name, buildRefreshCookieOptions(cookie));
}

/**
 * Reads a single cookie from the raw `Cookie` header without extra middleware.
 * Values are URL-decoded; malformed escapes fall back to the raw value.
 */
export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.cookie;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;

    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return null;
}
