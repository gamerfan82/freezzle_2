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
exports.LocationService = void 0;
exports.lockForUpdate = lockForUpdate;
exports.lockForShare = lockForShare;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../database/prisma.service");
const marketplace_errors_1 = require("../marketplace.errors");
const PROVINCE_SELECT = { id: true, slug: true, name: true };
const CITY_SELECT = {
    id: true,
    provinceId: true,
    slug: true,
    name: true,
    isActive: true,
};
const CITY_PUBLIC_SELECT = {
    id: true,
    provinceId: true,
    slug: true,
    name: true,
};
const FREE_ZONE_SELECT = {
    id: true,
    slug: true,
    name: true,
    isActive: true,
};
const FREE_ZONE_PUBLIC_SELECT = { id: true, slug: true, name: true };
let LocationService = class LocationService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    listProvinces() {
        return this.prisma.province.findMany({
            orderBy: [{ name: 'asc' }],
            select: PROVINCE_SELECT,
        });
    }
    listCities(provinceId) {
        return this.prisma.city.findMany({
            where: {
                isActive: true,
                ...(provinceId ? { provinceId } : {}),
            },
            orderBy: [{ name: 'asc' }],
            select: CITY_PUBLIC_SELECT,
        });
    }
    listFreeZones() {
        return this.prisma.freeZone.findMany({
            where: { isActive: true },
            orderBy: [{ name: 'asc' }],
            select: FREE_ZONE_PUBLIC_SELECT,
        });
    }
    listAdminProvinces() {
        return this.prisma.province.findMany({
            orderBy: [{ name: 'asc' }],
            select: PROVINCE_SELECT,
        });
    }
    listAdminCities(provinceId) {
        return this.prisma.city.findMany({
            where: provinceId ? { provinceId } : {},
            orderBy: [{ name: 'asc' }],
            select: CITY_SELECT,
        });
    }
    listAdminFreeZones() {
        return this.prisma.freeZone.findMany({
            orderBy: [{ name: 'asc' }],
            select: FREE_ZONE_SELECT,
        });
    }
    async assertListingLocations(tx, input) {
        if (input.cityId) {
            await lockForShare(tx, 'City', [input.cityId]);
            const city = await tx.city.findUnique({
                where: { id: input.cityId },
                select: { id: true, isActive: true },
            });
            if (!city) {
                throw new marketplace_errors_1.LocationValidationError('CITY_NOT_FOUND', 'City not found', 'cityId');
            }
            if (!city.isActive) {
                throw new marketplace_errors_1.LocationValidationError('CITY_INACTIVE', 'The selected city is no longer available for new listings', 'cityId');
            }
        }
        if (input.freeZoneId) {
            await lockForShare(tx, 'FreeZone', [input.freeZoneId]);
            const freeZone = await tx.freeZone.findUnique({
                where: { id: input.freeZoneId },
                select: { id: true, isActive: true },
            });
            if (!freeZone) {
                throw new marketplace_errors_1.LocationValidationError('FREE_ZONE_NOT_FOUND', 'Free zone not found', 'freeZoneId');
            }
            if (!freeZone.isActive) {
                throw new marketplace_errors_1.LocationValidationError('FREE_ZONE_INACTIVE', 'The selected free zone is no longer available for new listings', 'freeZoneId');
            }
        }
    }
    async createProvince(input) {
        try {
            return await this.prisma.province.create({
                data: { slug: input.slug, name: input.name },
                select: PROVINCE_SELECT,
            });
        }
        catch (error) {
            translateUniqueViolation(error, 'PROVINCE_SLUG_TAKEN', 'That province slug is already in use', 'slug');
        }
    }
    async updateProvince(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'Province', input.id);
            const current = await tx.province.findUnique({
                where: { id: input.id },
                select: { id: true, slug: true },
            });
            if (!current)
                throw new marketplace_errors_1.LocationNotFoundError('Province');
            if (input.slug !== undefined && input.slug !== current.slug) {
                const references = await tx.city.count({ where: { provinceId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.LocationParentImmutableError('Province.slug', references);
                }
            }
            try {
                return await tx.province.update({
                    where: { id: input.id },
                    data: { slug: input.slug, name: input.name },
                    select: PROVINCE_SELECT,
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'PROVINCE_SLUG_TAKEN', 'That province slug is already in use', 'slug');
            }
        });
    }
    async createCity(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForShare(tx, 'Province', [input.provinceId]);
            const province = await tx.province.findUnique({
                where: { id: input.provinceId },
                select: { id: true },
            });
            if (!province) {
                throw new marketplace_errors_1.LocationValidationError('PROVINCE_NOT_FOUND', 'Parent province not found', 'provinceId');
            }
            try {
                return await tx.city.create({
                    data: {
                        provinceId: input.provinceId,
                        slug: input.slug,
                        name: input.name,
                        isActive: input.isActive ?? true,
                    },
                    select: CITY_SELECT,
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'CITY_SLUG_TAKEN', 'That city slug is already in use in this province', 'slug');
            }
        });
    }
    async updateCity(input) {
        return this.prisma.$transaction(async (tx) => {
            if (input.provinceId !== undefined) {
                await lockForShare(tx, 'Province', [input.provinceId]);
                const province = await tx.province.findUnique({
                    where: { id: input.provinceId },
                    select: { id: true },
                });
                if (!province) {
                    throw new marketplace_errors_1.LocationValidationError('PROVINCE_NOT_FOUND', 'Parent province not found', 'provinceId');
                }
            }
            await lockForUpdate(tx, 'City', input.id);
            const current = await tx.city.findUnique({
                where: { id: input.id },
                select: { id: true, slug: true, provinceId: true },
            });
            if (!current)
                throw new marketplace_errors_1.LocationNotFoundError('City');
            const provinceChanged = input.provinceId !== undefined && input.provinceId !== current.provinceId;
            const slugChanged = input.slug !== undefined && input.slug !== current.slug;
            if (provinceChanged || slugChanged) {
                const references = await tx.listing.count({ where: { cityId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.LocationParentImmutableError(provinceChanged ? 'City.provinceId' : 'City.slug', references);
                }
            }
            try {
                return await tx.city.update({
                    where: { id: input.id },
                    data: {
                        provinceId: input.provinceId,
                        slug: input.slug,
                        name: input.name,
                        isActive: input.isActive,
                    },
                    select: CITY_SELECT,
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'CITY_SLUG_TAKEN', 'That city slug is already in use in this province', 'slug');
            }
        });
    }
    async createFreeZone(input) {
        try {
            return await this.prisma.freeZone.create({
                data: {
                    slug: input.slug,
                    name: input.name,
                    isActive: input.isActive ?? true,
                },
                select: FREE_ZONE_SELECT,
            });
        }
        catch (error) {
            translateUniqueViolation(error, 'FREE_ZONE_SLUG_TAKEN', 'That free-zone slug is already in use', 'slug');
        }
    }
    async updateFreeZone(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'FreeZone', input.id);
            const current = await tx.freeZone.findUnique({
                where: { id: input.id },
                select: { id: true, slug: true },
            });
            if (!current)
                throw new marketplace_errors_1.LocationNotFoundError('FreeZone');
            if (input.slug !== undefined && input.slug !== current.slug) {
                const references = await tx.listing.count({ where: { freeZoneId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.LocationParentImmutableError('FreeZone.slug', references);
                }
            }
            try {
                return await tx.freeZone.update({
                    where: { id: input.id },
                    data: { slug: input.slug, name: input.name, isActive: input.isActive },
                    select: FREE_ZONE_SELECT,
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'FREE_ZONE_SLUG_TAKEN', 'That free-zone slug is already in use', 'slug');
            }
        });
    }
};
exports.LocationService = LocationService;
exports.LocationService = LocationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], LocationService);
async function lockForUpdate(tx, table, id) {
    await tx.$queryRawUnsafe(`SELECT "id" FROM "${table}" WHERE "id" = $1::uuid FOR UPDATE`, id);
}
async function lockForShare(tx, table, ids) {
    const unique = [...new Set(ids)].sort();
    if (unique.length === 0)
        return;
    const placeholders = unique.map((_, index) => `$${index + 1}::uuid`).join(', ');
    await tx.$queryRawUnsafe(`SELECT "id" FROM "${table}" WHERE "id" IN (${placeholders}) ORDER BY "id" FOR SHARE`, ...unique);
}
function translateUniqueViolation(error, code, message, field) {
    if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new marketplace_errors_1.LocationConflictError(code, message, field);
    }
    throw error;
}
//# sourceMappingURL=location.service.js.map