"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toSellerMedia = toSellerMedia;
exports.toSellerListing = toSellerListing;
const money_1 = require("../money/money");
function toSellerMedia(media) {
    return {
        id: media.id,
        mimeType: media.mimeType,
        byteSize: media.byteSize,
        width: media.width,
        height: media.height,
        sortOrder: media.sortOrder,
        isPrimary: media.isPrimary,
        status: media.status,
        uploadedAt: media.uploadedAt?.toISOString() ?? null,
    };
}
function toSellerListing(listing) {
    const media = (listing.media ?? [])
        .filter((item) => item.purgedAt === null)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
    return {
        id: listing.id,
        slug: listing.slug,
        title: listing.title,
        description: listing.description,
        status: listing.status,
        condition: listing.condition,
        categoryId: listing.categoryId,
        typeId: listing.typeId,
        makeId: listing.makeId,
        modelId: listing.modelId,
        bodyTypeId: listing.bodyTypeId,
        year: listing.year,
        mileageKm: listing.mileageKm,
        transmission: listing.transmission,
        fuelType: listing.fuelType,
        color: listing.color,
        price: {
            amount: (0, money_1.serializeAtomicAmount)(listing.priceAtomicUnits),
            currency: listing.priceCurrency,
            negotiable: listing.priceNegotiable,
        },
        cityId: listing.cityId,
        freeZoneId: listing.freeZoneId,
        attributes: (listing.attributes ?? {}),
        viewsCount: listing.viewsCount,
        media: media.map(toSellerMedia),
        publishedAt: listing.publishedAt?.toISOString() ?? null,
        expiresAt: listing.expiresAt?.toISOString() ?? null,
        archivedAt: listing.archivedAt?.toISOString() ?? null,
        archiveReason: listing.archiveReason,
        soldAt: listing.soldAt?.toISOString() ?? null,
        rejection: listing.status === 'REJECTED' && listing.rejectionReason && listing.rejectionReasonAt
            ? {
                reason: listing.rejectionReason,
                rejectedAt: listing.rejectionReasonAt.toISOString(),
            }
            : null,
        createdAt: listing.createdAt.toISOString(),
        updatedAt: listing.updatedAt.toISOString(),
    };
}
//# sourceMappingURL=listing.seller.mapper.js.map