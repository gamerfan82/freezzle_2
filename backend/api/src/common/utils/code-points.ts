/**
 * Counts Unicode code points, not UTF-16 code units.
 *
 * `"🚗".length` is 2 while the character is one code point, so every stored
 * text limit in this codebase is measured with this helper. It matches what
 * PostgreSQL `VARCHAR(n)` enforces (characters, not bytes).
 */
export function countCodePoints(value: string): number {
  return Array.from(value).length;
}
