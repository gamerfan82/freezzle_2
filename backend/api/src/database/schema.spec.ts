import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Static contract tests for the database schema.
 *
 * These run without a database: they assert that the committed schema and the
 * committed migrations still contain the constraints the design relies on.
 * Behavioural tests against a live PostgreSQL run separately.
 */
const API_ROOT = join(__dirname, '..', '..');
const SCHEMA_PATH = join(API_ROOT, 'prisma', 'schema.prisma');
const MIGRATIONS_DIR = join(API_ROOT, 'prisma', 'migrations');

const INITIAL_MIGRATION = '20261113130000_init_identity';
const ROTATION_MIGRATION = '20261114100000_add_session_rotated_reason';
const MARKETPLACE_MIGRATION = '20261115110706_add_marketplace_schema';
const HARDENING_MIGRATION = '20261115130433_harden_listing_invariants';
const ADMIN_MODERATION_MIGRATION = '20261116174357_admin_moderation';

function readSchema(): string {
  return readFileSync(SCHEMA_PATH, 'utf8');
}

function readMigration(name = INITIAL_MIGRATION): string {
  return readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
}

function modelBlock(schema: string, model: string): string {
  const match = new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`).exec(schema);
  if (!match) throw new Error(`model ${model} not found in schema.prisma`);
  return match[1] as string;
}

describe('prisma schema — identity models', () => {
  it('declares exactly the three identity enums and two models', () => {
    const schema = readSchema();

    for (const name of ['UserRole', 'UserStatus', 'SessionRevocationReason']) {
      expect(schema).toMatch(new RegExp(`enum ${name} \\{`));
    }
    for (const name of ['User', 'Session']) {
      expect(schema).toMatch(new RegExp(`model ${name} \\{`));
    }
  });

  it('uses UUID primary keys for both models', () => {
    const schema = readSchema();

    for (const model of ['User', 'Session']) {
      const block = modelBlock(schema, model);
      expect(block).toMatch(/id\s+String\s+@id @default\(uuid\(\)\) @db\.Uuid/);
    }
  });

  it('stores a lowercased, uniquely constrained email with a bounded width', () => {
    const user = modelBlock(readSchema(), 'User');

    expect(user).toMatch(/email\s+String\s+@unique @db\.VarChar\(254\)/);
    expect(user).toMatch(/passwordHash\s+String\s+@db\.VarChar\(255\)/);
    expect(user).toMatch(/role\s+UserRole\s+@default\(USER\)/);
    expect(user).toMatch(/status\s+UserStatus\s+@default\(ACTIVE\)/);
    expect(user).toMatch(/passwordChangedAt\s+DateTime\s+@default\(now\(\)\)/);
    expect(user).toMatch(/deletedAt\s+DateTime\?/);
  });

  it('stores only a unique refresh-token hash plus rotation lineage', () => {
    const session = modelBlock(readSchema(), 'Session');

    expect(session).toMatch(/tokenHash\s+String\s+@unique @db\.Char\(64\)/);
    expect(session).toMatch(/familyId\s+String\s+@db\.Uuid/);
    expect(session).toMatch(/parentSessionId\s+String\?\s+@db\.Uuid/);
    expect(session).toMatch(/expiresAt\s+DateTime/);
    expect(session).toMatch(/revokedAt\s+DateTime\?/);
    expect(session).toMatch(/revokedReason\s+SessionRevocationReason\?/);
    expect(session).not.toMatch(/token\s+String/);
  });

  it('cascades session deletion with the owning user', () => {
    const session = modelBlock(readSchema(), 'Session');

    expect(session).toMatch(
      /user\s+User\s+@relation\(fields: \[userId\], references: \[id\], onDelete: Cascade\)/,
    );
    expect(session).toMatch(/@@index\(\[userId, revokedAt\]\)/);
    expect(session).toMatch(/@@index\(\[familyId\]\)/);
    expect(session).toMatch(/@@index\(\[expiresAt\]\)/);
  });
});

describe('prisma schema — marketplace models', () => {
  const MARKETPLACE_MODELS = [
    'VehicleCategory',
    'VehicleType',
    'VehicleMake',
    'VehicleModel',
    'VehicleBodyType',
    'Province',
    'City',
    'FreeZone',
    'VehicleAttributeDefinition',
    'VehicleAttributeOption',
    'Listing',
    'ListingMedia',
    'Favorite',
    'SellerProfile',
    'ListingReport',
    'ModerationAction',
    'ListingDailyStat',
  ];

  const MARKETPLACE_ENUMS = [
    'ListingStatus',
    'ArchiveReason',
    'ListingCondition',
    'Currency',
    'Transmission',
    'FuelType',
    'MediaStatus',
    'SellerKind',
    'ReportReason',
    'ReportStatus',
    'AttributeDataType',
    'ModerationActionType',
  ];

  it('declares every marketplace model and enum', () => {
    const schema = readSchema();

    for (const name of MARKETPLACE_MODELS) {
      expect(schema).toMatch(new RegExp(`model ${name} \\{`));
    }
    for (const name of MARKETPLACE_ENUMS) {
      expect(schema).toMatch(new RegExp(`enum ${name} \\{`));
    }
  });

  it('introduces no out-of-scope domain models', () => {
    const schema = readSchema();
    const models = [...schema.matchAll(/^model (\w+) \{/gm)].map((match) => match[1]);

    expect(new Set(models)).toEqual(new Set(['User', 'Session', ...MARKETPLACE_MODELS]));
    for (const forbidden of [
      'Chat',
      'Message',
      'Order',
      'Payment',
      'Wallet',
      'Subscription',
      'Otp',
    ]) {
      expect(schema).not.toMatch(new RegExp(`model ${forbidden} \\{`));
    }
  });

  it('stores money as atomic units with a nullable, default-free currency', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/priceAtomicUnits\s+BigInt\?/);
    expect(listing).toMatch(/priceCurrency\s+Currency\?/);
    expect(listing).not.toMatch(/priceCurrency\s+Currency\?\s+@default/);
    expect(listing).not.toMatch(/priceMinorUnits/);
  });

  it('declares the trigram index so migrations cannot drop it as drift', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/@@index\(\[searchTitle\(ops: raw\("gin_trgm_ops"\)\)\], type: Gin/);
    expect(listing).toMatch(/map: "Listing_searchTitle_trgm_idx"/);
  });

  it('keeps the search title column wide enough for normalized titles', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/searchTitle\s+String\s+@db\.VarChar\(200\)/);
  });

  it('tracks archive provenance and content approval separately from updatedAt', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/archiveReason\s+ArchiveReason\?/);
    expect(listing).toMatch(/contentUpdatedAt\s+DateTime\s+@default\(now\(\)\)/);
    expect(listing).toMatch(/contentApprovedAt\s+DateTime\?/);
  });

  it('separates upload confirmation from moderation and purge', () => {
    const media = modelBlock(readSchema(), 'ListingMedia');

    expect(media).toMatch(/storageKey\s+String\?\s+@unique/);
    expect(media).toMatch(/uploadedAt\s+DateTime\?/);
    expect(media).toMatch(/purgedAt\s+DateTime\?/);
    expect(media).toMatch(/status\s+MediaStatus\s+@default\(PENDING\)/);
  });

  it('keeps rejection state a paired, status-bound field with a queue index', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/rejectionReason\s+String\?\s+@db\.VarChar\(1000\)/);
    expect(listing).toMatch(/rejectionReasonAt\s+DateTime\?/);
    expect(listing).toMatch(/@@index\(\[status, updatedAt\(sort: Desc\), id\(sort: Desc\)\]\)/);
  });

  it('keeps geography optional so unapproved geography cannot block listings', () => {
    const listing = modelBlock(readSchema(), 'Listing');

    expect(listing).toMatch(/cityId\s+String\?\s+@db\.Uuid/);
    expect(listing).toMatch(/freeZoneId\s+String\?\s+@db\.Uuid/);
  });

  it('protects audit rows with Restrict and media rows with Cascade', () => {
    expect(modelBlock(readSchema(), 'ModerationAction')).toMatch(
      /listing\s+Listing @relation\(fields: \[listingId\], references: \[id\], onDelete: Restrict\)/,
    );
    expect(modelBlock(readSchema(), 'ListingMedia')).toMatch(
      /listing\s+Listing @relation\(fields: \[listingId\], references: \[id\], onDelete: Cascade\)/,
    );
  });

  it('defines back-relations for every listing taxonomy reference', () => {
    const expectations: Array<[string, RegExp]> = [
      ['VehicleCategory', /listings\s+Listing\[\]/],
      ['VehicleType', /listings\s+Listing\[\]/],
      ['VehicleMake', /listings\s+Listing\[\]/],
      ['VehicleModel', /listings\s+Listing\[\]/],
      ['VehicleBodyType', /listings\s+Listing\[\]/],
      ['City', /sellerProfiles\s+SellerProfile\[\]/],
      ['FreeZone', /listings\s+Listing\[\]/],
      ['VehicleAttributeDefinition', /options\s+VehicleAttributeOption\[\]/],
      ['User', /moderationActions\s+ModerationAction\[\]\s+@relation\("AdminModerationActions"\)/],
    ];

    for (const [model, pattern] of expectations) {
      expect(modelBlock(readSchema(), model)).toMatch(pattern);
    }
  });
});

describe('admin moderation migration', () => {
  const sql = readMigration(ADMIN_MODERATION_MIGRATION);

  it('adds the rejection columns and the queue index', () => {
    expect(sql).toContain('ADD COLUMN     "rejectionReason" VARCHAR(1000)');
    expect(sql).toContain('ADD COLUMN     "rejectionReasonAt" TIMESTAMP(3)');
    expect(sql).toContain(
      'CREATE INDEX "Listing_status_updatedAt_id_idx" ON "Listing"("status", "updatedAt" DESC, "id" DESC)',
    );
  });

  it('enforces the rejection pair in SQL, including non-blank reasons', () => {
    expect(sql).toContain('Listing_rejection_fields_match_status');
    expect(sql).toContain(`("status" = 'REJECTED')`);
    expect(sql).toContain(`btrim("rejectionReason") <> ''`);
  });

  it('never drops custom objects such as the trigram index', () => {
    expect(sql).not.toContain('DROP INDEX');
    expect(sql).not.toContain('DROP CONSTRAINT "Listing_searchTitle_trgm_idx"');
    expect(sql).not.toContain('ALTER COLUMN');
  });
});

describe('first migration', () => {
  it('creates both identity tables with the required unique indexes', () => {
    const sql = readMigration();

    expect(sql).toContain('CREATE TABLE "User"');
    expect(sql).toContain('CREATE TABLE "Session"');
    expect(sql).toContain('CREATE UNIQUE INDEX "User_email_key"');
    expect(sql).toContain('CREATE UNIQUE INDEX "Session_tokenHash_key"');
  });

  it('enforces lowercase emails and cascading session cleanup in SQL', () => {
    const sql = readMigration();

    expect(sql).toContain('User_email_lowercase_check');
    expect(sql).toMatch(/CHECK \("email" = lower\("email"\)\)/);
    expect(sql).toContain('ON DELETE CASCADE');
  });

  it('creates the session revocation enum used by the service layer', () => {
    const sql = readMigration();

    expect(sql).toContain('CREATE TYPE "SessionRevocationReason"');
    for (const value of ['LOGOUT', 'ROTATION_REUSE', 'SESSION_LIMIT', 'PASSWORD_CHANGE']) {
      expect(sql).toContain(`'${value}'`);
    }
  });
});

describe('rotation marker migration', () => {
  it('declares ROTATED in the Prisma enum', () => {
    const schema = readSchema();
    const enumBlock = /enum SessionRevocationReason \{([\s\S]*?)\n\}/.exec(schema);

    expect(enumBlock).not.toBeNull();
    expect(enumBlock?.[1]).toMatch(/\bROTATED\b/);
  });

  it('adds ROTATED to the existing enum without recreating it', () => {
    const sql = readMigration(ROTATION_MIGRATION);

    expect(sql).toContain('ALTER TYPE "SessionRevocationReason" ADD VALUE \'ROTATED\'');
    // Additive only: never drop or recreate the type, and never touch tables.
    expect(sql).not.toMatch(/DROP TYPE/i);
    expect(sql).not.toMatch(/CREATE TYPE/i);
    expect(sql).not.toMatch(/DROP TABLE/i);
    expect(sql).not.toMatch(/ALTER TABLE/i);
  });

  it('leaves the initial migration untouched', () => {
    const initial = readMigration();

    expect(initial).not.toContain("'ROTATED'");
  });
});

describe('marketplace migration', () => {
  const sql = readMigration(MARKETPLACE_MIGRATION);

  it('adds the marketplace enums and tables', () => {
    for (const type of ['ListingStatus', 'ArchiveReason', 'Currency', 'MediaStatus']) {
      expect(sql).toContain(`CREATE TYPE "${type}"`);
    }
    for (const table of ['Listing', 'ListingMedia', 'VehicleCategory', 'VehicleMake']) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it('creates the trigram extension and index used by search', () => {
    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    expect(sql).toMatch(
      /CREATE INDEX "Listing_searchTitle_trgm_idx" ON "Listing" USING GIN \("searchTitle" gin_trgm_ops\)/,
    );
  });

  it('enforces the partial unique indexes', () => {
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "ListingMedia_one_primary_per_listing"[\s\S]*WHERE "isPrimary" = true/,
    );
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "ListingReport_one_open_per_reporter"[\s\S]*WHERE status IN \('OPEN', 'UNDER_REVIEW'\)/,
    );
  });

  it('enforces the published expiry invariant in SQL', () => {
    expect(sql).toContain('"Listing_published_requires_expiry"');
    expect(sql).toMatch(/status <> 'PUBLISHED' OR/);
    expect(sql).toMatch(/"expiresAt" > "publishedAt"/);
    expect(sql).toMatch(/"publishedAt" IS NOT NULL/);
  });

  it('enforces the remaining listing invariants', () => {
    expect(sql).toContain('"Listing_attributes_is_object"');
    expect(sql).toContain('"Listing_archive_reason_matches_status"');
    expect(sql).toContain('"Listing_price_atomic_units_non_negative"');
    expect(sql).toContain('"Listing_mileage_km_non_negative"');
  });

  it('does not alter or drop identity objects', () => {
    expect(sql).not.toMatch(/DROP TABLE/i);
    expect(sql).not.toMatch(/DROP TYPE/i);
    expect(sql).not.toMatch(/ALTER TABLE "User"/);
    expect(sql).not.toMatch(/ALTER TABLE "Session"/);
    expect(sql).not.toMatch(/ALTER TYPE "SessionRevocationReason"/);
  });
});

describe('invariant hardening migration', () => {
  const sql = readMigration(HARDENING_MIGRATION);

  it('makes the archive reason bidirectional', () => {
    expect(sql).toContain('DROP CONSTRAINT "Listing_archive_reason_matches_status"');
    expect(sql).toMatch(/CHECK \(\(status = 'ARCHIVED'\) = \("archiveReason" IS NOT NULL\)\)/);
  });

  it('enforces the price/currency pair', () => {
    expect(sql).toContain('ALTER COLUMN "priceCurrency" DROP NOT NULL');
    expect(sql).toContain('"Listing_price_and_currency_pair"');
    expect(sql).toMatch(/CHECK \(\("priceAtomicUnits" IS NULL\) = \("priceCurrency" IS NULL\)\)/);
  });

  it('never drops the trigram index or touches identity objects', () => {
    expect(sql).not.toMatch(/DROP INDEX/i);
    expect(sql).not.toMatch(/DROP TABLE/i);
    expect(sql).not.toMatch(/ALTER TABLE "User"/);
    expect(sql).not.toMatch(/ALTER TABLE "Session"/);
  });
});
