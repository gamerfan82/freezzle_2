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
exports.SellerListingMediaParamDto = exports.SellerListingIdParamDto = exports.SellerListingsQueryDto = exports.UpdateListingCommercialDto = exports.UpdateListingContentDto = exports.CreateListingDraftDto = exports.ListingPriceInputDto = exports.LISTING_DESCRIPTION_MAX_LENGTH = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
const max_code_points_decorator_1 = require("../../../common/validation/max-code-points.decorator");
const marketplace_errors_1 = require("../../marketplace.errors");
const money_1 = require("../../money/money");
const listing_constants_1 = require("../../listings/listing.constants");
const seller_listing_query_service_1 = require("../../listings/seller-listing-query.service");
const persian_normalizer_1 = require("../../search/persian-normalizer");
const query_transforms_1 = require("./query-transforms");
exports.LISTING_DESCRIPTION_MAX_LENGTH = 5000;
const INT4_MAX = 2_147_483_647;
class ListingPriceInputDto {
    amount;
    currency;
    negotiable;
}
exports.ListingPriceInputDto = ListingPriceInputDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        example: '12500000',
        description: 'INTEGER number of atomic units as a decimal string (IRR/TOMAN: whole units, ' +
            'USD/AED: cents/fils). No separators, decimals, signs or exponents.',
    }),
    (0, class_validator_1.IsString)({ message: 'price.amount must be a decimal string' }),
    (0, class_validator_1.Matches)(/^(0|[1-9]\d*)$/, {
        message: 'price.amount must be a whole number of atomic units as a decimal string',
    }),
    (0, class_validator_1.MaxLength)(16, { message: 'price.amount is out of range' }),
    __metadata("design:type", String)
], ListingPriceInputDto.prototype, "amount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Currency, example: client_1.Currency.TOMAN }),
    (0, class_validator_1.IsEnum)(client_1.Currency, { message: 'price.currency must be one of IRR, TOMAN, USD, AED' }),
    __metadata("design:type", String)
], ListingPriceInputDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'price.negotiable must be true or false' }),
    __metadata("design:type", Boolean)
], ListingPriceInputDto.prototype, "negotiable", void 0);
class ListingSpecFieldsDto {
    condition;
    year;
}
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingCondition }),
    (0, class_validator_1.IsEnum)(client_1.ListingCondition, { message: 'condition must be NEW or USED' }),
    __metadata("design:type", String)
], ListingSpecFieldsDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: 'integer', minimum: 1300, maximum: 2100, example: 1402 }),
    (0, class_validator_1.IsInt)({ message: 'year must be an integer' }),
    (0, class_validator_1.Min)(1300, { message: 'year must be at least 1300' }),
    (0, class_validator_1.Max)(2100, { message: 'year must be at most 2100' }),
    __metadata("design:type", Number)
], ListingSpecFieldsDto.prototype, "year", void 0);
class CreateListingDraftDto extends ListingSpecFieldsDto {
    slug;
    title;
    description;
    categoryId;
    typeId;
    makeId;
    modelId;
    bodyTypeId;
    mileageKm;
    transmission;
    fuelType;
    color;
    price;
    cityId;
    freeZoneId;
    attributes;
    toInput(sellerId) {
        const price = this.price;
        const amount = price ? (0, money_1.parseAtomicAmount)(price.amount) : null;
        const currency = price ? price.currency : null;
        if ((amount === null) !== (currency === null)) {
            throw new marketplace_errors_1.ListingInputError('PRICE_CURRENCY_REQUIRED', 'A price and its currency must be provided together');
        }
        return {
            sellerId,
            slug: this.slug,
            title: this.title,
            description: this.description,
            condition: this.condition,
            categoryId: this.categoryId,
            typeId: this.typeId ?? null,
            makeId: this.makeId,
            modelId: this.modelId,
            bodyTypeId: this.bodyTypeId ?? null,
            year: this.year,
            mileageKm: this.mileageKm ?? null,
            transmission: this.transmission ?? null,
            fuelType: this.fuelType ?? null,
            color: this.color ?? null,
            priceAtomicUnits: amount,
            priceCurrency: currency,
            priceNegotiable: price?.negotiable ?? false,
            cityId: this.cityId ?? null,
            freeZoneId: this.freeZoneId ?? null,
            attributes: this.attributes ?? {},
        };
    }
}
exports.CreateListingDraftDto = CreateListingDraftDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'peugeot-206-1402',
        description: 'Unique URL slug: lowercase letters, digits and single hyphens.',
    }),
    (0, class_validator_1.IsString)({ message: 'slug must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'slug is required' }),
    (0, class_validator_1.MaxLength)(listing_constants_1.LISTING_SLUG_MAX_LENGTH, {
        message: `slug must be at most ${listing_constants_1.LISTING_SLUG_MAX_LENGTH} characters`,
    }),
    (0, class_validator_1.Matches)(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
        message: 'slug may only contain lowercase letters, digits and single hyphens',
    }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'پژو 206 مدل 1402' }),
    (0, class_validator_1.IsString)({ message: 'title must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'title is required' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS, {
        message: `title must be at most ${persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS} characters`,
    }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'خودرو در حد نو، بدون رنگ‌شدگی.' }),
    (0, class_validator_1.IsString)({ message: 'description must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'description is required' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(exports.LISTING_DESCRIPTION_MAX_LENGTH, {
        message: `description must be at most ${exports.LISTING_DESCRIPTION_MAX_LENGTH} characters`,
    }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'typeId must be a UUID' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'modelId must be a UUID' }),
    __metadata("design:type", String)
], CreateListingDraftDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'bodyTypeId must be a UUID' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'integer', minimum: 0, nullable: true, example: 40000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'mileageKm must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'mileageKm must not be negative' }),
    (0, class_validator_1.Max)(INT4_MAX, { message: 'mileageKm is out of range' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "mileageKm", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.Transmission, nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.Transmission, { message: 'transmission must be MANUAL or AUTOMATIC' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.FuelType, nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.FuelType, { message: 'fuelType is not supported' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ nullable: true, example: 'سفید' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'color must be a string' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(listing_constants_1.LISTING_COLOR_MAX_LENGTH, { message: 'color must be at most 40 characters' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "color", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: ListingPriceInputDto,
        description: 'Omit it entirely for a listing without a price (no default currency).',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ListingPriceInputDto),
    __metadata("design:type", ListingPriceInputDto)
], CreateListingDraftDto.prototype, "price", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', description: 'Optional city reference (no default)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'cityId must be a UUID' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'freeZoneId must be a UUID' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "freeZoneId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: 'object',
        additionalProperties: true,
        description: 'Attribute bag keyed by definition key; validated against the taxonomy catalog.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)({ message: 'attributes must be an object' }),
    __metadata("design:type", Object)
], CreateListingDraftDto.prototype, "attributes", void 0);
class UpdateListingContentDto {
    title;
    description;
    condition;
    year;
    transmission;
    fuelType;
    color;
    categoryId;
    typeId;
    makeId;
    modelId;
    bodyTypeId;
    attributes;
    toInput() {
        const input = {};
        if (this.title !== undefined)
            input.title = this.title;
        if (this.description !== undefined)
            input.description = this.description;
        if (this.condition !== undefined)
            input.condition = this.condition;
        if (this.year !== undefined)
            input.year = this.year;
        if (this.transmission !== undefined)
            input.transmission = this.transmission;
        if (this.fuelType !== undefined)
            input.fuelType = this.fuelType;
        if (this.color !== undefined)
            input.color = this.color;
        if (this.categoryId !== undefined)
            input.categoryId = this.categoryId;
        if (this.typeId !== undefined)
            input.typeId = this.typeId;
        if (this.makeId !== undefined)
            input.makeId = this.makeId;
        if (this.modelId !== undefined)
            input.modelId = this.modelId;
        if (this.bodyTypeId !== undefined)
            input.bodyTypeId = this.bodyTypeId;
        if (this.attributes !== undefined)
            input.attributes = this.attributes;
        return input;
    }
}
exports.UpdateListingContentDto = UpdateListingContentDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'پژو 206 مدل 1402' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'title must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'title must not be empty' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS, {
        message: `title must be at most ${persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS} characters`,
    }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'توضیحات تازه' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'description must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'description must not be empty' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(exports.LISTING_DESCRIPTION_MAX_LENGTH, {
        message: `description must be at most ${exports.LISTING_DESCRIPTION_MAX_LENGTH} characters`,
    }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.ListingCondition }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.ListingCondition, { message: 'condition must be NEW or USED' }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'integer', minimum: 1300, maximum: 2100 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'year must be an integer' }),
    (0, class_validator_1.Min)(1300, { message: 'year must be at least 1300' }),
    (0, class_validator_1.Max)(2100, { message: 'year must be at most 2100' }),
    __metadata("design:type", Number)
], UpdateListingContentDto.prototype, "year", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.Transmission, nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.Transmission, { message: 'transmission must be MANUAL or AUTOMATIC' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.FuelType, nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.FuelType, { message: 'fuelType is not supported' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'color must be a string' }),
    (0, max_code_points_decorator_1.MaxCodePoints)(listing_constants_1.LISTING_COLOR_MAX_LENGTH, { message: 'color must be at most 40 characters' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "color", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'categoryId must be a UUID' }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'typeId must be a UUID' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'makeId must be a UUID' }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'modelId must be a UUID' }),
    __metadata("design:type", String)
], UpdateListingContentDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'uuid', nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)('all', { message: 'bodyTypeId must be a UUID' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'object', additionalProperties: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)({ message: 'attributes must be an object' }),
    __metadata("design:type", Object)
], UpdateListingContentDto.prototype, "attributes", void 0);
class UpdateListingCommercialDto {
    price;
    priceNegotiable;
    mileageKm;
    toInput() {
        const input = {};
        if (this.price === null) {
            input.priceAtomicUnits = null;
            input.priceCurrency = null;
        }
        else if (this.price !== undefined) {
            input.priceAtomicUnits = (0, money_1.parseAtomicAmount)(this.price.amount);
            input.priceCurrency = this.price.currency;
            if (this.price.negotiable !== undefined)
                input.priceNegotiable = this.price.negotiable;
        }
        if (this.priceNegotiable !== undefined)
            input.priceNegotiable = this.priceNegotiable;
        if (this.mileageKm !== undefined)
            input.mileageKm = this.mileageKm;
        return input;
    }
}
exports.UpdateListingCommercialDto = UpdateListingCommercialDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        type: ListingPriceInputDto,
        nullable: true,
        description: 'Omit to keep the price, send `null` to remove it, or send the pair.',
    }),
    (0, class_validator_1.ValidateIf)((object) => object.price !== undefined && object.price !== null),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ListingPriceInputDto),
    __metadata("design:type", Object)
], UpdateListingCommercialDto.prototype, "price", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Negotiable flag; does not affect review state' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)({ message: 'priceNegotiable must be true or false' }),
    __metadata("design:type", Boolean)
], UpdateListingCommercialDto.prototype, "priceNegotiable", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: 'integer', minimum: 0, nullable: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'mileageKm must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'mileageKm must not be negative' }),
    (0, class_validator_1.Max)(INT4_MAX, { message: 'mileageKm is out of range' }),
    __metadata("design:type", Object)
], UpdateListingCommercialDto.prototype, "mileageKm", void 0);
class SellerListingsQueryDto {
    status;
    limit;
    cursor;
}
exports.SellerListingsQueryDto = SellerListingsQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: seller_listing_query_service_1.SELLER_STATUS_FILTERS }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(seller_listing_query_service_1.SELLER_STATUS_FILTERS, { message: 'status is not a listing status' }),
    __metadata("design:type", String)
], SellerListingsQueryDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        minimum: 1,
        maximum: seller_listing_query_service_1.MAX_SELLER_PAGE_SIZE,
        default: seller_listing_query_service_1.DEFAULT_SELLER_PAGE_SIZE,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(query_transforms_1.parseStrictInteger),
    (0, class_validator_1.IsInt)({ message: 'limit must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'limit must be at least 1' }),
    (0, class_validator_1.Max)(seller_listing_query_service_1.MAX_SELLER_PAGE_SIZE, { message: `limit must be at most ${seller_listing_query_service_1.MAX_SELLER_PAGE_SIZE}` }),
    __metadata("design:type", Number)
], SellerListingsQueryDto.prototype, "limit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Opaque cursor from a previous page' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'cursor must be a string' }),
    (0, class_validator_1.MaxLength)(1024, { message: 'cursor is too long' }),
    __metadata("design:type", String)
], SellerListingsQueryDto.prototype, "cursor", void 0);
class SellerListingIdParamDto {
    id;
}
exports.SellerListingIdParamDto = SellerListingIdParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'id must be a UUID' }),
    __metadata("design:type", String)
], SellerListingIdParamDto.prototype, "id", void 0);
class SellerListingMediaParamDto extends SellerListingIdParamDto {
    mediaId;
}
exports.SellerListingMediaParamDto = SellerListingMediaParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'mediaId must be a UUID' }),
    __metadata("design:type", String)
], SellerListingMediaParamDto.prototype, "mediaId", void 0);
//# sourceMappingURL=seller-listing-request.dto.js.map