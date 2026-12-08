"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketplaceModule = void 0;
const common_1 = require("@nestjs/common");
const admin_locations_controller_1 = require("./http/admin-locations.controller");
const admin_moderation_controller_1 = require("./http/admin-moderation.controller");
const admin_taxonomy_controller_1 = require("./http/admin-taxonomy.controller");
const listings_controller_1 = require("./http/listings.controller");
const locations_controller_1 = require("./http/locations.controller");
const seller_listings_controller_1 = require("./http/seller-listings.controller");
const seller_profile_controller_1 = require("./http/seller-profile.controller");
const taxonomy_controller_1 = require("./http/taxonomy.controller");
const location_service_1 = require("./locations/location.service");
const admin_listing_query_service_1 = require("./listings/admin-listing-query.service");
const admin_media_delivery_service_1 = require("./media/admin-media-delivery.service");
const listing_media_delivery_service_1 = require("./media/listing-media-delivery.service");
const listing_media_storage_service_1 = require("./media/listing-media-storage.service");
const listing_media_upload_service_1 = require("./media/listing-media-upload.service");
const listing_media_service_1 = require("./listings/listing-media.service");
const listing_publication_service_1 = require("./listings/listing-publication.service");
const listing_query_service_1 = require("./listings/listing-query.service");
const listing_service_1 = require("./listings/listing.service");
const seller_listing_query_service_1 = require("./listings/seller-listing-query.service");
const seller_profile_service_1 = require("./seller-profile/seller-profile.service");
const taxonomy_service_1 = require("./taxonomy/taxonomy.service");
let MarketplaceModule = class MarketplaceModule {
};
exports.MarketplaceModule = MarketplaceModule;
exports.MarketplaceModule = MarketplaceModule = __decorate([
    (0, common_1.Module)({
        controllers: [
            taxonomy_controller_1.TaxonomyController,
            listings_controller_1.ListingsController,
            seller_listings_controller_1.SellerListingsController,
            seller_profile_controller_1.SellerProfileController,
            admin_moderation_controller_1.AdminModerationController,
            locations_controller_1.LocationsController,
            admin_taxonomy_controller_1.AdminTaxonomyController,
            admin_locations_controller_1.AdminLocationsController,
        ],
        providers: [
            taxonomy_service_1.TaxonomyService,
            location_service_1.LocationService,
            listing_service_1.ListingService,
            listing_publication_service_1.ListingPublicationService,
            listing_media_service_1.ListingMediaService,
            listing_media_storage_service_1.ListingMediaStorageService,
            listing_media_upload_service_1.ListingMediaUploadService,
            listing_media_delivery_service_1.ListingMediaDeliveryService,
            admin_media_delivery_service_1.AdminMediaDeliveryService,
            admin_listing_query_service_1.AdminListingQueryService,
            listing_query_service_1.ListingQueryService,
            seller_listing_query_service_1.SellerListingQueryService,
            seller_profile_service_1.SellerProfileService,
        ],
        exports: [
            taxonomy_service_1.TaxonomyService,
            location_service_1.LocationService,
            listing_service_1.ListingService,
            listing_publication_service_1.ListingPublicationService,
            listing_media_service_1.ListingMediaService,
            listing_media_storage_service_1.ListingMediaStorageService,
            listing_query_service_1.ListingQueryService,
            seller_listing_query_service_1.SellerListingQueryService,
            seller_profile_service_1.SellerProfileService,
        ],
    })
], MarketplaceModule);
//# sourceMappingURL=marketplace.module.js.map