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
exports.OptionalCategoryScopeQueryDto = exports.MakeScopeQueryDto = exports.CategoryScopeQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class CategoryScopeQueryDto {
    categoryId;
}
exports.CategoryScopeQueryDto = CategoryScopeQueryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', description: 'Category to list the children of' }),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], CategoryScopeQueryDto.prototype, "categoryId", void 0);
class MakeScopeQueryDto {
    makeId;
}
exports.MakeScopeQueryDto = MakeScopeQueryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', description: 'Make to list the models of' }),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], MakeScopeQueryDto.prototype, "makeId", void 0);
class OptionalCategoryScopeQueryDto {
    categoryId;
}
exports.OptionalCategoryScopeQueryDto = OptionalCategoryScopeQueryDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        format: 'uuid',
        required: false,
        description: 'Category to scope the attributes to. Category-specific attributes and ' +
            'global attributes (no category) are returned; omit it for every active attribute.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], OptionalCategoryScopeQueryDto.prototype, "categoryId", void 0);
//# sourceMappingURL=taxonomy-query.dto.js.map