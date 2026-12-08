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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SellerProfileService = exports.IRAN_MOBILE_PATTERN = exports.SELLER_BIO_MAX_LENGTH = exports.SELLER_DISPLAY_NAME_MAX_LENGTH = exports.SELLER_DISPLAY_NAME_MIN_LENGTH = void 0;
exports.normalizeDisplayName = normalizeDisplayName;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const code_points_1 = require("../../common/utils/code-points");
const prisma_service_1 = require("../../database/prisma.service");
const location_service_1 = require("../locations/location.service");
const marketplace_errors_1 = require("../marketplace.errors");
exports.SELLER_DISPLAY_NAME_MIN_LENGTH = 2;
exports.SELLER_DISPLAY_NAME_MAX_LENGTH = 120;
exports.SELLER_BIO_MAX_LENGTH = 600;
exports.IRAN_MOBILE_PATTERN = /^09\d{9}$/;
const SELLER_KINDS = ['INDIVIDUAL', 'DEALER'];
const CONTROL_CHARACTER = /\p{Cc}/u;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let SellerProfileService = class SellerProfileService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findForUser(userId) {
        return this.prisma.sellerProfile.findUnique({ where: { userId } });
    }
    async upsert(userId, input) {
        try {
            return await this.prisma.$transaction((tx) => this.write(tx, userId, input));
        }
        catch (error) {
            if (!isUserIdUniqueViolation(error))
                throw error;
            return this.prisma.$transaction((tx) => this.write(tx, userId, input));
        }
    }
    async write(tx, userId, input) {
        const existing = await tx.sellerProfile.findUnique({ where: { userId } });
        const displayName = normalizeDisplayName(input.displayName);
        const bio = normalizeBio(input.bio === undefined ? (existing?.bio ?? null) : input.bio);
        const kind = normalizeKind(input.kind === undefined ? (existing?.kind ?? 'INDIVIDUAL') : input.kind);
        const cityId = input.cityId === undefined ? (existing?.cityId ?? null) : input.cityId;
        const phone = normalizePhone(input.phone === undefined ? (existing?.phone ?? null) : input.phone);
        const showPhone = input.showPhone === undefined ? (existing?.showPhone ?? false) : input.showPhone;
        if (showPhone && phone === null) {
            throw new marketplace_errors_1.SellerProfileValidationError('PHONE_REQUIRED', 'A phone number is required before it can be shown', 'showPhone');
        }
        if (cityId !== null) {
            await this.assertActiveCity(tx, cityId);
        }
        const data = { displayName, bio, kind, cityId, phone, showPhone };
        if (existing) {
            return tx.sellerProfile.update({ where: { userId }, data });
        }
        return tx.sellerProfile.create({ data: { userId, ...data } });
    }
    async assertActiveCity(tx, cityId) {
        if (!UUID_PATTERN.test(cityId)) {
            throw new marketplace_errors_1.SellerProfileValidationError('INVALID_CITY', 'City not found', 'cityId');
        }
        await (0, location_service_1.lockForShare)(tx, 'City', [cityId]);
        const city = await tx.city.findUnique({
            where: { id: cityId },
            select: { id: true, isActive: true },
        });
        if (!city) {
            throw new marketplace_errors_1.SellerProfileValidationError('INVALID_CITY', 'City not found', 'cityId');
        }
        if (!city.isActive) {
            throw new marketplace_errors_1.SellerProfileValidationError('INVALID_CITY', 'The selected city is no longer available', 'cityId');
        }
    }
};
exports.SellerProfileService = SellerProfileService;
exports.SellerProfileService = SellerProfileService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SellerProfileService);
function normalizeDisplayName(value) {
    if (typeof value !== 'string') {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_DISPLAY_NAME', 'displayName must be a string', 'displayName');
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_DISPLAY_NAME', 'displayName must not be blank', 'displayName');
    }
    if (CONTROL_CHARACTER.test(trimmed)) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_DISPLAY_NAME', 'displayName must not contain control characters', 'displayName');
    }
    const length = (0, code_points_1.countCodePoints)(trimmed);
    if (length < exports.SELLER_DISPLAY_NAME_MIN_LENGTH || length > exports.SELLER_DISPLAY_NAME_MAX_LENGTH) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_DISPLAY_NAME', `displayName must be between ${exports.SELLER_DISPLAY_NAME_MIN_LENGTH} and ${exports.SELLER_DISPLAY_NAME_MAX_LENGTH} characters`, 'displayName');
    }
    return trimmed;
}
function normalizeBio(value) {
    if (value === null)
        return null;
    if (typeof value !== 'string') {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_BIO', 'bio must be a string', 'bio');
    }
    if ((0, code_points_1.countCodePoints)(value) > exports.SELLER_BIO_MAX_LENGTH) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_BIO', `bio must be at most ${exports.SELLER_BIO_MAX_LENGTH} characters`, 'bio');
    }
    return value;
}
function normalizeKind(value) {
    if (typeof value !== 'string' || !SELLER_KINDS.includes(value)) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_KIND', 'kind must be INDIVIDUAL or DEALER', 'kind');
    }
    return value;
}
function normalizePhone(value) {
    if (value === null)
        return null;
    if (typeof value !== 'string' || !exports.IRAN_MOBILE_PATTERN.test(value)) {
        throw new marketplace_errors_1.SellerProfileValidationError('INVALID_PHONE', 'phone must be a normalized Iranian mobile number (09xxxxxxxxx)', 'phone');
    }
    return value;
}
function isUserIdUniqueViolation(error) {
    if (!(error instanceof client_1.Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        return false;
    }
    const target = error.meta?.target;
    const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
    return fields.includes('userId');
}
//# sourceMappingURL=seller-profile.service.js.map