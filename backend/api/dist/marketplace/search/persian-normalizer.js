"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InvalidSearchQueryError = exports.LISTING_TITLE_MAX_CODE_POINTS = exports.SEARCH_QUERY_MAX_CODE_POINTS = exports.SEARCH_QUERY_MIN_CODE_POINTS = exports.SEARCH_TITLE_MAX_CODE_POINTS = void 0;
exports.lowerAscii = lowerAscii;
exports.normalizePersian = normalizePersian;
exports.buildSearchTitle = buildSearchTitle;
exports.normalizeSearchQuery = normalizeSearchQuery;
exports.escapeLikePattern = escapeLikePattern;
exports.SEARCH_TITLE_MAX_CODE_POINTS = 200;
exports.SEARCH_QUERY_MIN_CODE_POINTS = 3;
exports.SEARCH_QUERY_MAX_CODE_POINTS = 80;
exports.LISTING_TITLE_MAX_CODE_POINTS = 140;
class InvalidSearchQueryError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'InvalidSearchQueryError';
    }
}
exports.InvalidSearchQueryError = InvalidSearchQueryError;
const LETTER_MAP = Object.freeze({
    '\u064A': '\u06CC',
    '\u0643': '\u06A9',
    '\u0622': '\u0627',
    '\u0623': '\u0627',
    '\u0625': '\u0627',
    '\u0671': '\u0627',
    '\u0629': '\u0647',
    '\u0649': '\u06CC',
});
const REMOVED_JOINERS = new Set(['\u200C', '\u200D', '\u0640']);
function isArabicDiacritic(code) {
    return (code >= 0x064b && code <= 0x0652) || code === 0x0670;
}
function isArabicIndicDigit(code) {
    return code >= 0x0660 && code <= 0x0669;
}
function isExtendedArabicIndicDigit(code) {
    return code >= 0x06f0 && code <= 0x06f9;
}
function isControlCode(code) {
    return code < 0x20 || (code >= 0x7f && code <= 0x9f);
}
function lowerAscii(input) {
    return input.replace(/[A-Z]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 32));
}
function normalizePersian(input) {
    const folded = Array.from(input.normalize('NFKC'))
        .map((char) => {
        const code = char.codePointAt(0) ?? 0;
        if (REMOVED_JOINERS.has(char) || isArabicDiacritic(code))
            return '';
        if (isControlCode(code))
            return ' ';
        if (isArabicIndicDigit(code))
            return String(code - 0x0660);
        if (isExtendedArabicIndicDigit(code))
            return String(code - 0x06f0);
        return LETTER_MAP[char] ?? char;
    })
        .join('')
        .replace(/\s+/gu, ' ')
        .trim();
    return lowerAscii(folded);
}
function buildSearchTitle(title) {
    const normalized = normalizePersian(title);
    const codePoints = Array.from(normalized);
    if (codePoints.length <= exports.SEARCH_TITLE_MAX_CODE_POINTS) {
        return { value: normalized, truncated: false };
    }
    return { value: codePoints.slice(0, exports.SEARCH_TITLE_MAX_CODE_POINTS).join(''), truncated: true };
}
function normalizeSearchQuery(input) {
    const normalized = normalizePersian(input);
    const length = Array.from(normalized).length;
    if (length < exports.SEARCH_QUERY_MIN_CODE_POINTS) {
        throw new InvalidSearchQueryError('TOO_SHORT', 'Search queries need at least 3 characters');
    }
    if (length > exports.SEARCH_QUERY_MAX_CODE_POINTS) {
        throw new InvalidSearchQueryError('TOO_LONG', 'Search queries may not exceed 80 characters');
    }
    return normalized;
}
function escapeLikePattern(input) {
    return input.replace(/[\\%_]/g, (char) => `\\${char}`);
}
//# sourceMappingURL=persian-normalizer.js.map