import { isAbsolute, resolve } from 'node:path';

import { buildAppSettings, parseCorsOrigins } from './configuration';
import { NodeEnvironment, type EnvironmentVariables } from './env.validation';

function env(overrides: Partial<EnvironmentVariables> = {}): EnvironmentVariables {
  return {
    NODE_ENV: NodeEnvironment.Test,
    PORT: 3001,
    API_PREFIX: 'api/v1',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/freezzle',
    JWT_ACCESS_SECRET: 'configuration-spec-key-4c8f1b2d7e9a3056',
    JWT_ACCESS_TTL: '15m',
    JWT_ISSUER: 'freezzle-api',
    JWT_AUDIENCE: 'freezzle-web',
    REFRESH_TTL_DAYS: 30,
    REFRESH_COOKIE_NAME: 'fz_refresh',
    ARGON2_MEMORY_KIB: 19456,
    ARGON2_TIME_COST: 2,
    ARGON2_PARALLELISM: 1,
    AUTH_MAX_ACTIVE_SESSIONS: 10,
    ...overrides,
  } as EnvironmentVariables;
}

describe('configuration — runtime', () => {
  it('parses comma separated CORS origins and trims blanks', () => {
    expect(parseCorsOrigins(' http://localhost:3000 , https://freezzle.ir ,')).toEqual([
      'http://localhost:3000',
      'https://freezzle.ir',
    ]);
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('')).toEqual([]);
  });

  it('resolves the media storage directory against the application root', () => {
    const defaults = buildAppSettings(env());
    expect(isAbsolute(defaults.mediaStorageDir)).toBe(true);
    expect(defaults.mediaStorageDir.replace(/\\/g, '/')).toMatch(/apps\/api\/var\/uploads$/);

    const custom = buildAppSettings(env({ MEDIA_STORAGE_DIR: 'D:/freezzle-media' }));
    expect(custom.mediaStorageDir).toBe(resolve('D:/freezzle-media'));

    // A blank value falls back to the default instead of resolving to the root.
    expect(buildAppSettings(env({ MEDIA_STORAGE_DIR: '   ' })).mediaStorageDir).toBe(
      defaults.mediaStorageDir,
    );
  });

  it('normalises the API prefix', () => {
    expect(buildAppSettings(env({ API_PREFIX: '/api/v2/' })).apiPrefix).toBe('api/v2');
    expect(buildAppSettings(env({ API_PREFIX: undefined as never })).apiPrefix).toBe('api/v1');
  });

  it('enables Swagger by default outside production and disables it in production', () => {
    expect(buildAppSettings(env()).swaggerEnabled).toBe(true);
    expect(buildAppSettings(env({ NODE_ENV: NodeEnvironment.Production })).swaggerEnabled).toBe(
      false,
    );
    expect(
      buildAppSettings(env({ NODE_ENV: NodeEnvironment.Production, SWAGGER_ENABLED: 'true' }))
        .swaggerEnabled,
    ).toBe(true);
  });

  it('exposes the package version', () => {
    expect(buildAppSettings(env()).version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('passes TEST_DATABASE_URL through when provided', () => {
    expect(
      buildAppSettings(env({ TEST_DATABASE_URL: 'postgresql://u:p@h:5432/test' })).testDatabaseUrl,
    ).toBe('postgresql://u:p@h:5432/test');
    expect(buildAppSettings(env()).testDatabaseUrl).toBeUndefined();
  });
});

describe('configuration — auth', () => {
  it('derives token, cookie and hashing settings', () => {
    const auth = buildAppSettings(env()).auth;

    expect(auth.jwtAccessSecret).toBe('configuration-spec-key-4c8f1b2d7e9a3056');
    expect(auth.accessTtlSeconds).toBe(900);
    expect(auth.issuer).toBe('freezzle-api');
    expect(auth.audience).toBe('freezzle-web');
    expect(auth.refreshTtlDays).toBe(30);
    expect(auth.refreshTtlSeconds).toBe(30 * 24 * 60 * 60);
    expect(auth.maxActiveSessions).toBe(10);
    expect(auth.argon2).toEqual({ memoryKib: 19456, timeCost: 2, parallelism: 1 });
  });

  it('scopes the refresh cookie to the auth routes and inherits the prefix', () => {
    expect(buildAppSettings(env()).auth.cookie).toMatchObject({
      name: 'fz_refresh',
      path: '/api/v1/auth',
      sameSite: 'lax',
      httpOnly: true,
      maxAgeSeconds: 30 * 24 * 60 * 60,
    });

    const custom = buildAppSettings(env({ API_PREFIX: '/api/v2/' })).auth.cookie;
    expect(custom.path).toBe('/api/v2/auth');
  });

  it('defaults COOKIE_SECURE to true in production and false elsewhere', () => {
    expect(buildAppSettings(env({ NODE_ENV: NodeEnvironment.Production })).auth.cookie.secure).toBe(
      true,
    );
    expect(
      buildAppSettings(env({ NODE_ENV: NodeEnvironment.Development })).auth.cookie.secure,
    ).toBe(false);
  });

  it('honours an explicit COOKIE_SECURE override in both directions', () => {
    expect(
      buildAppSettings(env({ NODE_ENV: NodeEnvironment.Production, COOKIE_SECURE: 'false' })).auth
        .cookie.secure,
    ).toBe(false);
    expect(buildAppSettings(env({ COOKIE_SECURE: 'true' })).auth.cookie.secure).toBe(true);
  });

  it('keeps COOKIE_DOMAIN optional and undefined when blank', () => {
    expect(buildAppSettings(env()).auth.cookie.domain).toBeUndefined();
    expect(buildAppSettings(env({ COOKIE_DOMAIN: 'api.freezzle.ir' })).auth.cookie.domain).toBe(
      'api.freezzle.ir',
    );
  });

  it('accepts 0 for an unlimited session cap and reflects custom TTLs', () => {
    const settings = buildAppSettings(
      env({ AUTH_MAX_ACTIVE_SESSIONS: 0, REFRESH_TTL_DAYS: 7, JWT_ACCESS_TTL: '1h' }),
    );

    expect(settings.auth.maxActiveSessions).toBe(0);
    expect(settings.auth.refreshTtlSeconds).toBe(7 * 24 * 60 * 60);
    expect(settings.auth.accessTtlSeconds).toBe(3600);
  });
});
