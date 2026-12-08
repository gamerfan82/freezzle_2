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
exports.SellerListingPageDto = exports.SellerListingDto = exports.SellerListingRejectionDto = exports.SellerListingMediaDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const listing_response_dto_1 = require("./listing-response.dto");
class SellerListingMediaDto {
    id;
    mimeType;
    byteSize;
    width;
    height;
    sortOrder;
    isPrimary;
    status;
    uploadedAt;
}
exports.SellerListingMediaDto = SellerListingMediaDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SellerListingMediaDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'image/jpeg' }),
    __metadata("design:type", String)
], SellerListingMediaDto.prototype, "mimeType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1024 }),
    __metadata("design:type", Number)
], SellerListingMediaDto.prototype, "byteSize", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 1200 }),
    __metadata("design:type", Object)
], SellerListingMediaDto.prototype, "width", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 800 }),
    __metadata("design:type", Object)
], SellerListingMediaDto.prototype, "height", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], SellerListingMediaDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], SellerListingMediaDto.prototype, "isPrimary", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        enum: client_1.MediaStatus,
        description: 'Moderation state of this image; only APPROVED images are shown publicly',
    }),
    __metadata("design:type", String)
], SellerListingMediaDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], SellerListingMediaDto.prototype, "uploadedAt", void 0);
class SellerListingRejectionDto {
    reason;
    rejectedAt;
}
exports.SellerListingRejectionDto = SellerListingRejectionDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'The listing does not meet the publication requirements.',
        description: 'Why a moderator rejected the listing. Only visible to its owner.',
    }),
    __metadata("design:type", String)
], SellerListingRejectionDto.prototype, "reason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], SellerListingRejectionDto.prototype, "rejectedAt", void 0);
class SellerListingDto {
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
    media;
    publishedAt;
    expiresAt;
    archivedAt;
    archiveReason;
    soldAt;
    rejection;
    createdAt;
    updatedAt;
}
exports.SellerListingDto = SellerListingDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'peugeot-206-1402' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'پژو 206 مدل 1402' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    __metadata("design:type", String)
], SellerListingDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingStatus, description: 'Lifecycle state owned by the server' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingCondition }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1402 }),
    __metadata("design:type", Number)
], SellerListingDto.prototype, "year", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 40000 }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "mileageKm", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Transmission, nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.FuelType, nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, example: 'سفید' }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "color", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: listing_response_dto_1.ListingPriceDto }),
    __metadata("design:type", listing_response_dto_1.ListingPriceDto)
], SellerListingDto.prototype, "price", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "freeZoneId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: 'object', additionalProperties: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "attributes", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], SellerListingDto.prototype, "viewsCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [SellerListingMediaDto] }),
    __metadata("design:type", Array)
], SellerListingDto.prototype, "media", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "publishedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "expiresAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "archivedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        enum: client_1.ArchiveReason,
        nullable: true,
        description: 'Why the listing left the published state; null unless ARCHIVED',
    }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "archiveReason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "soldAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: SellerListingRejectionDto,
        nullable: true,
        description: 'Current rejection reason and time; `null` unless the listing is REJECTED. The reviewing ' +
            'administrator is never identified.',
    }),
    __metadata("design:type", Object)
], SellerListingDto.prototype, "rejection", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "createdAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], SellerListingDto.prototype, "updatedAt", void 0);
class SellerListingPageDto {
    items;
    nextCursor;
}
exports.SellerListingPageDto = SellerListingPageDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [SellerListingDto] }),
    __metadata("design:type", Array)
], SellerListingPageDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        description: 'Opaque cursor for the next page; bound to the status filter. `null` = last page.',
    }),
    __metadata("design:type", Object)
], SellerListingPageDto.prototype, "nextCursor", void 0);
//# sourceMappingURL=seller-listing-response.dto.js.map