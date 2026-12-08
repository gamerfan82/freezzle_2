/**
 * Persian/Arabic search normalization.
 *
 * The same function produces both the stored `Listing.searchTitle` value and
 * the query term, so the trigram GIN index on the plain column always sees the
 * same character forms the query uses.
 */

/** `Listing.searchTitle` is `VARCHAR(200)`; the app truncates in code points. */
export const SEARCH_TITLE_MAX_CODE_POINTS = 200;

/** Below three characters a trigram index cannot help, so the API rejects it. */
export const SEARCH_QUERY_MIN_CODE_POINTS = 3;

/** Guard rail against pathological queries. */
export const SEARCH_QUERY_MAX_CODE_POINTS = 80;

/** Persian/Iranian display title limit (`Listing.title`). */
export const LISTING_TITLE_MAX_CODE_POINTS = 140;

export type SearchQueryErrorCode = 'TOO_SHORT' | 'TOO_LONG';

export class InvalidSearchQueryError extends Error {
  constructor(
    readonly code: SearchQueryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'InvalidSearchQueryError';
  }
}

/**
 * Character substitutions applied before digit folding.
 *
 * Keys are the Arabic/alternate forms, values the canonical Persian letter that
 * both the indexed title and the search term are reduced to.
 */
const LETTER_MAP: Readonly<Record<string, string>> = Object.freeze({
  '\u064A': '\u06CC', // ي → ی
  '\u0643': '\u06A9', // ك → ک
  '\u0622': '\u0627', // آ → ا
  '\u0623': '\u0627', // أ → ا
  '\u0625': '\u0627', // إ → ا
  '\u0671': '\u0627', // ٱ → ا
  '\u0629': '\u0647', // ة → ه
  '\u0649': '\u06CC', // ى → ی
});

/** ZWNJ, ZWJ and tatweel carry no search meaning and break trigram matches. */
const REMOVED_JOINERS = new Set(['\u200C', '\u200D', '\u0640']);

function isArabicDiacritic(code: number): boolean {
  // Harakat (U+064B–U+0652) plus the superscript alef (U+0670).
  return (code >= 0x064b && code <= 0x0652) || code === 0x0670;
}

function isArabicIndicDigit(code: number): boolean {
  return code >= 0x0660 && code <= 0x0669;
}

function isExtendedArabicIndicDigit(code: number): boolean {
  return code >= 0x06f0 && code <= 0x06f9;
}

function isControlCode(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f);
}

/** ASCII-only lowercasing: `toLowerCase()` would apply Unicode case mapping. */
export function lowerAscii(input: string): string {
  return input.replace(/[A-Z]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 32));
}

/**
 * Full normalization pipeline, without any length cap:
 * NFKC → letter folding → joiner/diacritic removal → digit folding →
 * whitespace collapsing → ASCII lowercasing.
 */
export function normalizePersian(input: string): string {
  const folded = Array.from(input.normalize('NFKC'))
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;

      if (REMOVED_JOINERS.has(char) || isArabicDiacritic(code)) return '';
      if (isControlCode(code)) return ' ';
      if (isArabicIndicDigit(code)) return String(code - 0x0660);
      if (isExtendedArabicIndicDigit(code)) return String(code - 0x06f0);

      return LETTER_MAP[char] ?? char;
    })
    .join('')
    .replace(/\s+/gu, ' ')
    .trim();

  return lowerAscii(folded);
}

/**
 * Normalizes a title into at most `SEARCH_TITLE_MAX_CODE_POINTS` code points,
 * then reports whether truncation happened.
 *
 * Truncation happens in code points (never UTF-16 units), so surrogate pairs
 * and Persian characters are never split. It affects search reach only; the
 * displayed `Listing.title` is stored separately and untouched.
 */
export function buildSearchTitle(title: string): { value: string; truncated: boolean } {
  const normalized = normalizePersian(title);
  const codePoints = Array.from(normalized);

  if (codePoints.length <= SEARCH_TITLE_MAX_CODE_POINTS) {
    return { value: normalized, truncated: false };
  }

  return { value: codePoints.slice(0, SEARCH_TITLE_MAX_CODE_POINTS).join(''), truncated: true };
}

/**
 * Normalizes a search term and enforces the query bounds.
 *
 * @throws {InvalidSearchQueryError} when the term is shorter than three or
 * longer than eighty code points after normalization.
 */
export function normalizeSearchQuery(input: string): string {
  const normalized = normalizePersian(input);
  const length = Array.from(normalized).length;

  if (length < SEARCH_QUERY_MIN_CODE_POINTS) {
    throw new InvalidSearchQueryError('TOO_SHORT', 'Search queries need at least 3 characters');
  }
  if (length > SEARCH_QUERY_MAX_CODE_POINTS) {
    throw new InvalidSearchQueryError('TOO_LONG', 'Search queries may not exceed 80 characters');
  }

  return normalized;
}

/**
 * Escapes `%`, `_` and `\` so user input cannot act as LIKE wildcards.
 * The pattern is passed as a bound parameter next to `ILIKE ... ESCAPE '\'`.
 */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (char) => `\\${char}`);
}
