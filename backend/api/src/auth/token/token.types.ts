/**
 * Roles that may appear in an access token. Mirrors the Prisma `UserRole`
 * enum; it is declared locally so the token module never imports the generated
 * Prisma client.
 */
export const ACCESS_TOKEN_ROLES = ['USER', 'ADMIN'] as const;

export type AccessTokenRole = (typeof ACCESS_TOKEN_ROLES)[number];

export function isAccessTokenRole(value: unknown): value is AccessTokenRole {
  return typeof value === 'string' && (ACCESS_TOKEN_ROLES as readonly string[]).includes(value);
}

/** Input required to mint an access token. Never carries profile data. */
export interface SignAccessTokenInput {
  /** `User.id` (UUID). */
  sub: string;
  /** `Session.id` (UUID) the token belongs to. */
  sid: string;
  role: AccessTokenRole;
}

/**
 * Claims exposed after successful verification. Only the identity and the
 * standard timing/issuer/audience claims — no email or other personal data.
 */
export interface VerifiedAccessToken {
  sub: string;
  sid: string;
  role: AccessTokenRole;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}
