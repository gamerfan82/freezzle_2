/**
 * Strict CLI contract for the catalog bootstrap command (P4-04.6.2).
 *
 * Kept free of `process`, filesystem and Prisma access so the rules can be
 * unit-tested without a database:
 * - only `--dry-run`, `--yes` and `--allow-production` exist; anything else is
 *   rejected, including near-misses such as `--dryrun` or `--dry-run=true`;
 * - a real import requires `--yes`, a dry run does not;
 * - the target must be the approved local development database: localhost on
 *   port 5432, database `freezzle`, schema `public`.
 *
 * Nothing here prints or stores credentials; consumers only receive the
 * host/port/database/schema of the resolved target.
 */

export type CatalogCliMode = 'dry-run' | 'import';

export interface CatalogCliOptions {
  mode: CatalogCliMode;
  /** `--allow-production` bypasses only the NODE_ENV=production refusal. */
  allowProduction: boolean;
}

export interface CatalogTarget {
  host: string;
  port: number;
  database: string;
  schema: string;
}

export class CatalogCliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CatalogCliUsageError';
  }
}

export class CatalogTargetPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CatalogTargetPolicyError';
  }
}

export const CATALOG_CLI_USAGE = `Usage:
  npm run catalog:dry-run                 validate and report; writes nothing
  npm run catalog:import -- --yes         insert the approved dataset

Options:
  --dry-run            select dry-run mode (already implied by catalog:dry-run)
  --yes                confirm a real import (required for write mode)
  --allow-production   allow NODE_ENV=production; the local target allow-list still applies

The target is always DATABASE_URL: localhost/127.0.0.1/::1 on port 5432,
database "freezzle", schema "public".`;

const FLAGS = new Set(['--dry-run', '--yes', '--allow-production']);

/**
 * Parses argv into a mode. Throws `CatalogCliUsageError` for every invocation
 * the command does not support; the message is printed with the usage block.
 */
export function parseCatalogCliArgs(argv: readonly string[]): CatalogCliOptions {
  const seen = new Set<string>();
  for (const argument of argv) {
    if (!FLAGS.has(argument)) {
      throw new CatalogCliUsageError(
        `Unknown or malformed argument "${argument}". Supported arguments are --dry-run, --yes and --allow-production.`,
      );
    }
    if (seen.has(argument)) {
      throw new CatalogCliUsageError(`Argument "${argument}" was provided more than once.`);
    }
    seen.add(argument);
  }

  const dryRun = seen.has('--dry-run');
  const confirmed = seen.has('--yes');

  if (dryRun && confirmed) {
    throw new CatalogCliUsageError('--dry-run and --yes cannot be combined.');
  }

  if (!dryRun && !confirmed) {
    throw new CatalogCliUsageError(
      'A real import writes data and requires an explicit --yes. Use "npm run catalog:dry-run" to preview.',
    );
  }

  return {
    mode: dryRun ? 'dry-run' : 'import',
    allowProduction: seen.has('--allow-production'),
  };
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const LOCAL_PORT = 5432;
const DATABASE_NAME = 'freezzle';
const SCHEMA_NAME = 'public';

/**
 * Resolves and validates the effective DATABASE_URL. Called with the value
 * after dotenv loading, so an exported variable still wins over `.env`.
 *
 * Rejects remote hosts, other ports, other databases (including
 * `freezzle_test`), other schemas, malformed URLs, NODE_ENV=production without
 * `--allow-production`, and every run under NODE_ENV=test.
 */
export function resolveCatalogTarget(
  databaseUrl: string | undefined,
  options: { nodeEnv?: string; allowProduction: boolean },
): CatalogTarget {
  if (options.nodeEnv === 'test') {
    throw new CatalogTargetPolicyError(
      'Refusing to run the catalog CLI with NODE_ENV=test: the importer is restricted to the local "freezzle" development database.',
    );
  }

  if (options.nodeEnv === 'production' && !options.allowProduction) {
    throw new CatalogTargetPolicyError(
      'Refusing to run the catalog CLI with NODE_ENV=production. Pass --allow-production only after checking the resolved local target.',
    );
  }

  if (!databaseUrl) {
    throw new CatalogTargetPolicyError(
      'DATABASE_URL is not set. Copy .env.example to .env and configure it.',
    );
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new CatalogTargetPolicyError('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new CatalogTargetPolicyError(
      'DATABASE_URL must use the postgresql:// (or postgres://) scheme.',
    );
  }

  const host = normalizeHost(url.hostname);
  if (!LOCAL_HOSTS.has(host)) {
    throw new CatalogTargetPolicyError(
      `Refusing a non-local target host "${host || '(empty)'}". Only localhost, 127.0.0.1 and ::1 are allowed.`,
    );
  }

  // An omitted port is PostgreSQL's default; anything else must be exactly 5432.
  const port = url.port === '' ? LOCAL_PORT : Number(url.port);
  if (!Number.isInteger(port) || port !== LOCAL_PORT) {
    throw new CatalogTargetPolicyError(
      `Refusing port ${url.port || '(invalid)'}. The catalog CLI only targets port ${LOCAL_PORT}.`,
    );
  }

  const rawPath = url.pathname.replace(/^\//, '');
  let database: string;
  try {
    database = decodeURIComponent(rawPath);
  } catch {
    throw new CatalogTargetPolicyError('DATABASE_URL contains an invalid database name.');
  }

  if (database !== DATABASE_NAME) {
    throw new CatalogTargetPolicyError(
      `Refusing database "${database || '(empty)'}". The catalog CLI only targets "${DATABASE_NAME}".`,
    );
  }

  const schema = url.searchParams.get('schema') ?? SCHEMA_NAME;
  if (schema !== SCHEMA_NAME) {
    throw new CatalogTargetPolicyError(
      `Refusing schema "${schema}". The catalog CLI only targets the "${SCHEMA_NAME}" schema.`,
    );
  }

  return { host, port, database, schema };
}

/** Formats the resolved target without credentials. */
export function describeCatalogTarget(target: CatalogTarget): string {
  const host = target.host.includes(':') ? `[${target.host}]` : target.host;
  return `${host}:${target.port}/${target.database} (schema ${target.schema})`;
}

function normalizeHost(hostname: string): string {
  const lower = hostname.toLowerCase();
  if (lower.startsWith('[') && lower.endsWith(']')) return lower.slice(1, -1);
  return lower;
}
