import {
  buildSearchTitle,
  escapeLikePattern,
  InvalidSearchQueryError,
  lowerAscii,
  normalizePersian,
  normalizeSearchQuery,
  SEARCH_QUERY_MAX_CODE_POINTS,
  SEARCH_TITLE_MAX_CODE_POINTS,
} from './persian-normalizer';

describe('persian normalizer — letter folding', () => {
  it.each([
    ['علي', 'علی'],
    ['بزرگ', 'بزرگ'],
    ['كيان', 'کیان'],
    ['آسمان', 'اسمان'],
    ['أحمد', 'احمد'],
    ['إيران', 'ایران'],
    ['مدرسة', 'مدرسه'],
    ['مصطفى', 'مصطفی'],
  ])('folds %s to %s', (input, expected) => {
    expect(normalizePersian(input)).toBe(expected);
  });

  it('removes ZWNJ, ZWJ, tatweel and diacritics', () => {
    expect(normalizePersian('خودرو\u200Cها')).toBe('خودروها');
    expect(normalizePersian('خودرو\u200Dها')).toBe('خودروها');
    expect(normalizePersian('کـــتاب')).toBe('کتاب');
    expect(normalizePersian('کِتاب')).toBe('کتاب');
  });

  it('folds Arabic-Indic and Persian digits to ASCII', () => {
    expect(normalizePersian('مدل ۱۴۰۳')).toBe('مدل 1403');
    expect(normalizePersian('مدل ٢٠٢٤')).toBe('مدل 2024');
    expect(normalizePersian('۲۰۲۴/٠٥')).toBe('2024/05');
  });

  it('collapses whitespace and trims', () => {
    expect(normalizePersian('  پژو   206\u00a0 turbo  ')).toBe('پژو 206 turbo');
    expect(normalizePersian('a\t\nb')).toBe('a b');
  });
});

describe('persian normalizer — ASCII-only lowercasing', () => {
  it('lowercases A-Z without touching other scripts', () => {
    expect(lowerAscii('BMW X5')).toBe('bmw x5');
    expect(lowerAscii('پژو')).toBe('پژو');
    // Non-ASCII uppercase is not folded: Unicode case mapping is not wanted here.
    expect(lowerAscii('İ')).toBe('İ');
    expect('İ'.toLowerCase()).toBe('i̇');
  });

  it('keeps lowercasing length-neutral', () => {
    const input = 'ABCİXYZ';
    expect(lowerAscii(input)).toHaveLength(input.length);
  });

  it('applies ASCII lowercasing at the end of the pipeline', () => {
    expect(normalizePersian('پژو 206 TU5')).toBe('پژو 206 tu5');
  });
});

describe('persian normalizer — NFKC and length safety', () => {
  it('expands compatibility characters (NFKC is not length-preserving)', () => {
    expect(normalizePersian('\uFB01')).toBe('fi'); // ﬁ ligature
    expect(normalizePersian('\u337F')).toHaveLength(4); // ㍿ → 4 characters
  });

  it('caps a long title at the column limit and reports truncation', () => {
    const long = 'خ'.repeat(SEARCH_TITLE_MAX_CODE_POINTS + 50);

    const result = buildSearchTitle(long);

    expect(result.truncated).toBe(true);
    expect(Array.from(result.value)).toHaveLength(SEARCH_TITLE_MAX_CODE_POINTS);
  });

  it('does not truncate titles that fit', () => {
    const result = buildSearchTitle('پژو 206');

    expect(result.truncated).toBe(false);
    expect(result.value).toBe('پژو 206');
  });

  it('never splits a surrogate pair', () => {
    const input = `${'a'.repeat(SEARCH_TITLE_MAX_CODE_POINTS - 1)}😀😀`;

    const result = buildSearchTitle(input);
    const codePoints = Array.from(result.value);

    expect(codePoints).toHaveLength(SEARCH_TITLE_MAX_CODE_POINTS);
    expect(codePoints[SEARCH_TITLE_MAX_CODE_POINTS - 1]).toBe('😀');

    const loneSurrogate = Array.from(result.value).some((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0xd800 && code <= 0xdfff;
    });
    expect(loneSurrogate).toBe(false);
  });

  it('keeps the truncated value within the database column width', () => {
    const input = 'ﬁ'.repeat(400);

    const result = buildSearchTitle(input);

    expect(Array.from(result.value)).toHaveLength(SEARCH_TITLE_MAX_CODE_POINTS);
    expect(result.truncated).toBe(true);
  });
});

describe('persian normalizer — query bounds', () => {
  it('accepts three to eighty code points', () => {
    expect(normalizeSearchQuery('پژو')).toBe('پژو');
    expect(normalizeSearchQuery('  BMW  ')).toBe('bmw');
    expect(normalizeSearchQuery('a'.repeat(SEARCH_QUERY_MAX_CODE_POINTS))).toHaveLength(
      SEARCH_QUERY_MAX_CODE_POINTS,
    );
  });

  it('rejects queries shorter than three characters after normalization', () => {
    expect(() => normalizeSearchQuery('ab')).toThrow(InvalidSearchQueryError);
    expect(() => normalizeSearchQuery('a\u200Cb')).toThrow(InvalidSearchQueryError);
  });

  it('rejects overlong queries instead of silently truncating them', () => {
    expect(() => normalizeSearchQuery('a'.repeat(SEARCH_QUERY_MAX_CODE_POINTS + 1))).toThrow(
      InvalidSearchQueryError,
    );
  });
});

describe('persian normalizer — LIKE safety', () => {
  it('escapes LIKE metacharacters', () => {
    expect(escapeLikePattern('100%')).toBe('100\\%');
    expect(escapeLikePattern('a_b')).toBe('a\\_b');
    expect(escapeLikePattern('c:\\temp')).toBe('c:\\\\temp');
  });
});
