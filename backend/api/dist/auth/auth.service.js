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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = exports.MAX_SESSION_PAGE_SIZE = exports.DEFAULT_SESSION_PAGE_SIZE = void 0;
exports.toAuthContext = toAuthContext;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const email_1 = require("../common/utils/email");
const app_config_service_1 = require("../config/app-config.service");
const prisma_service_1 = require("../database/prisma.service");
const password_policy_1 = require("./password/password-policy");
const password_service_1 = require("./password/password.service");
const session_service_1 = require("./session/session.service");
const session_service_2 = require("./session/session.service");
const token_service_1 = require("./token/token.service");
const USER_SELECT = {
    id: true,
    email: true,
    name: true,
    role: true,
    status: true,
    createdAt: true,
};
const LOGIN_SELECT = {
    ...USER_SELECT,
    passwordHash: true,
    deletedAt: true,
};
const DUMMY_PASSWORD_HASH = '$argon2id$v=19$m=19456,t=2,p=1$aT8RTquQRkZfMoPcCQ+4nw$Y3FOOLVU+hYu/GB2g2JC+GqdKHDOV9aCHxnSPGvLh9s';
const GENERIC_CREDENTIALS_ERROR = 'Invalid email or password';
const INACTIVE_ACCOUNT_ERROR = 'Account is not active';
const INVALID_REFRESH_ERROR = 'Refresh token missing or invalid';
const INVALID_ACCESS_ERROR = 'Invalid or expired access token';
const SESSION_NOT_FOUND_ERROR = 'Session not found';
exports.DEFAULT_SESSION_PAGE_SIZE = 20;
exports.MAX_SESSION_PAGE_SIZE = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isUniqueViolation(error) {
    return error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
function toPublicUser(user) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
    };
}
let AuthService = class AuthService {
    prisma;
    passwords;
    tokens;
    sessions;
    appConfig;
    constructor(prisma, passwords, tokens, sessions, appConfig) {
        this.prisma = prisma;
        this.passwords = passwords;
        this.tokens = tokens;
        this.sessions = sessions;
        this.appConfig = appConfig;
    }
    async register(dto, context) {
        const email = (0, email_1.normalizeEmail)(dto.email);
        if (!(0, email_1.isEmailLengthValid)(email)) {
            throw new common_1.BadRequestException('email must be a valid email address');
        }
        this.assertPasswordPolicy(dto.password, email);
        const existing = await this.prisma.user.findUnique({
            where: { email },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.ConflictException('An account with this email already exists');
        }
        const passwordHash = await this.passwords.hash(dto.password, { email });
        let user;
        try {
            user = await this.prisma.user.create({
                data: { email, passwordHash, name: dto.name ?? null, role: 'USER' },
                select: USER_SELECT,
            });
        }
        catch (error) {
            if (isUniqueViolation(error)) {
                throw new common_1.ConflictException('An account with this email already exists');
            }
            throw error;
        }
        return this.issueSession(user, context);
    }
    async login(dto, context) {
        const email = (0, email_1.normalizeEmail)(dto.email);
        const user = await this.prisma.user.findUnique({
            where: { email },
            select: LOGIN_SELECT,
        });
        const passwordMatches = await this.passwords.verify(user?.passwordHash ?? DUMMY_PASSWORD_HASH, dto.password);
        if (!user || !passwordMatches) {
            throw new common_1.UnauthorizedException(GENERIC_CREDENTIALS_ERROR);
        }
        if (user.deletedAt !== null || user.status !== 'ACTIVE') {
            throw new common_1.ForbiddenException(INACTIVE_ACCOUNT_ERROR);
        }
        await this.prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
        });
        return this.issueSession(user, context);
    }
    async refresh(refreshToken, context) {
        if (!refreshToken) {
            throw new common_1.UnauthorizedException(INVALID_REFRESH_ERROR);
        }
        let rotated;
        try {
            rotated = await this.sessions.rotateRefreshToken(refreshToken, context);
        }
        catch (error) {
            if (error instanceof session_service_1.InvalidSessionError) {
                throw new common_1.UnauthorizedException(INVALID_REFRESH_ERROR);
            }
            throw error;
        }
        const user = await this.prisma.user.findUnique({
            where: { id: rotated.session.userId },
            select: { ...USER_SELECT, deletedAt: true },
        });
        if (!user || user.deletedAt !== null || user.status !== 'ACTIVE') {
            await this.sessions.revokeSession(rotated.session.id, { reason: 'ADMIN_ACTION' });
            throw new common_1.ForbiddenException(INACTIVE_ACCOUNT_ERROR);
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
    async logout(refreshToken) {
        if (!refreshToken)
            return;
        try {
            await this.sessions.revokeSessionByRefreshToken(refreshToken);
        }
        catch {
        }
    }
    async authenticateAccessToken(token) {
        let claims;
        try {
            claims = await this.tokens.verifyAccessToken(token);
        }
        catch {
            throw new common_1.UnauthorizedException(INVALID_ACCESS_ERROR);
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
        const sessionIsActive = session !== null &&
            session.revokedAt === null &&
            session.expiresAt.getTime() > Date.now() &&
            session.userId === claims.sub;
        if (!sessionIsActive || !user || user.deletedAt !== null || user.status !== 'ACTIVE') {
            throw new common_1.UnauthorizedException(INVALID_ACCESS_ERROR);
        }
        return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            status: user.status,
            createdAt: user.createdAt,
            sessionId: session.id,
        };
    }
    async listSessions(userId, currentSessionId, options = {}) {
        const limit = options.limit ?? exports.DEFAULT_SESSION_PAGE_SIZE;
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
    async revokeOwnedSession(userId, sessionId) {
        if (!UUID_PATTERN.test(sessionId)) {
            throw new common_1.NotFoundException(SESSION_NOT_FOUND_ERROR);
        }
        const owned = await this.prisma.session.findFirst({
            where: { id: sessionId, userId },
            select: { id: true },
        });
        if (!owned) {
            throw new common_1.NotFoundException(SESSION_NOT_FOUND_ERROR);
        }
        await this.sessions.revokeSession(sessionId, { userId, reason: 'LOGOUT' });
    }
    async revokeAllSessions(userId) {
        return this.sessions.revokeAllUserSessions(userId, 'LOGOUT');
    }
    async issueSession(user, context) {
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
    assertPasswordPolicy(password, email) {
        try {
            this.passwords.assertPolicy(password, email);
        }
        catch (error) {
            if (error instanceof password_policy_1.PasswordPolicyError) {
                throw new common_1.BadRequestException(error.message);
            }
            throw error;
        }
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        password_service_1.PasswordService,
        token_service_1.TokenService,
        session_service_2.SessionService,
        app_config_service_1.AppConfigService])
], AuthService);
function encodeSessionCursor(cursor) {
    return Buffer.from(JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id }), 'utf8').toString('base64url');
}
function decodeSessionCursor(cursor) {
    const invalid = () => {
        throw new common_1.BadRequestException('Invalid pagination cursor');
    };
    let parsed;
    try {
        parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    }
    catch {
        return invalid();
    }
    if (typeof parsed !== 'object' || parsed === null)
        return invalid();
    const { c, i } = parsed;
    if (typeof c !== 'string' || typeof i !== 'string')
        return invalid();
    const createdAt = new Date(c);
    if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(i))
        return invalid();
    return { createdAt, id: i };
}
function toAuthContext(request) {
    const userAgent = request.headers['user-agent'];
    return {
        userAgent: typeof userAgent === 'string' ? userAgent : null,
        ipAddress: request.ip ?? null,
    };
}
//# sourceMappingURL=auth.service.js.map