import type { SessionRevocationReason } from '@prisma/client';
export interface SessionContext {
    userAgent?: string | null;
    ipAddress?: string | null;
}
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
    active: boolean;
}
export interface IssuedSession {
    session: SessionView;
    refreshToken: string;
}
