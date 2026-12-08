export declare const ACCESS_TOKEN_ROLES: readonly ["USER", "ADMIN"];
export type AccessTokenRole = (typeof ACCESS_TOKEN_ROLES)[number];
export declare function isAccessTokenRole(value: unknown): value is AccessTokenRole;
export interface SignAccessTokenInput {
    sub: string;
    sid: string;
    role: AccessTokenRole;
}
export interface VerifiedAccessToken {
    sub: string;
    sid: string;
    role: AccessTokenRole;
    iat: number;
    exp: number;
    iss: string;
    aud: string;
}
