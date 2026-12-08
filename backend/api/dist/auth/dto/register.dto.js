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
exports.RegisterDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const password_policy_1 = require("../password/password-policy");
class RegisterDto {
    email;
    password;
    name;
}
exports.RegisterDto = RegisterDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'buyer@example.com', maxLength: 254 }),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.IsString)({ message: 'email must be a string' }),
    (0, class_validator_1.IsEmail)({}, { message: 'email must be a valid email address' }),
    (0, class_validator_1.MaxLength)(254, { message: 'email must be at most 254 characters' }),
    __metadata("design:type", String)
], RegisterDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: password_policy_1.MIN_PASSWORD_LENGTH, maxLength: password_policy_1.MAX_PASSWORD_LENGTH }),
    (0, class_validator_1.IsString)({ message: 'password must be a string' }),
    (0, class_validator_1.MinLength)(password_policy_1.MIN_PASSWORD_LENGTH, {
        message: `password must be at least ${password_policy_1.MIN_PASSWORD_LENGTH} characters`,
    }),
    (0, class_validator_1.MaxLength)(password_policy_1.MAX_PASSWORD_LENGTH, {
        message: `password must be at most ${password_policy_1.MAX_PASSWORD_LENGTH} characters`,
    }),
    __metadata("design:type", String)
], RegisterDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'علی رضایی', maxLength: 120 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(120, { message: 'name must be at most 120 characters' }),
    __metadata("design:type", String)
], RegisterDto.prototype, "name", void 0);
//# sourceMappingURL=register.dto.js.map