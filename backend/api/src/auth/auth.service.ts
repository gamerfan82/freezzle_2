import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request } from 'express';

import { isEmailLengthValid, normalizeEmail } from '../common/utils/email';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../database/prisma.service';
import type {
  AuthRequestContext,
  AuthenticatedUser,
  IssuedAuthResult,
  PublicUser,
} from './auth.types';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { PasswordPolicyError } from './password/password-policy';
import { PasswordService } from './password/password.service';
import { InvalidSessionError } from './session/session.service';
import { SessionService } from './session/session.service';
import { TokenService } from './token/token.service';

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const LOGIN_SELECT = {
  ...USER_SELECT,
  passwordHash: true,
  deletedAt: true,
} satisfies Prisma.UserSelect;

/**
 * A valid Argon2id hash of a throwaway value, used only to keep login timing
 * uniform when the email does not exist. It is not a credential and unlocks
 * nothing; no plaintext user password ever matches it.
 */
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$aT8RTquQRkZfMoPcCQ+4nw$Y3FOOLVU+hYu/GB2g2JC+GqdKHDOV9aCHxnSPGvLh9s';

const GENERIC_CREDENTIALS_ERROR = 'Invalid email or password';
const INACTIVE_ACCOUNT_ERROR = 'Account is not active';
const INVALID_REFRESH_ERROR = 'Refresh token missing or invalid';
const INVALID_ACCESS_ERROR = 'Invalid or expired access token';
const SESSION_NOT_FOUND_ERROR = 'Session not found';

/** Default and maximum page size for `GET /auth/sessions`. */
export const DEFAULT_SESSION_PAGE_SIZE = 20;
export const MAX_SESSION_PAGE_SIZE = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Session data safe to return to its owner. */
export interface SessionSummaryView {
  id: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
  active: boolean;
  current: boolean;
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function toPublicUser(user: {
  id: string;
  email: string;
  name: string | null;
  role: PublicUser['role'];
  status: PublicUser['status'];
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

/**
 * Authentication use-cases composed from the existing password, token and
 * session services. Contains no HTTP-specific logic beyond mapping domain
 * failures onto HTTP exceptions.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly appConfig: AppConfigService,
  ) {}

  /** Creates a `USER` account plus its first session. */
  async register(dto: RegisterDto, context: AuthRequestContext): Promise<IssuedAuthResult> {
    const email = normalizeEmail(dto.email);

    if (!isEmailLengthValid(email)) {
      throw new BadRequestException('email must be a valid email address');
    }

    this.assertPasswordPolicy(dto.password, email);

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.passwords.hash(dto.password, { email });

    let user: {
      id: string;
      email: string;
      name: string | null;
      role: PublicUser['role'];
      status: PublicUser['status'];
      createdAt: Date;
    };

    try {
      user = await this.prisma.user.create({
        // `role` is fixed here; client input can never choose it.
        data: { email, passwordHash, name: dto.name ?? null, role: 'USER' },
        select: USER_SELECT,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }

    return this.issueSession(user, context);
  }

  /** Verifies credentials and opens a new session. */
  async login(dto: LoginDto, context: AuthRequestContext): Promise<IssuedAuthResult> {
    const email = normalizeEmail(dto.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: LOGIN_SELECT,
    });

    // Constant work whether or not the account exists: no enumeration signal.
    const passwordMatches = await this.passwords.verify(
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      dto.password,
    );

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(GENERIC_CREDENTIALS_ERROR);
    }

    if (user.deletedAt !== null || user.status !== 'ACTIVE') {
      throw new ForbiddenException(INACTIVE_ACCOUNT_ERROR);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSession(user, context);
  }

  /**
   * Rotates the session behind the refresh cookie and issues a new access
   * token. The absolute session expiry is preserved by `SessionService`.
   */
  async refresh(
    refreshToken: string | null,
    context: AuthRequestContext,
  ): Promise<IssuedAuthResult> {
    if (!refreshToken) {
      throw new UnauthorizedException(INVALID_REFRESH_ERROR);
    }

    let rotated: Awaited<ReturnType<SessionService['rotateRefreshToken']>>;
    try {
      rotated = await this.sessions.rotateRefreshToken(refreshToken, context);
    } catch (error) {
      if (error instanceof InvalidSessionError) {
        throw new UnauthorizedException(INVALID_REFRESH_ERROR);
      }
      throw error;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: rotated.session.userId },
      select: { ...USER_SELECT, deletedAt: true },
    });

    if (!user || user.deletedAt !== null || user.status !== 'ACTIVE') {
      // The token was valid but the account is no longer usable.
      await this.sessions.revokeSession(rotated.session.id, { reason: 'ADMIN_ACTION' });
      throw new ForbiddenException(INACTIVE_ACCOUNT_ERROR);
    }

    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      sid: rotated.session.id,
      role: user.role,
    });

    return {
      response: {
        accessToken,
        tokenType: 'Bearer',
        expiresIn: this.appConfig.auth.accessTtlSeconds,
        user: toPublicUser(user),
      },
      refreshToken: rotated.refreshToken,
      expiresAt: rotated.session.expiresAt,
    };
  }

  /**
   * Revokes the session behind the refresh cookie. Idempotent and silent:
   * callers learn nothing about whether the token was valid.
   */
  async logout(refreshToken: string | null): Promise<void> {
    if (!refreshToken) return;

    try {
      await this.sessions.revokeSessionByRefreshToken(refreshToken);
    } catch {
      // Unknown/garbage tokens are ignored; the cookie is cleared regardless.
    }
  }

  /**
   * Resolves an access token to a live user, re-checking the session and the
   * account on every request. Throws for revoked sessions, suspended or
   * soft-deleted users, and mismatched subjects.
   */
  async authenticateAccessToken(token: string): Promise<AuthenticatedUser> {
    let claims: Awaited<ReturnType<TokenService['verifyAccessToken']>>;
    try {
      claims = await this.tokens.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException(INVALID_ACCESS_ERROR);
    }

    const [session, user] = await Promise.all([
      this.prisma.session.findUnique({
        where: { id: claims.sid },
        select: { id: true, userId: true, revokedAt: true, expiresAt: true },
      }),
      this.prisma.user.findUnique({
        where: { id: claims.sub },
        select: { ...USER_SELECT, deletedAt: true },
      }),
    ]);

    const sessionIsActive =
      session !== null &&
      session.revokedAt === null &&
      session.expiresAt.getTime() > Date.now() &&
      session.userId === claims.sub;

    if (!sessionIsActive || !user || user.deletedAt !== null || user.status !== 'ACTIVE') {
      throw new UnauthorizedException(INVALID_ACCESS_ERROR);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      // Authorization uses the current database role, never the token claim.
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
      sessionId: session.id,
    };
  }

  /**
   * Lists the caller's sessions, newest first, flagging the one that
   * authenticated this request. Token hashes and rotation lineage are never
   * selected. Identity always comes from the verified access token.
   *
   * Cursor pagination uses the stable `(createdAt DESC, id DESC)` order.
   */
  async listSessions(
    userId: string,
    currentSessionId: string,
    options: { limit?: number; cursor?: string } = {},
  ): Promise<{ items: SessionSummaryView[]; nextCursor: string | null }> {
    const limit = options.limit ?? DEFAULT_SESSION_PAGE_SIZE;
    const cursor = options.cursor ? decodeSessionCursor(options.cursor) : undefined;

    const page = await this.sessions.listUserSessionsPage(userId, { limit, cursor });

    return {
      items: page.sessions.map((session) => ({
        id: session.id,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        expiresAt: session.expiresAt,
        userAgent: session.userAgent,
        ipAddress: session.ipAddress,
        active: session.active,
        current: session.id === currentSessionId,
      })),
      nextCursor: page.nextCursor ? encodeSessionCursor(page.nextCursor) : null,
    };
  }

  /**
   * Revokes one of the caller's sessions.
   *
   * Sessions belonging to another user are reported exactly like missing ones
   * (404) so IDs cannot be probed. Revoking an already-revoked own session is a
   * no-op that still succeeds, keeping repeated calls predictable.
   */
  async revokeOwnedSession(userId: string, sessionId: string): Promise<void> {
    if (!UUID_PATTERN.test(sessionId)) {
      throw new NotFoundException(SESSION_NOT_FOUND_ERROR);
    }

    const owned = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    });

    if (!owned) {
      throw new NotFoundException(SESSION_NOT_FOUND_ERROR);
    }

    await this.sessions.revokeSession(sessionId, { userId, reason: 'LOGOUT' });
  }

  /** Revokes every active session of the caller and returns how many died. */
  async revokeAllSessions(userId: string): Promise<number> {
    return this.sessions.revokeAllUserSessions(userId, 'LOGOUT');
  }

  private async issueSession(
    user: {
      id: string;
      email: string;
      name: string | null;
      role: PublicUser['role'];
      status: PublicUser['status'];
      createdAt: Date;
    },
    context: AuthRequestContext,
  ): Promise<IssuedAuthResult> {
    const issued = await this.sessions.createSession(user.id, {
      userAgent: context.userAgent ?? null,
      ipAddress: context.ipAddress ?? null,
    });

    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      sid: issued.session.id,
      role: user.role,
    });

    return {
      response: {
        accessToken,
        tokenType: 'Bearer',
        expiresIn: this.appConfig.auth.accessTtlSeconds,
        user: toPublicUser(user),
      },
      refreshToken: issued.refreshToken,
      expiresAt: issued.session.expiresAt,
    };
  }

  private assertPasswordPolicy(password: string, email: string): void {
    try {
      this.passwords.assertPolicy(password, email);
    } catch (error) {
      if (error instanceof PasswordPolicyError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}

/**
 * Opaque pagination cursor: base64url JSON with the sort key values. Clients
 * must treat it as opaque; an unreadable value is a 400, never a silent reset.
 */
function encodeSessionCursor(cursor: { createdAt: Date; id: string }): string {
  return Buffer.from(
    JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id }),
    'utf8',
  ).toString('base64url');
}

function decodeSessionCursor(cursor: string): { createdAt: Date; id: string } {
  const invalid = (): never => {
    throw new BadRequestException('Invalid pagination cursor');
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return invalid();
  }

  if (typeof parsed !== 'object' || parsed === null) return invalid();

  const { c, i } = parsed as { c?: unknown; i?: unknown };
  if (typeof c !== 'string' || typeof i !== 'string') return invalid();

  const createdAt = new Date(c);
  if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(i)) return invalid();

  return { createdAt, id: i };
}

/** Convenience accessor used by the controller for request metadata. */
export function toAuthContext(request: Request): AuthRequestContext {
  const userAgent = request.headers['user-agent'];

  return {
    userAgent: typeof userAgent === 'string' ? userAgent : null,
    ipAddress: request.ip ?? null,
  };
}
