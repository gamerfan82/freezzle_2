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
exports.PasswordService = exports.PasswordHashingError = void 0;
const common_1 = require("@nestjs/common");
const argon2_1 = require("@node-rs/argon2");
const app_config_service_1 = require("../../config/app-config.service");
const password_policy_1 = require("./password-policy");
class PasswordHashingError extends Error {
    constructor() {
        super('Password hashing failed');
        this.name = 'PasswordHashingError';
    }
}
exports.PasswordHashingError = PasswordHashingError;
let PasswordService = class PasswordService {
    appConfig;
    constructor(appConfig) {
        this.appConfig = appConfig;
    }
    async hash(password, options = {}) {
        this.assertPolicy(password, options.email);
        const { memoryKib, timeCost, parallelism } = this.appConfig.auth.argon2;
        try {
            return await (0, argon2_1.hash)(password, {
                algorithm: 2,
                memoryCost: memoryKib,
                timeCost,
                parallelism,
            });
        }
        catch {
            throw new PasswordHashingError();
        }
    }
    async verify(encodedHash, password) {
        if (!encodedHash || !password)
            return false;
        if (password.length > password_policy_1.MAX_PASSWORD_LENGTH)
            return false;
        try {
            return await (0, argon2_1.verify)(encodedHash, password);
        }
        catch {
            return false;
        }
    }
    assertPolicy(password, email) {
        const violation = (0, password_policy_1.findPasswordPolicyViolation)(password, email);
        if (violation)
            throw new password_policy_1.PasswordPolicyError(violation);
    }
};
exports.PasswordService = PasswordService;
exports.PasswordService = PasswordService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [app_config_service_1.AppConfigService])
], PasswordService);
//# sourceMappingURL=password.service.js.map