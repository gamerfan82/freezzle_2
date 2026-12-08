import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../database/prisma.service';
import type { AuthRequestContext, AuthenticatedUser, IssuedAuthResult } from './auth.types';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { PasswordService } from './password/password.service';
import { SessionService } from './session/session.service';
import { TokenService } from './token/token.service';
export declare const DEFAULT_SESSION_PAGE_SIZE = 20;
export declare const MAX_SESSION_PAGE_SIZE = 100;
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
export declare class AuthService {
    private readonly prisma;
    private readonly passwords;
    private readonly tokens;
    private readonly sessions;
    private readonly appConfig;
    constructor(prisma: PrismaService, passwords: PasswordService, tokens: TokenService, sessions: SessionService, appConfig: AppConfigService);
    register(dto: RegisterDto, context: AuthRequestContext): Promise<IssuedAuthResult>;
    login(dto: LoginDto, context: AuthRequestContext): Promise<IssuedAuthResult>;
    refresh(refreshToken: string | null, context: AuthRequestContext): Promise<IssuedAuthResult>;
    logout(refreshToken: string | null): Promise<void>;
    authenticateAccessToken(token: string): Promise<AuthenticatedUser>;
    listSessions(userId: string, currentSessionId: string, options?: {
        limit?: number;
        cursor?: string;
    }): Promise<{
        items: SessionSummaryView[];
        nextCursor: string | null;
    }>;
    revokeOwnedSession(userId: string, sessionId: string): Promise<void>;
    revokeAllSessions(userId: string): Promise<number>;
    private issueSession;
    private assertPasswordPolicy;
}
export declare function toAuthContext(request: Request): AuthRequestContext;
