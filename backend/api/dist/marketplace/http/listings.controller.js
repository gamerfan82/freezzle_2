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
exports.ListingsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const node_fs_1 = require("node:fs");
const public_decorator_1 = require("../../auth/decorators/public.decorator");
const listing_media_delivery_service_1 = require("../media/listing-media-delivery.service");
const listing_query_service_1 = require("../listings/listing-query.service");
const listing_response_dto_1 = require("./dto/listing-response.dto");
const search_listings_query_dto_1 = require("./dto/search-listings.query.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let ListingsController = class ListingsController {
    listings;
    delivery;
    constructor(listings, delivery) {
        this.listings = listings;
        this.delivery = delivery;
    }
    async search(query) {
        const page = await this.listings.findPage(query.toFilter(), query.sort ?? 'newest', {
            cursor: query.cursor ?? null,
            limit: query.limit,
        });
        return { items: page.items, nextCursor: page.nextCursor };
    }
    async detail(params) {
        const listing = await this.listings.findPublicDetail(params.slug);
        if (!listing) {
            throw new common_1.NotFoundException('Listing not found');
        }
        return listing;
    }
    async serveMedia(params, req, res) {
        const media = await this.delivery.findServableMedia(params.slug, params.mediaId);
        if (!media) {
            throw new common_1.NotFoundException('Image not found');
        }
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.setHeader('ETag', media.etag);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (etagMatches(req.headers['if-none-match'], media.etag)) {
            res.status(common_1.HttpStatus.NOT_MODIFIED);
            return undefined;
        }
        return new common_1.StreamableFile((0, node_fs_1.createReadStream)(media.absolutePath), {
            type: media.mimeType,
            length: media.byteSize,
            disposition: `inline; filename="${media.fileName}"`,
        });
    }
};
exports.ListingsController = ListingsController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Search published listings',
        description: 'Cursor-paginated search over published listings only (drafts, pending, rejected, ' +
            'suspended, sold, archived, soft-deleted and expired rows are never returned). ' +
            'Price bounds must be sent in atomic units as decimal strings together with an ' +
            'explicit `currency`. The cursor is bound to the sort and the effective filter set.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: listing_response_dto_1.ListingPageDto }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [search_listings_query_dto_1.SearchListingsQueryDto]),
    __metadata("design:returntype", Promise)
], ListingsController.prototype, "search", null);
__decorate([
    (0, common_1.Get)(':slug'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get one published listing by slug',
        description: 'Returns the same public shape as the feed plus the seller display name. Any ' +
            'listing that is not currently public yields the identical 404, so the endpoint ' +
            'does not reveal whether a hidden listing exists.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: listing_response_dto_1.ListingDetailDto }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such listing, or it is not currently public' }),
    __param(0, (0, common_1.Param)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [search_listings_query_dto_1.ListingSlugParamDto]),
    __metadata("design:returntype", Promise)
], ListingsController.prototype, "detail", null);
__decorate([
    (0, common_1.Get)(':slug/media/:mediaId'),
    (0, swagger_1.ApiOperation)({
        summary: 'Serve one approved image of a public listing',
        description: 'The only way image bytes leave the server: the row must be approved, not purged and backed ' +
            'by a stored object, and the listing must be currently public (published, not deleted, not ' +
            'expired). Pending, rejected, purged, hidden, expired and missing images all return the same ' +
            '404. Storage paths and keys are never exposed.',
    }),
    (0, swagger_1.ApiProduces)('image/jpeg', 'image/png', 'image/webp'),
    (0, swagger_1.ApiOkResponse)({ description: 'The image bytes' }),
    (0, swagger_1.ApiNotFoundResponse)({ description: 'No such publicly viewable image' }),
    __param(0, (0, common_1.Param)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [search_listings_query_dto_1.ListingMediaParamDto, Object, Object]),
    __metadata("design:returntype", Promise)
], ListingsController.prototype, "serveMedia", null);
exports.ListingsController = ListingsController = __decorate([
    (0, swagger_1.ApiTags)('listings'),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid query parameters, cursor or filter combination' }),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('listings'),
    __metadata("design:paramtypes", [listing_query_service_1.ListingQueryService,
        listing_media_delivery_service_1.ListingMediaDeliveryService])
], ListingsController);
function etagMatches(header, etag) {
    if (!header)
        return false;
    return header.split(',').some((candidate) => {
        const value = candidate.trim();
        return value === '*' || value === etag || value === `W/${etag}`;
    });
}
//# sourceMappingURL=listings.controller.js.map