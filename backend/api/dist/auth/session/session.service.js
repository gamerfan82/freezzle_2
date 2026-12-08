"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var SessionService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionService = exports.InvalidSessionError = exports.ROTATED_SESSION_REASON = exports.SESSION_IP_MAX_LENGTH = exports.SESSION_USER_AGENT_MAX_LENGTH = void 0;
exports.sanitizeContextValue = sanitizeContextValue;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const app_config_service_1 = require("../../config/app-config.service");
const prisma_service_1 = require("../../database/prisma.service");
const token_service_1 = require("../token/token.service");
exports.SESSION_USER_AGENT_MAX_LENGTH = 512;
exports.SESSION_IP_MAX_LENGTH = 64;
exports.ROTATED_SESSION_REASON = 'ROTATED';
class InvalidSessionError extends Error {
    constructor() {
        super('Invalid or expired session');
        this.name = 'InvalidSessionError';
    }
}
exports.InvalidSessionError = InvalidSessionError;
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
};
let SessionService = SessionService_1 = class SessionService {
    prisma;
    tokens;
    appConfig;
    logger = new common_1.Logger(SessionService_1.name);
    constructor(prisma, tokens, appConfig) {
        this.prisma = prisma;
        this.tokens = tokens;
        this.appConfig = appConfig;
    }
    async createSession(userId, context = {}) {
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
                    familyId: (0, node_crypto_1.randomUUID)(),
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
    async rotateRefreshToken(refreshToken, context) {
        const tokenHash = this.hashOrReject(refreshToken);
        const nextRefreshToken = this.tokens.generateRefreshToken();
        const nextTokenHash = this.tokens.hashRefreshToken(nextRefreshToken);
        const now = new Date();
        const outcome = await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.session.updateMany({
                where: { tokenHash, revokedAt: null, expiresAt: { gt: now } },
                data: { revokedAt: now, lastUsedAt: now, revokedReason: exports.ROTATED_SESSION_REASON },
            });
            if (claimed.count === 0) {
                const existing = await tx.session.findUnique({
                    where: { tokenHash },
                    select: { familyId: true, revokedAt: true, revokedReason: true },
                });
                if (!existing)
                    return { status: 'invalid' };
                const supersededByRotation = existing.revokedAt !== null && existing.revokedReason === exports.ROTATED_SESSION_REASON;
                if (!supersededByRotation) {
                    return { status: 'invalid' };
                }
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
            this.logger.warn('Refresh token reuse detected; session family revoked');
        }
        throw new InvalidSessionError();
    }
    async revokeSession(sessionId, options = {}) {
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
    async revokeSessionByRefreshToken(refreshToken, reason = 'LOGOUT') {
        const tokenHash = this.hashOrReject(refreshToken);
        const result = await this.prisma.session.updateMany({
            where: { tokenHash, revokedAt: null },
            data: { revokedAt: new Date(), revokedReason: reason },
        });
        return result.count === 1;
    }
    async revokeAllUserSessions(userId, reason = 'LOGOUT') {
        const result = await this.prisma.session.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date(), revokedReason: reason },
        });
        return result.count;
    }
    async listUserSessions(userId) {
        const now = new Date();
        const sessions = await this.prisma.session.findMany({
            where: { userId },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            select: SESSION_SELECT,
        });
        return sessions.map((session) => toSessionView(session, now));
    }
    async listUserSessionsPage(userId, options) {
        const now = new Date();
        const { limit, cursor } = options;
        const sessions = await this.prisma.session.findMany({
            where: {
                userId,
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
    expiresAtFrom(now) {
        return new Date(now.getTime() + this.appConfig.auth.refreshTtlSeconds * 1000);
    }
    async enforceActiveSessionLimit(tx, userId, limit, now) {
        await tx.$queryRaw `SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
        const active = await tx.session.findMany({
            where: { userId, revokedAt: null, expiresAt: { gt: now } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { id: true },
        });
        const overflow = active.length - limit + 1;
        if (overflow <= 0)
            return;
        await tx.session.updateMany({
            where: { id: { in: active.slice(0, overflow).map((session) => session.id) } },
            data: { revokedAt: now, revokedReason: 'SESSION_LIMIT' },
        });
    }
    hashOrReject(refreshToken) {
        try {
            return this.tokens.hashRefreshToken(refreshToken);
        }
        catch {
            throw new InvalidSessionError();
        }
    }
};
exports.SessionService = SessionService;
exports.SessionService = SessionService = SessionService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        token_service_1.TokenService,
        app_config_service_1.AppConfigService])
], SessionService);
function sanitizeContextValue(value, maxLength) {
    if (typeof value !== 'string')
        return null;
    const printable = Array.from(value, (char) => {
        const code = char.codePointAt(0) ?? 0;
        return code < 0x20 || code === 0x7f ? ' ' : char;
    }).join('');
    const cleaned = printable.trim();
    if (cleaned.length === 0)
        return null;
    return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}
function normalizeContext(context) {
    return {
        userAgent: sanitizeContextValue(context.userAgent, exports.SESSION_USER_AGENT_MAX_LENGTH),
        ipAddress: sanitizeContextValue(context.ipAddress, exports.SESSION_IP_MAX_LENGTH),
    };
}
function toSessionView(session, now) {
    return {
        ...session,
        active: session.revokedAt === null && session.expiresAt.getTime() > now.getTime(),
    };
}
//# sourceMappingURL=session.service.js.map