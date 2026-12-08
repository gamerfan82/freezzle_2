import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load the project's .env once. dotenv never overwrites variables that are
// already set, so an explicitly exported value still wins.
config({ path: resolve(__dirname, '..', '.env'), quiet: true });

process.env.NODE_ENV = 'test';
// Never inherit a host-level PORT (supervisors sometimes export PORT=0);
// tests only compile the app and never bind a public port.
process.env.PORT = process.env.PORT_OVERRIDE ?? '3001';
process.env.API_PREFIX ??= 'api/v1';
process.env.SWAGGER_ENABLED ??= 'false';
// CSRF origin validation allows only the configured origins (plus same-origin).
process.env.CORS_ORIGINS ??= 'http://localhost:3000';

// E2E suites run against the dedicated test database only. Prefer
// TEST_DATABASE_URL and refuse anything that is not clearly a test database.
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (testDatabaseUrl) {
  const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\//, ''));
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against "${databaseName}": the database name must end with "_test".`,
    );
  }
  process.env.DATABASE_URL = testDatabaseUrl;
} else {
  // Tests that do not touch a real database only need a syntactically valid URL.
  process.env.DATABASE_URL ??=
    'postgresql://freezzle:freezzle_dev_password@localhost:5432/freezzle_test?schema=public';
}

// Auth configuration required from Phase 2 on. Values are test-only and are
// never used against a real deployment.
process.env.JWT_ACCESS_SECRET ??= 'test-only-jwt-signing-key-a1b2c3d4e5f60718';

// Generous defaults so functional suites never trip the limiter, even though
// .env may hold production-like values. The dedicated rate-limit suite
// overrides these after this setup file has run.
process.env.AUTH_THROTTLE_LOGIN_LIMIT = '1000';
process.env.AUTH_THROTTLE_REGISTER_LIMIT = '1000';
process.env.AUTH_THROTTLE_REFRESH_LIMIT = '1000';
process.env.JWT_ACCESS_TTL ??= '15m';
process.env.REFRESH_TTL_DAYS ??= '30';
process.env.COOKIE_SECURE ??= 'false';
