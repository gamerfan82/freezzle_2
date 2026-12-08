import { MIN_JWT_SECRET_LENGTH, validateEnvironment } from './env.validation';

const baseEnv = {
  NODE_ENV: 'development',
  PORT: '3001',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/freezzle?schema=public',
  JWT_ACCESS_SECRET: 'unit-test-signing-key-9f3b7c1d5a2e8406',
};

describe('validateEnvironment — Phase 1 behaviour', () => {
  it('accepts a valid configuration and applies defaults', () => {
    const env = validateEnvironment({ ...baseEnv, PORT: undefined });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3001);
    expect(env.API_PREFIX).toBe('api/v1');
    expect(env.DATABASE_URL).toContain('postgresql://');
  });

  it('coerces PORT to a number', () => {
    const env = validateEnvironment({ ...baseEnv, PORT: '4100' });
    expect(env.PORT).toBe(4100);
  });

  it('fails when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'development', PORT: '3001' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('fails when DATABASE_URL is not a PostgreSQL URL', () => {
    expect(() =>
      validateEnvironment({ ...baseEnv, DATABASE_URL: 'mysql://localhost:3306/db' }),
    ).toThrow(/DATABASE_URL must be a PostgreSQL connection string/);
  });

  it('fails when PORT is not a number', () => {
    expect(() => validateEnvironment({ ...baseEnv, PORT: 'not-a-port' })).toThrow(/PORT/);
  });

  it('fails when NODE_ENV is unsupported', () => {
    expect(() => validateEnvironment({ ...baseEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('fails when SWAGGER_ENABLED is not a boolean string', () => {
    expect(() => validateEnvironment({ ...baseEnv, SWAGGER_ENABLED: 'yes' })).toThrow(
      /SWAGGER_ENABLED/,
    );
  });

  it('accepts an empty CORS_ORIGINS value', () => {
    const env = validateEnvironment({ ...baseEnv, CORS_ORIGINS: '' });
    expect(env.CORS_ORIGINS).toBeUndefined();
  });
});

describe('validateEnvironment — authentication settings', () => {
  it('applies the documented auth defaults', () => {
    const env = validateEnvironment(baseEnv);

    expect(env.JWT_ACCESS_TTL).toBe('15m');
    expect(env.JWT_ISSUER).toBe('freezzle-api');
    expect(env.JWT_AUDIENCE).toBe('freezzle-web');
    expect(env.REFRESH_TTL_DAYS).toBe(30);
    expect(env.REFRESH_COOKIE_NAME).toBe('fz_refresh');
    expect(env.ARGON2_MEMORY_KIB).toBe(19456);
    expect(env.ARGON2_TIME_COST).toBe(2);
    expect(env.ARGON2_PARALLELISM).toBe(1);
    expect(env.AUTH_MAX_ACTIVE_SESSIONS).toBe(10);
    expect(env.COOKIE_SECURE).toBeUndefined();
    expect(env.COOKIE_DOMAIN).toBeUndefined();
  });

  it('coerces numeric auth settings', () => {
    const env = validateEnvironment({
      ...baseEnv,
      REFRESH_TTL_DAYS: '7',
      ARGON2_MEMORY_KIB: '65536',
      ARGON2_TIME_COST: '3',
      ARGON2_PARALLELISM: '4',
      AUTH_MAX_ACTIVE_SESSIONS: '0',
    });

    expect(env.REFRESH_TTL_DAYS).toBe(7);
    expect(env.ARGON2_MEMORY_KIB).toBe(65536);
    expect(env.ARGON2_TIME_COST).toBe(3);
    expect(env.ARGON2_PARALLELISM).toBe(4);
    expect(env.AUTH_MAX_ACTIVE_SESSIONS).toBe(0);
  });

  it('treats blank optional values as unset so defaults apply', () => {
    const env = validateEnvironment({
      ...baseEnv,
      COOKIE_SECURE: '',
      COOKIE_DOMAIN: '',
      TEST_DATABASE_URL: '',
      ARGON2_TIME_COST: '',
    });

    expect(env.COOKIE_SECURE).toBeUndefined();
    expect(env.COOKIE_DOMAIN).toBeUndefined();
    expect(env.TEST_DATABASE_URL).toBeUndefined();
    expect(env.ARGON2_TIME_COST).toBe(2);
  });

  it('requires JWT_ACCESS_SECRET', () => {
    const { JWT_ACCESS_SECRET: _omitted, ...withoutSecret } = baseEnv;
    expect(() => validateEnvironment(withoutSecret)).toThrow(/JWT_ACCESS_SECRET is required/);
  });

  it(`rejects secrets shorter than ${MIN_JWT_SECRET_LENGTH} characters`, () => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_SECRET: 'short-key-1234' })).toThrow(
      new RegExp(`at least ${MIN_JWT_SECRET_LENGTH} characters`),
    );
  });

  it.each([
    'change-me-please-0123456789abcdef0123',
    'CHANGEME-0123456789abcdef0123456789',
    'your-secret-key-0123456789abcdef0123',
    'placeholder-value-0123456789abcdef01',
    'example-signing-key-0123456789abcdef',
  ])('rejects placeholder secret %p', (secret) => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_SECRET: secret })).toThrow(
      /looks like a placeholder/,
    );
  });

  it('rejects low-entropy secrets', () => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_SECRET: 'a'.repeat(40) })).toThrow(
      /too little entropy/,
    );
  });

  it('rejects malformed JWT_ACCESS_TTL values', () => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_TTL: '15' })).toThrow(
      /JWT_ACCESS_TTL/,
    );
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_TTL: '2d' })).toThrow(
      /JWT_ACCESS_TTL/,
    );
  });

  it('rejects JWT_ACCESS_TTL values outside the 60s–24h window', () => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_TTL: '30s' })).toThrow(
      /between 60s and 24h/,
    );
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_TTL: '25h' })).toThrow(
      /between 60s and 24h/,
    );
  });

  it('rejects out-of-range numeric auth settings', () => {
    expect(() => validateEnvironment({ ...baseEnv, REFRESH_TTL_DAYS: '0' })).toThrow(
      /REFRESH_TTL_DAYS must be at least 1/,
    );
    expect(() => validateEnvironment({ ...baseEnv, REFRESH_TTL_DAYS: '91' })).toThrow(
      /REFRESH_TTL_DAYS must be at most 90/,
    );
    expect(() => validateEnvironment({ ...baseEnv, ARGON2_MEMORY_KIB: '1024' })).toThrow(
      /ARGON2_MEMORY_KIB must be at least 8192/,
    );
    expect(() => validateEnvironment({ ...baseEnv, ARGON2_TIME_COST: '1' })).toThrow(
      /ARGON2_TIME_COST must be at least 2/,
    );
    expect(() => validateEnvironment({ ...baseEnv, ARGON2_PARALLELISM: '0' })).toThrow(
      /ARGON2_PARALLELISM must be at least 1/,
    );
    expect(() => validateEnvironment({ ...baseEnv, AUTH_MAX_ACTIVE_SESSIONS: '-1' })).toThrow(
      /AUTH_MAX_ACTIVE_SESSIONS/,
    );
  });

  it('does not accept an empty cookie name or one with illegal characters', () => {
    expect(() => validateEnvironment({ ...baseEnv, REFRESH_COOKIE_NAME: '' })).toThrow(
      /REFRESH_COOKIE_NAME/,
    );
    expect(() => validateEnvironment({ ...baseEnv, REFRESH_COOKIE_NAME: 'fz refresh' })).toThrow(
      /REFRESH_COOKIE_NAME/,
    );
  });

  it('validates optional COOKIE_DOMAIN and TEST_DATABASE_URL values', () => {
    expect(
      validateEnvironment({ ...baseEnv, COOKIE_DOMAIN: 'api.freezzle.ir' }).COOKIE_DOMAIN,
    ).toBe('api.freezzle.ir');
    expect(() => validateEnvironment({ ...baseEnv, COOKIE_DOMAIN: 'https://api.x' })).toThrow(
      /COOKIE_DOMAIN/,
    );
    expect(() => validateEnvironment({ ...baseEnv, TEST_DATABASE_URL: 'mysql://x/y' })).toThrow(
      /TEST_DATABASE_URL/,
    );
  });
});
