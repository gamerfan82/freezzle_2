import { Injectable } from '@nestjs/common';
import type { Listing, ListingMedia, Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { ListingStateError, MediaPolicyViolationError } from '../marketplace.errors';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_BYTES,
  MAX_MEDIA_PER_LISTING,
} from './listing.constants';

const MEDIA_EDITABLE_STATUSES: ReadonlyArray<Listing['status']> = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'REJECTED',
  'ARCHIVED',
];

/**
 * Statuses in which the primary image may be switched.
 *
 * Stricter than {@link MEDIA_EDITABLE_STATUSES}: an archived listing is frozen,
 * so its hero cannot be changed either, even though adding or removing a
 * pending image is still allowed there.
 */
const PRIMARY_EDITABLE_STATUSES: ReadonlyArray<Listing['status']> = MEDIA_EDITABLE_STATUSES.filter(
  (status) => status !== 'ARCHIVED',
);

/**
 * Statuses in which a new image may be uploaded.
 *
 * An archived listing is immutable and sold listings are frozen, so neither can
 * receive new images. Removing an image still follows
 * {@link MEDIA_EDITABLE_STATUSES}, so an archived listing can shed a pending
 * image it already had.
 */
const MEDIA_ADD_STATUSES: ReadonlyArray<Listing['status']> = MEDIA_EDITABLE_STATUSES.filter(
  (status) => status !== 'ARCHIVED',
);

export interface AddMediaInput {
  storageKey: string;
  mimeType: string;
  byteSize: number;
  width?: number | null;
  height?: number | null;
}

/**
 * Media lifecycle.
 *
 * A row is created only after an upload is confirmed (`uploadedAt` set), so an
 * abandoned presign is distinguishable from a completed upload waiting for
 * moderation. Nothing here deletes by age: moderation waiting time never
 * causes a valid upload to be removed.
 *
 * There is no per-image moderation here (P4-UNIFIED). A new photo is `PENDING`
 * until the whole listing is approved; approval lives in
 * `ListingPublicationService.approve`.
 */
@Injectable()
export class ListingMediaService {
  constructor(private readonly prisma: PrismaService) {}

  async addMedia(listingId: string, sellerId: string, input: AddMediaInput): Promise<ListingMedia> {
    if (!ALLOWED_MEDIA_MIME_TYPES.includes(input.mimeType)) {
      throw new MediaPolicyViolationError(
        'UNEXPECTED_MEDIA_STATUS',
        `Unsupported media type: ${input.mimeType}`,
      );
    }
    if (!Number.isInteger(input.byteSize) || input.byteSize <= 0) {
      throw new MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', 'Invalid media size');
    }
    if (input.byteSize > MAX_MEDIA_BYTES) {
      throw new MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', 'Media file is too large');
    }

    return this.prisma.$transaction(async (tx) => {
      const listing = await lockOwnedListing(tx, listingId, sellerId);

      if (!MEDIA_ADD_STATUSES.includes(listing.status)) {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Media cannot be added to a listing in status ${listing.status}`,
        );
      }

      const [count, primaryCount] = await Promise.all([
        tx.listingMedia.count({ where: { listingId } }),
        tx.listingMedia.count({ where: { listingId, isPrimary: true } }),
      ]);
      if (count >= MAX_MEDIA_PER_LISTING) {
        throw new MediaPolicyViolationError(
          'UNEXPECTED_MEDIA_STATUS',
          `A listing may not have more than ${MAX_MEDIA_PER_LISTING} images`,
        );
      }

      const media = await tx.listingMedia.create({
        data: {
          listingId,
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          byteSize: input.byteSize,
          width: input.width ?? null,
          height: input.height ?? null,
          status: 'PENDING',
          // The first image of a listing is its hero, even while it is still
          // awaiting review: no listing could ever satisfy the submission
          // policy otherwise. The `FOR UPDATE` lock taken above serialises
          // concurrent uploads for this listing, so two first uploads cannot
          // both observe zero primaries — the second transaction re-reads the
          // count after the first commits.
          isPrimary: primaryCount === 0,
          // The upload is confirmed by the caller (the file was written).
          uploadedAt: new Date(),
        },
      });

      // The image set is user-visible content: mark it as changed so approval
      // and renewal cannot silently reuse an older decision.
      //
      // A PUBLISHED listing goes back to review as well. Photos are only made
      // public by the listing approval, so a new photo that left the listing
      // public would either stay invisible forever or become public without a
      // moderator ever seeing it. Both are wrong under the unified workflow: the
      // seller's new photo means the whole listing is reviewed again.
      await touchContent(tx, listingId);
      if (listing.status === 'PUBLISHED') {
        await tx.listing.update({
          where: { id: listingId },
          data: { status: 'PENDING_REVIEW' },
        });
      }

      return media;
    });
  }

  /**
   * Switches the primary image.
   *
   * Any available image may become primary: photos are no longer approved one by
   * one, so requiring `APPROVED` would make the hero immutable until the whole
   * listing was published. The hero is still review-gated content: on a
   * `PUBLISHED` listing the change and the drop back to `PENDING_REVIEW` happen
   * in the same transaction, so the new image is never publicly visible under
   * the previous approval. Archived and sold listings are immutable, like every
   * other media operation.
   */
  async setPrimary(listingId: string, sellerId: string, mediaId: string): Promise<ListingMedia> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockOwnedListing(tx, listingId, sellerId);

      if (!PRIMARY_EDITABLE_STATUSES.includes(listing.status)) {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `The primary image cannot be changed on a listing in status ${listing.status}`,
        );
      }

      const media = await tx.listingMedia.findUnique({ where: { id: mediaId } });
      if (!media || media.listingId !== listingId) {
        throw new ListingStateError('NOT_FOUND', 'Media not found on this listing');
      }
      if (media.purgedAt !== null || media.storageKey === null) {
        throw new MediaPolicyViolationError(
          'MEDIA_UNAVAILABLE',
          'Only an available image can be the primary image',
        );
      }

      await tx.listingMedia.updateMany({
        where: { listingId, isPrimary: true },
        data: { isPrimary: false },
      });

      const updated = await tx.listingMedia.update({
        where: { id: mediaId },
        data: { isPrimary: true },
      });

      // Which image is the hero is part of the public content.
      await touchContent(tx, listingId);

      // A live listing must be re-reviewed before its new hero is public. The
      // status write is part of this transaction: either both commit or neither.
      if (listing.status === 'PUBLISHED') {
        await tx.listing.update({
          where: { id: listingId },
          data: { status: 'PENDING_REVIEW' },
        });
      }

      return updated;
    });
  }

  /**
   * Deletes an image row the seller no longer wants.
   *
   * Only an image still awaiting review may be deleted: it was never looked at
   * by a moderator, so there is no moderation record referring to it. Approved
   * and rejected images are kept as audit evidence and must go through the
   * storage purge path instead (which nulls `storageKey`/sets `purgedAt` and
   * leaves the row in place).
   *
   * Resolves to the storage key of the deleted row (or `null`), so the caller
   * can remove the file after the commit.
   */
  async removeMedia(listingId: string, sellerId: string, mediaId: string): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockOwnedListing(tx, listingId, sellerId);

      if (!MEDIA_EDITABLE_STATUSES.includes(listing.status)) {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Media cannot be changed on a listing in status ${listing.status}`,
        );
      }

      const media = await tx.listingMedia.findUnique({ where: { id: mediaId } });
      if (!media || media.listingId !== listingId) {
        throw new ListingStateError('NOT_FOUND', 'Media not found on this listing');
      }
      if (media.status !== 'PENDING' || media.isPrimary) {
        throw new MediaPolicyViolationError(
          'MEDIA_NOT_REMOVABLE',
          'Only an image still awaiting review, and not the primary image, can be removed',
        );
      }

      const storageKey = media.storageKey;
      await tx.listingMedia.delete({ where: { id: mediaId } });

      // Only a pending, non-primary row reaches this point above, so it was
      // never part of the public content. Removing it from a PUBLISHED listing
      // therefore leaves both the approved content and its renewal
      // eligibility intact; elsewhere the image set still counts as a change.
      if (listing.status !== 'PUBLISHED') await touchContent(tx, listingId);

      // Returned, not deleted here: the caller removes the physical file only
      // after this transaction commits, so a rollback can never destroy a file
      // that is still referenced.
      return storageKey;
    });
  }
}

/**
 * Bumps `contentUpdatedAt` for a listing whose public content changed.
 *
 * `contentApprovedAt` is deliberately left untouched, so approval and renewal
 * reject the listing until a moderator approves the new content version.
 */
async function touchContent(tx: Prisma.TransactionClient, listingId: string): Promise<void> {
  await tx.listing.update({
    where: { id: listingId },
    data: { contentUpdatedAt: new Date() },
  });
}

async function lockListing(tx: Prisma.TransactionClient, listingId: string): Promise<Listing> {
  await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
  const listing = await tx.listing.findUnique({ where: { id: listingId } });
  if (!listing) throw new ListingStateError('NOT_FOUND', 'Listing not found');
  return listing;
}

async function lockOwnedListing(
  tx: Prisma.TransactionClient,
  listingId: string,
  sellerId: string,
): Promise<Listing> {
  const listing = await lockListing(tx, listingId);
  if (listing.sellerId !== sellerId) {
    throw new ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
  }
  return listing;
}
