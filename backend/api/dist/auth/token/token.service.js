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
exports.TokenService = exports.InvalidAccessTokenError = exports.REFRESH_TOKEN_HASH_LENGTH = exports.REFRESH_TOKEN_BYTES = exports.ACCESS_TOKEN_ALGORITHM = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const node_crypto_1 = require("node:crypto");
const app_config_service_1 = require("../../config/app-config.service");
const token_types_1 = require("./token.types");
exports.ACCESS_TOKEN_ALGORITHM = 'HS256';
exports.REFRESH_TOKEN_BYTES = 32;
exports.REFRESH_TOKEN_HASH_LENGTH = 64;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
class InvalidAccessTokenError extends Error {
    constructor() {
        super('Invalid or expired access token');
        this.name = 'InvalidAccessTokenError';
    }
}
exports.InvalidAccessTokenError = InvalidAccessTokenError;
let TokenService = class TokenService {
    jwtService;
    appConfig;
    constructor(jwtService, appConfig) {
        this.jwtService = jwtService;
        this.appConfig = appConfig;
    }
    async signAccessToken(input) {
        const { jwtAccessSecret, accessTtlSeconds, issuer, audience } = this.appConfig.auth;
        return this.jwtService.signAsync({ sub: input.sub, sid: input.sid, role: input.role }, {
            algorithm: exports.ACCESS_TOKEN_ALGORITHM,
            secret: jwtAccessSecret,
            expiresIn: accessTtlSeconds,
            issuer,
            audience,
        });
    }
    async verifyAccessToken(token) {
        if (typeof token !== 'string' || token.length === 0) {
            throw new InvalidAccessTokenError();
        }
        const { jwtAccessSecret, issuer, audience } = this.appConfig.auth;
        let payload;
        try {
            payload = await this.jwtService.verifyAsync(token, {
                algorithms: [exports.ACCESS_TOKEN_ALGORITHM],
                secret: jwtAccessSecret,
                issuer,
                audience,
            });
        }
        catch {
            throw new InvalidAccessTokenError();
        }
        return this.toVerifiedAccessToken(payload);
    }
    generateRefreshToken() {
        return (0, node_crypto_1.randomBytes)(exports.REFRESH_TOKEN_BYTES).toString('base64url');
    }
    hashRefreshToken(token) {
        if (typeof token !== 'string' || token.length === 0) {
            throw new TypeError('Refresh token must be a non-empty string');
        }
        return (0, node_crypto_1.createHash)('sha256').update(token, 'utf8').digest('hex');
    }
    toVerifiedAccessToken(payload) {
        if (typeof payload !== 'object' || payload === null) {
            throw new InvalidAccessTokenError();
        }
        const claims = payload;
        const { sub, sid, role, iat, exp, iss, aud } = claims;
        if (typeof sub !== 'string' || !UUID_PATTERN.test(sub)) {
            throw new InvalidAccessTokenError();
        }
        if (typeof sid !== 'string' || !UUID_PATTERN.test(sid)) {
            throw new InvalidAccessTokenError();
        }
        if (!(0, token_types_1.isAccessTokenRole)(role)) {
            throw new InvalidAccessTokenError();
        }
        if (typeof iat !== 'number' ||
            typeof exp !== 'number' ||
            !Number.isFinite(iat) ||
            !Number.isFinite(exp)) {
            throw new InvalidAccessTokenError();
        }
        if (typeof iss !== 'string' || typeof aud !== 'string') {
            throw new InvalidAccessTokenError();
        }
        return { sub, sid, role, iat, exp, iss, aud };
    }
};
exports.TokenService = TokenService;
exports.TokenService = TokenService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        app_config_service_1.AppConfigService])
], TokenService);
//# sourceMappingURL=token.service.js.map