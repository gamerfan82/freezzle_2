"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MEDIA_UNCONFIRMED_SWEEP_HOURS = exports.MEDIA_PRESIGN_TTL_SECONDS = exports.ALLOWED_MEDIA_MIME_TYPES = exports.MEDIA_MAX_PIXELS = exports.MEDIA_MAX_SIDE = exports.MEDIA_MIN_SIDE = exports.MAX_MEDIA_BYTES = exports.MAX_MEDIA_PER_LISTING = exports.LISTING_REJECTION_REASON_MAX_LENGTH = exports.LISTING_COLOR_MAX_LENGTH = exports.LISTING_SLUG_MAX_LENGTH = exports.LISTING_TTL_MS = exports.LISTING_TTL_DAYS = void 0;
exports.LISTING_TTL_DAYS = 30;
exports.LISTING_TTL_MS = exports.LISTING_TTL_DAYS * 24 * 60 * 60 * 1000;
exports.LISTING_SLUG_MAX_LENGTH = 180;
exports.LISTING_COLOR_MAX_LENGTH = 40;
exports.LISTING_REJECTION_REASON_MAX_LENGTH = 1000;
exports.MAX_MEDIA_PER_LISTING = 20;
exports.MAX_MEDIA_BYTES = 8 * 1024 * 1024;
exports.MEDIA_MIN_SIDE = 64;
exports.MEDIA_MAX_SIDE = 10_000;
exports.MEDIA_MAX_PIXELS = 40_000_000;
exports.ALLOWED_MEDIA_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
];
exports.MEDIA_PRESIGN_TTL_SECONDS = 15 * 60;
exports.MEDIA_UNCONFIRMED_SWEEP_HOURS = 24;
//# sourceMappingURL=listing.constants.js.map