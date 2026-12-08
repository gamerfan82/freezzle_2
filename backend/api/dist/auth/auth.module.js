"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const throttler_1 = require("@nestjs/throttler");
const app_config_service_1 = require("../config/app-config.service");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const csrf_origin_guard_1 = require("./guards/csrf-origin.guard");
const jwt_auth_guard_1 = require("./guards/jwt-auth.guard");
const password_module_1 = require("./password/password.module");
const session_module_1 = require("./session/session.module");
const token_module_1 = require("./token/token.module");
function resolveThrottleRule(context, appConfig) {
    switch (context.getHandler()?.name) {
        case 'login':
            return appConfig.auth.throttle.login;
        case 'register':
            return appConfig.auth.throttle.register;
        case 'refresh':
            return appConfig.auth.throttle.refresh;
        default:
            return { limit: 1000, ttlSeconds: 60 };
    }
}
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [
            password_module_1.PasswordModule,
            token_module_1.TokenModule,
            session_module_1.SessionModule,
            throttler_1.ThrottlerModule.forRootAsync({
                inject: [app_config_service_1.AppConfigService],
                useFactory: (appConfig) => [
                    {
                        ttl: (context) => resolveThrottleRule(context, appConfig).ttlSeconds * 1000,
                        limit: (context) => resolveThrottleRule(context, appConfig).limit,
                    },
                ],
            }),
        ],
        controllers: [auth_controller_1.AuthController],
        providers: [
            auth_service_1.AuthService,
            csrf_origin_guard_1.CsrfOriginGuard,
            throttler_1.ThrottlerGuard,
            { provide: core_1.APP_GUARD, useClass: jwt_auth_guard_1.JwtAuthGuard },
        ],
        exports: [auth_service_1.AuthService],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map