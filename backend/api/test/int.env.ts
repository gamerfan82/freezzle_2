import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load the project's .env once so TEST_DATABASE_URL is available, then point
// Prisma at the dedicated test database.
config({ path: resolve(__dirname, '..', '.env'), quiet: true });

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error(
    'Integration tests require TEST_DATABASE_URL (see apps/api/.env.example). ' +
      'They must never run against DATABASE_URL.',
  );
}

const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\//, ''));

if (!databaseName.endsWith('_test')) {
  throw new Error(
    `Refusing to run integration tests against "${databaseName}": the database name must end with "_test".`,
  );
}

// Every PrismaClient created in these tests uses the test database, never the
// development one.
process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = 'test';
process.env.PORT = '3001';
process.env.JWT_ACCESS_SECRET ??= 'test-only-jwt-signing-key-a1b2c3d4e5f60718';
process.env.CORS_ORIGINS ??= 'http://localhost:3000';
