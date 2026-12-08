"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("./auth/auth.module");
const password_module_1 = require("./auth/password/password.module");
const session_module_1 = require("./auth/session/session.module");
const token_module_1 = require("./auth/token/token.module");
const app_config_module_1 = require("./config/app-config.module");
const prisma_module_1 = require("./database/prisma.module");
const health_module_1 = require("./health/health.module");
const marketplace_module_1 = require("./marketplace/marketplace.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            app_config_module_1.AppConfigModule,
            prisma_module_1.PrismaModule,
            auth_module_1.AuthModule,
            password_module_1.PasswordModule,
            token_module_1.TokenModule,
            session_module_1.SessionModule,
            health_module_1.HealthModule,
            marketplace_module_1.MarketplaceModule,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map