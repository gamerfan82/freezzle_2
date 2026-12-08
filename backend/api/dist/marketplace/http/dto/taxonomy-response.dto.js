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
exports.TaxonomyAttributeListDto = exports.TaxonomyBodyTypeListDto = exports.TaxonomyModelListDto = exports.TaxonomyMakeListDto = exports.TaxonomyTypeListDto = exports.TaxonomyCategoryListDto = exports.TaxonomyAttributeDto = exports.TaxonomyAttributeOptionDto = exports.TaxonomyBodyTypeDto = exports.TaxonomyModelDto = exports.TaxonomyMakeDto = exports.TaxonomyTypeDto = exports.TaxonomyCategoryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
class TaxonomyCategoryDto {
    id;
    slug;
    name;
    sortOrder;
}
exports.TaxonomyCategoryDto = TaxonomyCategoryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyCategoryDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'sedan' }),
    __metadata("design:type", String)
], TaxonomyCategoryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سواری' }),
    __metadata("design:type", String)
], TaxonomyCategoryDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], TaxonomyCategoryDto.prototype, "sortOrder", void 0);
class TaxonomyTypeDto {
    id;
    slug;
    name;
    sortOrder;
}
exports.TaxonomyTypeDto = TaxonomyTypeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyTypeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'sedan' }),
    __metadata("design:type", String)
], TaxonomyTypeDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سواری' }),
    __metadata("design:type", String)
], TaxonomyTypeDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], TaxonomyTypeDto.prototype, "sortOrder", void 0);
class TaxonomyMakeDto {
    id;
    slug;
    name;
}
exports.TaxonomyMakeDto = TaxonomyMakeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyMakeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'peugeot' }),
    __metadata("design:type", String)
], TaxonomyMakeDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'پژو' }),
    __metadata("design:type", String)
], TaxonomyMakeDto.prototype, "name", void 0);
class TaxonomyModelDto {
    id;
    slug;
    name;
    categoryId;
}
exports.TaxonomyModelDto = TaxonomyModelDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyModelDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '206' }),
    __metadata("design:type", String)
], TaxonomyModelDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '206' }),
    __metadata("design:type", String)
], TaxonomyModelDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        format: 'uuid',
        nullable: true,
        description: 'Category restriction; `null` means the model is available in every category',
    }),
    __metadata("design:type", Object)
], TaxonomyModelDto.prototype, "categoryId", void 0);
class TaxonomyBodyTypeDto {
    id;
    slug;
    name;
    sortOrder;
}
exports.TaxonomyBodyTypeDto = TaxonomyBodyTypeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyBodyTypeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'hatchback' }),
    __metadata("design:type", String)
], TaxonomyBodyTypeDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'هاچ‌بک' }),
    __metadata("design:type", String)
], TaxonomyBodyTypeDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], TaxonomyBodyTypeDto.prototype, "sortOrder", void 0);
class TaxonomyAttributeOptionDto {
    value;
    label;
    sortOrder;
}
exports.TaxonomyAttributeOptionDto = TaxonomyAttributeOptionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'white' }),
    __metadata("design:type", String)
], TaxonomyAttributeOptionDto.prototype, "value", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سفید' }),
    __metadata("design:type", String)
], TaxonomyAttributeOptionDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], TaxonomyAttributeOptionDto.prototype, "sortOrder", void 0);
class TaxonomyAttributeDto {
    id;
    key;
    label;
    dataType;
    unit;
    isFilterable;
    sortOrder;
    options;
}
exports.TaxonomyAttributeDto = TaxonomyAttributeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], TaxonomyAttributeDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'color_family' }),
    __metadata("design:type", String)
], TaxonomyAttributeDto.prototype, "key", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'خانواده رنگ' }),
    __metadata("design:type", String)
], TaxonomyAttributeDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.AttributeDataType }),
    __metadata("design:type", String)
], TaxonomyAttributeDto.prototype, "dataType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 'km' }),
    __metadata("design:type", Object)
], TaxonomyAttributeDto.prototype, "unit", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], TaxonomyAttributeDto.prototype, "isFilterable", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], TaxonomyAttributeDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: [TaxonomyAttributeOptionDto],
        description: 'Allowed values for ENUM attributes; empty for other data types',
    }),
    __metadata("design:type", Array)
], TaxonomyAttributeDto.prototype, "options", void 0);
class TaxonomyCategoryListDto {
    items;
}
exports.TaxonomyCategoryListDto = TaxonomyCategoryListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyCategoryDto] }),
    __metadata("design:type", Array)
], TaxonomyCategoryListDto.prototype, "items", void 0);
class TaxonomyTypeListDto {
    items;
}
exports.TaxonomyTypeListDto = TaxonomyTypeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyTypeDto] }),
    __metadata("design:type", Array)
], TaxonomyTypeListDto.prototype, "items", void 0);
class TaxonomyMakeListDto {
    items;
}
exports.TaxonomyMakeListDto = TaxonomyMakeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyMakeDto] }),
    __metadata("design:type", Array)
], TaxonomyMakeListDto.prototype, "items", void 0);
class TaxonomyModelListDto {
    items;
}
exports.TaxonomyModelListDto = TaxonomyModelListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyModelDto] }),
    __metadata("design:type", Array)
], TaxonomyModelListDto.prototype, "items", void 0);
class TaxonomyBodyTypeListDto {
    items;
}
exports.TaxonomyBodyTypeListDto = TaxonomyBodyTypeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyBodyTypeDto] }),
    __metadata("design:type", Array)
], TaxonomyBodyTypeListDto.prototype, "items", void 0);
class TaxonomyAttributeListDto {
    items;
}
exports.TaxonomyAttributeListDto = TaxonomyAttributeListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [TaxonomyAttributeDto] }),
    __metadata("design:type", Array)
], TaxonomyAttributeListDto.prototype, "items", void 0);
//# sourceMappingURL=taxonomy-response.dto.js.map