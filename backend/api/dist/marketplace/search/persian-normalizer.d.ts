export declare const SEARCH_TITLE_MAX_CODE_POINTS = 200;
export declare const SEARCH_QUERY_MIN_CODE_POINTS = 3;
export declare const SEARCH_QUERY_MAX_CODE_POINTS = 80;
export declare const LISTING_TITLE_MAX_CODE_POINTS = 140;
export type SearchQueryErrorCode = 'TOO_SHORT' | 'TOO_LONG';
export declare class InvalidSearchQueryError extends Error {
    readonly code: SearchQueryErrorCode;
    constructor(code: SearchQueryErrorCode, message: string);
}
export declare function lowerAscii(input: string): string;
export declare function normalizePersian(input: string): string;
export declare function buildSearchTitle(title: string): {
    value: string;
    truncated: boolean;
};
export declare function normalizeSearchQuery(input: string): string;
export declare function escapeLikePattern(input: string): string;
