import type { Listing } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { MediaPolicyViolationError } from '../marketplace.errors';
import { ListingMediaStorageService } from '../media/listing-media-storage.service';
export declare class ListingPublicationService {
    private readonly prisma;
    private readonly storage;
    constructor(prisma: PrismaService, storage: ListingMediaStorageService);
    approve(listingId: string, options: {
        adminUserId: string;
        expectedContentUpdatedAt: string;
        reason?: string;
    }): Promise<Listing>;
    reject(listingId: string, options: {
        adminUserId: string;
        expectedContentUpdatedAt: string;
        reason: string;
    }): Promise<Listing>;
    restore(listingId: string, options: {
        adminUserId: string;
        reason?: string;
    }): Promise<Listing>;
    archiveBySeller(listingId: string, sellerId: string): Promise<Listing>;
    archiveByAdmin(listingId: string, options: {
        adminUserId: string;
        reason?: string;
    }): Promise<Listing>;
    archiveExpired(listingId: string, now?: Date): Promise<Listing>;
    renew(listingId: string, sellerId: string): Promise<Listing>;
    submitForReview(listingId: string, sellerId: string): Promise<Listing>;
    private archiveWithAction;
}
export declare function normalizeRejectionReason(reason: string | undefined): string;
export { MediaPolicyViolationError };
