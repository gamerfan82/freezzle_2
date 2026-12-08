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
var ListingMediaUploadService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ListingMediaUploadService = void 0;
const common_1 = require("@nestjs/common");
const listing_media_service_1 = require("../listings/listing-media.service");
const marketplace_errors_1 = require("../marketplace.errors");
const listing_media_storage_service_1 = require("./listing-media-storage.service");
const media_image_1 = require("./media-image");
let ListingMediaUploadService = ListingMediaUploadService_1 = class ListingMediaUploadService {
    media;
    storage;
    logger = new common_1.Logger(ListingMediaUploadService_1.name);
    constructor(media, storage) {
        this.media = media;
        this.storage = storage;
    }
    async upload(listingId, sellerId, file) {
        if (!file?.buffer || file.buffer.length === 0) {
            throw new marketplace_errors_1.MediaPolicyViolationError('MEDIA_FILE_REQUIRED', 'An image file is required');
        }
        const image = (0, media_image_1.validateImageBuffer)(file.buffer);
        const storageKey = this.storage.buildStorageKey(listingId, image.extension);
        await this.storage.save(storageKey, file.buffer);
        try {
            return await this.media.addMedia(listingId, sellerId, {
                storageKey,
                mimeType: image.mimeType,
                byteSize: image.byteSize,
                width: image.width,
                height: image.height,
            });
        }
        catch (error) {
            const cleaned = await this.storage.remove(storageKey);
            if (!cleaned) {
                this.logger.error(`Upload failed after the file was written; the file could not be removed: ${storageKey}`);
            }
            throw error;
        }
    }
};
exports.ListingMediaUploadService = ListingMediaUploadService;
exports.ListingMediaUploadService = ListingMediaUploadService = ListingMediaUploadService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [listing_media_service_1.ListingMediaService,
        listing_media_storage_service_1.ListingMediaStorageService])
], ListingMediaUploadService);
//# sourceMappingURL=listing-media-upload.service.js.map