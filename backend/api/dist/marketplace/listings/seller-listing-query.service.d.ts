import { PrismaService } from '../../database/prisma.service';
import { type SellerListing, type SellerListingPage } from './listing.seller.mapper';
export declare const DEFAULT_SELLER_PAGE_SIZE = 20;
export declare const MAX_SELLER_PAGE_SIZE = 50;
declare const STATUS_FILTERS: readonly ["DRAFT", "PENDING_REVIEW", "PUBLISHED", "REJECTED", "SUSPENDED", "SOLD", "ARCHIVED"];
export type SellerStatusFilter = (typeof STATUS_FILTERS)[number];
export declare class SellerListingQueryService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    listOwned(sellerId: string, options?: {
        status?: SellerStatusFilter | null;
        cursor?: string | null;
        limit?: number;
    }): Promise<SellerListingPage>;
    findOwned(sellerId: string, listingId: string): Promise<SellerListing | null>;
}
export declare function encodeSellerCursor(status: SellerStatusFilter | null, updatedAt: Date, id: string): string;
export declare function decodeSellerCursor(raw: string, status: SellerStatusFilter | null): [string, string];
export { STATUS_FILTERS as SELLER_STATUS_FILTERS };
