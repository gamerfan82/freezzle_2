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
exports.AdminLocationsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const roles_decorator_1 = require("../../auth/decorators/roles.decorator");
const roles_guard_1 = require("../../auth/guards/roles.guard");
const location_service_1 = require("../locations/location.service");
const admin_location_dto_1 = require("./dto/admin-location.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let AdminLocationsController = class AdminLocationsController {
    locations;
    constructor(locations) {
        this.locations = locations;
    }
    async listProvinces() {
        return { items: await this.locations.listAdminProvinces() };
    }
    createProvince(dto) {
        return this.locations.createProvince(dto);
    }
    updateProvince(params, dto) {
        assertHasUpdates(dto);
        return this.locations.updateProvince({ id: params.id, ...dto });
    }
    async listCities(query) {
        return { items: await this.locations.listAdminCities(query.provinceId ?? null) };
    }
    createCity(dto) {
        return this.locations.createCity(dto);
    }
    updateCity(params, dto) {
        assertHasUpdates(dto);
        return this.locations.updateCity({ id: params.id, ...dto });
    }
    async listFreeZones() {
        return { items: await this.locations.listAdminFreeZones() };
    }
    createFreeZone(dto) {
        return this.locations.createFreeZone(dto);
    }
    updateFreeZone(params, dto) {
        assertHasUpdates(dto);
        return this.locations.updateFreeZone({ id: params.id, ...dto });
    }
};
exports.AdminLocationsController = AdminLocationsController;
__decorate([
    (0, common_1.Get)('provinces'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every province',
        description: 'Ordered by name. `Province` has no active flag.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminProvinceListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminLocationsController.prototype, "listProvinces", null);
__decorate([
    (0, common_1.Post)('provinces'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a province', description: '`slug` is globally unique.' }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_location_dto_1.AdminProvinceDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The province slug is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.ProvinceCreateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "createProvince", null);
__decorate([
    (0, common_1.Patch)('provinces/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a province',
        description: 'Omitted fields stay unchanged. The slug is frozen once any city belongs to the ' +
            'province. `Province` has no active flag, so it cannot be deactivated.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminProvinceDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such province' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The province slug is already in use' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.LocationIdParamDto, admin_location_dto_1.ProvinceUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "updateProvince", null);
__decorate([
    (0, common_1.Get)('cities'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every city',
        description: 'Includes retired (`isActive: false`) rows. Pass `provinceId` to restrict the list. ' +
            'Ordered by name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminCityListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`provinceId` is not a UUID' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.AdminCityListQueryDto]),
    __metadata("design:returntype", Promise)
], AdminLocationsController.prototype, "listCities", null);
__decorate([
    (0, common_1.Post)('cities'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a city inside a province',
        description: '`provinceId` must exist. City slugs are unique per province.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_location_dto_1.AdminCityDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown parent province or invalid body' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The city slug is already in use in this province' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.CityCreateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "createCity", null);
__decorate([
    (0, common_1.Patch)('cities/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a city',
        description: 'Province and slug are frozen once listings reference the city; `name` and `isActive` ' +
            'remain editable, and `isActive: false` removes it from the public picker.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminCityDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such city' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The city slug is already in use in this province' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.LocationIdParamDto, admin_location_dto_1.CityUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "updateCity", null);
__decorate([
    (0, common_1.Get)('free-zones'),
    (0, swagger_1.ApiOperation)({
        summary: 'List every free zone',
        description: 'Includes retired rows. Ordered by name.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminFreeZoneListDto }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminLocationsController.prototype, "listFreeZones", null);
__decorate([
    (0, common_1.Post)('free-zones'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a free zone', description: '`slug` is globally unique.' }),
    (0, swagger_1.ApiCreatedResponse)({ type: admin_location_dto_1.AdminFreeZoneDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The free-zone slug is already in use' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.FreeZoneCreateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "createFreeZone", null);
__decorate([
    (0, common_1.Patch)('free-zones/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update a free zone',
        description: 'The slug is frozen once listings reference the zone; `isActive: false` hides it from ' +
            'the public picker without touching existing listings.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_location_dto_1.AdminFreeZoneDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such free zone' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The free-zone slug is already in use' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_location_dto_1.LocationIdParamDto, admin_location_dto_1.FreeZoneUpdateDto]),
    __metadata("design:returntype", void 0)
], AdminLocationsController.prototype, "updateFreeZone", null);
exports.AdminLocationsController = AdminLocationsController = __decorate([
    (0, swagger_1.ApiTags)('admin locations'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Authenticated, but not an administrator' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid body or parent reference' }),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.ADMIN),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('admin/locations'),
    __metadata("design:paramtypes", [location_service_1.LocationService])
], AdminLocationsController);
function assertHasUpdates(dto) {
    if (!Object.values(dto).some((value) => value !== undefined)) {
        throw new common_1.BadRequestException({
            message: 'At least one field must be provided',
            error: 'Bad Request',
            code: 'EMPTY_UPDATE',
        });
    }
}
//# sourceMappingURL=admin-locations.controller.js.map