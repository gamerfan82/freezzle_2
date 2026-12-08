import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { type AdminListingDetail, type AdminListingSummary } from './listing.admin.mapper';
export declare const DEFAULT_ADMIN_PAGE_SIZE = 20;
export declare const MAX_ADMIN_PAGE_SIZE = 50;
export declare const ADMIN_QUEUE_STATUSES: readonly ["DRAFT", "PENDING_REVIEW", "REJECTED", "PUBLISHED", "SUSPENDED", "ARCHIVED"];
export type AdminQueueStatus = (typeof ADMIN_QUEUE_STATUSES)[number];
export interface AdminListingPage {
    items: AdminListingSummary[];
    nextCursor: string | null;
}
export declare class AdminListingQueryService {
    private readonly prisma;
    private readonly apiPrefix;
    constructor(prisma: PrismaService, config: AppConfigService);
    list(options?: {
        status?: AdminQueueStatus;
        cursor?: string | null;
        limit?: number;
    }): Promise<AdminListingPage>;
    findDetail(listingId: string): Promise<AdminListingDetail | null>;
    mediaUrl(mediaId: string): string;
}
export declare function encodeAdminCursor(status: AdminQueueStatus, updatedAt: Date, id: string): string;
export declare function decodeAdminCursor(raw: string, status: AdminQueueStatus): [string, string];
