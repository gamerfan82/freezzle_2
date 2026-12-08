import type { Request } from 'express';
import type { UserRole, UserStatus } from '@prisma/client';
export interface AuthenticatedUser {
    id: string;
    email: string;
    name: string | null;
    role: UserRole;
    status: UserStatus;
    createdAt: Date;
    sessionId: string;
}
export interface AuthenticatedRequest extends Request {
    user?: AuthenticatedUser;
}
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
export interface IssuedAuthResult {
    response: AuthResponse;
    refreshToken: string;
    expiresAt: Date;
}
export interface AuthRequestContext {
    userAgent?: string | null;
    ipAddress?: string | null;
}
