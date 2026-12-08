import { ListingStatus, MediaStatus, ModerationActionType } from '@prisma/client';
import { type AdminQueueStatus } from '../../listings/admin-listing-query.service';
import type { AdminListingDetail, AdminListingMediaCounts, AdminListingRejection, AdminListingSeller, AdminListingSummary, AdminMedia, AdminModerationAction } from '../../listings/listing.admin.mapper';
export declare class AdminQueueQueryDto {
    status?: AdminQueueStatus;
    cursor?: string;
    limit?: number;
}
export declare class AdminListingParamDto {
    id: string;
}
export declare class AdminMediaParamDto {
    mediaId: string;
}
export declare class ApproveListingDto {
    expectedContentUpdatedAt: string;
}
export declare class RejectListingDto {
    expectedContentUpdatedAt: string;
    reason: string;
}
export declare class AdminListingSellerDto implements AdminListingSeller {
    id: string;
    email: string;
    displayName: string | null;
}
export declare class AdminListingMediaCountsDto implements AdminListingMediaCounts {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    primaryApproved: boolean;
}
export declare class AdminListingRejectionDto implements AdminListingRejection {
    reason: string;
    rejectedAt: string;
}
export declare class AdminListingSummaryDto implements AdminListingSummary {
    id: string;
    slug: string;
    title: string;
    status: ListingStatus;
    seller: AdminListingSellerDto;
    categoryId: string;
    typeId: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId: string | null;
    year: number;
    condition: AdminListingSummary['condition'];
    mileageKm: number | null;
    price: AdminListingSummary['price'];
    rejection: AdminListingRejectionDto | null;
    media: AdminListingMediaCountsDto;
    contentUpdatedAt: string;
    updatedAt: string;
    createdAt: string;
}
export declare class AdminMediaDto implements AdminMedia {
    id: string;
    status: MediaStatus;
    isPrimary: boolean;
    sortOrder: number;
    mimeType: string;
    byteSize: number;
    width: number | null;
    height: number | null;
    uploadedAt: string | null;
    purged: boolean;
    url: string | null;
}
export declare class AdminModerationActionDto implements AdminModerationAction {
    id: string;
    action: ModerationActionType;
    fromStatus: ListingStatus | null;
    toStatus: ListingStatus | null;
    reason: string | null;
    mediaId: string | null;
    administratorId: string;
    createdAt: string;
}
export declare class AdminListingDetailDto extends AdminListingSummaryDto implements AdminListingDetail {
    description: string;
    attributes: Record<string, unknown>;
    cityId: string | null;
    freeZoneId: string | null;
    transmission: AdminListingDetail['transmission'];
    fuelType: AdminListingDetail['fuelType'];
    color: string | null;
    viewsCount: number;
    publishedAt: string | null;
    expiresAt: string | null;
    archivedAt: string | null;
    archiveReason: AdminListingDetail['archiveReason'];
    soldAt: string | null;
    mediaList: AdminMediaDto[];
    moderationActions: AdminModerationActionDto[];
}
export declare class AdminListingPageDto {
    items: AdminListingSummaryDto[];
    nextCursor: string | null;
}
