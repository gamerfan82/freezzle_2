import type { Listing, ListingMedia, ModerationAction, ModerationActionType, MediaStatus } from '@prisma/client';
export interface AdminListingSeller {
    id: string;
    email: string;
    displayName: string | null;
}
export interface AdminListingMediaCounts {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    primaryApproved: boolean;
}
export interface AdminListingRejection {
    reason: string;
    rejectedAt: string;
}
export interface AdminListingSummary {
    id: string;
    slug: string;
    title: string;
    status: Listing['status'];
    seller: AdminListingSeller;
    categoryId: string;
    typeId: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId: string | null;
    year: number;
    condition: Listing['condition'];
    mileageKm: number | null;
    price: {
        amount: string | null;
        currency: Listing['priceCurrency'];
        negotiable: boolean;
    };
    rejection: AdminListingRejection | null;
    media: AdminListingMediaCounts;
    contentUpdatedAt: string;
    updatedAt: string;
    createdAt: string;
}
export interface AdminMedia {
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
export interface AdminModerationAction {
    id: string;
    action: ModerationActionType;
    fromStatus: Listing['status'] | null;
    toStatus: Listing['status'] | null;
    reason: string | null;
    mediaId: string | null;
    administratorId: string;
    createdAt: string;
}
export interface AdminListingDetail extends AdminListingSummary {
    description: string;
    attributes: Record<string, unknown>;
    cityId: string | null;
    freeZoneId: string | null;
    transmission: Listing['transmission'];
    fuelType: Listing['fuelType'];
    color: string | null;
    viewsCount: number;
    publishedAt: string | null;
    expiresAt: string | null;
    archivedAt: string | null;
    archiveReason: Listing['archiveReason'];
    soldAt: string | null;
    mediaList: AdminMedia[];
    moderationActions: AdminModerationAction[];
}
export interface AdminListingRow extends Listing {
    seller: {
        id: string;
        email: string;
        sellerProfile: {
            displayName: string | null;
        } | null;
    };
    media: ListingMedia[];
}
export type AdminListingDetailRow = AdminListingRow & {
    moderationActions: ModerationAction[];
};
export declare function adminMediaUrl(mediaId: string, apiPrefix: string): string;
export declare function toAdminMedia(media: ListingMedia, apiPrefix: string): AdminMedia;
export declare function toAdminListingSummary(row: AdminListingRow): AdminListingSummary;
export declare function toAdminListingDetail(row: AdminListingDetailRow, apiPrefix: string): AdminListingDetail;
