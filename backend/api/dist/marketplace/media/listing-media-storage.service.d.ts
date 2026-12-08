import { type OnModuleInit } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
export declare const MEDIA_STORAGE_KEY_PATTERN: RegExp;
export interface StoredFileInfo {
    absolutePath: string;
    byteSize: number;
    modifiedAt: Date;
}
export declare class ListingMediaStorageService implements OnModuleInit {
    private readonly logger;
    private readonly storageRoot;
    constructor(config: AppConfigService);
    get root(): string;
    onModuleInit(): Promise<void>;
    buildStorageKey(listingId: string, extension: string): string;
    resolvePath(storageKey: string): string;
    save(storageKey: string, bytes: Buffer): Promise<void>;
    remove(storageKey: string): Promise<boolean>;
    stat(storageKey: string): Promise<StoredFileInfo | null>;
}
