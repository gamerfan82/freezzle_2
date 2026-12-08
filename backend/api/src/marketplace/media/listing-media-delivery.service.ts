import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../../database/prisma.service';
import { ALLOWED_MEDIA_MIME_TYPES } from '../listings/listing.constants';
import { extensionForMimeType } from './media-image';
import { ListingMediaStorageService } from './listing-media-storage.service';

export interface ServableMedia {
  absolutePath: string;
  mimeType: string;
  byteSize: number;
  fileName: string;
  etag: string;
}

/**
 * Decides whether one image may be served publicly.
 *
 * The single query enforces every condition at once — media identity, approval,
 * not purged, a stored object, the listing slug, published status, no soft
 * delete, not expired — so no caller can serve a pending, rejected, purged or
 * hidden image, and every refusal is indistinguishable from a missing one.
 */
@Injectable()
export class ListingMediaDeliveryService {
  private readonly logger = new Logger(ListingMediaDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ListingMediaStorageService,
  ) {}

  async findServableMedia(slug: string, mediaId: string): Promise<ServableMedia | null> {
    const media = await this.prisma.listingMedia.findFirst({
      where: {
        id: mediaId,
        status: 'APPROVED',
        purgedAt: null,
        storageKey: { not: null },
        listing: {
          slug,
          status: 'PUBLISHED',
          deletedAt: null,
          expiresAt: { gt: new Date() },
        },
      },
      select: { id: true, storageKey: true, mimeType: true },
    });

    const storageKey = media?.storageKey;
    if (!media || !storageKey) return null;

    // A row whose stored MIME is outside the accepted set is never served.
    const extension = extensionForMimeType(media.mimeType);
    if (!ALLOWED_MEDIA_MIME_TYPES.includes(media.mimeType) || !extension) {
      this.logger.warn(`Refusing to serve media ${media.id} with type ${media.mimeType}`);
      return null;
    }

    const file = await this.storage.stat(storageKey).catch((error: unknown) => {
      this.logger.warn(
        `Could not inspect media file ${storageKey}: ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    });
    if (!file) {
      this.logger.warn(`Media file is missing for ${media.id} (${storageKey})`);
      return null;
    }

    return {
      absolutePath: file.absolutePath,
      mimeType: media.mimeType,
      byteSize: file.byteSize,
      fileName: `${media.id}.${extension}`,
      // Stable across restarts and independent of the storage location.
      etag: `"media-${media.id}"`,
    };
  }
}
