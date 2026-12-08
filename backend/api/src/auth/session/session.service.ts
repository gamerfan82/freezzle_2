import { Injectable, Logger } from '@nestjs/common';
import type { Prisma, Session, SessionRevocationReason } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { TokenService } from '../token/token.service';
import type { IssuedSession, SessionContext, SessionView } from './session.types';

/** `Session.userAgent` is `VarChar(512)`; anything longer is truncated. */
export const SESSION_USER_AGENT_MAX_LENGTH = 512;

/** `Session.ipAddress` is `VarChar(64)`. */
export const SESSION_IP_MAX_LENGTH = 64;

/**
 * Reason stored on a session that was superseded by a rotation.
 *
 * `ROTATED` is an explicit enum value (migration
 * `20261114100000_add_session_rotated_reason`), so a predecessor can never be
 * confused with a logged-out or expired session: only `ROTATED` marks a token
 * that has already been exchanged, which is what makes replay detection
 * reliable. Logout always stores `LOGOUT` and therefore never triggers family
 * revocation.
 */
export const ROTATED_SESSION_REASON = 'ROTATED' as const;

/** Uniform failure for unknown, expired, revoked or replayed refresh tokens. */
export class InvalidSessionError extends Error {
  constructor() {
    super('Invalid or expired session');
    this.name = 'InvalidSessionError';
  }
}

const SESSION_SELECT = {
  id: true,
  userId: true,
  createdAt: true,
  lastUsedAt: true,
  expiresAt: true,
  revokedAt: true,
  revokedReason: true,
  userAgent: true,
  ipAddress: true,
} satisfies Prisma.SessionSelect;

type SessionRow = Pick<
  Session,
  'id' | 'userId' | 'createdAt' | 'lastUsedAt' | 'expiresAt' | 'revokedAt' | 'revokedReason'
> & { userAgent: string | null; ipAddress: string | null };

type RotationOutcome =
  { status: 'rotated'; session: SessionRow } | { status: 'reuse' } | { status: 'invalid' };

/**
 * Owns the refresh-token session lifecycle.
 *
 * Only SHA-256 digests of refresh tokens are stored. Refresh tokens rotate on
 * every use while the session keeps its original absolute `expiresAt`, so a
 * rotated chain can never outlive the original login.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly appConfig: AppConfigService,
  ) {}

  /**
   * Creates a new session (a new token family) and returns its raw refresh
   * token. Enforces `AUTH_MAX_ACTIVE_SESSIONS`, revoking the oldest sessions
   * first when the limit is exceeded (`0` disables the limit).
   */
  async createSession(userId: string, context: SessionContext = {}): Promise<IssuedSession> {
    const { maxActiveSessions } = this.appConfig.auth;
    const refreshToken = this.tokens.generateRefreshToken();
    const tokenHash = this.tokens.hashRefreshToken(refreshToken);
    const now = new Date();
    const expiresAt = this.expiresAtFrom(now);
    const metadata = normalizeContext(context);

    const session = await this.prisma.$transaction(async (tx) => {
      if (maxActiveSessions > 0) {
        await this.enforceActiveSessionLimit(tx, userId, maxActiveSessions, now);
      }

      return tx.session.create({
        data: {
          userId,
          tokenHash,
          familyId: randomUUID(),
          userAgent: metadata.userAgent,
          ipAddress: metadata.ipAddress,
          createdAt: now,
          lastUsedAt: now,
          expiresAt,
        },
        select: SESSION_SELECT,
      });
    });

    return { session: toSessionView(session, now), refreshToken };
  }

  /**
   * Exchanges a refresh token for a new one.
   *
   * The claim is a single conditional `UPDATE`, so concurrent requests cannot
   * both rotate the same token. The successor inherits `familyId`, points at
   * its predecessor and keeps the predecessor's `expiresAt` (absolute
   * lifetime). Presenting an already-rotated token again revokes the whole
   * family and fails.
   *
   * @throws {InvalidSessionError} when the token is unknown, expired, revoked
   * or replayed.
   */
  async rotateRefreshToken(refreshToken: string, context?: SessionContext): Promise<IssuedSession> {
    const tokenHash = this.hashOrReject(refreshToken);
    const nextRefreshToken = this.tokens.generateRefreshToken();
    const nextTokenHash = this.tokens.hashRefreshToken(nextRefreshToken);
    const now = new Date();

    const outcome = await this.prisma.$transaction<RotationOutcome>(async (tx) => {
      // Atomic claim: only a row that is still active and unexpired can be
      // claimed. The `ROTATED` reason is what a replay is detected by later.
      const claimed = await tx.session.updateMany({
        where: { tokenHash, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now, lastUsedAt: now, revokedReason: ROTATED_SESSION_REASON },
      });

      if (claimed.count === 0) {
        const existing = await tx.session.findUnique({
          where: { tokenHash },
          select: { familyId: true, revokedAt: true, revokedReason: true },
        });

        if (!existing) return { status: 'invalid' };

        const supersededByRotation =
          existing.revokedAt !== null && existing.revokedReason === ROTATED_SESSION_REASON;

        if (!supersededByRotation) {
          // Logout, session-limit eviction, password change, admin action or
          // expiry: reject without touching the rest of the family. An
          // ordinary logout can never be mistaken for rotation reuse.
          return { status: 'invalid' };
        }

        // A rotated token was presented twice: the token is compromised.
        await tx.session.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now, revokedReason: 'ROTATION_REUSE' },
        });
        return { status: 'reuse' };
      }

      const parent = await tx.session.findUniqueOrThrow({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          familyId: true,
          expiresAt: true,
          userAgent: true,
          ipAddress: true,
        },
      });

      const metadata = context ? normalizeContext(context) : normalizeContext(parent);

      const created = await tx.session.create({
        data: {
          userId: parent.userId,
          tokenHash: nextTokenHash,
          familyId: parent.familyId,
          parentSessionId: parent.id,
          userAgent: metadata.userAgent,
          ipAddress: metadata.ipAddress,
          createdAt: now,
          lastUsedAt: now,
          // Absolute lifetime preserved: rotation never extends a session.
          expiresAt: parent.expiresAt,
        },
        select: SESSION_SELECT,
      });

      return { status: 'rotated', session: created };
    });

    if (outcome.status === 'rotated') {
      return { session: toSessionView(outcome.session, now), refreshToken: nextRefreshToken };
    }

    if (outcome.status === 'reuse') {
      // No token, hash or user identifier is logged.
      this.logger.warn('Refresh token reuse detected; session family revoked');
    }

    throw new InvalidSessionError();
  }

  /**
   * Revokes one session. Pass `userId` to guarantee the caller can only revoke
   * their own session. Returns `false` when nothing was revoked (unknown,
   * already revoked, expired, or owned by another user).
   */
  async revokeSession(
    sessionId: string,
    options: { userId?: string; reason?: SessionRevocationReason } = {},
  ): Promise<boolean> {
    const { userId, reason = 'LOGOUT' } = options;

    const result = await this.prisma.session.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        ...(userId === undefined ? {} : { userId }),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });

    return result.count === 1;
  }

  /**
   * Revokes the session that owns the given refresh token (logout).
   *
   * Already-revoked sessions are left untouched, so logging out with a
   * superseded token can neither revive nor clear its rotation marker.
   */
  async revokeSessionByRefreshToken(
    refreshToken: string,
    reason: SessionRevocationReason = 'LOGOUT',
  ): Promise<boolean> {
    const tokenHash = this.hashOrReject(refreshToken);

    const result = await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });

    return result.count === 1;
  }

  /** Revokes every active session of a user. Returns the number revoked. */
  async revokeAllUserSessions(
    userId: string,
    reason: SessionRevocationReason = 'LOGOUT',
  ): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });

    return result.count;
  }

  /** Lists a user's sessions (newest first) without token hashes. */
  async listUserSessions(userId: string): Promise<SessionView[]> {
    const now = new Date();
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: SESSION_SELECT,
    });

    return sessions.map((session) => toSessionView(session, now));
  }

  /** Cursor position for keyset pagination: `createdAt DESC, id DESC`. */
  async listUserSessionsPage(
    userId: string,
    options: { limit: number; cursor?: { createdAt: Date; id: string } },
  ): Promise<{
    sessions: SessionView[];
    nextCursor: { createdAt: Date; id: string } | null;
  }> {
    const now = new Date();
    const { limit, cursor } = options;

    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        // Keyset pagination: strictly after the cursor in (createdAt, id) order.
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      // One extra row tells us whether another page exists.
      take: limit + 1,
      select: SESSION_SELECT,
    });

    const hasMore = sessions.length > limit;
    const page = hasMore ? sessions.slice(0, limit) : sessions;
    const last = page[page.length - 1];

    return {
      sessions: page.map((session) => toSessionView(session, now)),
      nextCursor: hasMore && last ? { createdAt: last.createdAt, id: last.id } : null,
    };
  }

  private expiresAtFrom(now: Date): Date {
    return new Date(now.getTime() + this.appConfig.auth.refreshTtlSeconds * 1000);
  }

  /**
   * Serializes session creation per user and trims the oldest sessions.
   *
   * Locking the `User` row (`FOR UPDATE`) inside the same transaction makes
   * concurrent logins for one account queue up, so counting, eviction and the
   * insert are atomic with respect to each other and the active-session limit
   * can never be exceeded. Different users lock different rows and proceed in
   * parallel.
   */
  private async enforceActiveSessionLimit(
    tx: Prisma.TransactionClient,
    userId: string,
    limit: number,
    now: Date,
  ): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;

    const active = await tx.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });

    // Revoke just enough of the oldest sessions to make room for the new one.
    const overflow = active.length - limit + 1;
    if (overflow <= 0) return;

    await tx.session.updateMany({
      where: { id: { in: active.slice(0, overflow).map((session) => session.id) } },
      data: { revokedAt: now, revokedReason: 'SESSION_LIMIT' },
    });
  }

  private hashOrReject(refreshToken: string): string {
    try {
      return this.tokens.hashRefreshToken(refreshToken);
    } catch {
      throw new InvalidSessionError();
    }
  }
}

/** Trims, strips control characters and caps a client-supplied string. */
export function sanitizeContextValue(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  if (typeof value !== 'string') return null;

  // Control characters would corrupt logs and admin UIs. Replaced one by one
  // (rather than with a control-character regex) so the intent stays explicit.
  const printable = Array.from(value, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? ' ' : char;
  }).join('');
  const cleaned = printable.trim();
  if (cleaned.length === 0) return null;

  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

function normalizeContext(context: SessionContext): {
  userAgent: string | null;
  ipAddress: string | null;
} {
  return {
    userAgent: sanitizeContextValue(context.userAgent, SESSION_USER_AGENT_MAX_LENGTH),
    ipAddress: sanitizeContextValue(context.ipAddress, SESSION_IP_MAX_LENGTH),
  };
}

function toSessionView(session: SessionRow, now: Date): SessionView {
  return {
    ...session,
    active: session.revokedAt === null && session.expiresAt.getTime() > now.getTime(),
  };
}
