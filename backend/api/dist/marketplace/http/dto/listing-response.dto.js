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
exports.ListingPageDto = exports.ListingDetailDto = exports.PublicSellerDto = exports.ListingSummaryDto = exports.ListingPriceDto = exports.ListingMediaDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
class ListingMediaDto {
    id;
    sortOrder;
    isPrimary;
    url;
}
exports.ListingMediaDto = ListingMediaDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], ListingMediaDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], ListingMediaDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'The listing hero image', example: true }),
    __metadata("design:type", Boolean)
], ListingMediaDto.prototype, "isPrimary", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Same-origin path that serves the image bytes. Only approved images of currently ' +
            'public listings respond; every other case returns the same 404.',
        example: '/api/v1/listings/peugeot-206-1402/media/6f1c2f7a-1c4f-4a5c-9c3f-2b7a9d1e4f60',
    }),
    __metadata("design:type", String)
], ListingMediaDto.prototype, "url", void 0);
class ListingPriceDto {
    amount;
    currency;
    negotiable;
}
exports.ListingPriceDto = ListingPriceDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        example: '12500000',
        description: 'INTEGER number of the currency\u2019s smallest atomic unit, serialized as a decimal ' +
            'string. This is not a formatted or human-readable price: no thousands separators, ' +
            'no decimal point, no currency symbol, and never a JSON number (so amounts above ' +
            '2^53 keep full precision). Currency exponents (atomic units per major unit): ' +
            'IRR = 0 (1), TOMAN = 0 (1), USD = 2 (100, i.e. cents), AED = 2 (100, i.e. fils). ' +
            'Example: "12500000" with currency TOMAN means 12,500,000 toman; the same string ' +
            'with currency USD would mean 125,000.00 USD. Format it for display on the client ' +
            'using the currency exponent; the server never converts, rounds or defaults it.',
    }),
    __metadata("design:type", Object)
], ListingPriceDto.prototype, "amount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        enum: client_1.Currency,
        nullable: true,
        example: client_1.Currency.TOMAN,
        description: 'Currency of `amount`. Set together with a price and null when the listing has no ' +
            'price; the server never applies a default currency and never converts between them.',
    }),
    __metadata("design:type", Object)
], ListingPriceDto.prototype, "currency", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: false }),
    __metadata("design:type", Boolean)
], ListingPriceDto.prototype, "negotiable", void 0);
class ListingSummaryDto {
    id;
    slug;
    title;
    description;
    status;
    condition;
    categoryId;
    typeId;
    makeId;
    modelId;
    bodyTypeId;
    year;
    mileageKm;
    transmission;
    fuelType;
    color;
    price;
    cityId;
    freeZoneId;
    attributes;
    viewsCount;
    publishedAt;
    expiresAt;
    media;
}
exports.ListingSummaryDto = ListingSummaryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'peugeot-206-1402' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'پژو 206' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingStatus, description: 'Always PUBLISHED for public routes' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingCondition }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], ListingSummaryDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1402, description: 'Model year as supplied by the seller' }),
    __metadata("design:type", Number)
], ListingSummaryDto.prototype, "year", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 40000 }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "mileageKm", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Transmission, nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.FuelType, nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 'سفید' }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "color", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: ListingPriceDto }),
    __metadata("design:type", ListingPriceDto)
], ListingSummaryDto.prototype, "price", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "freeZoneId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: 'object',
        additionalProperties: true,
        description: 'Taxonomy attribute bag, keyed by attribute definition key',
        example: { color_family: 'white' },
    }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "attributes", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], ListingSummaryDto.prototype, "viewsCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "publishedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], ListingSummaryDto.prototype, "expiresAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: [ListingMediaDto],
        description: 'Approved, non-purged images only, ordered by sortOrder',
    }),
    __metadata("design:type", Array)
], ListingSummaryDto.prototype, "media", void 0);
class PublicSellerDto {
    displayName;
}
exports.PublicSellerDto = PublicSellerDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        nullable: true,
        example: 'نمایشگاه آزادی',
        description: 'Public seller display name from the seller profile. `null` when the seller has no ' +
            'public profile: the account name is not public and is never substituted. No ' +
            'account identifier, email, role or status is returned with it.',
    }),
    __metadata("design:type", Object)
], PublicSellerDto.prototype, "displayName", void 0);
class ListingDetailDto extends ListingSummaryDto {
    seller;
}
exports.ListingDetailDto = ListingDetailDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: PublicSellerDto }),
    __metadata("design:type", PublicSellerDto)
], ListingDetailDto.prototype, "seller", void 0);
class ListingPageDto {
    items;
    nextCursor;
}
exports.ListingPageDto = ListingPageDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ListingSummaryDto] }),
    __metadata("design:type", Array)
], ListingPageDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        description: 'Opaque keyset cursor for the next page; `null` means this is the last page. ' +
            'It is bound to the sort and the effective filter set, so reusing it with ' +
            'different parameters returns 400.',
    }),
    __metadata("design:type", Object)
], ListingPageDto.prototype, "nextCursor", void 0);
//# sourceMappingURL=listing-response.dto.js.map