"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isActiveMedia = isActiveMedia;
exports.evaluateSubmission = evaluateSubmission;
exports.assertSubmissionAllowed = assertSubmissionAllowed;
exports.selectPublicMedia = selectPublicMedia;
const marketplace_errors_1 = require("../marketplace.errors");
function isActiveMedia(media) {
    return media.purgedAt == null && (media.storageKey === undefined || media.storageKey !== null);
}
function evaluateSubmission(media) {
    if (!media.some(isActiveMedia))
        return { ok: false, code: 'NO_MEDIA' };
    return { ok: true };
}
function assertSubmissionAllowed(media) {
    const check = evaluateSubmission(media);
    if (check.ok)
        return;
    throw new marketplace_errors_1.MediaPolicyViolationError(check.code, SUBMISSION_MESSAGES[check.code]);
}
const SUBMISSION_MESSAGES = Object.freeze({
    NO_MEDIA: 'A listing needs at least one image before it can be published',
    PRIMARY_MISSING: 'A listing needs a primary image',
    PRIMARY_NOT_APPROVED: 'The primary image must be approved before publishing',
    UNEXPECTED_MEDIA_STATUS: 'Every image must be approved before publishing',
    MEDIA_NOT_REMOVABLE: 'This image cannot be removed because it has already been reviewed',
    MEDIA_UNAVAILABLE: 'This image is no longer available for review',
    MEDIA_FILE_REQUIRED: 'An image file is required',
});
function selectPublicMedia(media) {
    return media
        .filter((item) => item.status === 'APPROVED' && isActiveMedia(item))
        .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));
}
//# sourceMappingURL=listing-media.policy.js.map