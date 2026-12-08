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
exports.ListingService = void 0;
const common_1 = require("@nestjs/common");
const code_points_1 = require("../../common/utils/code-points");
const prisma_service_1 = require("../../database/prisma.service");
const location_service_1 = require("../locations/location.service");
const marketplace_errors_1 = require("../marketplace.errors");
const persian_normalizer_1 = require("../search/persian-normalizer");
const taxonomy_service_1 = require("../taxonomy/taxonomy.service");
const listing_constants_1 = require("./listing.constants");
const EDITABLE_STATUSES = [
    'DRAFT',
    'PENDING_REVIEW',
    'PUBLISHED',
    'REJECTED',
];
const COMMERCIALLY_EDITABLE_STATUSES = [
    'DRAFT',
    'PENDING_REVIEW',
    'PUBLISHED',
    'REJECTED',
];
let ListingService = class ListingService {
    prisma;
    taxonomy;
    locations;
    constructor(prisma, taxonomy, locations) {
        this.prisma = prisma;
        this.taxonomy = taxonomy;
        this.locations = locations;
    }
    async createDraft(input) {
        assertInputLengths(input);
        assertPriceCurrencyPair(input.priceAtomicUnits ?? null, input.priceCurrency ?? null);
        const searchTitle = (0, persian_normalizer_1.buildSearchTitle)(input.title);
        return this.prisma.$transaction(async (tx) => {
            await this.taxonomy.assertListingTaxonomy(tx, input);
            await this.locations.assertListingLocations(tx, input);
            const now = new Date();
            return tx.listing.create({
                data: {
                    sellerId: input.sellerId,
                    slug: input.slug,
                    title: input.title,
                    searchTitle: searchTitle.value,
                    description: input.description,
                    status: 'DRAFT',
                    condition: input.condition,
                    categoryId: input.categoryId,
                    typeId: input.typeId ?? null,
                    makeId: input.makeId,
                    modelId: input.modelId,
                    bodyTypeId: input.bodyTypeId ?? null,
                    year: input.year,
                    mileageKm: input.mileageKm ?? null,
                    transmission: input.transmission ?? null,
                    fuelType: input.fuelType ?? null,
                    color: input.color ?? null,
                    priceAtomicUnits: input.priceAtomicUnits ?? null,
                    priceCurrency: input.priceCurrency ?? null,
                    priceNegotiable: input.priceNegotiable ?? false,
                    cityId: input.cityId ?? null,
                    freeZoneId: input.freeZoneId ?? null,
                    attributes: (input.attributes ?? {}),
                    contentUpdatedAt: now,
                },
            });
        });
    }
    async updateContent(listingId, sellerId, input) {
        if (input.title !== undefined) {
            if ((0, code_points_1.countCodePoints)(input.title) > persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS) {
                throw new marketplace_errors_1.ListingInputError('TITLE_TOO_LONG', `Titles may not exceed ${persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS} characters`);
            }
        }
        if (input.color != null && (0, code_points_1.countCodePoints)(input.color) > listing_constants_1.LISTING_COLOR_MAX_LENGTH) {
            throw new marketplace_errors_1.ListingInputError('COLOR_TOO_LONG', `Colors may not exceed ${listing_constants_1.LISTING_COLOR_MAX_LENGTH} characters`);
        }
        const searchTitle = input.title === undefined ? null : (0, persian_normalizer_1.buildSearchTitle)(input.title);
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockOwnedListing(tx, listingId, sellerId);
            if (!EDITABLE_STATUSES.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Listing in status ${listing.status} cannot be edited`);
            }
            const taxonomyFields = {
                categoryId: input.categoryId ?? listing.categoryId,
                typeId: input.typeId === undefined ? listing.typeId : input.typeId,
                makeId: input.makeId ?? listing.makeId,
                modelId: input.modelId ?? listing.modelId,
                bodyTypeId: input.bodyTypeId === undefined ? listing.bodyTypeId : input.bodyTypeId,
            };
            const allowInactive = new Set([
                listing.categoryId,
                listing.typeId,
                listing.makeId,
                listing.modelId,
                listing.bodyTypeId,
            ].filter((value) => typeof value === 'string'));
            await this.taxonomy.assertListingTaxonomy(tx, {
                ...taxonomyFields,
                attributes: input.attributes ?? listing.attributes,
            }, {
                allowInactive,
                preserveInactiveAttributes: (listing.attributes ?? {}),
            });
            const now = new Date();
            return tx.listing.update({
                where: { id: listing.id },
                data: {
                    ...taxonomyFields,
                    title: input.title,
                    ...(searchTitle ? { searchTitle: searchTitle.value } : {}),
                    description: input.description,
                    condition: input.condition,
                    year: input.year,
                    transmission: input.transmission,
                    fuelType: input.fuelType,
                    color: input.color,
                    attributes: input.attributes ? input.attributes : undefined,
                    contentUpdatedAt: now,
                    ...(listing.status === 'PUBLISHED' ? { status: 'PENDING_REVIEW' } : {}),
                },
            });
        });
    }
    async updateCommercial(listingId, sellerId, input) {
        return this.prisma.$transaction(async (tx) => {
            const listing = await lockOwnedListing(tx, listingId, sellerId);
            if (!COMMERCIALLY_EDITABLE_STATUSES.includes(listing.status)) {
                throw new marketplace_errors_1.ListingStateError('INVALID_TRANSITION', `Listing in status ${listing.status} cannot be edited`);
            }
            const nextPrice = input.priceAtomicUnits === undefined ? listing.priceAtomicUnits : input.priceAtomicUnits;
            const nextCurrency = input.priceCurrency === undefined ? listing.priceCurrency : input.priceCurrency;
            assertPriceCurrencyPair(nextPrice, nextCurrency);
            return tx.listing.update({
                where: { id: listing.id },
                data: {
                    priceAtomicUnits: input.priceAtomicUnits,
                    priceCurrency: input.priceCurrency,
                    priceNegotiable: input.priceNegotiable,
                    mileageKm: input.mileageKm,
                },
            });
        });
    }
};
exports.ListingService = ListingService;
exports.ListingService = ListingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        taxonomy_service_1.TaxonomyService,
        location_service_1.LocationService])
], ListingService);
async function lockOwnedListing(tx, listingId, sellerId) {
    await tx.$queryRaw `SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.deletedAt !== null) {
        throw new marketplace_errors_1.ListingStateError('NOT_FOUND', 'Listing not found');
    }
    if (listing.sellerId !== sellerId) {
        throw new marketplace_errors_1.ListingStateError('NOT_OWNED', 'Listing belongs to another seller');
    }
    return listing;
}
function assertInputLengths(input) {
    if ((0, code_points_1.countCodePoints)(input.title) > persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS) {
        throw new marketplace_errors_1.ListingInputError('TITLE_TOO_LONG', `Titles may not exceed ${persian_normalizer_1.LISTING_TITLE_MAX_CODE_POINTS} characters`);
    }
    if (input.slug.length > listing_constants_1.LISTING_SLUG_MAX_LENGTH) {
        throw new marketplace_errors_1.ListingInputError('SLUG_TOO_LONG', `Slugs may not exceed ${listing_constants_1.LISTING_SLUG_MAX_LENGTH} characters`);
    }
    if (input.color != null && (0, code_points_1.countCodePoints)(input.color) > listing_constants_1.LISTING_COLOR_MAX_LENGTH) {
        throw new marketplace_errors_1.ListingInputError('COLOR_TOO_LONG', `Colors may not exceed ${listing_constants_1.LISTING_COLOR_MAX_LENGTH} characters`);
    }
}
function assertPriceCurrencyPair(amount, currency) {
    if ((amount === null) !== (currency === null)) {
        throw new marketplace_errors_1.ListingInputError('PRICE_CURRENCY_REQUIRED', 'A price and its currency must be provided together');
    }
}
//# sourceMappingURL=listing.service.js.map