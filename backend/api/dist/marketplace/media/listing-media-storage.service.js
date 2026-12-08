"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ListingMediaStorageService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ListingMediaStorageService = exports.MEDIA_STORAGE_KEY_PATTERN = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const app_config_service_1 = require("../../config/app-config.service");
const marketplace_errors_1 = require("../marketplace.errors");
const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
exports.MEDIA_STORAGE_KEY_PATTERN = new RegExp(`^listings/${UUID_PATTERN}/${UUID_PATTERN}\\.(?:jpg|png|webp)$`);
const LISTING_ID_PATTERN = new RegExp(`^${UUID_PATTERN}$`);
const EXTENSIONS = ['jpg', 'png', 'webp'];
let ListingMediaStorageService = ListingMediaStorageService_1 = class ListingMediaStorageService {
    logger = new common_1.Logger(ListingMediaStorageService_1.name);
    storageRoot;
    constructor(config) {
        this.storageRoot = (0, node_path_1.resolve)(config.mediaStorageDir);
    }
    get root() {
        return this.storageRoot;
    }
    async onModuleInit() {
        const probePath = (0, node_path_1.resolve)(this.storageRoot, `.write-probe-${(0, node_crypto_1.randomUUID)()}`);
        try {
            await (0, promises_1.mkdir)(this.storageRoot, { recursive: true });
            await (0, promises_1.access)(this.storageRoot, node_fs_1.constants.W_OK);
            await (0, promises_1.writeFile)(probePath, 'ok', { flag: 'wx' });
            await (0, promises_1.unlink)(probePath);
        }
        catch (error) {
            throw new Error(`Media storage directory is not usable (${this.storageRoot}): ` +
                `${error instanceof Error ? error.message : String(error)}. ` +
                'Set MEDIA_STORAGE_DIR to a writable directory.');
        }
    }
    buildStorageKey(listingId, extension) {
        if (!LISTING_ID_PATTERN.test(listingId)) {
            throw new marketplace_errors_1.MediaStorageError('INVALID_STORAGE_KEY', 'Invalid listing id for media storage');
        }
        if (!EXTENSIONS.includes(extension)) {
            throw new marketplace_errors_1.MediaStorageError('INVALID_STORAGE_KEY', 'Invalid media file extension');
        }
        return `listings/${listingId}/${(0, node_crypto_1.randomUUID)()}.${extension}`;
    }
    resolvePath(storageKey) {
        if (typeof storageKey !== 'string' || storageKey.length === 0) {
            throw invalidKey('Storage key is empty');
        }
        if ((0, node_path_1.isAbsolute)(storageKey) || /^[a-zA-Z]:/.test(storageKey)) {
            throw invalidKey('Storage key must be relative');
        }
        if (storageKey.includes('\\')) {
            throw invalidKey('Storage key must use forward slashes');
        }
        if (storageKey.includes('\0')) {
            throw invalidKey('Storage key must not contain NUL bytes');
        }
        if (storageKey.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) {
            throw invalidKey('Storage key must not contain empty or relative segments');
        }
        if (!exports.MEDIA_STORAGE_KEY_PATTERN.test(storageKey)) {
            throw invalidKey('Storage key does not match the expected layout');
        }
        const absolutePath = (0, node_path_1.resolve)(this.storageRoot, ...storageKey.split('/'));
        if (!absolutePath.startsWith(this.storageRoot + node_path_1.sep)) {
            throw invalidKey('Storage key resolves outside the storage root');
        }
        return absolutePath;
    }
    async save(storageKey, bytes) {
        const absolutePath = this.resolvePath(storageKey);
        const directory = (0, node_path_1.dirname)(absolutePath);
        const temporaryPath = (0, node_path_1.resolve)(directory, `.${(0, node_path_1.basename)(absolutePath)}.part`);
        try {
            await (0, promises_1.mkdir)(directory, { recursive: true });
            await (0, promises_1.writeFile)(temporaryPath, bytes, { flag: 'wx' });
            await (0, promises_1.rename)(temporaryPath, absolutePath);
        }
        catch (error) {
            await (0, promises_1.unlink)(temporaryPath).catch(() => undefined);
            throw new marketplace_errors_1.MediaStorageError('STORAGE_FAILURE', 'Could not store the uploaded image', error);
        }
    }
    async remove(storageKey) {
        let absolutePath;
        try {
            absolutePath = this.resolvePath(storageKey);
        }
        catch (error) {
            this.logger.warn(`Refusing to delete an unsafe media storage key: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
        try {
            await (0, promises_1.unlink)(absolutePath);
            return true;
        }
        catch (error) {
            if (isErrnoCode(error, 'ENOENT'))
                return true;
            this.logger.error(`Could not delete media file "${storageKey}": ` +
                `${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }
    async stat(storageKey) {
        const absolutePath = this.resolvePath(storageKey);
        let stats;
        try {
            stats = await (0, promises_1.stat)(absolutePath);
        }
        catch (error) {
            if (isErrnoCode(error, 'ENOENT'))
                return null;
            throw new marketplace_errors_1.MediaStorageError('STORAGE_FAILURE', 'Could not read the stored image', error);
        }
        if (!stats.isFile())
            return null;
        return { absolutePath, byteSize: stats.size, modifiedAt: stats.mtime };
    }
};
exports.ListingMediaStorageService = ListingMediaStorageService;
exports.ListingMediaStorageService = ListingMediaStorageService = ListingMediaStorageService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [app_config_service_1.AppConfigService])
], ListingMediaStorageService);
function invalidKey(message) {
    return new marketplace_errors_1.MediaStorageError('INVALID_STORAGE_KEY', message);
}
function isErrnoCode(error, code) {
    return (typeof error === 'object' && error !== null && error.code === code);
}
//# sourceMappingURL=listing-media-storage.service.js.map