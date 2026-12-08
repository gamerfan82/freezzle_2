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
exports.AdminModerationController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const node_fs_1 = require("node:fs");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const roles_decorator_1 = require("../../auth/decorators/roles.decorator");
const roles_guard_1 = require("../../auth/guards/roles.guard");
const app_config_service_1 = require("../../config/app-config.service");
const admin_media_delivery_service_1 = require("../media/admin-media-delivery.service");
const admin_listing_query_service_1 = require("../listings/admin-listing-query.service");
const listing_publication_service_1 = require("../listings/listing-publication.service");
const admin_moderation_dto_1 = require("./dto/admin-moderation.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let AdminModerationController = class AdminModerationController {
    query;
    mediaFiles;
    publication;
    apiPrefix;
    constructor(query, mediaFiles, publication, config) {
        this.query = query;
        this.mediaFiles = mediaFiles;
        this.publication = publication;
        this.apiPrefix = config.apiPrefix;
    }
    async list(query) {
        return this.query.list({
            ...(query.status ? { status: query.status } : {}),
            cursor: query.cursor ?? null,
            ...(query.limit !== undefined ? { limit: query.limit } : {}),
        });
    }
    async detail(params) {
        return this.respond(params.id);
    }
    async approve(user, params, dto) {
        await this.publication.approve(params.id, {
            adminUserId: user.id,
            expectedContentUpdatedAt: dto.expectedContentUpdatedAt,
        });
        return this.respond(params.id);
    }
    async reject(user, params, dto) {
        await this.publication.reject(params.id, {
            adminUserId: user.id,
            expectedContentUpdatedAt: dto.expectedContentUpdatedAt,
            reason: dto.reason,
        });
        return this.respond(params.id);
    }
    async mediaFile(params, res) {
        const file = await this.mediaFiles.findReviewableMedia(params.mediaId);
        if (!file) {
            throw new common_1.NotFoundException('Image not found');
        }
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return new common_1.StreamableFile((0, node_fs_1.createReadStream)(file.absolutePath), {
            type: file.mimeType,
            length: file.byteSize,
            disposition: `inline; filename="${file.fileName}"`,
        });
    }
    async respond(listingId) {
        const detail = await this.query.findDetail(listingId);
        if (!detail)
            throw new common_1.NotFoundException('Listing not found');
        return detail;
    }
};
exports.AdminModerationController = AdminModerationController;
__decorate([
    (0, common_1.Get)('listings'),
    (0, swagger_1.ApiOperation)({
        summary: 'Moderation queue',
        description: 'Newest activity first, filtered by status (default PENDING_REVIEW). The cursor is ' +
            'bound to the status filter, so reusing it with another status returns 400. Status ' +
            '`DRAFT` is included so the pending images of a not-yet-submitted listing can be found ' +
            'and reviewed. No submission timestamp is persisted; `updatedAt` is the latest activity ' +
            'and the ordering key.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: admin_moderation_dto_1.AdminListingPageDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid status, limit or cursor' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_moderation_dto_1.AdminQueueQueryDto]),
    __metadata("design:returntype", Promise)
], AdminModerationController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('listings/:id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Listing moderation detail',
        description: 'Full listing, every media record with its moderation status, the latest 20 moderation ' +
            'actions and an admin-only image URL for each non-purged image. Never includes storage ' +
            'keys or filesystem paths.',
    }),
    (0, swagger_1.ApiParam)({ name: 'id', format: 'uuid' }),
    (0, swagger_1.ApiOkResponse)({ type: admin_moderation_dto_1.AdminListingDetailDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing' }),
    __param(0, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_moderation_dto_1.AdminListingParamDto]),
    __metadata("design:returntype", Promise)
], AdminModerationController.prototype, "detail", null);
__decorate([
    (0, common_1.Post)('listings/:id/approve'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({
        summary: 'Approve a listing awaiting review',
        description: 'The single moderation decision. Only PENDING_REVIEW can be approved. The listing status, ' +
            'the approval of every attached valid photo and the APPROVE audit row commit in one ' +
            'transaction, so the listing and its gallery become public together. A listing with no ' +
            'photos is refused (NO_MEDIA); a photo whose file is missing from storage returns ' +
            'MEDIA_UNAVAILABLE instead of being approved unseen. Clears any current rejection fields. ' +
            'The caller must echo the reviewed `contentUpdatedAt`; a seller edit since then returns ' +
            '409 CONTENT_CHANGED.',
    }),
    (0, swagger_1.ApiParam)({ name: 'id', format: 'uuid' }),
    (0, swagger_1.ApiOkResponse)({ type: admin_moderation_dto_1.AdminListingDetailDto }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Missing or malformed expected content version' }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing' }),
    (0, swagger_1.ApiConflictResponse)({
        description: 'Wrong status, changed content, no uploaded photo, or an attached photo file is unavailable',
    }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Self-moderation is forbidden' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_moderation_dto_1.AdminListingParamDto,
        admin_moderation_dto_1.ApproveListingDto]),
    __metadata("design:returntype", Promise)
], AdminModerationController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)('listings/:id/reject'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({
        summary: 'Reject a listing awaiting review',
        description: 'Only PENDING_REVIEW can be rejected. Rejection covers the whole listing and its gallery: ' +
            'no photo is decided separately, and nothing of it appears publicly. Stores the trimmed ' +
            'reason and its timestamp, preserves any historical publishedAt/expiresAt, and writes ' +
            'exactly one REJECT audit row in the same transaction. Resubmission or approval clears the ' +
            'current rejection. The reviewed `contentUpdatedAt` is required; a seller edit since then ' +
            'returns 409 CONTENT_CHANGED and writes nothing.',
    }),
    (0, swagger_1.ApiParam)({ name: 'id', format: 'uuid' }),
    (0, swagger_1.ApiOkResponse)({ type: admin_moderation_dto_1.AdminListingDetailDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Missing, blank or overlong reason' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The listing is not awaiting review' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Self-moderation is forbidden' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, admin_moderation_dto_1.AdminListingParamDto,
        admin_moderation_dto_1.RejectListingDto]),
    __metadata("design:returntype", Promise)
], AdminModerationController.prototype, "reject", null);
__decorate([
    (0, common_1.Get)('media/:mediaId/file'),
    (0, swagger_1.ApiOperation)({
        summary: 'Inspect any stored image (moderator only)',
        description: 'Serves PENDING, APPROVED or REJECTED images as long as the object was not purged and ' +
            'still exists. Never cached by shared caches (`private, no-store`), never exposed to ' +
            'anonymous or seller callers, and never identifies the storage key or file path.',
    }),
    (0, swagger_1.ApiParam)({ name: 'mediaId', format: 'uuid' }),
    (0, swagger_1.ApiProduces)('image/jpeg', 'image/png', 'image/webp'),
    (0, swagger_1.ApiOkResponse)({ description: 'The image bytes' }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such image, or its file is unavailable' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_moderation_dto_1.AdminMediaParamDto, Object]),
    __metadata("design:returntype", Promise)
], AdminModerationController.prototype, "mediaFile", null);
exports.AdminModerationController = AdminModerationController = __decorate([
    (0, swagger_1.ApiTags)('admin moderation'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    (0, swagger_1.ApiForbiddenResponse)({ description: 'Authenticated, but not an administrator' }),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.ADMIN),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_listing_query_service_1.AdminListingQueryService,
        admin_media_delivery_service_1.AdminMediaDeliveryService,
        listing_publication_service_1.ListingPublicationService,
        app_config_service_1.AppConfigService])
], AdminModerationController);
//# sourceMappingURL=admin-moderation.controller.js.map