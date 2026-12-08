import type { Request } from 'express';
import type { UserRole, UserStatus } from '@prisma/client';

/** Identity attached to an authenticated request by `JwtAuthGuard`. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  /** Session validated for this request. */
  sessionId: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/** Safe user representation: never contains `passwordHash` or session data. */
export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: PublicUser;
}

/** Result of register/login/refresh, before the cookie is written. */
export interface IssuedAuthResult {
  response: AuthResponse;
  refreshToken: string;
  expiresAt: Date;
}

/** Client metadata captured for the session row. */
export interface AuthRequestContext {
  userAgent?: string | null;
  ipAddress?: string | null;
}
