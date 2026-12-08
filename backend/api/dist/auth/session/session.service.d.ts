import type { SessionRevocationReason } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { TokenService } from '../token/token.service';
import type { IssuedSession, SessionContext, SessionView } from './session.types';
export declare const SESSION_USER_AGENT_MAX_LENGTH = 512;
export declare const SESSION_IP_MAX_LENGTH = 64;
export declare const ROTATED_SESSION_REASON: "ROTATED";
export declare class InvalidSessionError extends Error {
    constructor();
}
export declare class SessionService {
    private readonly prisma;
    private readonly tokens;
    private readonly appConfig;
    private readonly logger;
    constructor(prisma: PrismaService, tokens: TokenService, appConfig: AppConfigService);
    createSession(userId: string, context?: SessionContext): Promise<IssuedSession>;
    rotateRefreshToken(refreshToken: string, context?: SessionContext): Promise<IssuedSession>;
    revokeSession(sessionId: string, options?: {
        userId?: string;
        reason?: SessionRevocationReason;
    }): Promise<boolean>;
    revokeSessionByRefreshToken(refreshToken: string, reason?: SessionRevocationReason): Promise<boolean>;
    revokeAllUserSessions(userId: string, reason?: SessionRevocationReason): Promise<number>;
    listUserSessions(userId: string): Promise<SessionView[]>;
    listUserSessionsPage(userId: string, options: {
        limit: number;
        cursor?: {
            createdAt: Date;
            id: string;
        };
    }): Promise<{
        sessions: SessionView[];
        nextCursor: {
            createdAt: Date;
            id: string;
        } | null;
    }>;
    private expiresAtFrom;
    private enforceActiveSessionLimit;
    private hashOrReject;
}
export declare function sanitizeContextValue(value: string | null | undefined, maxLength: number): string | null;
