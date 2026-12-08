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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaxonomyController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../auth/decorators/public.decorator");
const taxonomy_service_1 = require("../taxonomy/taxonomy.service");
const taxonomy_response_dto_1 = require("./dto/taxonomy-response.dto");
const taxonomy_query_dto_1 = require("./dto/taxonomy-query.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let TaxonomyController = class TaxonomyController {
    taxonomy;
    constructor(taxonomy) {
        this.taxonomy = taxonomy;
    }
    async categories() {
        return { items: await this.taxonomy.listPickerCategories() };
    }
    async types(query) {
        return { items: await this.taxonomy.listPickerTypes(query.categoryId) };
    }
    async makes() {
        return { items: await this.taxonomy.listPickerMakes() };
    }
    async models(query) {
        return { items: await this.taxonomy.listPickerModels(query.makeId) };
    }
    async bodyTypes(query) {
        return { items: await this.taxonomy.listPickerBodyTypes(query.categoryId) };
    }
    async attributes(query) {
        return { items: await this.taxonomy.listPickerAttributes(query.categoryId ?? null) };
    }
};
exports.TaxonomyController = TaxonomyController;
__decorate([
    (0, common_1.Get)('categories'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active vehicle categories',
        description: 'Ordered by sortOrder, then name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyCategoryListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "categories", null);
__decorate([
    (0, common_1.Get)('types'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active vehicle types of a category',
        description: 'Ordered by sortOrder, then name. An unknown categoryId returns an empty list.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyTypeListDto }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [taxonomy_query_dto_1.CategoryScopeQueryDto]),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "types", null);
__decorate([
    (0, common_1.Get)('makes'),
    (0, swagger_1.ApiOperation)({ summary: 'List active vehicle makes', description: 'Ordered by name.' }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyMakeListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "makes", null);
__decorate([
    (0, common_1.Get)('models'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active models of a make',
        description: 'Ordered by name. `categoryId` on each model declares a category restriction; ' +
            '`null` means the model is available in every category.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyModelListDto }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [taxonomy_query_dto_1.MakeScopeQueryDto]),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "models", null);
__decorate([
    (0, common_1.Get)('body-types'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active body types for a category',
        description: 'Category-specific body types plus global ones (no category), ordered by sortOrder, then name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyBodyTypeListDto }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [taxonomy_query_dto_1.CategoryScopeQueryDto]),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "bodyTypes", null);
__decorate([
    (0, common_1.Get)('attributes'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active attribute definitions and their allowed options',
        description: 'Pass `categoryId` to get the definitions that apply to that category (specific ' +
            'and global), or omit it for the whole active catalog. ENUM options are ordered by ' +
            'sortOrder, then value.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: taxonomy_response_dto_1.TaxonomyAttributeListDto }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [taxonomy_query_dto_1.OptionalCategoryScopeQueryDto]),
    __metadata("design:returntype", Promise)
], TaxonomyController.prototype, "attributes", null);
exports.TaxonomyController = TaxonomyController = __decorate([
    (0, swagger_1.ApiTags)('taxonomy'),
    (0, swagger_1.ApiBadRequestResponse)({
        description: 'A parent identifier is missing, is not a UUID, or an unknown parameter was sent',
    }),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('taxonomy'),
    __metadata("design:paramtypes", [taxonomy_service_1.TaxonomyService])
], TaxonomyController);
//# sourceMappingURL=taxonomy.controller.js.map