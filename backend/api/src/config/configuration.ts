import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { parseDurationSeconds } from './duration';
import type { EnvironmentVariables, NodeEnvironment } from './env.validation';

export interface AuthCookieSettings {
  name: string;
  /** Restricts the refresh cookie to the auth endpoints only. */
  path: string;
  secure: boolean;
  domain?: string;
  /** Cookie lifetime in seconds (mirrors the refresh-token lifetime). */
  maxAgeSeconds: number;
  sameSite: 'lax';
  httpOnly: true;
}

export interface Argon2Settings {
  memoryKib: number;
  timeCost: number;
  parallelism: number;
}

export interface AuthRateLimitRule {
  limit: number;
  ttlSeconds: number;
}

export interface AuthThrottleSettings {
  login: AuthRateLimitRule;
  register: AuthRateLimitRule;
  refresh: AuthRateLimitRule;
}

export interface AuthSettings {
  jwtAccessSecret: string;
  accessTtlSeconds: number;
  issuer: string;
  audience: string;
  refreshTtlDays: number;
  refreshTtlSeconds: number;
  maxActiveSessions: number;
  cookie: AuthCookieSettings;
  argon2: Argon2Settings;
  throttle: AuthThrottleSettings;
}

export interface AppSettings {
  nodeEnv: NodeEnvironment;
  isProduction: boolean;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  swaggerEnabled: boolean;
  version: string;
  testDatabaseUrl?: string;
  /** Absolute directory holding uploaded listing images. */
  mediaStorageDir: string;
  auth: AuthSettings;
}

/** Default local image directory, relative to the `apps/api` application root. */
export const DEFAULT_MEDIA_STORAGE_DIR = 'var/uploads';

/**
 * Resolves the image storage directory to an absolute path.
 *
 * Relative values are anchored to the application root (`apps/api`), which is
 * two levels above this file in both `src/config` and `dist/config`, rather
 * than to `process.cwd()`: the server must find the same files no matter which
 * directory it was started from.
 */
export function resolveMediaStorageDir(value?: string): string {
  const appRoot = resolve(__dirname, '..', '..');
  const configured = value?.trim();

  return resolve(
    appRoot,
    configured && configured.length > 0 ? configured : DEFAULT_MEDIA_STORAGE_DIR,
  );
}

const FALLBACK_VERSION = '0.0.0';
const SECONDS_PER_DAY = 24 * 60 * 60;

/**
 * Reads the application version from package.json once at startup.
 * Resolves from both `src/config` (dev) and `dist/config` (build output).
 */
export function resolveAppVersion(): string {
  try {
    const packageJsonPath = join(__dirname, '..', '..', 'package.json');
    const parsed = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version.length > 0
      ? parsed.version
      : FALLBACK_VERSION;
  } catch {
    return FALLBACK_VERSION;
  }
}

export function parseCorsOrigins(value?: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function normalizeApiPrefix(value?: string): string {
  return (value ?? 'api/v1').replace(/^\/+|\/+$/g, '') || 'api/v1';
}

/**
 * Builds the auth block. Defaults are expressed here (not in the schema) so a
 * missing variable never silently weakens a production deployment:
 * `COOKIE_SECURE` defaults to true in production and false elsewhere.
 */
export function buildAuthSettings(
  env: EnvironmentVariables,
  apiPrefix: string,
  isProduction: boolean,
): AuthSettings {
  const refreshTtlDays = env.REFRESH_TTL_DAYS;
  const refreshTtlSeconds = refreshTtlDays * SECONDS_PER_DAY;

  return {
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    // Validation already guarantees a parseable, in-range value.
    accessTtlSeconds: parseDurationSeconds(env.JWT_ACCESS_TTL) ?? 900,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    refreshTtlDays,
    refreshTtlSeconds,
    maxActiveSessions: env.AUTH_MAX_ACTIVE_SESSIONS,
    cookie: {
      name: env.REFRESH_COOKIE_NAME,
      path: `/${apiPrefix}/auth`,
      secure: env.COOKIE_SECURE === undefined ? isProduction : env.COOKIE_SECURE === 'true',
      domain: env.COOKIE_DOMAIN,
      maxAgeSeconds: refreshTtlSeconds,
      sameSite: 'lax',
      httpOnly: true,
    },
    argon2: {
      memoryKib: env.ARGON2_MEMORY_KIB,
      timeCost: env.ARGON2_TIME_COST,
      parallelism: env.ARGON2_PARALLELISM,
    },
    throttle: {
      login: {
        limit: env.AUTH_THROTTLE_LOGIN_LIMIT,
        ttlSeconds: env.AUTH_THROTTLE_LOGIN_TTL_SECONDS,
      },
      register: {
        limit: env.AUTH_THROTTLE_REGISTER_LIMIT,
        ttlSeconds: env.AUTH_THROTTLE_REGISTER_TTL_SECONDS,
      },
      refresh: {
        limit: env.AUTH_THROTTLE_REFRESH_LIMIT,
        ttlSeconds: env.AUTH_THROTTLE_REFRESH_TTL_SECONDS,
      },
    },
  };
}

export function buildAppSettings(env: EnvironmentVariables): AppSettings {
  const isProduction = env.NODE_ENV === 'production';
  const swaggerDefault = !isProduction;
  const apiPrefix = normalizeApiPrefix(env.API_PREFIX);

  return {
    nodeEnv: env.NODE_ENV,
    isProduction,
    port: env.PORT,
    apiPrefix,
    corsOrigins: parseCorsOrigins(env.CORS_ORIGINS),
    swaggerEnabled:
      env.SWAGGER_ENABLED === undefined ? swaggerDefault : env.SWAGGER_ENABLED === 'true',
    version: resolveAppVersion(),
    testDatabaseUrl: env.TEST_DATABASE_URL,
    mediaStorageDir: resolveMediaStorageDir(env.MEDIA_STORAGE_DIR),
    auth: buildAuthSettings(env, apiPrefix, isProduction),
  };
}
