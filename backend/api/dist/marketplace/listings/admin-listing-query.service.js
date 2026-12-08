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
exports.AdminListingQueryService = exports.ADMIN_QUEUE_STATUSES = exports.MAX_ADMIN_PAGE_SIZE = exports.DEFAULT_ADMIN_PAGE_SIZE = void 0;
exports.encodeAdminCursor = encodeAdminCursor;
exports.decodeAdminCursor = decodeAdminCursor;
const common_1 = require("@nestjs/common");
const app_config_service_1 = require("../../config/app-config.service");
const prisma_service_1 = require("../../database/prisma.service");
const listing_admin_mapper_1 = require("./listing.admin.mapper");
const listing_cursor_1 = require("./listing-cursor");
exports.DEFAULT_ADMIN_PAGE_SIZE = 20;
exports.MAX_ADMIN_PAGE_SIZE = 50;
exports.ADMIN_QUEUE_STATUSES = [
    'DRAFT',
    'PENDING_REVIEW',
    'REJECTED',
    'PUBLISHED',
    'SUSPENDED',
    'ARCHIVED',
];
const CURSOR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SELLER_INCLUDE = {
    select: {
        id: true,
        email: true,
        sellerProfile: { select: { displayName: true } },
    },
};
let AdminListingQueryService = class AdminListingQueryService {
    prisma;
    apiPrefix;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.apiPrefix = config.apiPrefix;
    }
    async list(options = {}) {
        const status = options.status ?? 'PENDING_REVIEW';
        const limit = Math.min(Math.max(options.limit ?? exports.DEFAULT_ADMIN_PAGE_SIZE, 1), exports.MAX_ADMIN_PAGE_SIZE);
        const keys = options.cursor ? decodeAdminCursor(options.cursor, status) : null;
        const rows = await this.prisma.listing.findMany({
            where: {
                deletedAt: null,
                status,
                ...(keys
                    ? {
                        OR: [
                            { updatedAt: { lt: new Date(keys[0]) } },
                            { updatedAt: new Date(keys[0]), id: { lt: keys[1] } },
                        ],
                    }
                    : {}),
            },
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            include: { seller: SELLER_INCLUDE, media: true },
        });
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        return {
            items: page.map(listing_admin_mapper_1.toAdminListingSummary),
            nextCursor: rows.length > limit && last ? encodeAdminCursor(status, last.updatedAt, last.id) : null,
        };
    }
    async findDetail(listingId) {
        const row = await this.prisma.listing.findFirst({
            where: { id: listingId, deletedAt: null },
            include: {
                seller: SELLER_INCLUDE,
                media: true,
                moderationActions: { orderBy: { createdAt: 'desc' }, take: 20 },
            },
        });
        return row ? (0, listing_admin_mapper_1.toAdminListingDetail)(row, this.apiPrefix) : null;
    }
    mediaUrl(mediaId) {
        return `/${this.apiPrefix}/admin/media/${mediaId}/file`;
    }
};
exports.AdminListingQueryService = AdminListingQueryService;
exports.AdminListingQueryService = AdminListingQueryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        app_config_service_1.AppConfigService])
], AdminListingQueryService);
function encodeAdminCursor(status, updatedAt, id) {
    const envelope = { v: 1, s: status, k: [updatedAt.toISOString(), id] };
    return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}
function decodeAdminCursor(raw, status) {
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
//# sourceMappingURL=admin-listing-query.service.js.map