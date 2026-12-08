import { Injectable, Logger } from '@nestjs/common';
import type { ListingMedia } from '@prisma/client';

import { ListingMediaService } from '../listings/listing-media.service';
import { MediaPolicyViolationError } from '../marketplace.errors';
import { ListingMediaStorageService } from './listing-media-storage.service';
import { validateImageBuffer } from './media-image';

/**
 * Multipart file shape this service needs.
 *
 * Multer's `Express.Multer.File` satisfies it structurally; a narrow interface
 * keeps the service testable without an HTTP layer.
 */
export interface UploadedImageFile {
  buffer: Buffer;
  mimetype?: string;
  originalname?: string;
  size?: number;
}

/**
 * Orchestrates one seller upload: validate the bytes, write the file, then let
 * the domain create the row.
 *
 * The file is written before the database insert so a row never references a
 * missing object; if the insert fails for any reason (ownership, listing state,
 * image-count limit, database error) the file is removed again and the original
 * domain error is rethrown so the HTTP status stays correct.
 */
@Injectable()
export class ListingMediaUploadService {
  private readonly logger = new Logger(ListingMediaUploadService.name);

  constructor(
    private readonly media: ListingMediaService,
    private readonly storage: ListingMediaStorageService,
  ) {}

  async upload(
    listingId: string,
    sellerId: string,
    file?: UploadedImageFile | null,
  ): Promise<ListingMedia> {
    if (!file?.buffer || file.buffer.length === 0) {
      throw new MediaPolicyViolationError('MEDIA_FILE_REQUIRED', 'An image file is required');
    }

    // Content decides everything: filename and declared MIME are ignored.
    const image = validateImageBuffer(file.buffer);
    const storageKey = this.storage.buildStorageKey(listingId, image.extension);

    await this.storage.save(storageKey, file.buffer);

    try {
      return await this.media.addMedia(listingId, sellerId, {
        storageKey,
        mimeType: image.mimeType,
        byteSize: image.byteSize,
        width: image.width,
        height: image.height,
      });
    } catch (error) {
      const cleaned = await this.storage.remove(storageKey);
      if (!cleaned) {
        this.logger.error(
          `Upload failed after the file was written; the file could not be removed: ${storageKey}`,
        );
      }
      throw error;
    }
  }
}
