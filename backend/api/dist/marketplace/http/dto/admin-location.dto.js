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
exports.AdminFreeZoneListDto = exports.AdminCityListDto = exports.AdminProvinceListDto = exports.AdminCityListQueryDto = exports.AdminFreeZoneDto = exports.AdminCityDto = exports.AdminProvinceDto = exports.LocationIdParamDto = exports.FreeZoneUpdateDto = exports.FreeZoneCreateDto = exports.CityUpdateDto = exports.CityCreateDto = exports.ProvinceUpdateDto = exports.ProvinceCreateDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trimString = ({ value }) => typeof value === 'string' ? value.trim() : value;
class ProvinceCreateDto {
    slug;
    name;
}
exports.ProvinceCreateDto = ProvinceCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'hormozgan' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], ProvinceCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'هرمزگان' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], ProvinceCreateDto.prototype, "name", void 0);
class ProvinceUpdateDto {
    slug;
    name;
}
exports.ProvinceUpdateDto = ProvinceUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'hormozgan' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], ProvinceUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'هرمزگان' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], ProvinceUpdateDto.prototype, "name", void 0);
class CityCreateDto {
    provinceId;
    slug;
    name;
    isActive;
}
exports.CityCreateDto = CityCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', description: 'Parent province' }),
    (0, class_validator_1.IsUUID)('all', { message: 'provinceId must be a UUID' }),
    __metadata("design:type", String)
], CityCreateDto.prototype, "provinceId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], CityCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], CityCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], CityCreateDto.prototype, "isActive", void 0);
class CityUpdateDto {
    provinceId;
    slug;
    name;
    isActive;
}
exports.CityUpdateDto = CityUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Frozen once listings reference the city' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'provinceId must be a UUID' }),
    __metadata("design:type", String)
], CityUpdateDto.prototype, "provinceId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'qeshm' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], CityUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'قشم' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], CityUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the city from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], CityUpdateDto.prototype, "isActive", void 0);
class FreeZoneCreateDto {
    slug;
    name;
    isActive;
}
exports.FreeZoneCreateDto = FreeZoneCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], FreeZoneCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], FreeZoneCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], FreeZoneCreateDto.prototype, "isActive", void 0);
class FreeZoneUpdateDto {
    slug;
    name;
    isActive;
}
exports.FreeZoneUpdateDto = FreeZoneUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'qeshm' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], FreeZoneUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'قشم' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], FreeZoneUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the free zone from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], FreeZoneUpdateDto.prototype, "isActive", void 0);
class LocationIdParamDto {
    id;
}
exports.LocationIdParamDto = LocationIdParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'id must be a UUID' }),
    __metadata("design:type", String)
], LocationIdParamDto.prototype, "id", void 0);
class AdminProvinceDto {
    id;
    slug;
    name;
}
exports.AdminProvinceDto = AdminProvinceDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminProvinceDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'hormozgan' }),
    __metadata("design:type", String)
], AdminProvinceDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'هرمزگان' }),
    __metadata("design:type", String)
], AdminProvinceDto.prototype, "name", void 0);
class AdminCityDto {
    id;
    provinceId;
    slug;
    name;
    isActive;
}
exports.AdminCityDto = AdminCityDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminCityDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminCityDto.prototype, "provinceId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    __metadata("design:type", String)
], AdminCityDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    __metadata("design:type", String)
], AdminCityDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminCityDto.prototype, "isActive", void 0);
class AdminFreeZoneDto {
    id;
    slug;
    name;
    isActive;
}
exports.AdminFreeZoneDto = AdminFreeZoneDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminFreeZoneDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    __metadata("design:type", String)
], AdminFreeZoneDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    __metadata("design:type", String)
], AdminFreeZoneDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminFreeZoneDto.prototype, "isActive", void 0);
class AdminCityListQueryDto {
    provinceId;
}
exports.AdminCityListQueryDto = AdminCityListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Only cities of this province' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'provinceId must be a UUID' }),
    __metadata("design:type", String)
], AdminCityListQueryDto.prototype, "provinceId", void 0);
class AdminProvinceListDto {
    items;
}
exports.AdminProvinceListDto = AdminProvinceListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminProvinceDto] }),
    __metadata("design:type", Array)
], AdminProvinceListDto.prototype, "items", void 0);
class AdminCityListDto {
    items;
}
exports.AdminCityListDto = AdminCityListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminCityDto] }),
    __metadata("design:type", Array)
], AdminCityListDto.prototype, "items", void 0);
class AdminFreeZoneListDto {
    items;
}
exports.AdminFreeZoneListDto = AdminFreeZoneListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminFreeZoneDto] }),
    __metadata("design:type", Array)
], AdminFreeZoneListDto.prototype, "items", void 0);
//# sourceMappingURL=admin-location.dto.js.map