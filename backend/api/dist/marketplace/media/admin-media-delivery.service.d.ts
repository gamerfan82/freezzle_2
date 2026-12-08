import { PrismaService } from '../../database/prisma.service';
import { ListingMediaStorageService } from './listing-media-storage.service';
export interface AdminMediaFile {
    absolutePath: string;
    mimeType: string;
    byteSize: number;
    fileName: string;
}
export declare class AdminMediaDeliveryService {
    private readonly prisma;
    private readonly storage;
    private readonly logger;
    constructor(prisma: PrismaService, storage: ListingMediaStorageService);
    findReviewableMedia(mediaId: string): Promise<AdminMediaFile | null>;
}
