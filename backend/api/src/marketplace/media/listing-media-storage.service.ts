import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { constants as fsConstants, type Stats } from 'node:fs';
import { access, mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, resolve, sep } from 'node:path';

import { AppConfigService } from '../../config/app-config.service';
import { MediaStorageError } from '../marketplace.errors';

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/**
 * The only storage-key shape ever produced or accepted:
 * `listings/<listingId>/<uuid>.<ext>`.
 *
 * Everything else — absolute paths, drive letters, `..`, backslashes, NUL
 * bytes, other prefixes, unexpected filenames — is rejected before it reaches
 * the filesystem.
 */
export const MEDIA_STORAGE_KEY_PATTERN = new RegExp(
  `^listings/${UUID_PATTERN}/${UUID_PATTERN}\\.(?:jpg|png|webp)$`,
);

const LISTING_ID_PATTERN = new RegExp(`^${UUID_PATTERN}$`);
const EXTENSIONS = ['jpg', 'png', 'webp'] as const;

export interface StoredFileInfo {
  /** Absolute path, only ever handed to `createReadStream` inside the API. */
  absolutePath: string;
  byteSize: number;
  modifiedAt: Date;
}

/**
 * Permanent local image storage.
 *
 * Files live outside any statically served directory, under a configurable
 * root, in one subdirectory per listing. Writes go through a uniquely named
 * `.part` file and an atomic rename on the same volume, so a crash can never
 * leave a truncated file under a key that the database already references.
 */
@Injectable()
export class ListingMediaStorageService implements OnModuleInit {
  private readonly logger = new Logger(ListingMediaStorageService.name);
  private readonly storageRoot: string;

  constructor(config: AppConfigService) {
    this.storageRoot = resolve(config.mediaStorageDir);
  }

  /** Absolute storage root. Exposed for diagnostics and the orphan utility. */
  get root(): string {
    return this.storageRoot;
  }

  /**
   * Creates the root and proves it is writable. A misconfigured directory must
   * fail at startup, not on the first seller upload.
   */
  async onModuleInit(): Promise<void> {
    const probePath = resolve(this.storageRoot, `.write-probe-${randomUUID()}`);

    try {
      await mkdir(this.storageRoot, { recursive: true });
      await access(this.storageRoot, fsConstants.W_OK);
      await writeFile(probePath, 'ok', { flag: 'wx' });
      await unlink(probePath);
    } catch (error) {
      throw new Error(
        `Media storage directory is not usable (${this.storageRoot}): ` +
          `${error instanceof Error ? error.message : String(error)}. ` +
          'Set MEDIA_STORAGE_DIR to a writable directory.',
      );
    }
  }

  /** Builds a new unpredictable key for one listing and file extension. */
  buildStorageKey(listingId: string, extension: string): string {
    if (!LISTING_ID_PATTERN.test(listingId)) {
      throw new MediaStorageError('INVALID_STORAGE_KEY', 'Invalid listing id for media storage');
    }
    if (!(EXTENSIONS as readonly string[]).includes(extension)) {
      throw new MediaStorageError('INVALID_STORAGE_KEY', 'Invalid media file extension');
    }

    return `listings/${listingId}/${randomUUID()}.${extension}`;
  }

  /**
   * Validates a database-held key and resolves it inside the storage root.
   *
   * Throws `MediaStorageError('INVALID_STORAGE_KEY')` for anything that is not
   * a canonical relative key, including values that would escape the root.
   */
  resolvePath(storageKey: string): string {
    if (typeof storageKey !== 'string' || storageKey.length === 0) {
      throw invalidKey('Storage key is empty');
    }
    if (isAbsolute(storageKey) || /^[a-zA-Z]:/.test(storageKey)) {
      throw invalidKey('Storage key must be relative');
    }
    if (storageKey.includes('\\')) {
      throw invalidKey('Storage key must use forward slashes');
    }
    if (storageKey.includes('\0')) {
      throw invalidKey('Storage key must not contain NUL bytes');
    }
    if (
      storageKey.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')
    ) {
      throw invalidKey('Storage key must not contain empty or relative segments');
    }
    if (!MEDIA_STORAGE_KEY_PATTERN.test(storageKey)) {
      throw invalidKey('Storage key does not match the expected layout');
    }

    const absolutePath = resolve(this.storageRoot, ...storageKey.split('/'));
    if (!absolutePath.startsWith(this.storageRoot + sep)) {
      throw invalidKey('Storage key resolves outside the storage root');
    }

    return absolutePath;
  }

  /** Writes the validated bytes for `storageKey`. Throws on any filesystem error. */
  async save(storageKey: string, bytes: Buffer): Promise<void> {
    const absolutePath = this.resolvePath(storageKey);
    const directory = dirname(absolutePath);
    const temporaryPath = resolve(directory, `.${basename(absolutePath)}.part`);

    try {
      await mkdir(directory, { recursive: true });
      await writeFile(temporaryPath, bytes, { flag: 'wx' });
      await rename(temporaryPath, absolutePath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw new MediaStorageError('STORAGE_FAILURE', 'Could not store the uploaded image', error);
    }
  }

  /**
   * Deletes the file for a key.
   *
   * Returns `true` when the file is gone (including a missing file, which is a
   * successful outcome), `false` when the key was unsafe or the deletion failed.
   * Never throws, so a cleanup problem cannot mask an already committed
   * database change.
   */
  async remove(storageKey: string): Promise<boolean> {
    let absolutePath: string;

    try {
      absolutePath = this.resolvePath(storageKey);
    } catch (error) {
      this.logger.warn(
        `Refusing to delete an unsafe media storage key: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }

    try {
      await unlink(absolutePath);
      return true;
    } catch (error) {
      if (isErrnoCode(error, 'ENOENT')) return true;

      this.logger.error(
        `Could not delete media file "${storageKey}": ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  /** File metadata, or `null` when the file is missing. Throws for unsafe keys. */
  async stat(storageKey: string): Promise<StoredFileInfo | null> {
    const absolutePath = this.resolvePath(storageKey);

    let stats: Stats;
    try {
      stats = await stat(absolutePath);
    } catch (error) {
      if (isErrnoCode(error, 'ENOENT')) return null;
      throw new MediaStorageError('STORAGE_FAILURE', 'Could not read the stored image', error);
    }

    if (!stats.isFile()) return null;

    return { absolutePath, byteSize: stats.size, modifiedAt: stats.mtime };
  }
}

function invalidKey(message: string): MediaStorageError {
  return new MediaStorageError('INVALID_STORAGE_KEY', message);
}

function isErrnoCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' && error !== null && (error as NodeJS.ErrnoException).code === code
  );
}
