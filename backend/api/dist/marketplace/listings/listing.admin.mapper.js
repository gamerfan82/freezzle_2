"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminMediaUrl = adminMediaUrl;
exports.toAdminMedia = toAdminMedia;
exports.toAdminListingSummary = toAdminListingSummary;
exports.toAdminListingDetail = toAdminListingDetail;
const money_1 = require("../money/money");
function adminMediaUrl(mediaId, apiPrefix) {
    return `/${apiPrefix}/admin/media/${mediaId}/file`;
}
function toRejection(listing) {
    if (listing.status !== 'REJECTED' || !listing.rejectionReason || !listing.rejectionReasonAt) {
        return null;
    }
    return {
        reason: listing.rejectionReason,
        rejectedAt: listing.rejectionReasonAt.toISOString(),
    };
}
function countMedia(media) {
    const active = media.filter((item) => item.purgedAt === null);
    return {
        total: active.length,
        approved: active.filter((item) => item.status === 'APPROVED').length,
        pending: active.filter((item) => item.status === 'PENDING').length,
        rejected: active.filter((item) => item.status === 'REJECTED').length,
        primaryApproved: active.some((item) => item.isPrimary && item.status === 'APPROVED'),
    };
}
function toAdminMedia(media, apiPrefix) {
    return {
        id: media.id,
        status: media.status,
        isPrimary: media.isPrimary,
        sortOrder: media.sortOrder,
        mimeType: media.mimeType,
        byteSize: media.byteSize,
        width: media.width,
        height: media.height,
        uploadedAt: media.uploadedAt?.toISOString() ?? null,
        purged: media.purgedAt !== null,
        url: media.purgedAt === null && media.storageKey !== null
            ? adminMediaUrl(media.id, apiPrefix)
            : null,
    };
}
function toAction(action) {
    return {
        id: action.id,
        action: action.action,
        fromStatus: action.fromStatus,
        toStatus: action.toStatus,
        reason: action.reason,
        mediaId: action.mediaId,
        administratorId: action.adminUserId,
        createdAt: action.createdAt.toISOString(),
    };
}
function toAdminListingSummary(row) {
    return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        status: row.status,
        seller: {
            id: row.seller.id,
            email: row.seller.email,
            displayName: row.seller.sellerProfile?.displayName ?? null,
        },
        categoryId: row.categoryId,
        typeId: row.typeId,
        makeId: row.makeId,
        modelId: row.modelId,
        bodyTypeId: row.bodyTypeId,
        year: row.year,
        condition: row.condition,
        mileageKm: row.mileageKm,
        price: {
            amount: (0, money_1.serializeAtomicAmount)(row.priceAtomicUnits),
            currency: row.priceCurrency,
            negotiable: row.priceNegotiable,
        },
        rejection: toRejection(row),
        media: countMedia(row.media),
        contentUpdatedAt: row.contentUpdatedAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
    };
}
function toAdminListingDetail(row, apiPrefix) {
    return {
        ...toAdminListingSummary(row),
        description: row.description,
        attributes: (row.attributes ?? {}),
        cityId: row.cityId,
        freeZoneId: row.freeZoneId,
        transmission: row.transmission,
        fuelType: row.fuelType,
        color: row.color,
        viewsCount: row.viewsCount,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        expiresAt: row.expiresAt?.toISOString() ?? null,
        archivedAt: row.archivedAt?.toISOString() ?? null,
        archiveReason: row.archiveReason,
        soldAt: row.soldAt?.toISOString() ?? null,
        mediaList: [...row.media]
            .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
            .map((item) => toAdminMedia(item, apiPrefix)),
        moderationActions: row.moderationActions.map(toAction),
    };
}
//# sourceMappingURL=listing.admin.mapper.js.map