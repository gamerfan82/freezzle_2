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
exports.CsrfOriginGuard = void 0;
const common_1 = require("@nestjs/common");
const app_config_service_1 = require("../../config/app-config.service");
function parseOrigin(value) {
    try {
        return new URL(value).origin;
    }
    catch {
        return null;
    }
}
let CsrfOriginGuard = class CsrfOriginGuard {
    appConfig;
    constructor(appConfig) {
        this.appConfig = appConfig;
    }
    canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const originHeader = request.headers.origin;
        const refererHeader = request.headers.referer;
        const candidate = (typeof originHeader === 'string' ? originHeader : undefined) ??
            (typeof refererHeader === 'string' ? parseOrigin(refererHeader) : undefined);
        if (!candidate)
            return true;
        if (this.appConfig.corsOrigins.includes(candidate))
            return true;
        const host = request.headers.host;
        if (host) {
            const protocol = request.protocol ?? 'http';
            if (candidate === `${protocol}://${host}`)
                return true;
        }
        throw new common_1.ForbiddenException('Request origin is not allowed');
    }
};
exports.CsrfOriginGuard = CsrfOriginGuard;
exports.CsrfOriginGuard = CsrfOriginGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [app_config_service_1.AppConfigService])
], CsrfOriginGuard);
//# sourceMappingURL=csrf-origin.guard.js.map