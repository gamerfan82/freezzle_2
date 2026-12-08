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
exports.ListingMediaService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const marketplace_errors_1 = require("../marketplace.errors");
const listing_constants_1 = require("./listing.constants");
const MEDIA_EDITABLE_STATUSES = [
    'DRAFT',
    'PENDING_REVIEW',
    'PUBLISHED',
    'REJECTED',
    'ARCHIVED',
];
const PRIMARY_EDITABLE_STATUSES = MEDIA_EDITABLE_STATUSES.filter((status) => status !== 'ARCHIVED');
const MEDIA_ADD_STATUSES = MEDIA_EDITABLE_STATUSES.filter((status) => status !== 'ARCHIVED');
let ListingMediaService = class ListingMediaService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async addMedia(listingId, sellerId, input) {
        if (!listing_constants_1.ALLOWED_MEDIA_MIME_TYPES.includes(input.mimeType)) {
            throw new marketplace_errors_1.MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', `Unsupported media type: ${input.mimeType}`);
        }
        if (!Number.isInteger(input.byteSize) || input.byteSize <= 0) {
            throw new marketplace_errors_1.MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', 'Invalid media size');
        }
        if (input.byteSize > listing_constants_1.MAX_MEDIA_BYTES) {
            throw new marketplace_errors_1.MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', 'Media file is too large');
        }
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockOwnedListing(tx, listingId, sellerId);
            if (!MEDIA_ADD_STATUSES.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Media cannot be added to a listing in status ${listing.status}`);
            }
            const [count, primaryCount] = await Promise.all([
                tx.listingMedia.count({ where: { listingId } }),
                tx.listingMedia.count({ where: { listingId, isPrimary: true } }),
            ]);
            if (count >= listing_constants_1.MAX_MEDIA_PER_LISTING) {
                throw new marketplace_errors_1.MediaPolicyViolationError('UNEXPECTED_MEDIA_STATUS', `A listing may not have more than ${listing_constants_1.MAX_MEDIA_PER_LISTING} images`);
            }
            const media = await tx.listingMedia.create({
                data: {
                    listingId,
                    storageKey: input.storageKey,
                    mimeType: input.mimeType,
                    byteSize: input.byteSize,
                    width: input.width ?? null,
                    height: input.height ?? null,
                    status: 'PENDING',
                    isPrimary: primaryCount === 0,
                    uploadedAt: new Date(),
                },
            });
            await touchContent(tx, listingId);
            if (listing.status === 'PUBLISHED') {
                await tx.listing.update({
                    where: { id: listingId },
                    data: { status: 'PENDING_REVIEW' },
                });
            }
            return media;
        });
    }
    async setPrimary(listingId, sellerId, mediaId) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockOwnedListing(tx, listingId, sellerId);
            if (!PRIMARY_EDITABLE_STATUSES.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `The primary image cannot be changed on a listing in status ${listing.status}`);
            }
            const media = await tx.listingMedia.findUnique({ where: { id: mediaId } });
            if (!media || media.listingId !== listingId) {
                throw new marketplace_errors_1.ListingStateError('NOT_FOUND', 'Media not found on this listing');
            }
            if (media.purgedAt !== null || media.storageKey === null) {
                throw new marketplace_errors_1.MediaPolicyViolationError('MEDIA_UNAVAILABLE', 'Only an available image can be the primary image');
            }
            await tx.listingMedia.updateMany({
                where: { listingId, isPrimary: true },
                data: { isPrimary: false },
            });
            const updated = await tx.listingMedia.update({
                where: { id: mediaId },
                data: { isPrimary: true },
            });
            await touchContent(tx, listingId);
            if (listing.status === 'PUBLISHED') {
                await tx.listing.update({
                    where: { id: listingId },
                    data: { status: 'PENDING_REVIEW' },
                });
            }
            return updated;
        });
    }
    async removeMedia(listingId, sellerId, mediaId) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockOwnedListing(tx, listingId, sellerId);
            if (!MEDIA_EDITABLE_STATUSES.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Media cannot be changed on a listing in status ${listing.status}`);
            }
            const media = await tx.listingMedia.findUnique({ where: { id: mediaId } });
            if (!media || media.listingId !== listingId) {
                throw new marketplace_errors_1.ListingStateError('NOT_FOUND', 'Media not found on this listing');
            }
            if (media.status !== 'PENDING' || media.isPrimary) {
                throw new marketplace_errors_1.MediaPolicyViolationError('MEDIA_NOT_REMOVABLE', 'Only an image still awaiting review, and not the primary image, can be removed');
            }
            const storageKey = media.storageKey;
            await tx.listingMedia.delete({ where: { id: mediaId } });
            if (listing.status !== 'PUBLISHED')
                await touchContent(tx, listingId);
            return storageKey;
        });
    }
};
exports.ListingMediaService = ListingMediaService;
exports.ListingMediaService = ListingMediaService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ListingMediaService);
async function touchContent(tx, listingId) {
    await tx.listing.update({
        where: { id: listingId },
        data: { contentUpdatedAt: new Date() },
    });
}
async function lockListing(tx, listingId) {
    await tx.$queryRaw `SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing)
        throw new marketplace_errors_1.ListingStateError('NOT_FOUND', 'Listing not found');
    return listing;
}
async function lockOwnedListing(tx, listingId, sellerId) {
    const listing = await lockListing(tx, listingId);
    if (listing.sellerId !== sellerId) {
        throw new marketplace_errors_1.ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
    }
    return listing;
}
//# sourceMappingURL=listing-media.service.js.map