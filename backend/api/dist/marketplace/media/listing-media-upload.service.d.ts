import type { ListingMedia } from '@prisma/client';
import { ListingMediaService } from '../listings/listing-media.service';
import { ListingMediaStorageService } from './listing-media-storage.service';
export interface UploadedImageFile {
    buffer: Buffer;
    mimetype?: string;
    originalname?: string;
    size?: number;
}
export declare class ListingMediaUploadService {
    private readonly media;
    private readonly storage;
    private readonly logger;
    constructor(media: ListingMediaService, storage: ListingMediaStorageService);
    upload(listingId: string, sellerId: string, file?: UploadedImageFile | null): Promise<ListingMedia>;
}
