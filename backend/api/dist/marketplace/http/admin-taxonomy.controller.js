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
exports.AdminTaxonomyController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const roles_decorator_1 = require("../../auth/decorators/roles.decorator");
const roles_guard_1 = require("../../auth/guards/roles.guard");
const taxonomy_service_1 = require("../taxonomy/taxonomy.service");
const admin_taxonomy_dto_1 = require("./dto/admin-taxonomy.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let AdminTaxonomyController = class AdminTaxonomyController {
    taxonomy;
    constructor(taxonomy) {
        this.taxonomy = taxonomy;
    }
    async listCategories() {
        return { items: await this.taxonomy.listAdminCategories() };
    }
    createCategory(dto) {
        return this.taxonomy.createVehicleCategory(dto);
    }
    updateCategory(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleCategory({ id: params.id, ...dto });
    }
    async listTypes(query) {
        return { items: await this.taxonomy.listAdminTypes(query.categoryId ?? null) };
    }
    createType(dto) {
        return this.taxonomy.createVehicleType(dto);
    }
    updateType(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleType({ id: params.id, ...dto });
    }
    async listMakes() {
        return { items: await this.taxonomy.listAdminMakes() };
    }
    createMake(dto) {
        return this.taxonomy.createVehicleMake(dto);
    }
    updateMake(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleMake({
            id: params.id,
            slug: dto.slug,
            name: dto.name,
            isActive: dto.isActive,
        });
    }
    async listModels(query) {
        return { items: await this.taxonomy.listAdminModels(query.makeId ?? null) };
    }
    createModel(dto) {
        return this.taxonomy.createVehicleModel(dto);
    }
    updateModel(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleModel({ id: params.id, ...dto });
    }
    async listBodyTypes(query) {
        return { items: await this.taxonomy.listAdminBodyTypes(query.categoryId ?? null) };
    }
    createBodyType(dto) {
        return this.taxonomy.createVehicleBodyType(dto);
    }
    updateBodyType(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleBodyType({ id: params.id, ...dto });
    }
    async listAttributes(query) {
        return { items: await this.taxonomy.listAdminAttributes(query.categoryId ?? null) };
    }
    createAttribute(dto) {
        return this.taxonomy.createVehicleAttributeDefinition(dto);
    }
    updateAttribute(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleAttributeDefinition({ id: params.id, ...dto });
    }
    createAttributeOption(params, dto) {
        return this.taxonomy.createVehicleAttributeOption({
            attributeId: params.id,
            ...dto,
        });
    }
    updateAttributeOption(params, dto) {
        assertHasUpdates(dto);
        return this.taxonomy.updateVehicleAttributeOption({
            attributeId: params.id,
            id: params.optionId,
            ...dto,
        });
    }
};
exports.AdminTaxonomyController = AdminTaxonomyController;
__decorate([
    (0, common_1.Get)('categories'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every vehicle category',
        description: 'Includes retired (`isActive: false`) rows so an administrator can reactivate them. ' +
            'Ordered by sortOrder, then name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminCategoryListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listCategories", null);
__decorate([
    (0, common_1.Post)('categories'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a vehicle category',
        description: '`slug` is unique. `isActive` defaults to true and `sortOrder` to 0.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminCategoryDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The category slug is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.CategoryCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createCategory", null);
__decorate([
    (0, common_1.Patch)('categories/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a vehicle category',
        description: 'Omitted fields stay unchanged. The slug is frozen once a listing references the ' +
            'category; use `isActive: false` to retire it instead of deleting it.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminCategoryDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such category' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The category slug is already in use' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.CategoryUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateCategory", null);
__decorate([
    (0, common_1.Get)('types'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every vehicle type',
        description: 'Includes retired rows. Pass `categoryId` to restrict the list; every active and ' +
            'inactive type is returned when omitted.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminTypeListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`categoryId` is not a UUID' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AdminTypeListQueryDto]),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listTypes", null);
__decorate([
    (0, common_1.Post)('types'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a vehicle type inside a category',
        description: '`categoryId` must exist. Slugs are unique per category.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminTypeDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown parent category or invalid body' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The type slug is already in use in this category' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TypeCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createType", null);
__decorate([
    (0, common_1.Patch)('types/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a vehicle type',
        description: 'Parent category and slug are frozen once listings reference the type; `name`, ' +
            '`sortOrder` and `isActive` remain editable.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminTypeDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such type' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The type slug is already in use in this category' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.TypeUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateType", null);
__decorate([
    (0, common_1.Get)('makes'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every vehicle make',
        description: 'Includes retired rows. Ordered by name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminMakeListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listMakes", null);
__decorate([
    (0, common_1.Post)('makes'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a vehicle make', description: '`slug` is globally unique.' }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminMakeDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The make slug is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.MakeCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createMake", null);
__decorate([
    (0, common_1.Patch)('makes/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a vehicle make',
        description: 'The slug is frozen once listings reference the make.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminMakeDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such make' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Duplicate slug' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.MakeUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateMake", null);
__decorate([
    (0, common_1.Get)('models'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every vehicle model',
        description: 'Includes retired rows. Pass `makeId` to restrict the list; every active and ' +
            'inactive model is returned when omitted.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminModelListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`makeId` is not a UUID' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AdminModelListQueryDto]),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listModels", null);
__decorate([
    (0, common_1.Post)('models'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a model inside a make',
        description: '`makeId` must exist; `categoryId` restricts the model to one category and may be null. ' +
            'Slugs are unique per make.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminModelDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown parent make/category or invalid body' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The model slug is already in use for this make' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.ModelCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createModel", null);
__decorate([
    (0, common_1.Patch)('models/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a model',
        description: 'Make, category restriction and slug are frozen once listings reference the model.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminModelDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such model' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The model slug is already in use for this make' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.ModelUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateModel", null);
__decorate([
    (0, common_1.Get)('body-types'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every vehicle body type',
        description: 'Includes retired rows and global body types. Pass `categoryId` to restrict the ' +
            'list to that category.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminBodyTypeListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`categoryId` is not a UUID' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AdminBodyTypeListQueryDto]),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listBodyTypes", null);
__decorate([
    (0, common_1.Post)('body-types'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a vehicle body type',
        description: '`slug` is globally unique. `categoryId: null` (the default) makes the body type global.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminBodyTypeDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown parent category or invalid body' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The body type slug is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.BodyTypeCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createBodyType", null);
__decorate([
    (0, common_1.Patch)('body-types/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a vehicle body type',
        description: 'Category restriction and slug are frozen once listings reference the body type; ' +
            '`isActive: false` hides it from public pickers without touching existing listings.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminBodyTypeDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such body type' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The body-type slug is already in use' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.BodyTypeUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateBodyType", null);
__decorate([
    (0, common_1.Get)('attributes'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every attribute definition with its options',
        description: 'Includes retired rows. Pass `categoryId` to restrict the list to that category. ' +
            'Options are ordered by sortOrder, then value.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminAttributeListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`categoryId` is not a UUID' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AdminAttributeListQueryDto]),
    __metadata("design:returntype", Promise)
], AdminTaxonomyController.prototype, "listAttributes", null);
__decorate([
    (0, common_1.Post)('attributes'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create an attribute definition',
        description: '`key` is globally unique and becomes the JSON key inside `Listing.attributes`. ' +
            'Options are accepted only for `dataType: ENUM`.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminAttributeDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown parent category, invalid options or body' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The attribute key (or an option value) is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AttributeCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createAttribute", null);
__decorate([
    (0, common_1.Patch)('attributes/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update an attribute definition',
        description: 'Key, category and data type are frozen once any listing stores this key; label, ' +
            'unit, filterable flag, order and active flag stay editable.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminAttributeDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such attribute definition' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Duplicate key, or the key/parent is frozen' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto, admin_taxonomy_dto_1.AttributeUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateAttribute", null);
__decorate([
    (0, common_1.Post)('attributes/:id/options'),
    (0, swagger_1.ApiOperation)({
        summary: 'Add an ENUM option to an attribute definition',
        description: 'Option values are unique per attribute.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_taxonomy_dto_1.AdminAttributeOptionDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such attribute definition' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'The attribute is not an ENUM' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'That option value already exists for the attribute' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.TaxonomyIdParamDto,
        admin_taxonomy_dto_1.AttributeOptionCreateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "createAttributeOption", null);
__decorate([
    (0, common_1.Patch)('attributes/:id/options/:optionId'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update an ENUM option',
        description: 'The value is frozen once any listing stores a value for the parent attribute; the label ' +
            'and order remain editable.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_taxonomy_dto_1.AdminAttributeOptionDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such option' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Duplicate value, or the value is frozen' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_taxonomy_dto_1.AttributeOptionParamDto,
        admin_taxonomy_dto_1.AttributeOptionUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminTaxonomyController.prototype, "updateAttributeOption", null);
exports.AdminTaxonomyController = AdminTaxonomyController = __decorate([
    (0, swagger_1.ApiTags)('admin taxonomy'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Authenticated, but not an administrator' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid body, parent or natural key' }),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.ADMIN),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('admin/taxonomy'),
    __metadata("design:paramtypes", [taxonomy_service_1.TaxonomyService])
], AdminTaxonomyController);
function assertHasUpdates(dto) {
    if (!Object.values(dto).some((value) => value !== undefined)) {
        throw new common_1.BadRequestException({
            message: 'At least one field must be provided',
            error: 'Bad Request',
            code: 'EMPTY_UPDATE',
        });
    }
}
//# sourceMappingURL=admin-taxonomy.controller.js.map