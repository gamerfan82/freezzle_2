import type { Currency } from '@prisma/client';
export declare const CURRENCY_EXPONENT: Readonly<Record<Currency, number>>;
export declare const MAX_ATOMIC_UNITS = 1000000000000000n;
export type MoneyErrorCode = 'INVALID_FORMAT' | 'NOT_INTEGER' | 'NEGATIVE' | 'OUT_OF_RANGE' | 'TOO_MANY_DECIMALS';
export declare class InvalidMoneyError extends Error {
    readonly code: MoneyErrorCode;
    constructor(code: MoneyErrorCode, message: string);
}
export declare function parseAtomicAmount(value: unknown): bigint;
export declare function serializeAtomicAmount(value: bigint | number | null | undefined): string | null;
export declare function toAtomicUnits(display: string, currency: Currency): bigint;
export declare function toDisplayUnits(amount: bigint, currency: Currency): string;
export declare function jsonSafeReplacer(_key: string, value: unknown): unknown;
