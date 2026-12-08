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
var AdminMediaDeliveryService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminMediaDeliveryService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const listing_constants_1 = require("../listings/listing.constants");
const media_image_1 = require("./media-image");
const listing_media_storage_service_1 = require("./listing-media-storage.service");
let AdminMediaDeliveryService = AdminMediaDeliveryService_1 = class AdminMediaDeliveryService {
    prisma;
    storage;
    logger = new common_1.Logger(AdminMediaDeliveryService_1.name);
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    async findReviewableMedia(mediaId) {
        const media = await this.prisma.listingMedia.findUnique({
            where: { id: mediaId },
            select: { id: true, storageKey: true, mimeType: true, purgedAt: true },
        });
        if (!media || media.purgedAt !== null || !media.storageKey)
            return null;
        const extension = listing_constants_1.ALLOWED_MEDIA_MIME_TYPES.includes(media.mimeType) && (0, media_image_1.extensionForMimeType)(media.mimeType);
        if (!extension) {
            this.logger.warn(`Refusing to serve admin media ${media.id} with type ${media.mimeType}`);
            return null;
        }
        const file = await this.storage.stat(media.storageKey).catch((error) => {
            this.logger.warn(`Could not inspect admin media file for ${media.id}: ` +
                `${error instanceof Error ? error.message : String(error)}`);
            return null;
        });
        if (!file) {
            this.logger.warn(`Admin media file is missing for ${media.id}`);
            return null;
        }
        return {
            absolutePath: file.absolutePath,
            mimeType: media.mimeType,
            byteSize: file.byteSize,
            fileName: `${media.id}.${extension}`,
        };
    }
};
exports.AdminMediaDeliveryService = AdminMediaDeliveryService;
exports.AdminMediaDeliveryService = AdminMediaDeliveryService = AdminMediaDeliveryService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        listing_media_storage_service_1.ListingMediaStorageService])
], AdminMediaDeliveryService);
//# sourceMappingURL=admin-media-delivery.service.js.map