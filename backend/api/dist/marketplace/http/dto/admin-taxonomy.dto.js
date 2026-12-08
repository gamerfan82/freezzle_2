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
exports.AdminAttributeListDto = exports.AdminBodyTypeListDto = exports.AdminModelListDto = exports.AdminMakeListDto = exports.AdminTypeListDto = exports.AdminCategoryListDto = exports.AdminAttributeListQueryDto = exports.AdminBodyTypeListQueryDto = exports.AdminModelListQueryDto = exports.AdminTypeListQueryDto = exports.AdminAttributeDto = exports.AdminAttributeOptionDto = exports.AdminBodyTypeDto = exports.AdminModelDto = exports.AdminMakeDto = exports.AdminTypeDto = exports.AdminCategoryDto = exports.AttributeOptionParamDto = exports.TaxonomyIdParamDto = exports.AttributeOptionUpdateDto = exports.AttributeOptionCreateDto = exports.AttributeUpdateDto = exports.AttributeCreateDto = exports.AttributeOptionInputDto = exports.BodyTypeUpdateDto = exports.BodyTypeCreateDto = exports.ModelUpdateDto = exports.ModelCreateDto = exports.MakeUpdateDto = exports.MakeCreateDto = exports.TypeUpdateDto = exports.TypeCreateDto = exports.CategoryUpdateDto = exports.CategoryCreateDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const class_transformer_2 = require("class-transformer");
const client_1 = require("@prisma/client");
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY_PATTERN = /^[a-z0-9][a-z0-9_]*$/;
const trimString = ({ value }) => typeof value === 'string' ? value.trim() : value;
class CategoryCreateDto {
    slug;
    name;
    sortOrder;
    isActive;
}
exports.CategoryCreateDto = CategoryCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'sedan',
        description: 'Unique slug; lowercase letters, digits, hyphens.',
    }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], CategoryCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سواری' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], CategoryCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: 0, minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], CategoryCreateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], CategoryCreateDto.prototype, "isActive", void 0);
class CategoryUpdateDto {
    slug;
    name;
    sortOrder;
    isActive;
}
exports.CategoryUpdateDto = CategoryUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'sedan' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], CategoryUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'سواری' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], CategoryUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], CategoryUpdateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the category from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], CategoryUpdateDto.prototype, "isActive", void 0);
class TypeCreateDto extends CategoryCreateDto {
    categoryId;
}
exports.TypeCreateDto = TypeCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', description: 'Parent category' }),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], TypeCreateDto.prototype, "categoryId", void 0);
class TypeUpdateDto extends CategoryUpdateDto {
    categoryId;
}
exports.TypeUpdateDto = TypeUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Frozen once listings reference the type' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], TypeUpdateDto.prototype, "categoryId", void 0);
class MakeCreateDto {
    slug;
    name;
    isActive;
}
exports.MakeCreateDto = MakeCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'toyota' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], MakeCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'تویوتا' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], MakeCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], MakeCreateDto.prototype, "isActive", void 0);
class MakeUpdateDto {
    slug;
    name;
    isActive;
}
exports.MakeUpdateDto = MakeUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'toyota' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'slug may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], MakeUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'تویوتا' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'name may not exceed 80 characters' }),
    __metadata("design:type", String)
], MakeUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the make from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], MakeUpdateDto.prototype, "isActive", void 0);
class ModelCreateDto {
    makeId;
    categoryId;
    slug;
    name;
    isActive;
}
exports.ModelCreateDto = ModelCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', description: 'Parent make' }),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], ModelCreateDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: 'Optional category restriction; `null` means available in every category',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], ModelCreateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'camry' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(80, { message: 'slug may not exceed 80 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], ModelCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'کمری' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(100, { message: 'name may not exceed 100 characters' }),
    __metadata("design:type", String)
], ModelCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], ModelCreateDto.prototype, "isActive", void 0);
class ModelUpdateDto {
    makeId;
    categoryId;
    slug;
    name;
    isActive;
}
exports.ModelUpdateDto = ModelUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        description: 'Frozen once listings reference the model',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], ModelUpdateDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: 'Frozen once listings reference the model; `null` clears the restriction',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], ModelUpdateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'camry' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(80, { message: 'slug may not exceed 80 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], ModelUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'کمری' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(100, { message: 'name may not exceed 100 characters' }),
    __metadata("design:type", String)
], ModelUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the model from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], ModelUpdateDto.prototype, "isActive", void 0);
class BodyTypeCreateDto {
    slug;
    name;
    categoryId;
    sortOrder;
    isActive;
}
exports.BodyTypeCreateDto = BodyTypeCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'suv' }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(40, { message: 'slug may not exceed 40 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], BodyTypeCreateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'شاسی‌بلند' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'name may not exceed 60 characters' }),
    __metadata("design:type", String)
], BodyTypeCreateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: '`null` makes the body type global (available in every category)',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], BodyTypeCreateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: 0, minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], BodyTypeCreateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], BodyTypeCreateDto.prototype, "isActive", void 0);
class BodyTypeUpdateDto {
    slug;
    name;
    categoryId;
    sortOrder;
    isActive;
}
exports.BodyTypeUpdateDto = BodyTypeUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'suv' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug must not be empty' }),
    (0, class_validator_1.MaxLength)(40, { message: 'slug may not exceed 40 characters' }),
    (0, class_validator_1.Matches)(SLUG_PATTERN, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], BodyTypeUpdateDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'شاسی‌بلند' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'name must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'name must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'name may not exceed 60 characters' }),
    __metadata("design:type", String)
], BodyTypeUpdateDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: 'Frozen once listings reference the body type; `null` clears the restriction',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], BodyTypeUpdateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], BodyTypeUpdateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the body type from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], BodyTypeUpdateDto.prototype, "isActive", void 0);
class AttributeOptionInputDto {
    value;
    label;
    sortOrder;
}
exports.AttributeOptionInputDto = AttributeOptionInputDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'white' }),
    (0, class_validator_1.IsString)({ message: 'value must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'value is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'value may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(KEY_PATTERN, {
        message: 'value may only contain lowercase letters, digits and underscores',
    }),
    __metadata("design:type", String)
], AttributeOptionInputDto.prototype, "value", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سفید' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'label must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'label is required' }),
    (0, class_validator_1.MaxLength)(100, { message: 'label may not exceed 100 characters' }),
    __metadata("design:type", String)
], AttributeOptionInputDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], AttributeOptionInputDto.prototype, "sortOrder", void 0);
class AttributeCreateDto {
    key;
    label;
    dataType;
    categoryId;
    unit;
    isFilterable;
    sortOrder;
    isActive;
    options;
}
exports.AttributeCreateDto = AttributeCreateDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'color_family' }),
    (0, class_validator_1.IsString)({ message: 'key must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'key is required' }),
    (0, class_validator_1.MaxLength)(60, { message: 'key may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(KEY_PATTERN, {
        message: 'key may only contain lowercase letters, digits and underscores',
    }),
    __metadata("design:type", String)
], AttributeCreateDto.prototype, "key", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'خانواده رنگ' }),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'label must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'label is required' }),
    (0, class_validator_1.MaxLength)(100, { message: 'label may not exceed 100 characters' }),
    __metadata("design:type", String)
], AttributeCreateDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.AttributeDataType }),
    (0, class_validator_1.IsEnum)(client_1.AttributeDataType, { message: 'dataType must be STRING, NUMBER, BOOLEAN or ENUM' }),
    __metadata("design:type", String)
], AttributeCreateDto.prototype, "dataType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: '`null` makes the attribute global (available in every category)',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], AttributeCreateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ nullable: true, example: 'km' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'unit must be a string' }),
    (0, class_validator_1.MaxLength)(20, { message: 'unit may not exceed 20 characters' }),
    __metadata("design:type", Object)
], AttributeCreateDto.prototype, "unit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isFilterable must be true or false' }),
    __metadata("design:type", Boolean)
], AttributeCreateDto.prototype, "isFilterable", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: 0, minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], AttributeCreateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], AttributeCreateDto.prototype, "isActive", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: [AttributeOptionInputDto],
        description: 'Allowed values, only valid together with `dataType: ENUM`',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)({ message: 'options must be a list' }),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_2.Type)(() => AttributeOptionInputDto),
    __metadata("design:type", Array)
], AttributeCreateDto.prototype, "options", void 0);
class AttributeUpdateDto {
    key;
    label;
    categoryId;
    unit;
    isFilterable;
    sortOrder;
    isActive;
}
exports.AttributeUpdateDto = AttributeUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'color_family',
        description: 'Frozen once any listing stores this attribute key',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'key must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'key must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'key may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(KEY_PATTERN, {
        message: 'key may only contain lowercase letters, digits and underscores',
    }),
    __metadata("design:type", String)
], AttributeUpdateDto.prototype, "key", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'خانواده رنگ' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'label must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'label must not be empty' }),
    (0, class_validator_1.MaxLength)(100, { message: 'label may not exceed 100 characters' }),
    __metadata("design:type", String)
], AttributeUpdateDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        nullable: true,
        description: 'Frozen once any listing stores this attribute key',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", Object)
], AttributeUpdateDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ nullable: true, example: 'km' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'unit must be a string' }),
    (0, class_validator_1.MaxLength)(20, { message: 'unit may not exceed 20 characters' }),
    __metadata("design:type", Object)
], AttributeUpdateDto.prototype, "unit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isFilterable must be true or false' }),
    __metadata("design:type", Boolean)
], AttributeUpdateDto.prototype, "isFilterable", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], AttributeUpdateDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '`false` retires the attribute from public pickers' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'isActive must be true or false' }),
    __metadata("design:type", Boolean)
], AttributeUpdateDto.prototype, "isActive", void 0);
class AttributeOptionCreateDto extends AttributeOptionInputDto {
}
exports.AttributeOptionCreateDto = AttributeOptionCreateDto;
class AttributeOptionUpdateDto {
    value;
    label;
    sortOrder;
}
exports.AttributeOptionUpdateDto = AttributeOptionUpdateDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'white',
        description: 'Frozen once any listing stores a value for the parent attribute',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'value must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'value must not be empty' }),
    (0, class_validator_1.MaxLength)(60, { message: 'value may not exceed 60 characters' }),
    (0, class_validator_1.Matches)(KEY_PATTERN, {
        message: 'value may only contain lowercase letters, digits and underscores',
    }),
    __metadata("design:type", String)
], AttributeOptionUpdateDto.prototype, "value", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'سفید' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trimString),
    (0, class_validator_1.IsString)({ message: 'label must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'label must not be empty' }),
    (0, class_validator_1.MaxLength)(100, { message: 'label may not exceed 100 characters' }),
    __metadata("design:type", String)
], AttributeOptionUpdateDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 1_000_000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'sortOrder must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'sortOrder must not be negative' }),
    (0, class_validator_1.Max)(1_000_000, { message: 'sortOrder is out of range' }),
    __metadata("design:type", Number)
], AttributeOptionUpdateDto.prototype, "sortOrder", void 0);
class TaxonomyIdParamDto {
    id;
}
exports.TaxonomyIdParamDto = TaxonomyIdParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'id must be a UUID' }),
    __metadata("design:type", String)
], TaxonomyIdParamDto.prototype, "id", void 0);
class AttributeOptionParamDto extends TaxonomyIdParamDto {
    optionId;
}
exports.AttributeOptionParamDto = AttributeOptionParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'optionId must be a UUID' }),
    __metadata("design:type", String)
], AttributeOptionParamDto.prototype, "optionId", void 0);
class AdminCategoryDto {
    id;
    slug;
    name;
    sortOrder;
    isActive;
}
exports.AdminCategoryDto = AdminCategoryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminCategoryDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'sedan' }),
    __metadata("design:type", String)
], AdminCategoryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سواری' }),
    __metadata("design:type", String)
], AdminCategoryDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminCategoryDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminCategoryDto.prototype, "isActive", void 0);
class AdminTypeDto extends AdminCategoryDto {
    categoryId;
}
exports.AdminTypeDto = AdminTypeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminTypeDto.prototype, "categoryId", void 0);
class AdminMakeDto {
    id;
    slug;
    name;
    isActive;
}
exports.AdminMakeDto = AdminMakeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminMakeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'toyota' }),
    __metadata("design:type", String)
], AdminMakeDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'تویوتا' }),
    __metadata("design:type", String)
], AdminMakeDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminMakeDto.prototype, "isActive", void 0);
class AdminModelDto {
    id;
    makeId;
    categoryId;
    slug;
    name;
    isActive;
}
exports.AdminModelDto = AdminModelDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminModelDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminModelDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminModelDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'camry' }),
    __metadata("design:type", String)
], AdminModelDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'کمری' }),
    __metadata("design:type", String)
], AdminModelDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminModelDto.prototype, "isActive", void 0);
class AdminBodyTypeDto {
    id;
    categoryId;
    slug;
    name;
    sortOrder;
    isActive;
}
exports.AdminBodyTypeDto = AdminBodyTypeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminBodyTypeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminBodyTypeDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'suv' }),
    __metadata("design:type", String)
], AdminBodyTypeDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'شاسی‌بلند' }),
    __metadata("design:type", String)
], AdminBodyTypeDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminBodyTypeDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminBodyTypeDto.prototype, "isActive", void 0);
class AdminAttributeOptionDto {
    id;
    attributeId;
    value;
    label;
    sortOrder;
}
exports.AdminAttributeOptionDto = AdminAttributeOptionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminAttributeOptionDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminAttributeOptionDto.prototype, "attributeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'white' }),
    __metadata("design:type", String)
], AdminAttributeOptionDto.prototype, "value", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سفید' }),
    __metadata("design:type", String)
], AdminAttributeOptionDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminAttributeOptionDto.prototype, "sortOrder", void 0);
class AdminAttributeDto {
    id;
    key;
    label;
    dataType;
    unit;
    categoryId;
    isFilterable;
    sortOrder;
    isActive;
    options;
}
exports.AdminAttributeDto = AdminAttributeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminAttributeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'color_family' }),
    __metadata("design:type", String)
], AdminAttributeDto.prototype, "key", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'خانواده رنگ' }),
    __metadata("design:type", String)
], AdminAttributeDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.AttributeDataType }),
    __metadata("design:type", String)
], AdminAttributeDto.prototype, "dataType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true, example: 'km' }),
    __metadata("design:type", Object)
], AdminAttributeDto.prototype, "unit", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminAttributeDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminAttributeDto.prototype, "isFilterable", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminAttributeDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminAttributeDto.prototype, "isActive", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminAttributeOptionDto] }),
    __metadata("design:type", Array)
], AdminAttributeDto.prototype, "options", void 0);
class AdminTypeListQueryDto {
    categoryId;
}
exports.AdminTypeListQueryDto = AdminTypeListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Only types of this category' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], AdminTypeListQueryDto.prototype, "categoryId", void 0);
class AdminModelListQueryDto {
    makeId;
}
exports.AdminModelListQueryDto = AdminModelListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Only models of this make' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], AdminModelListQueryDto.prototype, "makeId", void 0);
class AdminBodyTypeListQueryDto {
    categoryId;
}
exports.AdminBodyTypeListQueryDto = AdminBodyTypeListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        description: 'Only body types assigned to this category; global rows are then omitted',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], AdminBodyTypeListQueryDto.prototype, "categoryId", void 0);
class AdminAttributeListQueryDto {
    categoryId;
}
exports.AdminAttributeListQueryDto = AdminAttributeListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        description: 'Only attributes assigned to this category; global rows are then omitted',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], AdminAttributeListQueryDto.prototype, "categoryId", void 0);
class AdminCategoryListDto {
    items;
}
exports.AdminCategoryListDto = AdminCategoryListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminCategoryDto] }),
    __metadata("design:type", Array)
], AdminCategoryListDto.prototype, "items", void 0);
class AdminTypeListDto {
    items;
}
exports.AdminTypeListDto = AdminTypeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminTypeDto] }),
    __metadata("design:type", Array)
], AdminTypeListDto.prototype, "items", void 0);
class AdminMakeListDto {
    items;
}
exports.AdminMakeListDto = AdminMakeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminMakeDto] }),
    __metadata("design:type", Array)
], AdminMakeListDto.prototype, "items", void 0);
class AdminModelListDto {
    items;
}
exports.AdminModelListDto = AdminModelListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminModelDto] }),
    __metadata("design:type", Array)
], AdminModelListDto.prototype, "items", void 0);
class AdminBodyTypeListDto {
    items;
}
exports.AdminBodyTypeListDto = AdminBodyTypeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminBodyTypeDto] }),
    __metadata("design:type", Array)
], AdminBodyTypeListDto.prototype, "items", void 0);
class AdminAttributeListDto {
    items;
}
exports.AdminAttributeListDto = AdminAttributeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminAttributeDto] }),
    __metadata("design:type", Array)
], AdminAttributeListDto.prototype, "items", void 0);
//# sourceMappingURL=admin-taxonomy.dto.js.map