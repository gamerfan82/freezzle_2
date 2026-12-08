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
exports.SellerListingsController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const swagger_1 = require("@nestjs/swagger");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const listing_media_upload_service_1 = require("../media/listing-media-upload.service");
const listing_media_storage_service_1 = require("../media/listing-media-storage.service");
const listing_constants_1 = require("../listings/listing.constants");
const listing_media_service_1 = require("../listings/listing-media.service");
const listing_publication_service_1 = require("../listings/listing-publication.service");
const listing_service_1 = require("../listings/listing.service");
const listing_seller_mapper_1 = require("../listings/listing.seller.mapper");
const seller_listing_query_service_1 = require("../listings/seller-listing-query.service");
const seller_listing_request_dto_1 = require("./dto/seller-listing-request.dto");
const seller_listing_response_dto_1 = require("./dto/seller-listing-response.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let SellerListingsController = class SellerListingsController {
    listings;
    publication;
    media;
    uploads;
    storage;
    query;
    constructor(listings, publication, media, uploads, storage, query) {
        this.listings = listings;
        this.publication = publication;
        this.media = media;
        this.uploads = uploads;
        this.storage = storage;
        this.query = query;
    }
    async create(user, dto) {
        const listing = await this.listings.createDraft(dto.toInput(user.id));
        return this.respond(user.id, listing.id);
    }
    async list(user, query) {
        return this.query.listOwned(user.id, {
            status: query.status ?? null,
            cursor: query.cursor ?? null,
            limit: query.limit,
        });
    }
    async detail(user, params) {
        return this.respond(user.id, params.id);
    }
    async updateContent(user, params, dto) {
        assertNotEmpty(dto);
        const listing = await this.listings.updateContent(params.id, user.id, dto.toInput());
        return this.respond(user.id, listing.id);
    }
    async updateCommercial(user, params, dto) {
        assertNotEmpty(dto);
        const listing = await this.listings.updateCommercial(params.id, user.id, dto.toInput());
        return this.respond(user.id, listing.id);
    }
    async uploadMedia(user, params, file) {
        const media = await this.uploads.upload(params.id, user.id, file);
        return (0, listing_seller_mapper_1.toSellerMedia)(media);
    }
    async setPrimary(user, params) {
        const media = await this.media.setPrimary(params.id, user.id, params.mediaId);
        return (0, listing_seller_mapper_1.toSellerMedia)(media);
    }
    async removeMedia(user, params) {
        const storageKey = await this.media.removeMedia(params.id, user.id, params.mediaId);
        if (storageKey)
            await this.storage.remove(storageKey);
    }
    async submit(user, params) {
        const listing = await this.publication.submitForReview(params.id, user.id);
        return this.respond(user.id, listing.id);
    }
    async archive(user, params) {
        const listing = await this.publication.archiveBySeller(params.id, user.id);
        return this.respond(user.id, listing.id);
    }
    async respond(sellerId, listingId) {
        const listing = await this.query.findOwned(sellerId, listingId);
        if (!listing)
            throw new common_1.NotFoundException('Listing not found');
        return toSellerListingDto(listing);
    }
};
exports.SellerListingsController = SellerListingsController;
__decorate([
    (0, common_1.Post)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Create a listing draft',
        description: 'Creates a DRAFT owned by the authenticated seller. Taxonomy, attributes and the ' +
            'price/currency pair are validated by the domain; status, archive reason, approval ' +
            'timestamps, counters and seller identity cannot be supplied.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Slug already in use' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.CreateListingDraftDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({
        summary: "List the authenticated seller's listings",
        description: 'Newest update first, including every lifecycle state. Cursor is bound to the ' +
            'status filter, so reusing it with another filter returns 400.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingPageDto }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingsQueryDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: "Get one of the authenticated seller's listings" }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "detail", null);
__decorate([
    (0, common_1.Patch)(':id/content'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update review-gated content',
        description: 'Title, description, taxonomy, specifications, condition, year and attributes. ' +
            'Stamps `contentUpdatedAt`; a PUBLISHED listing returns to PENDING_REVIEW so reviewed ' +
            'content is never silently replaced. Price and mileage belong to the commercial ' +
            'endpoint and do not trigger re-review. ARCHIVED and SOLD listings are immutable ' +
            'and return 409; editing an archived listing never relists it.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The listing state does not allow content edits' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto,
        seller_listing_request_dto_1.UpdateListingContentDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "updateContent", null);
__decorate([
    (0, common_1.Patch)(':id/commercial'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update commercial fields',
        description: 'Price/currency (both or neither, atomic-unit decimal strings), the negotiable flag ' +
            'and mileage. Never changes the review state and never bumps `contentUpdatedAt`. ' +
            'SOLD listings are frozen (the price is part of the sale record) and ARCHIVED ' +
            'listings are immutable, so both return 409.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The listing state does not allow commercial edits' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto,
        seller_listing_request_dto_1.UpdateListingCommercialDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "updateCommercial", null);
__decorate([
    (0, common_1.Post)(':id/media'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: listing_constants_1.MAX_MEDIA_BYTES, files: 1, fields: 4, parts: 6 },
    })),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, swagger_1.ApiBody)({
        description: 'One JPEG, PNG or WebP image in the `file` field (at most 8 MiB).',
        schema: {
            type: 'object',
            required: ['file'],
            properties: { file: { type: 'string', format: 'binary' } },
        },
    }),
    (0, swagger_1.ApiOperation)({
        summary: 'Upload one image for a listing',
        description: 'The bytes are validated (JPEG/PNG/WebP signature, decodable dimensions, size bounds) ' +
            'before anything is written. The file is stored under an unpredictable per-listing key and ' +
            'the image row is created as PENDING: it is never public until a moderator approves it. ' +
            'The first image of a listing automatically becomes its primary image. On a PUBLISHED ' +
            'listing the pending image is maintenance, so the listing stays PUBLISHED and its content ' +
            'version is not bumped; changing the hero image still returns it to review. SUSPENDED, SOLD ' +
            'and ARCHIVED listings, foreign listings and listings already holding 20 images return ' +
            '409/404, and the uploaded file is removed again.',
    }),
    (0, swagger_1.ApiCreatedResponse)({ type: seller_listing_response_dto_1.SellerListingMediaDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    (0, swagger_1.ApiConflictResponse)({
        description: 'The listing state forbids media, or the per-listing image limit is reached',
    }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __param(2, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto, Object]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "uploadMedia", null);
__decorate([
    (0, common_1.Put)(':id/media/:mediaId/primary'),
    (0, swagger_1.ApiOperation)({
        summary: 'Make an approved image the primary image',
        description: 'Only an approved, non-purged image may become primary. The previous primary is ' +
            'cleared in the same transaction and the content version is bumped; on a PUBLISHED ' +
            'listing the same transaction also moves it to PENDING_REVIEW, so the new hero is ' +
            'never public under the old approval. SUSPENDED, SOLD and ARCHIVED listings return 409.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingMediaDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing or image for this seller' }),
    (0, swagger_1.ApiConflictResponse)({
        description: 'The image is not approved, or the listing state forbids it',
    }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingMediaParamDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "setPrimary", null);
__decorate([
    (0, common_1.Delete)(':id/media/:mediaId'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    (0, swagger_1.ApiOperation)({
        summary: 'Remove an image that is still awaiting review',
        description: 'Only PENDING images that are not primary can be deleted: an approved or rejected ' +
            'image is audit evidence and can only be removed by the storage purge path. Removing ' +
            'such an image from a PUBLISHED listing leaves it PUBLISHED and does not bump its ' +
            'content version, because the row was never publicly visible.',
    }),
    (0, swagger_1.ApiNoContentResponse)({ description: 'Image metadata deleted' }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing or image for this seller' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The image has already been reviewed' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingMediaParamDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "removeMedia", null);
__decorate([
    (0, common_1.Post)(':id/submit'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({
        summary: 'Submit a draft or rejected listing for moderation',
        description: 'The target state (PENDING_REVIEW) is fixed by the server. Requires at least one ' +
            'approved primary image; every other status is refused.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'Wrong state, or the media policy is not satisfied' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "submit", null);
__decorate([
    (0, common_1.Post)(':id/archive'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({
        summary: 'Archive one of the authenticated seller’s listings',
        description: 'Uses the seller archive transition and records `archiveReason = SELLER`. A seller ' +
            'archive can never be renewed; the listing must be resubmitted instead.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_listing_response_dto_1.SellerListingDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing for this seller' }),
    (0, swagger_1.ApiConflictResponse)({ description: 'The listing state cannot be archived by the seller' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_listing_request_dto_1.SellerListingIdParamDto]),
    __metadata("design:returntype", Promise)
], SellerListingsController.prototype, "archive", null);
exports.SellerListingsController = SellerListingsController = __decorate([
    (0, swagger_1.ApiTags)('seller listings'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid body or query parameters' }),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('seller/listings'),
    __metadata("design:paramtypes", [listing_service_1.ListingService,
        listing_publication_service_1.ListingPublicationService,
        listing_media_service_1.ListingMediaService,
        listing_media_upload_service_1.ListingMediaUploadService,
        listing_media_storage_service_1.ListingMediaStorageService,
        seller_listing_query_service_1.SellerListingQueryService])
], SellerListingsController);
function assertNotEmpty(dto) {
    const hasValue = Object.values(dto).some((value) => value !== undefined);
    if (!hasValue) {
        throw new common_1.BadRequestException({
            message: 'At least one field must be provided',
            error: 'Bad Request',
            code: 'EMPTY_UPDATE',
        });
    }
}
function toSellerListingDto(listing) {
    return listing;
}
//# sourceMappingURL=seller-listings.controller.js.map