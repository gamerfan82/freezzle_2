import type { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { type ListingFilter, type ListingSort } from './listing-cursor';
import { type PublicListing, type PublicListingDetail } from './listing.mapper';
export interface ListingPage {
    items: PublicListing[];
    nextCursor: string | null;
}
export declare const DEFAULT_PAGE_SIZE = 20;
export declare const MAX_PAGE_SIZE = 50;
export declare function buildListingWhere(filter: ListingFilter, sort: ListingSort, keys: Array<string | number> | null, now?: Date): Prisma.ListingWhereInput;
export declare class ListingQueryService {
    private readonly prisma;
    private readonly apiPrefix;
    constructor(prisma: PrismaService, config: AppConfigService);
    findPage(filter: ListingFilter, sort: ListingSort, options?: {
        cursor?: string | null;
        limit?: number;
    }): Promise<ListingPage>;
    findPublicDetail(slug: string): Promise<PublicListingDetail | null>;
}
