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
exports.LocationsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../auth/decorators/public.decorator");
const location_service_1 = require("../locations/location.service");
const location_response_dto_1 = require("./dto/location-response.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let LocationsController = class LocationsController {
    locations;
    constructor(locations) {
        this.locations = locations;
    }
    async provinces(query) {
        rejectUnknownQuery(query);
        return { items: await this.locations.listProvinces() };
    }
    async cities(query) {
        return { items: await this.locations.listCities(query.provinceId ?? null) };
    }
    async freeZones(query) {
        rejectUnknownQuery(query);
        return { items: await this.locations.listFreeZones() };
    }
};
exports.LocationsController = LocationsController;
__decorate([
    (0, common_1.Get)('provinces'),
    (0, swagger_1.ApiOperation)({
        summary: 'List provinces',
        description: 'Alphabetical by name. `Province` has no active flag, so every row is public.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: location_response_dto_1.LocationProvinceListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown query parameter' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LocationsController.prototype, "provinces", null);
__decorate([
    (0, common_1.Get)('cities'),
    (0, swagger_1.ApiOperation)({
        summary: 'List active cities',
        description: 'Alphabetical by name. Pass `provinceId` to restrict the list; an unknown province ' +
            'returns an empty list rather than disclosing whether it exists.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: location_response_dto_1.LocationCityListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: '`provinceId` is not a UUID, or an unknown parameter' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [location_response_dto_1.CityListQueryDto]),
    __metadata("design:returntype", Promise)
], LocationsController.prototype, "cities", null);
__decorate([
    (0, common_1.Get)('free-zones'),
    (0, swagger_1.ApiOperation)({ summary: 'List active free zones', description: 'Alphabetical by name.' }),
    (0, swagger_1.ApiOkResponse)({ type: location_response_dto_1.LocationFreeZoneListDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Unknown query parameter' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LocationsController.prototype, "freeZones", null);
exports.LocationsController = LocationsController = __decorate([
    (0, swagger_1.ApiTags)('locations'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('locations'),
    __metadata("design:paramtypes", [location_service_1.LocationService])
], LocationsController);
function rejectUnknownQuery(query) {
    const keys = Object.keys(query ?? {});
    const first = keys[0];
    if (first !== undefined) {
        throw new common_1.BadRequestException({
            message: `Unknown query parameter: ${first}`,
            error: 'Bad Request',
            code: 'UNKNOWN_QUERY_PARAMETER',
            field: first,
        });
    }
}
//# sourceMappingURL=locations.controller.js.map