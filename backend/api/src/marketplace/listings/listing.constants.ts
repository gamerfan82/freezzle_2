/** Listing lifetime applied at every transition to PUBLISHED. */
export const LISTING_TTL_DAYS = 30;

export const LISTING_TTL_MS = LISTING_TTL_DAYS * 24 * 60 * 60 * 1000;

/** `Listing.slug` is `VARCHAR(180)`. */
export const LISTING_SLUG_MAX_LENGTH = 180;

/** `Listing.color` is `VARCHAR(40)`. */
export const LISTING_COLOR_MAX_LENGTH = 40;

/** `Listing.rejectionReason` is `VARCHAR(1000)`. */
export const LISTING_REJECTION_REASON_MAX_LENGTH = 1000;

/** Upper bound on images per listing (proposed operational limit). */
export const MAX_MEDIA_PER_LISTING = 20;

/** 8 MiB per image. */
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;

/** Smallest accepted image side, in pixels. */
export const MEDIA_MIN_SIDE = 64;

/** Largest accepted image side, in pixels. */
export const MEDIA_MAX_SIDE = 10_000;

/** Largest accepted width x height product, in pixels. */
export const MEDIA_MAX_PIXELS = 40_000_000;

export const ALLOWED_MEDIA_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

/** Presigned upload URLs expire long before moderation ever looks at the file. */
export const MEDIA_PRESIGN_TTL_SECONDS = 15 * 60;

/**
 * A presign that was never completed may be swept after this window — but only
 * after the object is confirmed absent (see the cleanup rules in P3-01 §3).
 */
export const MEDIA_UNCONFIRMED_SWEEP_HOURS = 24;

/**
 * Unified moderation: photos are never approved on their own. A listing needs at
 * least one uploaded photo to be submitted or published, and the single
 * listing-level decision approves that listing together with all its valid
 * photos (see `listing-media.policy.ts` and `ListingPublicationService.approve`).
 */
