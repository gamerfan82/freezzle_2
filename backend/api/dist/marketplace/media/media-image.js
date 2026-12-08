"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extensionForMimeType = extensionForMimeType;
exports.mimeTypeForExtension = mimeTypeForExtension;
exports.detectImageType = detectImageType;
exports.validateImageBuffer = validateImageBuffer;
const image_size_1 = require("image-size");
const listing_constants_1 = require("../listings/listing.constants");
const marketplace_errors_1 = require("../marketplace.errors");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const MIME_EXTENSIONS = Object.freeze({
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
});
const EXTENSION_MIMES = Object.freeze({
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
});
function extensionForMimeType(mimeType) {
    if (mimeType === 'image/jpeg')
        return MIME_EXTENSIONS['image/jpeg'];
    if (mimeType === 'image/png')
        return MIME_EXTENSIONS['image/png'];
    if (mimeType === 'image/webp')
        return MIME_EXTENSIONS['image/webp'];
    return null;
}
function mimeTypeForExtension(extension) {
    return extension in EXTENSION_MIMES
        ? EXTENSION_MIMES[extension]
        : null;
}
function startsWith(buffer, signature) {
    if (buffer.length < signature.length)
        return false;
    return buffer.subarray(0, signature.length).equals(signature);
}
function detectImageType(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0)
        return null;
    if (startsWith(buffer, JPEG_SIGNATURE)) {
        return { mimeType: 'image/jpeg', extension: 'jpg' };
    }
    if (startsWith(buffer, PNG_SIGNATURE)) {
        return { mimeType: 'image/png', extension: 'png' };
    }
    if (buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP') {
        return { mimeType: 'image/webp', extension: 'webp' };
    }
    return null;
}
function parseDimensions(buffer) {
    let dimensions;
    try {
        dimensions = (0, image_size_1.imageSize)(buffer);
    }
    catch {
        throw new marketplace_errors_1.MediaImageValidationError('INVALID_IMAGE_DATA', 'The uploaded file is not a readable image');
    }
    const { width, height } = dimensions;
    if (typeof width !== 'number' ||
        typeof height !== 'number' ||
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width <= 0 ||
        height <= 0) {
        throw new marketplace_errors_1.MediaImageValidationError('INVALID_IMAGE_DATA', 'The uploaded file is not a readable image');
    }
    return { width, height };
}
function assertDimensionsAllowed(width, height) {
    if (Math.min(width, height) < listing_constants_1.MEDIA_MIN_SIDE ||
        Math.max(width, height) > listing_constants_1.MEDIA_MAX_SIDE ||
        width * height > listing_constants_1.MEDIA_MAX_PIXELS) {
        throw new marketplace_errors_1.MediaImageValidationError('INVALID_IMAGE_DIMENSIONS', `Images must be between ${listing_constants_1.MEDIA_MIN_SIDE}x${listing_constants_1.MEDIA_MIN_SIDE} and ` +
            `${listing_constants_1.MEDIA_MAX_SIDE}x${listing_constants_1.MEDIA_MAX_SIDE} pixels, with at most ` +
            `${listing_constants_1.MEDIA_MAX_PIXELS} total pixels`);
    }
}
function validateImageBuffer(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new marketplace_errors_1.MediaImageValidationError('INVALID_IMAGE_DATA', 'The uploaded file is empty');
    }
    const detected = detectImageType(buffer);
    if (!detected) {
        throw new marketplace_errors_1.MediaImageValidationError('UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG and WebP images are supported');
    }
    const { width, height } = parseDimensions(buffer);
    assertDimensionsAllowed(width, height);
    return {
        ...detected,
        byteSize: buffer.length,
        width,
        height,
    };
}
//# sourceMappingURL=media-image.js.map