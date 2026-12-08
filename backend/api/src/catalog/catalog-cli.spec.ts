import {
  CATALOG_CLI_USAGE,
  CatalogCliUsageError,
  CatalogTargetPolicyError,
  describeCatalogTarget,
  parseCatalogCliArgs,
  resolveCatalogTarget,
} from './catalog-cli';

/**
 * Pure CLI contract tests: no database, no Prisma client, no process.argv.
 */

const VALID_URL = 'postgresql://freezzle:secret@localhost:5432/freezzle?schema=public';

function parse(...argv: string[]) {
  return parseCatalogCliArgs(argv);
}

function resolve(url: string | undefined, nodeEnv?: string, allowProduction = false) {
  return resolveCatalogTarget(url, { nodeEnv, allowProduction });
}

describe('argument parsing', () => {
  it('accepts the dry-run invocation', () => {
    expect(parse('--dry-run')).toEqual({ mode: 'dry-run', allowProduction: false });
  });

  it('rejects a real import without --yes', () => {
    expect(() => parse()).toThrow(CatalogCliUsageError);
    expect(() => parse()).toThrow(/requires an explicit --yes/);
  });

  it('accepts a real import with --yes', () => {
    expect(parse('--yes')).toEqual({ mode: 'import', allowProduction: false });
  });

  it('accepts the production override alongside either mode', () => {
    expect(parse('--allow-production', '--dry-run')).toEqual({
      mode: 'dry-run',
      allowProduction: true,
    });
    expect(parse('--yes', '--allow-production')).toEqual({
      mode: 'import',
      allowProduction: true,
    });
  });

  it('rejects unknown arguments', () => {
    for (const argument of ['--force', 'positional', '--no-write']) {
      expect(() => parse(argument)).toThrow(CatalogCliUsageError);
      expect(() => parse(argument)).toThrow(/Unknown or malformed argument/);
    }
  });

  it('rejects malformed dry-run flags', () => {
    for (const argument of ['--dryrun', '--dry_run', '--dry-run=true', '-dry-run', '--DRY-RUN']) {
      expect(() => parse(argument)).toThrow(CatalogCliUsageError);
    }
  });

  it('rejects contradictory flags', () => {
    expect(() => parse('--dry-run', '--yes')).toThrow(/cannot be combined/);
    expect(() => parse('--yes', '--dry-run')).toThrow(/cannot be combined/);
  });

  it('rejects duplicated flags', () => {
    expect(() => parse('--yes', '--yes')).toThrow(/more than once/);
    expect(() => parse('--dry-run', '--dry-run')).toThrow(/more than once/);
  });

  it('documents both supported commands', () => {
    expect(CATALOG_CLI_USAGE).toContain('npm run catalog:dry-run');
    expect(CATALOG_CLI_USAGE).toContain('npm run catalog:import -- --yes');
  });
});

describe('target policy', () => {
  it('accepts localhost with an explicit public schema', () => {
    expect(resolve(VALID_URL)).toEqual({
      host: 'localhost',
      port: 5432,
      database: 'freezzle',
      schema: 'public',
    });
  });

  it('accepts 127.0.0.1 with the default public schema', () => {
    expect(resolve('postgresql://freezzle:pw@127.0.0.1:5432/freezzle')).toEqual({
      host: '127.0.0.1',
      port: 5432,
      database: 'freezzle',
      schema: 'public',
    });
  });

  it('accepts the IPv6 loopback host', () => {
    expect(resolve('postgresql://freezzle:pw@[::1]:5432/freezzle?schema=public').host).toBe('::1');
  });

  it('rejects remote hosts', () => {
    for (const host of ['db.example.com', '10.0.0.5', 'localhost.example.com', '0.0.0.0']) {
      expect(() => resolve(`postgresql://u:p@${host}:5432/freezzle`)).toThrow(
        CatalogTargetPolicyError,
      );
    }
  });

  it('rejects other ports', () => {
    for (const port of ['5433', '6543', '1']) {
      expect(() => resolve(`postgresql://u:p@localhost:${port}/freezzle`)).toThrow(
        CatalogTargetPolicyError,
      );
    }
  });

  it('rejects other database names, including the test database', () => {
    for (const database of ['freezzle_test', 'postgres', 'freezzle_prod', 'FREZZLE']) {
      expect(() => resolve(`postgresql://u:p@localhost:5432/${database}`)).toThrow(
        CatalogTargetPolicyError,
      );
    }
    expect(() => resolve('postgresql://u:p@localhost:5432/freezzle_test')).toThrow(
      /only targets "freezzle"/,
    );
  });

  it('rejects non-public and extra-path schemas', () => {
    expect(() => resolve('postgresql://u:p@localhost:5432/freezzle?schema=staging')).toThrow(
      /only targets the "public" schema/,
    );
    expect(() => resolve('postgresql://u:p@localhost:5432/freezzle/extra')).toThrow(
      CatalogTargetPolicyError,
    );
  });

  it('rejects NODE_ENV=production without the override', () => {
    expect(() => resolve(VALID_URL, 'production')).toThrow(/NODE_ENV=production/);
    expect(resolve(VALID_URL, 'production', true).database).toBe('freezzle');
  });

  it('rejects NODE_ENV=test unconditionally', () => {
    expect(() => resolve(VALID_URL, 'test')).toThrow(/NODE_ENV=test/);
    expect(() => resolve(VALID_URL, 'test', true)).toThrow(/NODE_ENV=test/);
  });

  it('rejects a missing or malformed DATABASE_URL', () => {
    expect(() => resolve(undefined)).toThrow(/DATABASE_URL is not set/);
    expect(() => resolve('')).toThrow(/DATABASE_URL is not set/);
    expect(() => resolve('not a url')).toThrow(/not a valid PostgreSQL URL/);
    expect(() => resolve('mysql://u:p@localhost:5432/freezzle')).toThrow(/postgresql:\/\//);
  });

  it('never includes credentials in the target or its description', () => {
    const target = resolve(VALID_URL);
    const description = describeCatalogTarget(target);

    expect(JSON.stringify(target)).not.toContain('secret');
    expect(description).toBe('localhost:5432/freezzle (schema public)');
    expect(description).not.toContain('freezzle:secret');
  });

  it('does not echo the URL in rejection messages', () => {
    try {
      resolve('postgresql://admin:topsecret@db.example.com:5432/freezzle');
      throw new Error('expected a rejection');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain('topsecret');
      expect(message).not.toContain('admin');
    }
  });
});
