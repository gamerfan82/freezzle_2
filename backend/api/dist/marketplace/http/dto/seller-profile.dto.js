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
exports.SellerProfileResponseDto = exports.SellerProfileDto = exports.UpdateSellerProfileDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
class UpdateSellerProfileDto {
    displayName;
    bio;
    kind;
    cityId;
    phone;
    showPhone;
    toInput() {
        const input = { displayName: this.displayName };
        if (this.bio !== undefined)
            input.bio = this.bio;
        if (this.kind !== undefined)
            input.kind = this.kind;
        if (this.cityId !== undefined)
            input.cityId = this.cityId;
        if (this.phone !== undefined)
            input.phone = this.phone;
        if (this.showPhone !== undefined)
            input.showPhone = this.showPhone;
        return input;
    }
}
exports.UpdateSellerProfileDto = UpdateSellerProfileDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'نمایشگاه آزادی',
        description: 'Public seller name. Leading and trailing whitespace is trimmed; 2–120 Unicode ' +
            'code points after trimming; blank values and control characters are rejected.',
    }),
    (0, class_validator_1.IsString)({ message: 'displayName must be a string' }),
    __metadata("design:type", String)
], UpdateSellerProfileDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: String,
        nullable: true,
        maxLength: 600,
        example: null,
        description: 'Free-form description, at most 600 Unicode code points. `null` clears it.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'bio must be a string' }),
    __metadata("design:type", Object)
], UpdateSellerProfileDto.prototype, "bio", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: client_1.SellerKind,
        default: client_1.SellerKind.INDIVIDUAL,
        description: 'Self-declared label only. It grants no capability and no authorization; ' +
            'omitting it keeps the stored value (INDIVIDUAL on first save).',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'kind must be a string' }),
    __metadata("design:type", String)
], UpdateSellerProfileDto.prototype, "kind", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: 'Existing active city. `null` clears it; omitting it keeps the stored value.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'cityId must be a string' }),
    __metadata("design:type", Object)
], UpdateSellerProfileDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: String,
        nullable: true,
        example: '09123456789',
        description: 'Already-normalized Iranian mobile (`09` + nine digits). Never exposed publicly; ' +
            'only the owner sees it, through this endpoint.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'phone must be a string' }),
    __metadata("design:type", Object)
], UpdateSellerProfileDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: Boolean,
        default: false,
        description: 'Whether the owner allows the phone to be shown. `true` without a phone (supplied ' +
            'or already stored) is rejected with `PHONE_REQUIRED`. No public reveal exists yet.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'showPhone must be true or false' }),
    __metadata("design:type", Boolean)
], UpdateSellerProfileDto.prototype, "showPhone", void 0);
class SellerProfileDto {
    displayName;
    bio;
    kind;
    cityId;
    phone;
    showPhone;
    avatarKey;
    createdAt;
    updatedAt;
}
exports.SellerProfileDto = SellerProfileDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'نمایشگاه آزادی' }),
    __metadata("design:type", String)
], SellerProfileDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true }),
    __metadata("design:type", Object)
], SellerProfileDto.prototype, "bio", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.SellerKind, description: 'Self-declared label; never an authorization' }),
    __metadata("design:type", String)
], SellerProfileDto.prototype, "kind", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], SellerProfileDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        example: '09123456789',
        description: 'Owner-only. Never included in any public listing response.',
    }),
    __metadata("design:type", Object)
], SellerProfileDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: false }),
    __metadata("design:type", Boolean)
], SellerProfileDto.prototype, "showPhone", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true, description: 'Reserved for a later avatar phase' }),
    __metadata("design:type", Object)
], SellerProfileDto.prototype, "avatarKey", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], SellerProfileDto.prototype, "createdAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], SellerProfileDto.prototype, "updatedAt", void 0);
class SellerProfileResponseDto {
    profile;
}
exports.SellerProfileResponseDto = SellerProfileResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: SellerProfileDto, nullable: true }),
    __metadata("design:type", Object)
], SellerProfileResponseDto.prototype, "profile", void 0);
//# sourceMappingURL=seller-profile.dto.js.map