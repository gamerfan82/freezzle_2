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
exports.MediaPolicyViolationError = exports.ListingPublicationService = void 0;
exports.normalizeRejectionReason = normalizeRejectionReason;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const marketplace_errors_1 = require("../marketplace.errors");
Object.defineProperty(exports, "MediaPolicyViolationError", { enumerable: true, get: function () { return marketplace_errors_1.MediaPolicyViolationError; } });
const listing_media_storage_service_1 = require("../media/listing-media-storage.service");
const listing_constants_1 = require("./listing.constants");
const listing_media_policy_1 = require("./listing-media.policy");
let ListingPublicationService = class ListingPublicationService {
    prisma;
    storage;
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    async approve(listingId, options) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            assertNotSelfModeration(listing, options.adminUserId);
            if (listing.status !== 'PENDING_REVIEW') {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Only a listing awaiting review can be approved (current: ${listing.status})`);
            }
            assertExpectedContentVersion(listing, options.expectedContentUpdatedAt);
            const media = await tx.listingMedia.findMany({ where: { listingId } });
            (0, listing_media_policy_1.assertSubmissionAllowed)(media);
            await assertAttachedFilesAvailable(media, this.storage);
            await tx.listingMedia.updateMany({
                where: {
                    listingId,
                    purgedAt: null,
                    storageKey: { not: null },
                    mimeType: { in: [...listing_constants_1.ALLOWED_MEDIA_MIME_TYPES] },
                },
                data: { status: 'APPROVED' },
            });
            return publishWithin(tx, listing, {
                action: 'APPROVE',
                adminUserId: options.adminUserId,
                reason: options.reason,
            });
        });
    }
    async reject(listingId, options) {
        const reason = normalizeRejectionReason(options.reason);
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            assertNotSelfModeration(listing, options.adminUserId);
            if (listing.status !== 'PENDING_REVIEW') {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Only a listing awaiting review can be rejected (current: ${listing.status})`);
            }
            assertExpectedContentVersion(listing, options.expectedContentUpdatedAt);
            const updated = await tx.listing.update({
                where: { id: listing.id },
                data: {
                    status: 'REJECTED',
                    rejectionReason: reason,
                    rejectionReasonAt: new Date(),
                },
            });
            await tx.moderationAction.create({
                data: {
                    listingId: listing.id,
                    adminUserId: options.adminUserId,
                    action: 'REJECT',
                    fromStatus: 'PENDING_REVIEW',
                    toStatus: 'REJECTED',
                    reason,
                },
            });
            return updated;
        });
    }
    async restore(listingId, options) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            assertNotSelfModeration(listing, options.adminUserId);
            const restorable = listing.status === 'SUSPENDED' ||
                (listing.status === 'ARCHIVED' && listing.archiveReason === 'ADMIN');
            if (!restorable) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Listing in status ${listing.status} cannot be restored`);
            }
            const media = await tx.listingMedia.findMany({ where: { listingId } });
            (0, listing_media_policy_1.assertSubmissionAllowed)(media);
            return publishWithin(tx, listing, {
                action: 'RESTORE',
                adminUserId: options.adminUserId,
                reason: options.reason,
            });
        });
    }
    async archiveBySeller(listingId, sellerId) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            if (listing.sellerId !== sellerId) {
                throw new marketplace_errors_1.ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
            }
            const archivable = [
                'DRAFT',
                'PENDING_REVIEW',
                'PUBLISHED',
                'REJECTED',
                'SOLD',
            ];
            if (!archivable.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Listing in status ${listing.status} cannot be archived by its seller`);
            }
            return tx.listing.update({
                where: { id: listing.id },
                data: {
                    status: 'ARCHIVED',
                    archivedAt: new Date(),
                    archiveReason: 'SELLER',
                    rejectionReason: null,
                    rejectionReasonAt: null,
                },
            });
        });
    }
    async archiveByAdmin(listingId, options) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            assertNotSelfModeration(listing, options.adminUserId);
            if (listing.status === 'ARCHIVED') {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', 'Listing is already archived');
            }
            return this.archiveWithAction(tx, listing, {
                action: 'ARCHIVE',
                adminUserId: options.adminUserId,
                reason: options.reason,
            });
        });
    }
    async archiveExpired(listingId, now = new Date()) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            if (listing.status !== 'PUBLISHED' ||
                listing.expiresAt === null ||
                listing.expiresAt.getTime() > now.getTime()) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', 'Listing is not expired');
            }
            return tx.listing.update({
                where: { id: listing.id },
                data: {
                    status: 'ARCHIVED',
                    archivedAt: now,
                    archiveReason: 'AUTO_EXPIRED',
                },
            });
        });
    }
    async renew(listingId, sellerId) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            if (listing.sellerId !== sellerId) {
                throw new marketplace_errors_1.ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
            }
            const now = new Date();
            const expiredWhilePublished = listing.status === 'PUBLISHED' &&
                listing.expiresAt !== null &&
                listing.expiresAt.getTime() <= now.getTime();
            const autoExpired = listing.status === 'ARCHIVED' && listing.archiveReason === 'AUTO_EXPIRED';
            if (!expiredWhilePublished && !autoExpired) {
                throw renewRefusal(listing);
            }
            if (listing.contentApprovedAt === null ||
                listing.contentUpdatedAt.getTime() > listing.contentApprovedAt.getTime()) {
                throw new marketplace_errors_1.RenewalNotAllowedError('CONTENT_NOT_APPROVED', 'Content changed after approval; submit the listing for review instead of renewing');
            }
            const media = await tx.listingMedia.findMany({ where: { listingId } });
            const check = (0, listing_media_policy_1.evaluateSubmission)(media);
            if (!check.ok) {
                throw new marketplace_errors_1.RenewalNotAllowedError('MEDIA_REQUIRED', 'The listing needs at least one available image before renewing');
            }
            return publishWithin(tx, listing, { action: null, adminUserId: null });
        });
    }
    async submitForReview(listingId, sellerId) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockListing(tx, listingId);
            if (listing.sellerId !== sellerId) {
                throw new marketplace_errors_1.ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
            }
            if (listing.status !== 'DRAFT' && listing.status !== 'REJECTED') {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Only a draft or rejected listing can be submitted (current: ${listing.status})`);
            }
            const media = await tx.listingMedia.findMany({ where: { listingId } });
            (0, listing_media_policy_1.assertSubmissionAllowed)(media);
            return tx.listing.update({
                where: { id: listing.id },
                data: {
                    status: 'PENDING_REVIEW',
                    rejectionReason: null,
                    rejectionReasonAt: null,
                },
            });
        });
    }
    async archiveWithAction(tx, listing, options) {
        const updated = await tx.listing.update({
            where: { id: listing.id },
            data: {
                status: 'ARCHIVED',
                archivedAt: new Date(),
                archiveReason: 'ADMIN',
                rejectionReason: null,
                rejectionReasonAt: null,
            },
        });
        await tx.moderationAction.create({
            data: {
                listingId: listing.id,
                adminUserId: options.adminUserId,
                action: options.action,
                fromStatus: listing.status,
                toStatus: 'ARCHIVED',
                reason: options.reason,
            },
        });
        return updated;
    }
};
exports.ListingPublicationService = ListingPublicationService;
exports.ListingPublicationService = ListingPublicationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        listing_media_storage_service_1.ListingMediaStorageService])
], ListingPublicationService);
async function assertAttachedFilesAvailable(media, storage) {
    for (const item of media.filter(listing_media_policy_1.isActiveMedia)) {
        const storageKey = item.storageKey;
        const stored = storageKey && listing_constants_1.ALLOWED_MEDIA_MIME_TYPES.includes(item.mimeType)
            ? await storage.stat(storageKey).catch(() => null)
            : null;
        if (!stored || stored.byteSize <= 0) {
            throw new marketplace_errors_1.MediaPolicyViolationError('MEDIA_UNAVAILABLE', 'An attached image file is no longer available; the listing cannot be approved until every photo can be inspected');
        }
    }
}
async function lockListing(tx, listingId) {
    await tx.$queryRaw `SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing)
        throw new marketplace_errors_1.ListingStateError('NOT_FOUND', 'Listing not found');
    return listing;
}
function assertNotSelfModeration(listing, adminUserId) {
    if (listing.sellerId === adminUserId) {
        throw new marketplace_errors_1.ListingStateError('SELF_MODERATION_FORBIDDEN', 'Administrators may not moderate their own listings');
    }
}
function assertExpectedContentVersion(listing, expected) {
    const parsed = typeof expected === 'string' ? new Date(expected) : new Date(Number.NaN);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== expected) {
        throw new marketplace_errors_1.ListingInputError('INVALID_CONTENT_VERSION', 'expectedContentUpdatedAt must be a canonical ISO-8601 UTC timestamp');
    }
    if (listing.contentUpdatedAt.getTime() !== parsed.getTime()) {
        throw new marketplace_errors_1.ListingStateError('CONTENT_CHANGED', 'The listing content changed after it was reviewed; reload the listing and review the current version');
    }
}
async function publishWithin(tx, listing, options) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + listing_constants_1.LISTING_TTL_MS);
    if (expiresAt.getTime() <= now.getTime()) {
        throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', 'Computed expiry is not in the future');
    }
    const updated = await tx.listing.update({
        where: { id: listing.id },
        data: {
            status: 'PUBLISHED',
            publishedAt: now,
            expiresAt,
            contentApprovedAt: listing.contentUpdatedAt,
            archivedAt: null,
            archiveReason: null,
            soldAt: null,
            rejectionReason: null,
            rejectionReasonAt: null,
        },
    });
    if (options.adminUserId && options.action) {
        await tx.moderationAction.create({
            data: {
                listingId: listing.id,
                adminUserId: options.adminUserId,
                action: options.action,
                fromStatus: listing.status,
                toStatus: 'PUBLISHED',
                reason: options.reason,
            },
        });
    }
    return updated;
}
function normalizeRejectionReason(reason) {
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    if (trimmed.length === 0) {
        throw new marketplace_errors_1.ListingInputError('REJECTION_REASON_REQUIRED', 'A rejection reason is required');
    }
    if (trimmed.length > listing_constants_1.LISTING_REJECTION_REASON_MAX_LENGTH) {
        throw new marketplace_errors_1.ListingInputError('REJECTION_REASON_TOO_LONG', `The rejection reason may not exceed ${listing_constants_1.LISTING_REJECTION_REASON_MAX_LENGTH} characters`);
    }
    return trimmed;
}
function renewRefusal(listing) {
    if (listing.status === 'ARCHIVED' && listing.archiveReason === 'SELLER') {
        return new marketplace_errors_1.RenewalNotAllowedError('SELLER_ARCHIVED', 'A listing archived by its seller cannot be renewed; it stays archived until an explicit relist operation exists');
    }
    if (listing.status === 'ARCHIVED' && listing.archiveReason === 'ADMIN') {
        return new marketplace_errors_1.RenewalNotAllowedError('ADMIN_ARCHIVED', 'A listing archived by an administrator can only be restored by an administrator');
    }
    return new marketplace_errors_1.RenewalNotAllowedError('STATUS_NOT_RENEWABLE', `Listing in status ${listing.status} cannot be renewed`);
}
//# sourceMappingURL=listing-publication.service.js.map