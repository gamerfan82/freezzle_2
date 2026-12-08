import type { CookieOptions, Request, Response } from 'express';
import type { AuthCookieSettings } from '../config/configuration';
export declare function buildRefreshCookieOptions(cookie: AuthCookieSettings, maxAgeMs?: number): CookieOptions;
export declare function setRefreshCookie(response: Response, cookie: AuthCookieSettings, token: string, expiresAt: Date): void;
export declare function clearRefreshCookie(response: Response, cookie: AuthCookieSettings): void;
export declare function readCookie(request: Request, name: string): string | null;
