import type { ListingMedia } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
export interface AddMediaInput {
    storageKey: string;
    mimeType: string;
    byteSize: number;
    width?: number | null;
    height?: number | null;
}
export declare class ListingMediaService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    addMedia(listingId: string, sellerId: string, input: AddMediaInput): Promise<ListingMedia>;
    setPrimary(listingId: string, sellerId: string, mediaId: string): Promise<ListingMedia>;
    removeMedia(listingId: string, sellerId: string, mediaId: string): Promise<string | null>;
}
