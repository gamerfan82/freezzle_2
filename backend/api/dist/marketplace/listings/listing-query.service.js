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
exports.ListingQueryService = exports.MAX_PAGE_SIZE = exports.DEFAULT_PAGE_SIZE = void 0;
exports.buildListingWhere = buildListingWhere;
const common_1 = require("@nestjs/common");
const app_config_service_1 = require("../../config/app-config.service");
const prisma_service_1 = require("../../database/prisma.service");
const marketplace_errors_1 = require("../marketplace.errors");
const persian_normalizer_1 = require("../search/persian-normalizer");
const listing_cursor_1 = require("./listing-cursor");
const listing_mapper_1 = require("./listing.mapper");
exports.DEFAULT_PAGE_SIZE = 20;
exports.MAX_PAGE_SIZE = 50;
function buildListingWhere(filter, sort, keys, now = new Date()) {
    const conditions = [];
    if (filter.visibilityScope === 'PUBLIC') {
        conditions.push({ status: 'PUBLISHED', deletedAt: null, expiresAt: { gt: now } });
    }
    else {
        conditions.push({
            deletedAt: null,
            ...(filter.statuses.length > 0 ? { status: { in: filter.statuses } } : {}),
        });
        if (filter.sellerId)
            conditions.push({ sellerId: filter.sellerId });
    }
    if (filter.q) {
        conditions.push({ searchTitle: { contains: filter.q, mode: 'insensitive' } });
    }
    if (filter.categoryId)
        conditions.push({ categoryId: filter.categoryId });
    if (filter.typeId)
        conditions.push({ typeId: filter.typeId });
    if (filter.makeId)
        conditions.push({ makeId: filter.makeId });
    if (filter.modelId)
        conditions.push({ modelId: filter.modelId });
    if (filter.bodyTypeId)
        conditions.push({ bodyTypeId: filter.bodyTypeId });
    if (filter.cityId)
        conditions.push({ cityId: filter.cityId });
    if (filter.provinceId)
        conditions.push({ city: { provinceId: filter.provinceId } });
    if (filter.freeZoneId)
        conditions.push({ freeZoneId: filter.freeZoneId });
    if (filter.condition)
        conditions.push({ condition: filter.condition });
    if (filter.transmission.length > 0)
        conditions.push({ transmission: { in: filter.transmission } });
    if (filter.fuelType.length > 0)
        conditions.push({ fuelType: { in: filter.fuelType } });
    if (filter.yearMin !== null || filter.yearMax !== null) {
        conditions.push({
            year: {
                ...(filter.yearMin !== null ? { gte: filter.yearMin } : {}),
                ...(filter.yearMax !== null ? { lte: filter.yearMax } : {}),
            },
        });
    }
    if (filter.priceMin !== null || filter.priceMax !== null) {
        conditions.push({
            priceAtomicUnits: {
                ...(filter.priceMin !== null ? { gte: filter.priceMin } : {}),
                ...(filter.priceMax !== null ? { lte: filter.priceMax } : {}),
            },
            ...(filter.currency ? { priceCurrency: filter.currency } : {}),
        });
    }
    else if (filter.currency) {
        conditions.push({ priceCurrency: filter.currency });
    }
    if (filter.negotiableOnly)
        conditions.push({ priceNegotiable: true });
    if (filter.hasPhotos) {
        conditions.push({ media: { some: { status: 'APPROVED', purgedAt: null } } });
    }
    if (filter.sellerId && filter.visibilityScope === 'PUBLIC') {
        conditions.push({ sellerId: filter.sellerId });
    }
    const sortPredicate = (0, listing_cursor_1.buildSortPredicate)(sort);
    if (sortPredicate)
        conditions.push(sortPredicate);
    const keyset = (0, listing_cursor_1.buildKeysetWhere)(sort, keys);
    if (keyset)
        conditions.push(keyset);
    return conditions.length === 1
        ? conditions[0]
        : { AND: conditions };
}
let ListingQueryService = class ListingQueryService {
    prisma;
    apiPrefix;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.apiPrefix = config.apiPrefix;
    }
    async findPage(filter, sort, options = {}) {
        const normalizedQ = filter.q === null ? null : (0, persian_normalizer_1.normalizeSearchQuery)(filter.q);
        const effectiveFilter = { ...filter, q: normalizedQ };
        const keys = options.cursor
            ? (0, listing_cursor_1.decodeListingCursor)(options.cursor, { sort, filter: effectiveFilter })
            : null;
        if (effectiveFilter.currency === null &&
            (effectiveFilter.priceMin !== null || effectiveFilter.priceMax !== null)) {
            throw new marketplace_errors_1.ListingInputError('PRICE_CURRENCY_REQUIRED', 'Price filters require an explicit currency');
        }
        const limit = Math.min(Math.max(options.limit ?? exports.DEFAULT_PAGE_SIZE, 1), exports.MAX_PAGE_SIZE);
        const rows = await this.prisma.listing.findMany({
            where: buildListingWhere(effectiveFilter, sort, keys),
            orderBy: (0, listing_cursor_1.buildOrderBy)(sort),
            take: limit + 1,
            include: { media: true },
        });
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        const nextCursor = rows.length > limit && last
            ? (0, listing_cursor_1.encodeListingCursor)(sort, effectiveFilter, (0, listing_cursor_1.buildCursorKeys)(sort, last))
            : null;
        return { items: page.map((item) => (0, listing_mapper_1.toPublicListing)(item, this.apiPrefix)), nextCursor };
    }
    async findPublicDetail(slug) {
        const filter = (0, listing_cursor_1.emptyListingFilter)('PUBLIC');
        const row = await this.prisma.listing.findFirst({
            where: { AND: [buildListingWhere(filter, 'newest', null), { slug }] },
            include: {
                media: true,
                seller: {
                    select: { sellerProfile: { select: { displayName: true } } },
                },
            },
        });
        return row ? (0, listing_mapper_1.toPublicListingDetail)(row, this.apiPrefix) : null;
    }
};
exports.ListingQueryService = ListingQueryService;
exports.ListingQueryService = ListingQueryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        app_config_service_1.AppConfigService])
], ListingQueryService);
//# sourceMappingURL=listing-query.service.js.map