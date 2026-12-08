import { PrismaService } from '../../database/prisma.service';
import { ListingMediaStorageService } from './listing-media-storage.service';
export interface ServableMedia {
    absolutePath: string;
    mimeType: string;
    byteSize: number;
    fileName: string;
    etag: string;
}
export declare class ListingMediaDeliveryService {
    private readonly prisma;
    private readonly storage;
    private readonly logger;
    constructor(prisma: PrismaService, storage: ListingMediaStorageService);
    findServableMedia(slug: string, mediaId: string): Promise<ServableMedia | null>;
}
