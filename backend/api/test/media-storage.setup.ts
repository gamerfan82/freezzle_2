import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

/**
 * Isolated, throwaway media storage for tests.
 *
 * Runs before `env.setup.ts`/`int.env.ts` and sets the variable unconditionally,
 * so a developer's local `.env` (`var/uploads`) can never be used by a test run:
 * uploads and deletions in tests must not touch real development images.
 */
const storageDir = mkdtempSync(join(tmpdir(), 'freezzle-media-tests-'));

if (resolve(storageDir).startsWith(resolve(process.cwd()) + sep)) {
  throw new Error(`Test media directory must live outside the repository (got ${storageDir})`);
}

process.env.MEDIA_STORAGE_DIR = storageDir;

process.on('exit', () => {
  try {
    rmSync(storageDir, { recursive: true, force: true });
  } catch {
    // Best effort: a leftover temp directory must never fail a test run.
  }
});
