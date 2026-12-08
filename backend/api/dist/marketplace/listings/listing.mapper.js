"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicMediaUrl = publicMediaUrl;
exports.toPublicListing = toPublicListing;
exports.toPublicListingDetail = toPublicListingDetail;
const money_1 = require("../money/money");
const listing_media_policy_1 = require("./listing-media.policy");
function publicMediaUrl(slug, mediaId, apiPrefix) {
    return `/${apiPrefix}/listings/${encodeURIComponent(slug)}/media/${mediaId}`;
}
function toPublicListing(listing, apiPrefix) {
    const media = (0, listing_media_policy_1.selectPublicMedia)(listing.media ?? []);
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
        publishedAt: listing.publishedAt?.toISOString() ?? null,
        expiresAt: listing.expiresAt?.toISOString() ?? null,
        media: media.map((item) => ({
            id: item.id,
            sortOrder: item.sortOrder,
            isPrimary: item.isPrimary,
            url: publicMediaUrl(listing.slug, item.id, apiPrefix),
        })),
    };
}
function toPublicListingDetail(row, apiPrefix) {
    const { seller, ...listing } = row;
    return {
        ...toPublicListing(listing, apiPrefix),
        seller: { displayName: seller.sellerProfile?.displayName ?? null },
    };
}
//# sourceMappingURL=listing.mapper.js.map