import type { SessionRevocationReason } from '@prisma/client';

/** Client-supplied metadata stored alongside a session. */
export interface SessionContext {
  userAgent?: string | null;
  ipAddress?: string | null;
}

/**
 * Session representation safe to return to callers.
 * Deliberately excludes `tokenHash` and the rotation lineage.
 */
export interface SessionView {
  id: string;
  userId: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: SessionRevocationReason | null;
  userAgent: string | null;
  ipAddress: string | null;
  /** `true` when the session is neither revoked nor expired. */
  active: boolean;
}

/**
 * Result of creating or rotating a session. `refreshToken` is the only time
 * the raw token exists outside the client: it is never persisted or logged.
 */
export interface IssuedSession {
  session: SessionView;
  refreshToken: string;
}
