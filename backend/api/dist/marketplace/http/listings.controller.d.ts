import { StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ListingMediaDeliveryService } from '../media/listing-media-delivery.service';
import { ListingQueryService } from '../listings/listing-query.service';
import { ListingDetailDto, ListingPageDto } from './dto/listing-response.dto';
import { ListingMediaParamDto, ListingSlugParamDto, SearchListingsQueryDto } from './dto/search-listings.query.dto';
export declare class ListingsController {
    private readonly listings;
    private readonly delivery;
    constructor(listings: ListingQueryService, delivery: ListingMediaDeliveryService);
    search(query: SearchListingsQueryDto): Promise<ListingPageDto>;
    detail(params: ListingSlugParamDto): Promise<ListingDetailDto>;
    serveMedia(params: ListingMediaParamDto, req: Request, res: Response): Promise<StreamableFile | undefined>;
}
