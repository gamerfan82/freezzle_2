import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../../database/prisma.service';
import { ALLOWED_MEDIA_MIME_TYPES } from '../listings/listing.constants';
import { extensionForMimeType } from './media-image';
import { ListingMediaStorageService } from './listing-media-storage.service';

export interface AdminMediaFile {
  absolutePath: string;
  mimeType: string;
  byteSize: number;
  fileName: string;
}

/**
 * Admin-only media delivery.
 *
 * Unlike the public delivery service this ignores the media status and the
 * listing's visibility: a moderator must be able to inspect pending and rejected
 * images. It never ignores purge state or a vanished file — there is nothing to
 * review behind either.
 */
@Injectable()
export class AdminMediaDeliveryService {
  private readonly logger = new Logger(AdminMediaDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ListingMediaStorageService,
  ) {}

  async findReviewableMedia(mediaId: string): Promise<AdminMediaFile | null> {
    const media = await this.prisma.listingMedia.findUnique({
      where: { id: mediaId },
      select: { id: true, storageKey: true, mimeType: true, purgedAt: true },
    });

    if (!media || media.purgedAt !== null || !media.storageKey) return null;

    const extension =
      ALLOWED_MEDIA_MIME_TYPES.includes(media.mimeType) && extensionForMimeType(media.mimeType);
    if (!extension) {
      this.logger.warn(`Refusing to serve admin media ${media.id} with type ${media.mimeType}`);
      return null;
    }

    const file = await this.storage.stat(media.storageKey).catch((error: unknown) => {
      this.logger.warn(
        `Could not inspect admin media file for ${media.id}: ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    });
    if (!file) {
      this.logger.warn(`Admin media file is missing for ${media.id}`);
      return null;
    }

    return {
      absolutePath: file.absolutePath,
      mimeType: media.mimeType,
      byteSize: file.byteSize,
      fileName: `${media.id}.${extension}`,
    };
  }
}
