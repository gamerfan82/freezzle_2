import { randomUUID } from 'node:crypto';

/**
 * Minimal PNG that carries a real signature and IHDR.
 *
 * The bytes are not a complete decodable image, but validation (and every
 * dimension check) reads only the header, and delivery streams the stored bytes
 * verbatim — so this keeps the suites fast and dependency-free.
 */
export function pngWithSize(width: number, height: number): Buffer {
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

/** Unique bytes so two uploads in one test never collide. */
export function uniquePng(width = 200, height = 200): Buffer {
  return Buffer.concat([pngWithSize(width, height), Buffer.from(randomUUID(), 'utf8')]);
}

/** Content that claims to be a PNG only by its filename. */
export function fakePng(): Buffer {
  return Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
}
