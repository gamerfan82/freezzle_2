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
exports.LocationFreeZoneListDto = exports.LocationCityListDto = exports.LocationProvinceListDto = exports.LocationFreeZoneDto = exports.LocationCityDto = exports.LocationProvinceDto = exports.CityListQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class CityListQueryDto {
    provinceId;
}
exports.CityListQueryDto = CityListQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        format: 'uuid',
        description: 'Only cities of this province. The province must exist.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'provinceId must be a UUID' }),
    __metadata("design:type", String)
], CityListQueryDto.prototype, "provinceId", void 0);
class LocationProvinceDto {
    id;
    slug;
    name;
}
exports.LocationProvinceDto = LocationProvinceDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], LocationProvinceDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'hormozgan' }),
    __metadata("design:type", String)
], LocationProvinceDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'هرمزگان' }),
    __metadata("design:type", String)
], LocationProvinceDto.prototype, "name", void 0);
class LocationCityDto {
    id;
    provinceId;
    slug;
    name;
}
exports.LocationCityDto = LocationCityDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], LocationCityDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], LocationCityDto.prototype, "provinceId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    __metadata("design:type", String)
], LocationCityDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    __metadata("design:type", String)
], LocationCityDto.prototype, "name", void 0);
class LocationFreeZoneDto {
    id;
    slug;
    name;
}
exports.LocationFreeZoneDto = LocationFreeZoneDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], LocationFreeZoneDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'qeshm' }),
    __metadata("design:type", String)
], LocationFreeZoneDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'قشم' }),
    __metadata("design:type", String)
], LocationFreeZoneDto.prototype, "name", void 0);
class LocationProvinceListDto {
    items;
}
exports.LocationProvinceListDto = LocationProvinceListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [LocationProvinceDto] }),
    __metadata("design:type", Array)
], LocationProvinceListDto.prototype, "items", void 0);
class LocationCityListDto {
    items;
}
exports.LocationCityListDto = LocationCityListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [LocationCityDto] }),
    __metadata("design:type", Array)
], LocationCityListDto.prototype, "items", void 0);
class LocationFreeZoneListDto {
    items;
}
exports.LocationFreeZoneListDto = LocationFreeZoneListDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [LocationFreeZoneDto] }),
    __metadata("design:type", Array)
], LocationFreeZoneListDto.prototype, "items", void 0);
//# sourceMappingURL=location-response.dto.js.map