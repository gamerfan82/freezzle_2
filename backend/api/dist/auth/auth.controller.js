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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const swagger_1 = require("@nestjs/swagger");
const app_config_service_1 = require("../config/app-config.service");
const auth_cookies_1 = require("./auth-cookies");
const auth_service_1 = require("./auth.service");
const current_user_decorator_1 = require("./decorators/current-user.decorator");
const public_decorator_1 = require("./decorators/public.decorator");
const auth_response_dto_1 = require("./dto/auth-response.dto");
const list_sessions_query_dto_1 = require("./dto/list-sessions-query.dto");
const login_dto_1 = require("./dto/login.dto");
const register_dto_1 = require("./dto/register.dto");
const session_response_dto_1 = require("./dto/session-response.dto");
const csrf_origin_guard_1 = require("./guards/csrf-origin.guard");
function toUserResponse(user) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
    };
}
let AuthController = class AuthController {
    authService;
    appConfig;
    constructor(authService, appConfig) {
        this.authService = authService;
        this.appConfig = appConfig;
    }
    async register(dto, request, response) {
        const result = await this.authService.register(dto, (0, auth_service_1.toAuthContext)(request));
        (0, auth_cookies_1.setRefreshCookie)(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);
        return result.response;
    }
    async login(dto, request, response) {
        const result = await this.authService.login(dto, (0, auth_service_1.toAuthContext)(request));
        (0, auth_cookies_1.setRefreshCookie)(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);
        return result.response;
    }
    async refresh(request, response) {
        const result = await this.authService.refresh((0, auth_cookies_1.readCookie)(request, this.appConfig.auth.cookie.name), (0, auth_service_1.toAuthContext)(request));
        (0, auth_cookies_1.setRefreshCookie)(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);
        return result.response;
    }
    async logout(request, response) {
        await this.authService.logout((0, auth_cookies_1.readCookie)(request, this.appConfig.auth.cookie.name));
        (0, auth_cookies_1.clearRefreshCookie)(response, this.appConfig.auth.cookie);
    }
    async listSessions(user, query) {
        return this.authService.listSessions(user.id, user.sessionId, {
            limit: query.limit,
            cursor: query.cursor,
        });
    }
    async revokeSession(user, sessionId) {
        await this.authService.revokeOwnedSession(user.id, sessionId);
    }
    async logoutAll(user, response) {
        const revokedCount = await this.authService.revokeAllSessions(user.id);
        (0, auth_cookies_1.clearRefreshCookie)(response, this.appConfig.auth.cookie);
        return { revokedCount };
    }
    me(user) {
        return toUserResponse(user);
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(throttler_1.ThrottlerGuard),
    (0, common_1.Post)('register'),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    (0, swagger_1.ApiOperation)({ summary: 'Register a USER account and open a session' }),
    (0, swagger_1.ApiCreatedResponse)({ type: auth_response_dto_1.AuthResponseDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Email already registered' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid input or weak password' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [register_dto_1.RegisterDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(throttler_1.ThrottlerGuard),
    (0, common_1.Post)('login'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Authenticate with email and password' }),
    (0, swagger_1.ApiOkResponse)({ type: auth_response_dto_1.AuthResponseDto }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Invalid credentials' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Account is suspended or deleted' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [login_dto_1.LoginDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(throttler_1.ThrottlerGuard, csrf_origin_guard_1.CsrfOriginGuard),
    (0, common_1.Post)('refresh'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiCookieAuth)('refresh'),
    (0, swagger_1.ApiOperation)({
        summary: 'Rotate the refresh cookie and issue a new access token',
        description: 'The refresh token is read exclusively from the HttpOnly cookie.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: auth_response_dto_1.AuthResponseDto }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, expired or reused refresh token' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Foreign origin or unusable account' }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(csrf_origin_guard_1.CsrfOriginGuard),
    (0, common_1.Post)('logout'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    (0, swagger_1.ApiCookieAuth)('refresh'),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke the current session and clear the refresh cookie' }),
    (0, swagger_1.ApiNoContentResponse)({ description: 'Logged out (always idempotent)' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Foreign origin' }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Get)('sessions'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({
        summary: "List the authenticated user's sessions",
        description: 'Cursor paginated, newest first, ordered by createdAt DESC then id DESC. ' +
            'Pass `nextCursor` back as `cursor`; `null` means the last page.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: session_response_dto_1.SessionPageDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid limit or cursor' }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, list_sessions_query_dto_1.ListSessionsQueryDto]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "listSessions", null);
__decorate([
    (0, common_1.Delete)('sessions/:id'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: "Revoke one of the authenticated user's sessions" }),
    (0, swagger_1.ApiNoContentResponse)({ description: 'Session revoked (idempotent)' }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'Session does not exist or belongs to another user' }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "revokeSession", null);
__decorate([
    (0, common_1.Post)('logout-all'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke every active session of the authenticated user' }),
    (0, swagger_1.ApiOkResponse)({ type: session_response_dto_1.LogoutAllResponseDto }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logoutAll", null);
__decorate([
    (0, common_1.Get)('me'),
    (0, swagger_1.ApiCookieAuth)('refresh'),
    (0, swagger_1.ApiOperation)({ summary: 'Return the authenticated user' }),
    (0, swagger_1.ApiOkResponse)({ type: auth_response_dto_1.MeResponseDto }),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", auth_response_dto_1.MeResponseDto)
], AuthController.prototype, "me", null);
exports.AuthController = AuthController = __decorate([
    (0, swagger_1.ApiTags)('auth'),
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService,
        app_config_service_1.AppConfigService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map