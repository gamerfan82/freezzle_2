import type { AuthenticatedUser } from '../../auth/auth.types';
import { ListingMediaUploadService } from '../media/listing-media-upload.service';
import { ListingMediaStorageService } from '../media/listing-media-storage.service';
import { ListingMediaService } from '../listings/listing-media.service';
import { ListingPublicationService } from '../listings/listing-publication.service';
import { ListingService } from '../listings/listing.service';
import { SellerListingQueryService } from '../listings/seller-listing-query.service';
import { CreateListingDraftDto, SellerListingIdParamDto, SellerListingMediaParamDto, SellerListingsQueryDto, UpdateListingCommercialDto, UpdateListingContentDto } from './dto/seller-listing-request.dto';
import { SellerListingDto, SellerListingMediaDto, SellerListingPageDto } from './dto/seller-listing-response.dto';
export declare class SellerListingsController {
    private readonly listings;
    private readonly publication;
    private readonly media;
    private readonly uploads;
    private readonly storage;
    private readonly query;
    constructor(listings: ListingService, publication: ListingPublicationService, media: ListingMediaService, uploads: ListingMediaUploadService, storage: ListingMediaStorageService, query: SellerListingQueryService);
    create(user: AuthenticatedUser, dto: CreateListingDraftDto): Promise<SellerListingDto>;
    list(user: AuthenticatedUser, query: SellerListingsQueryDto): Promise<SellerListingPageDto>;
    detail(user: AuthenticatedUser, params: SellerListingIdParamDto): Promise<SellerListingDto>;
    updateContent(user: AuthenticatedUser, params: SellerListingIdParamDto, dto: UpdateListingContentDto): Promise<SellerListingDto>;
    updateCommercial(user: AuthenticatedUser, params: SellerListingIdParamDto, dto: UpdateListingCommercialDto): Promise<SellerListingDto>;
    uploadMedia(user: AuthenticatedUser, params: SellerListingIdParamDto, file?: Express.Multer.File): Promise<SellerListingMediaDto>;
    setPrimary(user: AuthenticatedUser, params: SellerListingMediaParamDto): Promise<SellerListingMediaDto>;
    removeMedia(user: AuthenticatedUser, params: SellerListingMediaParamDto): Promise<void>;
    submit(user: AuthenticatedUser, params: SellerListingIdParamDto): Promise<SellerListingDto>;
    archive(user: AuthenticatedUser, params: SellerListingIdParamDto): Promise<SellerListingDto>;
    private respond;
}
