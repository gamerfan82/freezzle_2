/* eslint-disable no-console -- this is a CLI report, its output is the product. */
/**
 * Catalog bootstrap CLI.
 *
 *   npm run catalog:dry-run            # validate + report, writes nothing
 *   npm run catalog:import -- --yes    # insert the approved dataset
 *
 * Requires a build first (`npm run build`) because it runs the compiled file,
 * exactly like `media:orphans`. It never runs from application startup.
 *
 * Safety (P4-04.6.2):
 * - arguments are parsed strictly; unknown, malformed, duplicated or
 *   contradictory flags fail before any database client exists;
 * - a real import requires `--yes`;
 * - the target must be the local development database: localhost on port 5432,
 *   database `freezzle`, schema `public`; remote hosts, other ports, other
 *   databases (including `freezzle_test`) and other schemas are refused;
 * - `NODE_ENV=production` is refused unless `--allow-production` is passed, and
 *   `NODE_ENV=test` is always refused;
 * - the resolved target is printed (host, port, database, schema) without
 *   credentials before PrismaClient is constructed;
 * - the run is one transaction, so a conflict or failure leaves no rows behind.
 */
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { resolve } from 'node:path';

import {
  CATALOG_CLI_USAGE,
  CatalogCliUsageError,
  CatalogTargetPolicyError,
  type CatalogCliOptions,
  type CatalogTarget,
  describeCatalogTarget,
  parseCatalogCliArgs,
  resolveCatalogTarget,
} from '../catalog/catalog-cli';
import {
  CATALOG_ENTITIES,
  CatalogImportConflictError,
  CatalogImportRaceError,
  bootstrapCatalog,
  type CatalogEntity,
  type CatalogImportResult,
} from '../catalog/catalog-import';
import { CatalogDatasetError, loadCatalogDataset } from '../catalog/catalog.dataset';

config({ path: resolve(__dirname, '..', '..', '.env'), quiet: true });

const ENTITY_LABELS: Record<CatalogEntity, string> = {
  category: 'categories',
  bodyType: 'body types',
  make: 'makes',
  model: 'models',
  province: 'provinces',
  city: 'cities',
};

async function main(): Promise<void> {
  const options = readOptions();
  if (!options) return;

  // Resolved from the effective environment: an exported DATABASE_URL wins
  // over apps/api/.env, which dotenv has already loaded.
  const target = readTarget(options);
  if (!target) return;

  // Dataset validation and target validation both happen before PrismaClient,
  // so an invalid invocation can never open a connection.
  const dataset = loadCatalogDataset();

  console.log(`Dataset:  ${dataset.manifest.datasetVersion}`);
  console.log(`Source:   ${dataset.manifest.sources.sci.filename}`);
  console.log(`Checksum: sha256 ${dataset.manifest.sources.sci.sha256}`);
  console.log(`Target:   ${describeCatalogTarget(target)}`);
  console.log(
    `Mode:     ${options.mode === 'dry-run' ? 'dry run (no writes)' : 'import (committed, confirmed with --yes)'}`,
  );

  const prisma = new PrismaClient();

  try {
    const result = await bootstrapCatalog(prisma, dataset, {
      dryRun: options.mode === 'dry-run',
    });
    printResult(result);

    if (result.conflicts.length > 0) {
      process.exitCode = 1;
      return;
    }

    if (options.mode === 'import') {
      console.log('\nImport complete: dataset rows are present and unchanged.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

function readOptions(): CatalogCliOptions | null {
  try {
    return parseCatalogCliArgs(process.argv.slice(2));
  } catch (error) {
    if (error instanceof CatalogCliUsageError) {
      console.error(`Catalog CLI error: ${error.message}`);
      console.error('');
      console.error(CATALOG_CLI_USAGE);
      process.exitCode = 1;
      return null;
    }
    throw error;
  }
}

function readTarget(options: CatalogCliOptions): CatalogTarget | null {
  try {
    return resolveCatalogTarget(process.env.DATABASE_URL, {
      nodeEnv: process.env.NODE_ENV,
      allowProduction: options.allowProduction,
    });
  } catch (error) {
    if (error instanceof CatalogTargetPolicyError) {
      console.error(`Catalog CLI refused this run: ${error.message}`);
      console.error('Nothing was written and no database connection was opened.');
      process.exitCode = 1;
      return null;
    }
    throw error;
  }
}

function printResult(result: CatalogImportResult): void {
  console.log('');
  console.log(`${result.dryRun ? 'Planned inserts' : 'Inserted'} / unchanged:`);

  for (const entity of CATALOG_ENTITIES) {
    const counts = result.counts[entity];
    console.log(
      `  ${ENTITY_LABELS[entity].padEnd(11)} ${String(counts.inserted).padStart(5)} / ${String(
        counts.unchanged,
      ).padStart(5)}`,
    );
  }

  if (result.conflicts.length === 0) return;

  console.log('');
  console.log(`Conflicts: ${result.conflicts.length} existing record(s) differ from the dataset`);
  for (const conflict of result.conflicts) {
    console.log(`  ${conflict.entity} ${conflict.key}`);
    for (const field of conflict.fields) {
      console.log(
        `    ${field.field}: dataset=${JSON.stringify(field.expected)} database=${JSON.stringify(field.actual)}`,
      );
    }
  }
  console.log('');
  if (result.dryRun) {
    console.log('Resolve every conflict before running the import; nothing was written.');
  }
}

void main().catch((error: unknown) => {
  if (error instanceof CatalogImportConflictError) {
    console.error(error.message);
  } else if (error instanceof CatalogImportRaceError) {
    console.error(error.message);
  } else if (error instanceof CatalogDatasetError) {
    console.error(error.message);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
