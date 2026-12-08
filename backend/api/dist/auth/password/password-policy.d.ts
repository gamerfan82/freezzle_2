export declare const MIN_PASSWORD_LENGTH = 8;
export declare const MAX_PASSWORD_LENGTH = 128;
export type PasswordPolicyCode = 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG' | 'PASSWORD_MATCHES_EMAIL';
export declare class PasswordPolicyError extends Error {
    readonly code: PasswordPolicyCode;
    constructor(code: PasswordPolicyCode);
}
export declare function findPasswordPolicyViolation(password: string, email?: string): PasswordPolicyCode | null;
