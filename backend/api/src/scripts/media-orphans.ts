/* eslint-disable no-console -- this is a CLI report, its output is the product. */
/**
 * Development-only inspection of local media storage.
 *
 * Reports (never silently repairs):
 * - files on disk that no `ListingMedia` row references, older than one hour;
 * - rows whose stored file is missing.
 *
 * Run after a build:
 *   node dist/scripts/media-orphans.js [--delete]
 *
 * `--delete` removes only old orphan files whose key matches the storage-key
 * layout and resolves inside the configured root. It never deletes a file that
 * a row still references, and nothing runs automatically at application start.
 */
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { resolveMediaStorageDir } from '../config/configuration';
import { MEDIA_STORAGE_KEY_PATTERN } from '../marketplace/media/listing-media-storage.service';

config({ path: resolve(__dirname, '..', '..', '.env'), quiet: true });

const ORPHAN_GRACE_MS = 60 * 60 * 1000;

function keyFor(root: string, absolutePath: string): string {
  return absolutePath
    .slice(root.length + 1)
    .split(sep)
    .join('/');
}

function walk(root: string, directory: string, keys: string[]): void {
  if (!existsSync(directory)) return;

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(root, absolutePath, keys);
    } else if (entry.isFile()) {
      keys.push(keyFor(root, absolutePath));
    }
  }
}

async function main(): Promise<void> {
  const shouldDelete = process.argv.includes('--delete');
  const root = resolveMediaStorageDir(process.env.MEDIA_STORAGE_DIR);
  const prisma = new PrismaClient();

  try {
    console.log(`Storage root: ${root}`);

    const rows = await prisma.listingMedia.findMany({
      where: { storageKey: { not: null } },
      select: { id: true, storageKey: true },
    });
    const referenced = new Set(rows.map((row) => row.storageKey as string));

    const keys: string[] = [];
    walk(root, join(root, 'listings'), keys);

    const cutoff = Date.now() - ORPHAN_GRACE_MS;
    const orphanKeys = keys.filter((key) => {
      if (referenced.has(key)) return false;
      try {
        return statSync(join(root, ...key.split('/'))).mtimeMs < cutoff;
      } catch {
        return false;
      }
    });

    const missingRows = rows.filter(
      (row) => !existsSync(join(root, ...(row.storageKey as string).split('/'))),
    );

    console.log(`Files on disk: ${keys.length}`);
    console.log(`Orphan files older than 1h: ${orphanKeys.length}`);
    for (const key of orphanKeys) console.log(`  ${key}`);

    console.log(`Rows without a stored file: ${missingRows.length}`);
    for (const row of missingRows) console.log(`  ${row.id} -> ${row.storageKey}`);

    if (shouldDelete && orphanKeys.length > 0) {
      let deleted = 0;
      for (const key of orphanKeys) {
        if (!MEDIA_STORAGE_KEY_PATTERN.test(key)) {
          console.warn(`  skipped (unsafe key): ${key}`);
          continue;
        }
        const absolutePath = resolve(root, ...key.split('/'));
        if (!absolutePath.startsWith(root + sep)) {
          console.warn(`  skipped (outside root): ${key}`);
          continue;
        }
        try {
          unlinkSync(absolutePath);
          deleted += 1;
        } catch (error) {
          console.error(
            `  failed to delete ${key}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      console.log(`Deleted ${deleted} orphan file(s).`);
    } else if (orphanKeys.length > 0) {
      console.log('Nothing deleted. Re-run with --delete to remove the orphan files listed above.');
    }

    if (missingRows.length > 0) {
      console.log('Rows without files were left untouched: they need manual investigation.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
