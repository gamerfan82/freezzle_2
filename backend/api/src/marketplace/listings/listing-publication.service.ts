import { Injectable } from '@nestjs/common';
import type { Listing, ModerationActionType, Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import {
  ListingInputError,
  ListingStateError,
  MediaPolicyViolationError,
  RenewalNotAllowedError,
} from '../marketplace.errors';
import { ListingMediaStorageService } from '../media/listing-media-storage.service';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  LISTING_REJECTION_REASON_MAX_LENGTH,
  LISTING_TTL_MS,
} from './listing.constants';
import {
  assertSubmissionAllowed,
  evaluateSubmission,
  isActiveMedia,
  type MediaLike,
} from './listing-media.policy';

/**
 * The single path that may set `status = PUBLISHED`.
 *
 * Every transition (moderation approve, admin restore, seller renewal) goes
 * through {@link publishWithin}, which always stamps `publishedAt` and a future
 * `expiresAt`. The database CHECK `Listing_published_requires_expiry` rejects
 * any bypass, including direct SQL.
 */
@Injectable()
export class ListingPublicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ListingMediaStorageService,
  ) {}

  /**
   * The single moderation decision on a submitted listing.
   *
   * Approval publishes the listing and approves every attached photo in the same
   * transaction. Photos are never decided on their own (P4-UNIFIED): the
   * moderator reviewed the car and its gallery together, so publishing a listing
   * whose gallery was still `PENDING` would either hide images the moderator saw
   * or leave them permanently unreachable.
   *
   * Two rules are kept from the earlier workflow because they are product rules,
   * not moderation policy:
   *
   * - a listing still needs at least one uploaded photo;
   * - a photo whose file vanished is refused instead of being approved blind.
   *   The moderator cannot have seen it, and approving it would publish a broken
   *   gallery entry. Purged rows are audit evidence with no object and are
   *   excluded from both rules.
   */
  async approve(
    listingId: string,
    options: { adminUserId: string; expectedContentUpdatedAt: string; reason?: string },
  ): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);
      assertNotSelfModeration(listing, options.adminUserId);

      if (listing.status !== 'PENDING_REVIEW') {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Only a listing awaiting review can be approved (current: ${listing.status})`,
        );
      }

      assertExpectedContentVersion(listing, options.expectedContentUpdatedAt);

      const media = await tx.listingMedia.findMany({ where: { listingId } });
      assertSubmissionAllowed(media);
      await assertAttachedFilesAvailable(media, this.storage);

      // Every valid attached photo becomes public with the listing. The database
      // rows keep their own status because the public delivery query filters on
      // `APPROVED` — that is what makes the publication atomic and reversible.
      await tx.listingMedia.updateMany({
        where: {
          listingId,
          purgedAt: null,
          storageKey: { not: null },
          mimeType: { in: [...ALLOWED_MEDIA_MIME_TYPES] },
        },
        data: { status: 'APPROVED' },
      });

      return publishWithin(tx, listing, {
        action: 'APPROVE',
        adminUserId: options.adminUserId,
        reason: options.reason,
      });
    });
  }

  /**
   * Moderator rejection of a submitted listing.
   *
   * Only `PENDING_REVIEW` can be rejected. `publishedAt`/`expiresAt` are kept on
   * purpose: a listing that was public before a content edit keeps its history,
   * and is hidden by the status itself, not by rewriting its publication data.
   *
   * The photos are deliberately left untouched. Rejection is a listing decision:
   * the rows keep whatever moderation state they had, no photo is separately
   * rejected, and the seller can replace an image, set a new primary and
   * resubmit — which is what brings the whole listing back to the moderator.
   */
  async reject(
    listingId: string,
    options: { adminUserId: string; expectedContentUpdatedAt: string; reason: string },
  ): Promise<Listing> {
    // Validated before the transaction: bad input never opens one.
    const reason = normalizeRejectionReason(options.reason);

    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);
      assertNotSelfModeration(listing, options.adminUserId);

      if (listing.status !== 'PENDING_REVIEW') {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Only a listing awaiting review can be rejected (current: ${listing.status})`,
        );
      }

      assertExpectedContentVersion(listing, options.expectedContentUpdatedAt);

      const updated = await tx.listing.update({
        where: { id: listing.id },
        data: {
          status: 'REJECTED',
          rejectionReason: reason,
          rejectionReasonAt: new Date(),
        },
      });

      await tx.moderationAction.create({
        data: {
          listingId: listing.id,
          adminUserId: options.adminUserId,
          action: 'REJECT',
          fromStatus: 'PENDING_REVIEW',
          toStatus: 'REJECTED',
          reason,
        },
      });

      return updated;
    });
  }

  /** Admin restore of a suspended or administratively archived listing. */
  async restore(
    listingId: string,
    options: { adminUserId: string; reason?: string },
  ): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);
      assertNotSelfModeration(listing, options.adminUserId);

      const restorable =
        listing.status === 'SUSPENDED' ||
        (listing.status === 'ARCHIVED' && listing.archiveReason === 'ADMIN');
      if (!restorable) {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Listing in status ${listing.status} cannot be restored`,
        );
      }

      const media = await tx.listingMedia.findMany({ where: { listingId } });
      assertSubmissionAllowed(media);

      return publishWithin(tx, listing, {
        action: 'RESTORE',
        adminUserId: options.adminUserId,
        reason: options.reason,
      });
    });
  }

  /** Seller-initiated archive. Only auto-expired listings stay renewable. */
  async archiveBySeller(listingId: string, sellerId: string): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);
      if (listing.sellerId !== sellerId) {
        throw new ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
      }

      const archivable: Listing['status'][] = [
        'DRAFT',
        'PENDING_REVIEW',
        'PUBLISHED',
        'REJECTED',
        'SOLD',
      ];
      if (!archivable.includes(listing.status)) {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Listing in status ${listing.status} cannot be archived by its seller`,
        );
      }

      return tx.listing.update({
        where: { id: listing.id },
        data: {
          status: 'ARCHIVED',
          archivedAt: new Date(),
          archiveReason: 'SELLER',
          // Archiving leaves REJECTED, so the current rejection provenance goes
          // with it (the historical reason stays in `ModerationAction`).
          rejectionReason: null,
          rejectionReasonAt: null,
        },
      });
    });
  }

  /** Administrative archive: the seller can never renew out of this state. */
  async archiveByAdmin(
    listingId: string,
    options: { adminUserId: string; reason?: string },
  ): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);
      assertNotSelfModeration(listing, options.adminUserId);

      if (listing.status === 'ARCHIVED') {
        throw new ListingStateError('INVALID_TRANSITION', 'Listing is already archived');
      }

      return this.archiveWithAction(tx, listing, {
        action: 'ARCHIVE',
        adminUserId: options.adminUserId,
        reason: options.reason,
      });
    });
  }

  /**
   * Backstop job entrypoint: archives a published listing whose expiry passed.
   * It is the only writer of `archiveReason = AUTO_EXPIRED`, which is the only
   * reason a seller may renew from.
   */
  async archiveExpired(listingId: string, now = new Date()): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);

      if (
        listing.status !== 'PUBLISHED' ||
        listing.expiresAt === null ||
        listing.expiresAt.getTime() > now.getTime()
      ) {
        throw new ListingStateError('INVALID_TRANSITION', 'Listing is not expired');
      }

      return tx.listing.update({
        where: { id: listing.id },
        data: {
          status: 'ARCHIVED',
          archivedAt: now,
          archiveReason: 'AUTO_EXPIRED',
        },
      });
    });
  }

  /**
   * Seller renewal.
   *
   * Allowed only for an expired-but-still-published listing or an
   * `AUTO_EXPIRED` archive whose approved content has not changed since the
   * moderation decision. Every other state is refused, so renewal can never
   * resurrect a seller archive, an admin archive, a rejection or a suspension.
   */
  async renew(listingId: string, sellerId: string): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);

      if (listing.sellerId !== sellerId) {
        throw new ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
      }

      const now = new Date();
      const expiredWhilePublished =
        listing.status === 'PUBLISHED' &&
        listing.expiresAt !== null &&
        listing.expiresAt.getTime() <= now.getTime();
      const autoExpired = listing.status === 'ARCHIVED' && listing.archiveReason === 'AUTO_EXPIRED';

      if (!expiredWhilePublished && !autoExpired) {
        throw renewRefusal(listing);
      }

      // Content version marker: edits to review-gated fields after the approval
      // force a new review instead of a silent renewal.
      if (
        listing.contentApprovedAt === null ||
        listing.contentUpdatedAt.getTime() > listing.contentApprovedAt.getTime()
      ) {
        throw new RenewalNotAllowedError(
          'CONTENT_NOT_APPROVED',
          'Content changed after approval; submit the listing for review instead of renewing',
        );
      }

      const media = await tx.listingMedia.findMany({ where: { listingId } });
      const check = evaluateSubmission(media);
      if (!check.ok) {
        throw new RenewalNotAllowedError(
          'MEDIA_REQUIRED',
          'The listing needs at least one available image before renewing',
        );
      }

      return publishWithin(tx, listing, { action: null, adminUserId: null });
    });
  }

  /** Seller submission for review (also used to resubmit after rejection). */
  async submitForReview(listingId: string, sellerId: string): Promise<Listing> {
    return this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId);

      if (listing.sellerId !== sellerId) {
        throw new ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
      }
      if (listing.status !== 'DRAFT' && listing.status !== 'REJECTED') {
        throw new ListingStateError(
          'INVALID_TRANSITION',
          `Only a draft or rejected listing can be submitted (current: ${listing.status})`,
        );
      }

      const media = await tx.listingMedia.findMany({ where: { listingId } });
      assertSubmissionAllowed(media);

      return tx.listing.update({
        where: { id: listing.id },
        data: {
          status: 'PENDING_REVIEW',
          // Resubmission clears the current rejection; the audit row keeps it.
          rejectionReason: null,
          rejectionReasonAt: null,
        },
      });
    });
  }

  private async archiveWithAction(
    tx: Prisma.TransactionClient,
    listing: Listing,
    options: { action: ModerationActionType; adminUserId: string; reason?: string },
  ): Promise<Listing> {
    const updated = await tx.listing.update({
      where: { id: listing.id },
      data: {
        status: 'ARCHIVED',
        archivedAt: new Date(),
        archiveReason: 'ADMIN',
        rejectionReason: null,
        rejectionReasonAt: null,
      },
    });

    await tx.moderationAction.create({
      data: {
        listingId: listing.id,
        adminUserId: options.adminUserId,
        action: options.action,
        fromStatus: listing.status,
        toStatus: 'ARCHIVED',
        reason: options.reason,
      },
    });

    return updated;
  }
}

/**
 * Refuses an approval when an attached photo's file is gone or unreadable.
 *
 * Uses the same storage service and MIME whitelist as admin delivery, so the
 * moderator can only approve images the admin preview can actually serve.
 */
async function assertAttachedFilesAvailable(
  media: readonly MediaLike[],
  storage: ListingMediaStorageService,
): Promise<void> {
  for (const item of media.filter(isActiveMedia)) {
    const storageKey = item.storageKey;
    const stored =
      storageKey && ALLOWED_MEDIA_MIME_TYPES.includes(item.mimeType)
        ? await storage.stat(storageKey).catch(() => null)
        : null;

    if (!stored || stored.byteSize <= 0) {
      throw new MediaPolicyViolationError(
        'MEDIA_UNAVAILABLE',
        'An attached image file is no longer available; the listing cannot be approved until every photo can be inspected',
      );
    }
  }
}

/** Locks the listing row so concurrent publication/renewal cannot interleave. */
async function lockListing(tx: Prisma.TransactionClient, listingId: string): Promise<Listing> {
  await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
  const listing = await tx.listing.findUnique({ where: { id: listingId } });

  if (!listing) throw new ListingStateError('NOT_FOUND', 'Listing not found');
  return listing;
}

function assertNotSelfModeration(listing: Listing, adminUserId: string): void {
  if (listing.sellerId === adminUserId) {
    throw new ListingStateError(
      'SELF_MODERATION_FORBIDDEN',
      'Administrators may not moderate their own listings',
    );
  }
}

/**
 * Refuses a moderation decision on a content version the moderator did not see.
 *
 * `contentUpdatedAt` is the existing review-gated content marker (bumped by
 * seller content edits, primary-image switches and a primary rejection on a
 * live listing). The expected value is the exact canonical ISO string from the
 * detail response; comparing timestamps keeps the contract independent of
 * serialization details while the strict format check still rejects loose input.
 */
function assertExpectedContentVersion(listing: Listing, expected: string): void {
  const parsed = typeof expected === 'string' ? new Date(expected) : new Date(Number.NaN);

  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== expected) {
    throw new ListingInputError(
      'INVALID_CONTENT_VERSION',
      'expectedContentUpdatedAt must be a canonical ISO-8601 UTC timestamp',
    );
  }

  if (listing.contentUpdatedAt.getTime() !== parsed.getTime()) {
    throw new ListingStateError(
      'CONTENT_CHANGED',
      'The listing content changed after it was reviewed; reload the listing and review the current version',
    );
  }
}

/** Shared publication path: the only writer of `PUBLISHED`. */
async function publishWithin(
  tx: Prisma.TransactionClient,
  listing: Listing,
  options: { action: ModerationActionType | null; adminUserId: string | null; reason?: string },
): Promise<Listing> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + LISTING_TTL_MS);

  // Guard rail in addition to the database CHECK constraint.
  if (expiresAt.getTime() <= now.getTime()) {
    throw new ListingStateError('INVALID_TRANSITION', 'Computed expiry is not in the future');
  }

  const updated = await tx.listing.update({
    where: { id: listing.id },
    data: {
      status: 'PUBLISHED',
      publishedAt: now,
      expiresAt,
      contentApprovedAt: listing.contentUpdatedAt,
      archivedAt: null,
      archiveReason: null,
      soldAt: null,
      rejectionReason: null,
      rejectionReasonAt: null,
    },
  });

  if (options.adminUserId && options.action) {
    await tx.moderationAction.create({
      data: {
        listingId: listing.id,
        adminUserId: options.adminUserId,
        action: options.action,
        fromStatus: listing.status,
        toStatus: 'PUBLISHED',
        reason: options.reason,
      },
    });
  }

  return updated;
}

/** Trims and validates a moderator's rejection reason at the domain boundary. */
export function normalizeRejectionReason(reason: string | undefined): string {
  const trimmed = typeof reason === 'string' ? reason.trim() : '';

  if (trimmed.length === 0) {
    throw new ListingInputError('REJECTION_REASON_REQUIRED', 'A rejection reason is required');
  }
  if (trimmed.length > LISTING_REJECTION_REASON_MAX_LENGTH) {
    throw new ListingInputError(
      'REJECTION_REASON_TOO_LONG',
      `The rejection reason may not exceed ${LISTING_REJECTION_REASON_MAX_LENGTH} characters`,
    );
  }

  return trimmed;
}

function renewRefusal(listing: Listing): RenewalNotAllowedError {
  if (listing.status === 'ARCHIVED' && listing.archiveReason === 'SELLER') {
    return new RenewalNotAllowedError(
      'SELLER_ARCHIVED',
      'A listing archived by its seller cannot be renewed; it stays archived until an explicit relist operation exists',
    );
  }
  if (listing.status === 'ARCHIVED' && listing.archiveReason === 'ADMIN') {
    return new RenewalNotAllowedError(
      'ADMIN_ARCHIVED',
      'A listing archived by an administrator can only be restored by an administrator',
    );
  }

  return new RenewalNotAllowedError(
    'STATUS_NOT_RENEWABLE',
    `Listing in status ${listing.status} cannot be renewed`,
  );
}

/** Re-exported so callers get one import for policy errors. */
export { MediaPolicyViolationError };
