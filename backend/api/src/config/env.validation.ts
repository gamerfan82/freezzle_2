import { plainToInstance } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

import { isAccessTtlInRange, parseDurationSeconds } from './duration';

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

/** Minimum accepted length for the access-token signing key. */
export const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Secrets that must never reach a running environment. Matching is
 * case-insensitive and substring based, so `change-me-please-…` is rejected too.
 */
export const FORBIDDEN_SECRET_FRAGMENTS: readonly string[] = [
  'changeme',
  'change-me',
  'change_me',
  'placeholder',
  'your-secret',
  'your_secret',
  'your-secret-key',
  'supersecret',
  'secret-key',
  'dummy',
  'example',
  'password',
  '12345678',
  'abcdefgh',
];

/** Numeric env values arrive as strings and must be coerced before validation. */
const NUMERIC_KEYS = [
  'PORT',
  'REFRESH_TTL_DAYS',
  'ARGON2_MEMORY_KIB',
  'ARGON2_TIME_COST',
  'ARGON2_PARALLELISM',
  'AUTH_MAX_ACTIVE_SESSIONS',
  'AUTH_THROTTLE_LOGIN_LIMIT',
  'AUTH_THROTTLE_LOGIN_TTL_SECONDS',
  'AUTH_THROTTLE_REGISTER_LIMIT',
  'AUTH_THROTTLE_REGISTER_TTL_SECONDS',
  'AUTH_THROTTLE_REFRESH_LIMIT',
  'AUTH_THROTTLE_REFRESH_TTL_SECONDS',
] as const;

/** Optional string values are treated as unset when blank, so defaults apply. */
const OPTIONAL_STRING_KEYS = [
  'COOKIE_DOMAIN',
  'COOKIE_SECURE',
  'TEST_DATABASE_URL',
  'CORS_ORIGINS',
  'MEDIA_STORAGE_DIR',
] as const;

/**
 * Shape of the raw environment consumed by the application.
 * Validation runs before the Nest application starts so misconfiguration
 * fails fast with an aggregated, readable error.
 */
export class EnvironmentVariables {
  // ---------------------------------------------------------------------
  // Phase 1 — runtime
  // ---------------------------------------------------------------------
  @IsEnum(NodeEnvironment, {
    message: 'NODE_ENV must be one of: development, production, test',
  })
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @IsInt({ message: 'PORT must be an integer' })
  @Min(1, {
    message:
      'PORT must be greater than 0. Note: variables already exported in the shell take precedence over .env, so an inherited PORT=0 must be unset explicitly.',
  })
  @Max(65535, { message: 'PORT must be at most 65535' })
  PORT: number = 3001;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._~/-]+$/, {
    message: 'API_PREFIX may only contain letters, digits and . _ ~ / -',
  })
  API_PREFIX: string = 'api/v1';

  @IsString({ message: 'DATABASE_URL is required' })
  @Matches(/^postgres(ql)?:\/\/.+/, {
    message: 'DATABASE_URL must be a PostgreSQL connection string (postgresql://...)',
  })
  DATABASE_URL!: string;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @IsOptional()
  @IsBooleanString({ message: 'SWAGGER_ENABLED must be "true" or "false"' })
  SWAGGER_ENABLED?: string;

  /**
   * Absolute path, or a path relative to the `apps/api` root, where listing
   * images are stored. Defaults to `var/uploads`. A relative value is never
   * resolved against `process.cwd()`, so `nest start` from another directory
   * cannot move the files.
   */
  @IsOptional()
  @IsString({ message: 'MEDIA_STORAGE_DIR must be a directory path' })
  @MaxLength(500, { message: 'MEDIA_STORAGE_DIR must be at most 500 characters' })
  MEDIA_STORAGE_DIR?: string;

  // ---------------------------------------------------------------------
  // Phase 2 — authentication
  // ---------------------------------------------------------------------
  @IsString({ message: 'JWT_ACCESS_SECRET is required' })
  @MinLength(MIN_JWT_SECRET_LENGTH, {
    message: `JWT_ACCESS_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`,
  })
  JWT_ACCESS_SECRET!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,4}[smh]$/, {
    message: 'JWT_ACCESS_TTL must look like 15m, 900s or 1h',
  })
  JWT_ACCESS_TTL: string = '15m';

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'JWT_ISSUER must be at most 100 characters' })
  JWT_ISSUER: string = 'freezzle-api';

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'JWT_AUDIENCE must be at most 100 characters' })
  JWT_AUDIENCE: string = 'freezzle-web';

  @IsOptional()
  @IsInt({ message: 'REFRESH_TTL_DAYS must be an integer' })
  @Min(1, { message: 'REFRESH_TTL_DAYS must be at least 1' })
  @Max(90, { message: 'REFRESH_TTL_DAYS must be at most 90' })
  REFRESH_TTL_DAYS: number = 30;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,32}$/, {
    message: 'REFRESH_COOKIE_NAME may only contain letters, digits, _ and - (max 32)',
  })
  REFRESH_COOKIE_NAME: string = 'fz_refresh';

  @IsOptional()
  @IsBooleanString({ message: 'COOKIE_SECURE must be "true" or "false"' })
  COOKIE_SECURE?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9.-]+$/, {
    message: 'COOKIE_DOMAIN must be a bare domain such as api.freezzle.ir',
  })
  COOKIE_DOMAIN?: string;

  @IsOptional()
  @IsInt({ message: 'ARGON2_MEMORY_KIB must be an integer' })
  @Min(8192, { message: 'ARGON2_MEMORY_KIB must be at least 8192 (8 MiB)' })
  @Max(1048576, { message: 'ARGON2_MEMORY_KIB must be at most 1048576 (1 GiB)' })
  ARGON2_MEMORY_KIB: number = 19456;

  @IsOptional()
  @IsInt({ message: 'ARGON2_TIME_COST must be an integer' })
  @Min(2, { message: 'ARGON2_TIME_COST must be at least 2' })
  @Max(10, { message: 'ARGON2_TIME_COST must be at most 10' })
  ARGON2_TIME_COST: number = 2;

  @IsOptional()
  @IsInt({ message: 'ARGON2_PARALLELISM must be an integer' })
  @Min(1, { message: 'ARGON2_PARALLELISM must be at least 1' })
  @Max(16, { message: 'ARGON2_PARALLELISM must be at most 16' })
  ARGON2_PARALLELISM: number = 1;

  @IsOptional()
  @IsInt({ message: 'AUTH_MAX_ACTIVE_SESSIONS must be an integer' })
  @Min(0, { message: 'AUTH_MAX_ACTIVE_SESSIONS must be 0 (unlimited) or a positive number' })
  @Max(100, { message: 'AUTH_MAX_ACTIVE_SESSIONS must be at most 100' })
  AUTH_MAX_ACTIVE_SESSIONS: number = 10;

  // ---------------------------------------------------------------------
  // Phase 2 — auth rate limiting (per IP and per route)
  // ---------------------------------------------------------------------
  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_LOGIN_LIMIT must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_LOGIN_LIMIT must be at least 1' })
  @Max(10000, { message: 'AUTH_THROTTLE_LOGIN_LIMIT must be at most 10000' })
  AUTH_THROTTLE_LOGIN_LIMIT: number = 10;

  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be at least 1' })
  @Max(86400, { message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be at most 86400' })
  AUTH_THROTTLE_LOGIN_TTL_SECONDS: number = 60;

  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_REGISTER_LIMIT must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_REGISTER_LIMIT must be at least 1' })
  @Max(10000, { message: 'AUTH_THROTTLE_REGISTER_LIMIT must be at most 10000' })
  AUTH_THROTTLE_REGISTER_LIMIT: number = 5;

  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be at least 1' })
  @Max(86400, { message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be at most 86400' })
  AUTH_THROTTLE_REGISTER_TTL_SECONDS: number = 300;

  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_REFRESH_LIMIT must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_REFRESH_LIMIT must be at least 1' })
  @Max(10000, { message: 'AUTH_THROTTLE_REFRESH_LIMIT must be at most 10000' })
  AUTH_THROTTLE_REFRESH_LIMIT: number = 60;

  @IsOptional()
  @IsInt({ message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be an integer' })
  @Min(1, { message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be at least 1' })
  @Max(86400, { message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be at most 86400' })
  AUTH_THROTTLE_REFRESH_TTL_SECONDS: number = 60;

  // ---------------------------------------------------------------------
  // Phase 2 — tooling (integration tests)
  // ---------------------------------------------------------------------
  @IsOptional()
  @IsString()
  @Matches(/^postgres(ql)?:\/\/.+/, {
    message: 'TEST_DATABASE_URL must be a PostgreSQL connection string (postgresql://...)',
  })
  TEST_DATABASE_URL?: string;
}

function normalizeRawEnvironment(raw: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...raw };

  for (const key of NUMERIC_KEYS) {
    const value = normalized[key];
    if (value === undefined || value === null || value === '') {
      delete normalized[key];
      continue;
    }
    const asNumber = Number(value);
    if (Number.isFinite(asNumber)) {
      normalized[key] = asNumber;
    }
  }

  for (const key of OPTIONAL_STRING_KEYS) {
    const value = normalized[key];
    if (value === undefined || value === null || value === '') {
      delete normalized[key];
    }
  }

  if (
    normalized.NODE_ENV === undefined ||
    normalized.NODE_ENV === null ||
    normalized.NODE_ENV === ''
  ) {
    normalized.NODE_ENV = NodeEnvironment.Development;
  }

  return normalized;
}

function assertStrongJwtSecret(secret: string): void {
  const lower = secret.toLowerCase();

  if (FORBIDDEN_SECRET_FRAGMENTS.some((fragment) => lower.includes(fragment))) {
    throw new Error(
      'Invalid environment configuration:\n' +
        '  - JWT_ACCESS_SECRET: value looks like a placeholder. Generate a random secret, e.g. `openssl rand -hex 32`.',
    );
  }

  if (new Set(lower).size < 5) {
    throw new Error(
      'Invalid environment configuration:\n' +
        '  - JWT_ACCESS_SECRET: value has too little entropy. Generate a random secret, e.g. `openssl rand -hex 32`.',
    );
  }
}

function assertAccessTtl(value: string): void {
  const seconds = parseDurationSeconds(value);
  if (!isAccessTtlInRange(seconds)) {
    throw new Error(
      'Invalid environment configuration:\n' +
        '  - JWT_ACCESS_TTL: must be between 60s and 24h (for example 15m).',
    );
  }
}

export function validateEnvironment(raw: Record<string, unknown>): EnvironmentVariables {
  const normalized = normalizeRawEnvironment(raw);

  const instance = plainToInstance(EnvironmentVariables, normalized, {
    enableImplicitConversion: false,
    exposeDefaultValues: true,
  });

  const errors = validateSync(instance, {
    skipMissingProperties: false,
    whitelist: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((error) => {
        const constraints = error.constraints
          ? Object.values(error.constraints).join(', ')
          : 'invalid value';
        return `  - ${error.property}: ${constraints}`;
      })
      .join('\n');

    throw new Error(
      `Invalid environment configuration:\n${details}\n\n` +
        'Check apps/api/.env.example and your .env file.',
    );
  }

  assertStrongJwtSecret(instance.JWT_ACCESS_SECRET);
  assertAccessTtl(instance.JWT_ACCESS_TTL);

  return instance;
}
