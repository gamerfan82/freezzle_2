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
exports.ListingMediaParamDto = exports.ListingSlugParamDto = exports.SearchListingsQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
const listing_query_service_1 = require("../../listings/listing-query.service");
const listing_cursor_1 = require("../../listings/listing-cursor");
const marketplace_errors_1 = require("../../marketplace.errors");
const money_1 = require("../../money/money");
const listing_constants_1 = require("../../listings/listing.constants");
const query_transforms_1 = require("./query-transforms");
class SearchListingsQueryDto {
    q;
    categoryId;
    typeId;
    makeId;
    modelId;
    bodyTypeId;
    cityId;
    provinceId;
    freeZoneId;
    condition;
    transmission;
    fuelType;
    yearMin;
    yearMax;
    priceMin;
    priceMax;
    currency;
    negotiable;
    hasPhotos;
    sort;
    limit;
    cursor;
    toFilter() {
        const priceMin = this.priceMin === undefined ? null : (0, money_1.parseAtomicAmount)(this.priceMin);
        const priceMax = this.priceMax === undefined ? null : (0, money_1.parseAtomicAmount)(this.priceMax);
        if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
            throw new marketplace_errors_1.ListingInputError('PRICE_RANGE_INVALID', 'priceMin must not exceed priceMax');
        }
        if (this.yearMin !== undefined && this.yearMax !== undefined && this.yearMin > this.yearMax) {
            throw new marketplace_errors_1.ListingInputError('YEAR_RANGE_INVALID', 'yearMin must not exceed yearMax');
        }
        return {
            ...(0, listing_cursor_1.emptyListingFilter)(),
            q: this.q ?? null,
            categoryId: this.categoryId ?? null,
            typeId: this.typeId ?? null,
            makeId: this.makeId ?? null,
            modelId: this.modelId ?? null,
            bodyTypeId: this.bodyTypeId ?? null,
            cityId: this.cityId ?? null,
            provinceId: this.provinceId ?? null,
            freeZoneId: this.freeZoneId ?? null,
            condition: this.condition ?? null,
            transmission: this.transmission ?? [],
            fuelType: this.fuelType ?? [],
            yearMin: this.yearMin ?? null,
            yearMax: this.yearMax ?? null,
            priceMin,
            priceMax,
            currency: this.currency ?? null,
            negotiableOnly: this.negotiable === true,
            hasPhotos: this.hasPhotos === true,
        };
    }
}
exports.SearchListingsQueryDto = SearchListingsQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Persian-normalized title search. At least 3 and at most 80 characters after ' +
            'normalization; shorter queries are rejected because the trigram index cannot serve them.',
        example: 'پژو',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'q must be a string' }),
    (0, class_validator_1.MaxLength)(200, { message: 'q is too long' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "q", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'typeId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'modelId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'bodyTypeId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Exact city' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'cityId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Every listing in any city of the province' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'provinceId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "provinceId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'freeZoneId must be a UUID' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "freeZoneId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.ListingCondition }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.ListingCondition, { message: 'condition must be NEW or USED' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: client_1.Transmission,
        isArray: true,
        description: 'Repeat the parameter or send a comma-separated list',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseCsv),
    (0, class_validator_1.IsArray)({ message: 'transmission must be a list' }),
    (0, class_validator_1.IsEnum)(client_1.Transmission, { each: true, message: 'transmission must contain MANUAL or AUTOMATIC' }),
    __metadata("design:type", Array)
], SearchListingsQueryDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: client_1.FuelType,
        isArray: true,
        description: 'Repeat the parameter or send a comma-separated list',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseCsv),
    (0, class_validator_1.IsArray)({ message: 'fuelType must be a list' }),
    (0, class_validator_1.IsEnum)(client_1.FuelType, { each: true, message: 'fuelType contains an unsupported value' }),
    __metadata("design:type", Array)
], SearchListingsQueryDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'integer', minimum: 1300, maximum: 2100, example: 1390 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictInteger),
    (0, class_validator_1.IsInt)({ message: 'yearMin must be an integer' }),
    (0, class_validator_1.Min)(1300, { message: 'yearMin must be at least 1300' }),
    (0, class_validator_1.Max)(2100, { message: 'yearMax is out of range' }),
    __metadata("design:type", Number)
], SearchListingsQueryDto.prototype, "yearMin", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'integer', minimum: 1300, maximum: 2100, example: 1403 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictInteger),
    (0, class_validator_1.IsInt)({ message: 'yearMax must be an integer' }),
    (0, class_validator_1.Min)(1300, { message: 'yearMin is out of range' }),
    (0, class_validator_1.Max)(2100, { message: 'yearMax must be at most 2100' }),
    __metadata("design:type", Number)
], SearchListingsQueryDto.prototype, "yearMax", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: String,
        example: '500000000',
        description: 'Minimum price as an INTEGER number of atomic units in a decimal string, exactly like ' +
            '`price.amount` in responses (no separators, no decimal point, no symbol). Requires ' +
            '`currency`; fractions, signs and exponent notation are rejected. Exponents: ' +
            'IRR 0, TOMAN 0, USD 2, AED 2. For example "500000000" with currency TOMAN means ' +
            '500,000,000 toman, while "500000000" with currency USD means 5,000,000.00 USD.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'priceMin must be a decimal string' }),
    (0, class_validator_1.MaxLength)(16, { message: 'priceMin is too long' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "priceMin", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: String,
        example: '900000000',
        description: 'Maximum price in atomic units as a decimal string; same rules as `priceMin`.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'priceMax must be a decimal string' }),
    (0, class_validator_1.MaxLength)(16, { message: 'priceMax is too long' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "priceMax", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: client_1.Currency,
        description: 'Required together with a price bound; never defaulted by the server',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.Currency, { message: 'currency must be one of IRR, TOMAN, USD, AED' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Only listings whose price is negotiable; send `true` or `false`',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictBoolean),
    (0, class_validator_1.IsBoolean)({ message: 'negotiable must be true or false' }),
    __metadata("design:type", Boolean)
], SearchListingsQueryDto.prototype, "negotiable", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Only listings with at least one approved photo; send `true` or `false`',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictBoolean),
    (0, class_validator_1.IsBoolean)({ message: 'hasPhotos must be true or false' }),
    __metadata("design:type", Boolean)
], SearchListingsQueryDto.prototype, "hasPhotos", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: listing_cursor_1.LISTING_SORTS, default: 'newest' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(listing_cursor_1.LISTING_SORTS, { message: `sort must be one of ${listing_cursor_1.LISTING_SORTS.join(', ')}` }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "sort", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: 'integer',
        minimum: 1,
        maximum: listing_query_service_1.MAX_PAGE_SIZE,
        default: listing_query_service_1.DEFAULT_PAGE_SIZE,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictInteger),
    (0, class_validator_1.IsInt)({ message: 'limit must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'limit must be at least 1' }),
    (0, class_validator_1.Max)(listing_query_service_1.MAX_PAGE_SIZE, { message: `limit must be at most ${listing_query_service_1.MAX_PAGE_SIZE}` }),
    __metadata("design:type", Number)
], SearchListingsQueryDto.prototype, "limit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Opaque cursor from a previous page' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'cursor must be a string' }),
    (0, class_validator_1.MaxLength)(1024, { message: 'cursor is too long' }),
    __metadata("design:type", String)
], SearchListingsQueryDto.prototype, "cursor", void 0);
class ListingSlugParamDto {
    slug;
}
exports.ListingSlugParamDto = ListingSlugParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Listing slug (unique). At most 180 characters.',
        example: 'peugeot-206-1402',
    }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MaxLength)(listing_constants_1.LISTING_SLUG_MAX_LENGTH, { message: 'slug is too long' }),
    __metadata("design:type", String)
], ListingSlugParamDto.prototype, "slug", void 0);
class ListingMediaParamDto extends ListingSlugParamDto {
    mediaId;
}
exports.ListingMediaParamDto = ListingMediaParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'mediaId must be a UUID' }),
    __metadata("design:type", String)
], ListingMediaParamDto.prototype, "mediaId", void 0);
//# sourceMappingURL=search-listings.query.dto.js.map