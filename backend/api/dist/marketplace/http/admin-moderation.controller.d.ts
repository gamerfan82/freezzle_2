import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { AppConfigService } from '../../config/app-config.service';
import { AdminMediaDeliveryService } from '../media/admin-media-delivery.service';
import { AdminListingQueryService } from '../listings/admin-listing-query.service';
import { ListingPublicationService } from '../listings/listing-publication.service';
import { ApproveListingDto, AdminListingDetailDto, AdminListingPageDto, AdminListingParamDto, AdminMediaParamDto, AdminQueueQueryDto, RejectListingDto } from './dto/admin-moderation.dto';
export declare class AdminModerationController {
    private readonly query;
    private readonly mediaFiles;
    private readonly publication;
    private readonly apiPrefix;
    constructor(query: AdminListingQueryService, mediaFiles: AdminMediaDeliveryService, publication: ListingPublicationService, config: AppConfigService);
    list(query: AdminQueueQueryDto): Promise<AdminListingPageDto>;
    detail(params: AdminListingParamDto): Promise<AdminListingDetailDto>;
    approve(user: AuthenticatedUser, params: AdminListingParamDto, dto: ApproveListingDto): Promise<AdminListingDetailDto>;
    reject(user: AuthenticatedUser, params: AdminListingParamDto, dto: RejectListingDto): Promise<AdminListingDetailDto>;
    mediaFile(params: AdminMediaParamDto, res: Response): Promise<StreamableFile>;
    private respond;
}
