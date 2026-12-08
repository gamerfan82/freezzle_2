import { imageSize } from 'image-size';

import { MEDIA_MAX_PIXELS, MEDIA_MAX_SIDE, MEDIA_MIN_SIDE } from '../listings/listing.constants';
import { MediaImageValidationError } from '../marketplace.errors';

/**
 * Content-based image validation.
 *
 * The uploaded bytes are the only source of truth: the client filename and the
 * declared `Content-Type` are ignored. Only three raster formats are accepted,
 * and each one is identified by its real signature before any file is written.
 */
export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export type SupportedImageExtension = 'jpg' | 'png' | 'webp';

export interface DetectedImageType {
  mimeType: SupportedImageMimeType;
  extension: SupportedImageExtension;
}

export interface ValidatedImage extends DetectedImageType {
  byteSize: number;
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

/** MIME type -> stored file extension. Keep in sync with the key validator. */
const MIME_EXTENSIONS: Readonly<Record<SupportedImageMimeType, SupportedImageExtension>> =
  Object.freeze({
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  });

const EXTENSION_MIMES: Readonly<Record<SupportedImageExtension, SupportedImageMimeType>> =
  Object.freeze({
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  });

/** Extension for an already-validated MIME type, or `null` if unsupported. */
export function extensionForMimeType(mimeType: string): SupportedImageExtension | null {
  if (mimeType === 'image/jpeg') return MIME_EXTENSIONS['image/jpeg'];
  if (mimeType === 'image/png') return MIME_EXTENSIONS['image/png'];
  if (mimeType === 'image/webp') return MIME_EXTENSIONS['image/webp'];
  return null;
}

/** MIME type for a storage-key extension, or `null` if unsupported. */
export function mimeTypeForExtension(extension: string): SupportedImageMimeType | null {
  return extension in EXTENSION_MIMES
    ? EXTENSION_MIMES[extension as SupportedImageExtension]
    : null;
}

function startsWith(buffer: Buffer, signature: Buffer): boolean {
  if (buffer.length < signature.length) return false;
  return buffer.subarray(0, signature.length).equals(signature);
}

/** Detects JPEG/PNG/WebP from the bytes alone. */
export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;

  if (startsWith(buffer, JPEG_SIGNATURE)) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (startsWith(buffer, PNG_SIGNATURE)) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  // RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

function parseDimensions(buffer: Buffer): { width: number; height: number } {
  let dimensions: { width?: number; height?: number };

  try {
    dimensions = imageSize(buffer) as { width?: number; height?: number };
  } catch {
    throw new MediaImageValidationError(
      'INVALID_IMAGE_DATA',
      'The uploaded file is not a readable image',
    );
  }

  const { width, height } = dimensions;
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new MediaImageValidationError(
      'INVALID_IMAGE_DATA',
      'The uploaded file is not a readable image',
    );
  }

  return { width, height };
}

function assertDimensionsAllowed(width: number, height: number): void {
  if (
    Math.min(width, height) < MEDIA_MIN_SIDE ||
    Math.max(width, height) > MEDIA_MAX_SIDE ||
    width * height > MEDIA_MAX_PIXELS
  ) {
    throw new MediaImageValidationError(
      'INVALID_IMAGE_DIMENSIONS',
      `Images must be between ${MEDIA_MIN_SIDE}x${MEDIA_MIN_SIDE} and ` +
        `${MEDIA_MAX_SIDE}x${MEDIA_MAX_SIDE} pixels, with at most ` +
        `${MEDIA_MAX_PIXELS} total pixels`,
    );
  }
}

/**
 * Full pre-write validation: signature, decodable dimensions and bounds.
 *
 * Throws `MediaImageValidationError` for empty, unsupported, malformed and
 * out-of-bounds content; never touches the filesystem.
 */
export function validateImageBuffer(buffer: Buffer): ValidatedImage {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new MediaImageValidationError('INVALID_IMAGE_DATA', 'The uploaded file is empty');
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new MediaImageValidationError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Only JPEG, PNG and WebP images are supported',
    );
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
