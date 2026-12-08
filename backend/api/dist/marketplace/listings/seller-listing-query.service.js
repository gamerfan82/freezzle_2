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
exports.SELLER_STATUS_FILTERS = exports.SellerListingQueryService = exports.MAX_SELLER_PAGE_SIZE = exports.DEFAULT_SELLER_PAGE_SIZE = void 0;
exports.encodeSellerCursor = encodeSellerCursor;
exports.decodeSellerCursor = decodeSellerCursor;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const listing_cursor_1 = require("./listing-cursor");
const listing_seller_mapper_1 = require("./listing.seller.mapper");
exports.DEFAULT_SELLER_PAGE_SIZE = 20;
exports.MAX_SELLER_PAGE_SIZE = 50;
const STATUS_FILTERS = [
    'DRAFT',
    'PENDING_REVIEW',
    'PUBLISHED',
    'REJECTED',
    'SUSPENDED',
    'SOLD',
    'ARCHIVED',
];
exports.SELLER_STATUS_FILTERS = STATUS_FILTERS;
const CURSOR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let SellerListingQueryService = class SellerListingQueryService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listOwned(sellerId, options = {}) {
        const status = options.status ?? null;
        const limit = Math.min(Math.max(options.limit ?? exports.DEFAULT_SELLER_PAGE_SIZE, 1), exports.MAX_SELLER_PAGE_SIZE);
        const keys = options.cursor ? decodeSellerCursor(options.cursor, status) : null;
        const where = {
            sellerId,
            deletedAt: null,
            ...(status ? { status } : {}),
            ...(keys
                ? {
                    OR: [
                        { updatedAt: { lt: new Date(keys[0]) } },
                        { updatedAt: new Date(keys[0]), id: { lt: keys[1] } },
                    ],
                }
                : {}),
        };
        const rows = await this.prisma.listing.findMany({
            where,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            include: { media: true },
        });
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        return {
            items: page.map(listing_seller_mapper_1.toSellerListing),
            nextCursor: rows.length > limit && last ? encodeSellerCursor(status, last.updatedAt, last.id) : null,
        };
    }
    async findOwned(sellerId, listingId) {
        const row = await this.prisma.listing.findFirst({
            where: { id: listingId, sellerId, deletedAt: null },
            include: { media: true },
        });
        return row ? (0, listing_seller_mapper_1.toSellerListing)(row) : null;
    }
};
exports.SellerListingQueryService = SellerListingQueryService;
exports.SellerListingQueryService = SellerListingQueryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SellerListingQueryService);
function encodeSellerCursor(status, updatedAt, id) {
    const envelope = { v: 1, s: status, k: [updatedAt.toISOString(), id] };
    return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}
function decodeSellerCursor(raw, status) {
    let envelope;
    try {
        const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed !== 'object')
            throw new Error('not an object');
        envelope = parsed;
    }
    catch {
        throw new listing_cursor_1.ListingCursorError('INVALID', 'Cursor is not readable');
    }
    if (envelope.v !== 1 || !Array.isArray(envelope.k) || envelope.k.length !== 2) {
        throw new listing_cursor_1.ListingCursorError('INVALID', 'Cursor is not supported');
    }
    if (envelope.s !== status) {
        throw new listing_cursor_1.ListingCursorError('FILTER_MISMATCH', 'Cursor belongs to a different filter set');
    }
    const [updatedAt, id] = envelope.k;
    if (typeof updatedAt !== 'string' ||
        !CURSOR_DATE_PATTERN.test(updatedAt) ||
        Number.isNaN(Date.parse(updatedAt))) {
        throw new listing_cursor_1.ListingCursorError('INVALID', 'Cursor key has the wrong type');
    }
    if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
        throw new listing_cursor_1.ListingCursorError('INVALID', 'Cursor key has the wrong type');
    }
    return [updatedAt, id];
}
//# sourceMappingURL=seller-listing-query.service.js.map