import type { MediaStatus } from '@prisma/client';

import { MediaPolicyViolationError, type MediaPolicyCode } from '../marketplace.errors';

/**
 * Minimal shape the policy needs; matches `ListingMedia` rows.
 *
 * `status` is still carried because rows have one, but it is deliberately not a
 * decision input: under the unified moderation workflow a photo is never
 * approved or rejected on its own. The listing decision covers all its photos.
 */
export interface MediaLike {
  id?: string;
  status: MediaStatus;
  isPrimary: boolean;
  /** Stored object type; a row outside the accepted set cannot be inspected. */
  mimeType: string;
  storageKey?: string | null;
  purgedAt?: Date | null;
  sortOrder?: number;
}

export type SubmissionCheck = { ok: true } | { ok: false; code: MediaPolicyCode };

/**
 * A row the listing may use: a confirmed upload whose object was not purged.
 *
 * Used by submission, publication and renewal. It says nothing about approval —
 * that is the whole point of the unified workflow.
 */
export function isActiveMedia(media: MediaLike): boolean {
  return media.purgedAt == null && (media.storageKey === undefined || media.storageKey !== null);
}

/**
 * Can this listing be submitted for review / published / renewed?
 *
 * One rule: at least one uploaded image. A listing without photos is still
 * refused (the existing product rule that a listing must show its car), but the
 * moderation state of those photos is irrelevant — pending photos are exactly
 * what the moderator reviews together with the listing copy.
 */
export function evaluateSubmission(media: readonly MediaLike[]): SubmissionCheck {
  if (!media.some(isActiveMedia)) return { ok: false, code: 'NO_MEDIA' };

  return { ok: true };
}

/** Throwing variant used by the publication service. */
export function assertSubmissionAllowed(media: readonly MediaLike[]): void {
  const check = evaluateSubmission(media);
  if (check.ok) return;

  throw new MediaPolicyViolationError(check.code, SUBMISSION_MESSAGES[check.code]);
}

const SUBMISSION_MESSAGES: Readonly<Record<MediaPolicyCode, string>> = Object.freeze({
  NO_MEDIA: 'A listing needs at least one image before it can be published',
  PRIMARY_MISSING: 'A listing needs a primary image',
  PRIMARY_NOT_APPROVED: 'The primary image must be approved before publishing',
  UNEXPECTED_MEDIA_STATUS: 'Every image must be approved before publishing',
  MEDIA_NOT_REMOVABLE: 'This image cannot be removed because it has already been reviewed',
  MEDIA_UNAVAILABLE: 'This image is no longer available for review',
  MEDIA_FILE_REQUIRED: 'An image file is required',
});

/**
 * The only media that may appear in a public response: approved, not purged and
 * still backed by a stored object.
 *
 * Listing approval flips every attached image to `APPROVED` in the same
 * transaction, so a published listing shows every photo the moderator approved
 * as part of the listing decision. Pending and rejected rows are filtered here
 * so no controller can leak them by accident — which also means an image on a
 * rejected, suspended or archived listing is never published by accident.
 */
export function selectPublicMedia<T extends MediaLike>(media: readonly T[]): T[] {
  return media
    .filter((item) => item.status === 'APPROVED' && isActiveMedia(item))
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));
}
