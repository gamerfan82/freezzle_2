import { Module } from '@nestjs/common';

import { AdminLocationsController } from './http/admin-locations.controller';
import { AdminModerationController } from './http/admin-moderation.controller';
import { AdminTaxonomyController } from './http/admin-taxonomy.controller';
import { ListingsController } from './http/listings.controller';
import { LocationsController } from './http/locations.controller';
import { SellerListingsController } from './http/seller-listings.controller';
import { SellerProfileController } from './http/seller-profile.controller';
import { TaxonomyController } from './http/taxonomy.controller';
import { LocationService } from './locations/location.service';
import { AdminListingQueryService } from './listings/admin-listing-query.service';
import { AdminMediaDeliveryService } from './media/admin-media-delivery.service';
import { ListingMediaDeliveryService } from './media/listing-media-delivery.service';
import { ListingMediaStorageService } from './media/listing-media-storage.service';
import { ListingMediaUploadService } from './media/listing-media-upload.service';
import { ListingMediaService } from './listings/listing-media.service';
import { ListingPublicationService } from './listings/listing-publication.service';
import { ListingQueryService } from './listings/listing-query.service';
import { ListingService } from './listings/listing.service';
import { SellerListingQueryService } from './listings/seller-listing-query.service';
import { SellerProfileService } from './seller-profile/seller-profile.service';
import { TaxonomyService } from './taxonomy/taxonomy.service';

/**
 * Marketplace domain, public read API and staff management API.
 *
 * The domain services own every invariant. Public controllers are read-only;
 * seller routes act on the authenticated principal; ADMIN routes (moderation,
 * taxonomy and locations) add a role check and delegate every write to the
 * domain services, so no HTTP path can bypass publication, taxonomy or
 * location rules. There is deliberately no generic Prisma write endpoint.
 */
@Module({
  controllers: [
    TaxonomyController,
    ListingsController,
    SellerListingsController,
    SellerProfileController,
    AdminModerationController,
    LocationsController,
    AdminTaxonomyController,
    AdminLocationsController,
  ],
  providers: [
    TaxonomyService,
    LocationService,
    ListingService,
    ListingPublicationService,
    ListingMediaService,
    ListingMediaStorageService,
    ListingMediaUploadService,
    ListingMediaDeliveryService,
    AdminMediaDeliveryService,
    AdminListingQueryService,
    ListingQueryService,
    SellerListingQueryService,
    SellerProfileService,
  ],
  exports: [
    TaxonomyService,
    LocationService,
    ListingService,
    ListingPublicationService,
    ListingMediaService,
    ListingMediaStorageService,
    ListingQueryService,
    SellerListingQueryService,
    SellerProfileService,
  ],
})
export class MarketplaceModule {}
