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
exports.AdminListingPageDto = exports.AdminListingDetailDto = exports.AdminModerationActionDto = exports.AdminMediaDto = exports.AdminListingSummaryDto = exports.AdminListingRejectionDto = exports.AdminListingMediaCountsDto = exports.AdminListingSellerDto = exports.RejectListingDto = exports.ApproveListingDto = exports.AdminMediaParamDto = exports.AdminListingParamDto = exports.AdminQueueQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
const admin_listing_query_service_1 = require("../../listings/admin-listing-query.service");
const listing_constants_1 = require("../../listings/listing.constants");
const listing_response_dto_1 = require("./listing-response.dto");
class AdminQueueQueryDto {
    status;
    cursor;
    limit;
}
exports.AdminQueueQueryDto = AdminQueueQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        enum: admin_listing_query_service_1.ADMIN_QUEUE_STATUSES,
        default: 'PENDING_REVIEW',
        description: 'Queue status. Defaults to PENDING_REVIEW; the cursor is bound to this value.',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(admin_listing_query_service_1.ADMIN_QUEUE_STATUSES, {
        message: `status must be one of: ${admin_listing_query_service_1.ADMIN_QUEUE_STATUSES.join(', ')}`,
    }),
    __metadata("design:type", String)
], AdminQueueQueryDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Opaque cursor from a previous page' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'cursor must be a string' }),
    (0, class_validator_1.MaxLength)(512, { message: 'cursor is too long' }),
    __metadata("design:type", String)
], AdminQueueQueryDto.prototype, "cursor", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        minimum: 1,
        maximum: admin_listing_query_service_1.MAX_ADMIN_PAGE_SIZE,
        default: admin_listing_query_service_1.DEFAULT_ADMIN_PAGE_SIZE,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)({ message: 'limit must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'limit must be at least 1' }),
    (0, class_validator_1.Max)(admin_listing_query_service_1.MAX_ADMIN_PAGE_SIZE, { message: `limit must be at most ${admin_listing_query_service_1.MAX_ADMIN_PAGE_SIZE}` }),
    __metadata("design:type", Number)
], AdminQueueQueryDto.prototype, "limit", void 0);
class AdminListingParamDto {
    id;
}
exports.AdminListingParamDto = AdminListingParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'id must be a UUID' }),
    __metadata("design:type", String)
], AdminListingParamDto.prototype, "id", void 0);
class AdminMediaParamDto {
    mediaId;
}
exports.AdminMediaParamDto = AdminMediaParamDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    (0, class_validator_1.IsUUID)('all', { message: 'mediaId must be a UUID' }),
    __metadata("design:type", String)
], AdminMediaParamDto.prototype, "mediaId", void 0);
const CONTENT_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
class ApproveListingDto {
    expectedContentUpdatedAt;
}
exports.ApproveListingDto = ApproveListingDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: '2026-11-25T10:15:30.000Z',
        description: 'The exact `contentUpdatedAt` the moderator reviewed. The approval is refused with 409 CONTENT_CHANGED if the listing content changed since.',
    }),
    (0, class_validator_1.IsString)({ message: 'expectedContentUpdatedAt must be a string' }),
    (0, class_validator_1.Matches)(CONTENT_VERSION_PATTERN, {
        message: 'expectedContentUpdatedAt must be an ISO-8601 UTC timestamp with milliseconds',
    }),
    __metadata("design:type", String)
], ApproveListingDto.prototype, "expectedContentUpdatedAt", void 0);
class RejectListingDto {
    expectedContentUpdatedAt;
    reason;
}
exports.RejectListingDto = RejectListingDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: '2026-11-25T10:15:30.000Z',
        description: 'The exact `contentUpdatedAt` the moderator reviewed. The rejection is refused with 409 CONTENT_CHANGED if the listing content changed since.',
    }),
    (0, class_validator_1.IsString)({ message: 'expectedContentUpdatedAt must be a string' }),
    (0, class_validator_1.Matches)(CONTENT_VERSION_PATTERN, {
        message: 'expectedContentUpdatedAt must be an ISO-8601 UTC timestamp with milliseconds',
    }),
    __metadata("design:type", String)
], RejectListingDto.prototype, "expectedContentUpdatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        minLength: 1,
        maxLength: listing_constants_1.LISTING_REJECTION_REASON_MAX_LENGTH,
        example: 'The listing does not meet the publication requirements.',
        description: 'Why the listing is rejected. Trimmed before validation; 1–1000 characters after trimming.',
    }),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.IsString)({ message: 'reason must be a string' }),
    (0, class_validator_1.MinLength)(1, { message: 'reason is required' }),
    (0, class_validator_1.MaxLength)(listing_constants_1.LISTING_REJECTION_REASON_MAX_LENGTH, {
        message: `reason may not exceed ${listing_constants_1.LISTING_REJECTION_REASON_MAX_LENGTH} characters`,
    }),
    __metadata("design:type", String)
], RejectListingDto.prototype, "reason", void 0);
class AdminListingSellerDto {
    id;
    email;
    displayName;
}
exports.AdminListingSellerDto = AdminListingSellerDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminListingSellerDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'seller@example.test' }),
    __metadata("design:type", String)
], AdminListingSellerDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true, example: 'نمایشگاه آزادی' }),
    __metadata("design:type", Object)
], AdminListingSellerDto.prototype, "displayName", void 0);
class AdminListingMediaCountsDto {
    total;
    approved;
    pending;
    rejected;
    primaryApproved;
}
exports.AdminListingMediaCountsDto = AdminListingMediaCountsDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 4 }),
    __metadata("design:type", Number)
], AdminListingMediaCountsDto.prototype, "total", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1 }),
    __metadata("design:type", Number)
], AdminListingMediaCountsDto.prototype, "approved", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 3 }),
    __metadata("design:type", Number)
], AdminListingMediaCountsDto.prototype, "pending", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminListingMediaCountsDto.prototype, "rejected", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminListingMediaCountsDto.prototype, "primaryApproved", void 0);
class AdminListingRejectionDto {
    reason;
    rejectedAt;
}
exports.AdminListingRejectionDto = AdminListingRejectionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'The listing does not meet the publication requirements.' }),
    __metadata("design:type", String)
], AdminListingRejectionDto.prototype, "reason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], AdminListingRejectionDto.prototype, "rejectedAt", void 0);
class AdminListingSummaryDto {
    id;
    slug;
    title;
    status;
    seller;
    categoryId;
    typeId;
    makeId;
    modelId;
    bodyTypeId;
    year;
    condition;
    mileageKm;
    price;
    rejection;
    media;
    contentUpdatedAt;
    updatedAt;
    createdAt;
}
exports.AdminListingSummaryDto = AdminListingSummaryDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'peugeot-206-1402' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'پژو 206 مدل 1402' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingStatus }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: AdminListingSellerDto }),
    __metadata("design:type", AdminListingSellerDto)
], AdminListingSummaryDto.prototype, "seller", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "typeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "makeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "modelId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "bodyTypeId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1402 }),
    __metadata("design:type", Number)
], AdminListingSummaryDto.prototype, "year", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['NEW', 'USED'] }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "condition", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: Number, nullable: true, example: 40000 }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "mileageKm", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: listing_response_dto_1.ListingPriceDto }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "price", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: AdminListingRejectionDto, nullable: true }),
    __metadata("design:type", Object)
], AdminListingSummaryDto.prototype, "rejection", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: AdminListingMediaCountsDto }),
    __metadata("design:type", AdminListingMediaCountsDto)
], AdminListingSummaryDto.prototype, "media", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "contentUpdatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        format: 'date-time',
        description: 'Latest persisted activity; the queue is ordered by this value.',
    }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "updatedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], AdminListingSummaryDto.prototype, "createdAt", void 0);
class AdminMediaDto {
    id;
    status;
    isPrimary;
    sortOrder;
    mimeType;
    byteSize;
    width;
    height;
    uploadedAt;
    purged;
    url;
}
exports.AdminMediaDto = AdminMediaDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminMediaDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.MediaStatus }),
    __metadata("design:type", String)
], AdminMediaDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], AdminMediaDto.prototype, "isPrimary", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 0 }),
    __metadata("design:type", Number)
], AdminMediaDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'image/jpeg' }),
    __metadata("design:type", String)
], AdminMediaDto.prototype, "mimeType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 204800 }),
    __metadata("design:type", Number)
], AdminMediaDto.prototype, "byteSize", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: Number, nullable: true, example: 1200 }),
    __metadata("design:type", Object)
], AdminMediaDto.prototype, "width", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: Number, nullable: true, example: 800 }),
    __metadata("design:type", Object)
], AdminMediaDto.prototype, "height", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], AdminMediaDto.prototype, "uploadedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'The stored object was purged; the row is audit evidence only' }),
    __metadata("design:type", Boolean)
], AdminMediaDto.prototype, "purged", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        description: 'Admin-only image path; `null` when purged or no object exists',
        example: '/api/v1/admin/media/6f1c2f7a-1c4f-4a5c-9c3f-2b7a9d1e4f60/file',
    }),
    __metadata("design:type", Object)
], AdminMediaDto.prototype, "url", void 0);
class AdminModerationActionDto {
    id;
    action;
    fromStatus;
    toStatus;
    reason;
    mediaId;
    administratorId;
    createdAt;
}
exports.AdminModerationActionDto = AdminModerationActionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], AdminModerationActionDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ModerationActionType }),
    __metadata("design:type", String)
], AdminModerationActionDto.prototype, "action", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingStatus, nullable: true }),
    __metadata("design:type", Object)
], AdminModerationActionDto.prototype, "fromStatus", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.ListingStatus, nullable: true }),
    __metadata("design:type", Object)
], AdminModerationActionDto.prototype, "toStatus", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true }),
    __metadata("design:type", Object)
], AdminModerationActionDto.prototype, "reason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminModerationActionDto.prototype, "mediaId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        format: 'uuid',
        description: 'Administrator who made the decision. Admin-only view; never exposed elsewhere.',
    }),
    __metadata("design:type", String)
], AdminModerationActionDto.prototype, "administratorId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", String)
], AdminModerationActionDto.prototype, "createdAt", void 0);
class AdminListingDetailDto extends AdminListingSummaryDto {
    description;
    attributes;
    cityId;
    freeZoneId;
    transmission;
    fuelType;
    color;
    viewsCount;
    publishedAt;
    expiresAt;
    archivedAt;
    archiveReason;
    soldAt;
    mediaList;
    moderationActions;
}
exports.AdminListingDetailDto = AdminListingDetailDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'خودرو در حد نو، بدون رنگشدگی.' }),
    __metadata("design:type", String)
], AdminListingDetailDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: 'object', additionalProperties: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "attributes", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "cityId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "freeZoneId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['MANUAL', 'AUTOMATIC'], nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "transmission", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'CNG', 'LPG'], nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "fuelType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "color", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 12 }),
    __metadata("design:type", Number)
], AdminListingDetailDto.prototype, "viewsCount", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "publishedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "expiresAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "archivedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['SELLER', 'ADMIN', 'AUTO_EXPIRED'], nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "archiveReason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time', nullable: true }),
    __metadata("design:type", Object)
], AdminListingDetailDto.prototype, "soldAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminMediaDto] }),
    __metadata("design:type", Array)
], AdminListingDetailDto.prototype, "mediaList", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: [AdminModerationActionDto],
        description: 'Newest first, at most 20',
    }),
    __metadata("design:type", Array)
], AdminListingDetailDto.prototype, "moderationActions", void 0);
class AdminListingPageDto {
    items;
    nextCursor;
}
exports.AdminListingPageDto = AdminListingPageDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [AdminListingSummaryDto] }),
    __metadata("design:type", Array)
], AdminListingPageDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        type: String,
        nullable: true,
        description: 'Opaque cursor bound to the status filter; `null` = last page.',
    }),
    __metadata("design:type", Object)
], AdminListingPageDto.prototype, "nextCursor", void 0);
//# sourceMappingURL=admin-moderation.dto.js.map