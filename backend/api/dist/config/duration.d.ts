export type DurationUnit = 's' | 'm' | 'h';
export declare function parseDurationSeconds(value: string): number | null;
export declare const ACCESS_TTL_MIN_SECONDS = 60;
export declare const ACCESS_TTL_MAX_SECONDS: number;
export declare function isAccessTtlInRange(seconds: number | null): seconds is number;
