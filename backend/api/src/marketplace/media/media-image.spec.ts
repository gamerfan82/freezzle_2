import {
  detectImageType,
  extensionForMimeType,
  mimeTypeForExtension,
  validateImageBuffer,
} from './media-image';

/** Minimal PNG with only the signature and IHDR — enough to read dimensions. */
function pngHeader(width: number, height: number): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunk = Buffer.alloc(25);
  chunk.writeUInt32BE(13, 0);
  chunk.write('IHDR', 4, 'ascii');
  chunk.writeUInt32BE(width, 8);
  chunk.writeUInt32BE(height, 12);
  chunk[16] = 8;
  chunk[17] = 6;
  return Buffer.concat([signature, chunk]);
}

function jpegHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
}

function webpHeader(): Buffer {
  const buffer = Buffer.alloc(24);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(16, 4);
  buffer.write('WEBP', 8, 'ascii');
  return buffer;
}

describe('detectImageType', () => {
  it('detects JPEG by signature', () => {
    expect(detectImageType(jpegHeader())).toEqual({
      mimeType: 'image/jpeg',
      extension: 'jpg',
    });
  });

  it('detects PNG by signature', () => {
    expect(detectImageType(pngHeader(64, 64))).toEqual({
      mimeType: 'image/png',
      extension: 'png',
    });
  });

  it('detects WebP by RIFF/WEBP container', () => {
    expect(detectImageType(webpHeader())).toEqual({
      mimeType: 'image/webp',
      extension: 'webp',
    });
  });

  it('returns null for truncated signatures', () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(detectImageType(Buffer.from([0x89, 0x50, 0x4e]))).toBeNull();
    expect(detectImageType(Buffer.from('RIFFxxxxWEB', 'ascii'))).toBeNull();
  });

  it('returns null for empty input', () => {
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });

  it('returns null for unsupported formats, even when named like an image', () => {
    expect(detectImageType(Buffer.from('GIF89a......', 'ascii'))).toBeNull();
    expect(detectImageType(Buffer.from('<html><script>alert(1)</script>', 'utf8'))).toBeNull();
    expect(detectImageType(Buffer.from('PK\u0003\u0004zip', 'utf8'))).toBeNull();
  });
});

describe('MIME and extension mapping', () => {
  it('maps accepted MIME types to their extension', () => {
    expect(extensionForMimeType('image/jpeg')).toBe('jpg');
    expect(extensionForMimeType('image/png')).toBe('png');
    expect(extensionForMimeType('image/webp')).toBe('webp');
  });

  it('maps extensions back to their MIME type', () => {
    expect(mimeTypeForExtension('jpg')).toBe('image/jpeg');
    expect(mimeTypeForExtension('png')).toBe('image/png');
    expect(mimeTypeForExtension('webp')).toBe('image/webp');
  });

  it('rejects everything else', () => {
    expect(extensionForMimeType('image/svg+xml')).toBeNull();
    expect(extensionForMimeType('text/plain')).toBeNull();
    expect(mimeTypeForExtension('svg')).toBeNull();
    expect(mimeTypeForExtension('')).toBeNull();
  });
});

describe('validateImageBuffer — dimensions', () => {
  it('accepts an image inside the bounds', () => {
    expect(validateImageBuffer(pngHeader(640, 480))).toEqual({
      mimeType: 'image/png',
      extension: 'png',
      byteSize: expect.any(Number),
      width: 640,
      height: 480,
    });
  });

  it('accepts the exact minimum and maximum sides', () => {
    expect(validateImageBuffer(pngHeader(64, 64)).width).toBe(64);
    expect(validateImageBuffer(pngHeader(10_000, 64)).height).toBe(64);
  });

  it('rejects an image with a side below the minimum', () => {
    expect(() => validateImageBuffer(pngHeader(63, 400))).toThrow(
      expect.objectContaining({ code: 'INVALID_IMAGE_DIMENSIONS' }),
    );
  });

  it('rejects an image with a side above the maximum', () => {
    expect(() => validateImageBuffer(pngHeader(10_001, 400))).toThrow(
      expect.objectContaining({ code: 'INVALID_IMAGE_DIMENSIONS' }),
    );
  });

  it('rejects an image whose pixel count exceeds the limit', () => {
    // 10,000 x 4,001 = 40.01 MP: both sides are legal, the area is not.
    expect(() => validateImageBuffer(pngHeader(10_000, 4_001))).toThrow(
      expect.objectContaining({ code: 'INVALID_IMAGE_DIMENSIONS' }),
    );
  });

  it('rejects empty content', () => {
    expect(() => validateImageBuffer(Buffer.alloc(0))).toThrow(
      expect.objectContaining({ code: 'INVALID_IMAGE_DATA' }),
    );
  });

  it('rejects unsupported content', () => {
    expect(() => validateImageBuffer(Buffer.from('GIF89a', 'ascii'))).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_MEDIA_TYPE' }),
    );
  });

  it('rejects a valid signature whose body cannot be decoded', () => {
    const corrupted = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('not an IHDR chunk', 'ascii'),
    ]);

    expect(() => validateImageBuffer(corrupted)).toThrow(
      expect.objectContaining({ code: 'INVALID_IMAGE_DATA' }),
    );
  });
});
