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
exports.TAXONOMY_LOCK_SEQUENCE = exports.TaxonomyService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../database/prisma.service");
const marketplace_errors_1 = require("../marketplace.errors");
const TABLE_NAME = {
    category: 'VehicleCategory',
    type: 'VehicleType',
    make: 'VehicleMake',
    model: 'VehicleModel',
    bodyType: 'VehicleBodyType',
    attributeDefinition: 'VehicleAttributeDefinition',
    attributeOption: 'VehicleAttributeOption',
    province: 'Province',
    city: 'City',
    freeZone: 'FreeZone',
};
const LOCK_SEQUENCE = [
    'category',
    'type',
    'make',
    'model',
    'bodyType',
    'attributeDefinition',
    'attributeOption',
    'province',
    'city',
    'freeZone',
];
const ATTRIBUTE_STRING_MAX_CODE_POINTS = 200;
let TaxonomyService = class TaxonomyService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async assertListingTaxonomy(tx, input, options = {}) {
        const allowInactive = options.allowInactive ?? new Set();
        await lockForShare(tx, 'category', [input.categoryId]);
        const category = await tx.vehicleCategory.findUnique({
            where: { id: input.categoryId },
            select: { id: true, isActive: true },
        });
        if (!category) {
            throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found', 'categoryId');
        }
        assertActive(category.isActive, allowInactive, category.id, 'CATEGORY_INACTIVE', 'categoryId');
        if (input.typeId) {
            await lockForShare(tx, 'type', [input.typeId]);
            const type = await tx.vehicleType.findUnique({
                where: { id: input.typeId },
                select: { id: true, categoryId: true, isActive: true },
            });
            if (!type) {
                throw new marketplace_errors_1.TaxonomyValidationError('TYPE_NOT_FOUND', 'Vehicle type not found', 'typeId');
            }
            assertActive(type.isActive, allowInactive, type.id, 'TYPE_INACTIVE', 'typeId');
            if (type.categoryId !== input.categoryId) {
                throw new marketplace_errors_1.TaxonomyValidationError('TYPE_CATEGORY_MISMATCH', 'Vehicle type does not belong to the selected category', 'typeId');
            }
        }
        await lockForShare(tx, 'make', [input.makeId]);
        const make = await tx.vehicleMake.findUnique({
            where: { id: input.makeId },
            select: { id: true, isActive: true },
        });
        if (!make) {
            throw new marketplace_errors_1.TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found', 'makeId');
        }
        assertActive(make.isActive, allowInactive, make.id, 'MAKE_INACTIVE', 'makeId');
        await lockForShare(tx, 'model', [input.modelId]);
        const model = await tx.vehicleModel.findUnique({
            where: { id: input.modelId },
            select: { id: true, makeId: true, categoryId: true, isActive: true },
        });
        if (!model) {
            throw new marketplace_errors_1.TaxonomyValidationError('MODEL_NOT_FOUND', 'Vehicle model not found', 'modelId');
        }
        assertActive(model.isActive, allowInactive, model.id, 'MODEL_INACTIVE', 'modelId');
        if (model.makeId !== input.makeId) {
            throw new marketplace_errors_1.TaxonomyValidationError('MODEL_MAKE_MISMATCH', 'Vehicle model does not belong to the selected make', 'modelId');
        }
        if (model.categoryId !== null && model.categoryId !== input.categoryId) {
            throw new marketplace_errors_1.TaxonomyValidationError('MODEL_CATEGORY_MISMATCH', 'Vehicle model is not available in the selected category', 'modelId');
        }
        if (input.bodyTypeId) {
            await lockForShare(tx, 'bodyType', [input.bodyTypeId]);
            const bodyType = await tx.vehicleBodyType.findUnique({
                where: { id: input.bodyTypeId },
                select: { id: true, categoryId: true, isActive: true },
            });
            if (!bodyType) {
                throw new marketplace_errors_1.TaxonomyValidationError('BODY_TYPE_NOT_FOUND', 'Body type not found', 'bodyTypeId');
            }
            assertActive(bodyType.isActive, allowInactive, bodyType.id, 'BODY_TYPE_INACTIVE', 'bodyTypeId');
            if (bodyType.categoryId !== null && bodyType.categoryId !== input.categoryId) {
                throw new marketplace_errors_1.TaxonomyValidationError('BODY_TYPE_CATEGORY_MISMATCH', 'Body type is not available in the selected category', 'bodyTypeId');
            }
        }
        await this.assertAttributes(tx, input.categoryId, input.attributes ?? {}, options.preserveInactiveAttributes ?? {});
    }
    async assertAttributes(tx, categoryId, attributes, preserved) {
        const keys = Object.keys(attributes);
        if (keys.length === 0)
            return;
        const discovered = await tx.vehicleAttributeDefinition.findMany({
            where: { key: { in: keys } },
            select: { id: true },
        });
        await lockForShare(tx, 'attributeDefinition', discovered.map((row) => row.id));
        const definitions = await tx.vehicleAttributeDefinition.findMany({
            where: { id: { in: discovered.map((row) => row.id) } },
            include: { options: { select: { value: true } } },
        });
        const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
        for (const key of keys) {
            const definition = byKey.get(key);
            if (!definition) {
                throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_UNKNOWN', `Unknown attribute "${key}"`, `attributes.${key}`);
            }
            if (definition.categoryId !== null && definition.categoryId !== categoryId) {
                throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_CATEGORY_MISMATCH', `Attribute "${key}" does not apply to the selected category`, `attributes.${key}`);
            }
            if (!definition.isActive) {
                const kept = Object.prototype.hasOwnProperty.call(preserved, key) &&
                    sameJsonValue(preserved[key], attributes[key]);
                if (!kept) {
                    throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_INACTIVE', 'The selected taxonomy entry is no longer available for new listings', `attributes.${key}`);
                }
                continue;
            }
            assertAttributeValue(key, definition, attributes[key]);
        }
    }
    async updateVehicleMake(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'make', input.id);
            const current = await tx.vehicleMake.findUnique({
                where: { id: input.id },
                select: { id: true, slug: true },
            });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleMake');
            if (input.slug !== undefined && input.slug !== current.slug) {
                const references = await tx.listing.count({ where: { makeId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError('VehicleMake.slug', references);
                }
            }
            try {
                return await tx.vehicleMake.update({
                    where: { id: input.id },
                    data: { slug: input.slug, name: input.name, isActive: input.isActive },
                    select: { id: true, slug: true, name: true, isActive: true },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'MAKE_SLUG_TAKEN', 'That make slug is already in use', 'slug');
            }
        });
    }
    async updateVehicleType(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'type', input.id);
            const current = await tx.vehicleType.findUnique({ where: { id: input.id } });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleType');
            const parentChanged = input.categoryId !== undefined && input.categoryId !== current.categoryId;
            const slugChanged = input.slug !== undefined && input.slug !== current.slug;
            if (parentChanged || slugChanged) {
                const references = await tx.listing.count({ where: { typeId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError(parentChanged ? 'VehicleType.categoryId' : 'VehicleType.slug', references);
                }
            }
            if (parentChanged) {
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
                }
            }
            try {
                return await tx.vehicleType.update({
                    where: { id: input.id },
                    data: {
                        categoryId: input.categoryId,
                        slug: input.slug,
                        name: input.name,
                        sortOrder: input.sortOrder,
                        isActive: input.isActive,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'TYPE_SLUG_TAKEN', 'That type slug is already in use in this category', 'slug');
            }
        });
    }
    async updateVehicleModel(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'model', input.id);
            const current = await tx.vehicleModel.findUnique({ where: { id: input.id } });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleModel');
            const makeChanged = input.makeId !== undefined && input.makeId !== current.makeId;
            const categoryChanged = input.categoryId !== undefined && input.categoryId !== current.categoryId;
            const slugChanged = input.slug !== undefined && input.slug !== current.slug;
            if (makeChanged || categoryChanged || slugChanged) {
                const references = await tx.listing.count({ where: { modelId: input.id } });
                if (references > 0) {
                    const field = makeChanged
                        ? 'VehicleModel.makeId'
                        : categoryChanged
                            ? 'VehicleModel.categoryId'
                            : 'VehicleModel.slug';
                    throw new marketplace_errors_1.TaxonomyParentImmutableError(field, references);
                }
            }
            if (makeChanged) {
                const make = await tx.vehicleMake.findUnique({
                    where: { id: input.makeId },
                    select: { id: true },
                });
                if (!make)
                    throw new marketplace_errors_1.TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found');
            }
            if (categoryChanged && input.categoryId !== null) {
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
                }
            }
            try {
                return await tx.vehicleModel.update({
                    where: { id: input.id },
                    data: {
                        makeId: input.makeId,
                        categoryId: input.categoryId,
                        slug: input.slug,
                        name: input.name,
                        isActive: input.isActive,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'MODEL_SLUG_TAKEN', 'That model slug is already in use for this make', 'slug');
            }
        });
    }
    async updateVehicleBodyType(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'bodyType', input.id);
            const current = await tx.vehicleBodyType.findUnique({ where: { id: input.id } });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleBodyType');
            const categoryChanged = input.categoryId !== undefined && input.categoryId !== current.categoryId;
            const slugChanged = input.slug !== undefined && input.slug !== current.slug;
            if (categoryChanged || slugChanged) {
                const references = await tx.listing.count({ where: { bodyTypeId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError(categoryChanged ? 'VehicleBodyType.categoryId' : 'VehicleBodyType.slug', references);
                }
            }
            if (categoryChanged && input.categoryId !== null) {
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
                }
            }
            try {
                return await tx.vehicleBodyType.update({
                    where: { id: input.id },
                    data: {
                        categoryId: input.categoryId,
                        slug: input.slug,
                        name: input.name,
                        sortOrder: input.sortOrder,
                        isActive: input.isActive,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'BODY_TYPE_SLUG_TAKEN', 'That body type slug is already in use', 'slug');
            }
        });
    }
    async updateVehicleAttributeDefinition(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'attributeDefinition', input.id);
            const current = await tx.vehicleAttributeDefinition.findUnique({ where: { id: input.id } });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleAttributeDefinition');
            const keyChanged = input.key !== undefined && input.key !== current.key;
            const categoryChanged = input.categoryId !== undefined && input.categoryId !== current.categoryId;
            if (keyChanged || categoryChanged) {
                const references = await countListingsUsingAttribute(tx, current.key);
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError(keyChanged ? 'VehicleAttributeDefinition.key' : 'VehicleAttributeDefinition.categoryId', references);
                }
            }
            if (categoryChanged && input.categoryId !== null) {
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
                }
            }
            try {
                return await tx.vehicleAttributeDefinition.update({
                    where: { id: input.id },
                    data: {
                        key: input.key,
                        categoryId: input.categoryId,
                        label: input.label,
                        unit: input.unit,
                        isFilterable: input.isFilterable,
                        sortOrder: input.sortOrder,
                        isActive: input.isActive,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'ATTRIBUTE_KEY_TAKEN', 'That attribute key is already in use', 'key');
            }
        });
    }
    async createVehicleCategory(input) {
        try {
            return await this.prisma.vehicleCategory.create({
                data: {
                    slug: input.slug,
                    name: input.name,
                    sortOrder: input.sortOrder ?? 0,
                    isActive: input.isActive ?? true,
                },
                select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
            });
        }
        catch (error) {
            translateUniqueViolation(error, 'CATEGORY_SLUG_TAKEN', 'That category slug is already in use', 'slug');
        }
    }
    async createVehicleType(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForShare(tx, 'category', [input.categoryId]);
            const category = await tx.vehicleCategory.findUnique({
                where: { id: input.categoryId },
                select: { id: true },
            });
            if (!category) {
                throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found', 'categoryId');
            }
            try {
                return await tx.vehicleType.create({
                    data: {
                        categoryId: input.categoryId,
                        slug: input.slug,
                        name: input.name,
                        sortOrder: input.sortOrder ?? 0,
                        isActive: input.isActive ?? true,
                    },
                    select: {
                        id: true,
                        categoryId: true,
                        slug: true,
                        name: true,
                        sortOrder: true,
                        isActive: true,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'TYPE_SLUG_TAKEN', 'That type slug is already in use in this category', 'slug');
            }
        });
    }
    async createVehicleMake(input) {
        try {
            return await this.prisma.vehicleMake.create({
                data: {
                    slug: input.slug,
                    name: input.name,
                    isActive: input.isActive ?? true,
                },
                select: { id: true, slug: true, name: true, isActive: true },
            });
        }
        catch (error) {
            translateUniqueViolation(error, 'MAKE_SLUG_TAKEN', 'That make slug is already in use', 'slug');
        }
    }
    async createVehicleModel(input) {
        return this.prisma.$transaction(async (tx) => {
            if (input.categoryId) {
                await lockForShare(tx, 'category', [input.categoryId]);
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found', 'categoryId');
                }
            }
            await lockForShare(tx, 'make', [input.makeId]);
            const make = await tx.vehicleMake.findUnique({
                where: { id: input.makeId },
                select: { id: true },
            });
            if (!make) {
                throw new marketplace_errors_1.TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found', 'makeId');
            }
            try {
                return await tx.vehicleModel.create({
                    data: {
                        makeId: input.makeId,
                        categoryId: input.categoryId ?? null,
                        slug: input.slug,
                        name: input.name,
                        isActive: input.isActive ?? true,
                    },
                    select: {
                        id: true,
                        makeId: true,
                        categoryId: true,
                        slug: true,
                        name: true,
                        isActive: true,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'MODEL_SLUG_TAKEN', 'That model slug is already in use for this make', 'slug');
            }
        });
    }
    async createVehicleBodyType(input) {
        return this.prisma.$transaction(async (tx) => {
            if (input.categoryId) {
                await lockForShare(tx, 'category', [input.categoryId]);
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found', 'categoryId');
                }
            }
            try {
                return await tx.vehicleBodyType.create({
                    data: {
                        slug: input.slug,
                        name: input.name,
                        categoryId: input.categoryId ?? null,
                        sortOrder: input.sortOrder ?? 0,
                        isActive: input.isActive ?? true,
                    },
                    select: {
                        id: true,
                        categoryId: true,
                        slug: true,
                        name: true,
                        sortOrder: true,
                        isActive: true,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'BODY_TYPE_SLUG_TAKEN', 'That body type slug is already in use', 'slug');
            }
        });
    }
    async createVehicleAttributeDefinition(input) {
        return this.prisma.$transaction(async (tx) => {
            if (input.categoryId) {
                await lockForShare(tx, 'category', [input.categoryId]);
                const category = await tx.vehicleCategory.findUnique({
                    where: { id: input.categoryId },
                    select: { id: true },
                });
                if (!category) {
                    throw new marketplace_errors_1.TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found', 'categoryId');
                }
            }
            const options = input.options ?? [];
            if (options.length > 0 && input.dataType !== 'ENUM') {
                throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_TYPE_MISMATCH', 'Options are only allowed for ENUM attributes', 'options');
            }
            const seenValues = new Set();
            for (const option of options) {
                if (seenValues.has(option.value)) {
                    throw new marketplace_errors_1.TaxonomyConflictError('ATTRIBUTE_OPTION_TAKEN', 'That option value already exists for this attribute', 'value');
                }
                seenValues.add(option.value);
            }
            try {
                return await tx.vehicleAttributeDefinition.create({
                    data: {
                        key: input.key,
                        label: input.label,
                        dataType: input.dataType,
                        categoryId: input.categoryId ?? null,
                        unit: input.unit ?? null,
                        isFilterable: input.isFilterable ?? false,
                        sortOrder: input.sortOrder ?? 0,
                        isActive: input.isActive ?? true,
                        ...(options.length > 0
                            ? {
                                options: {
                                    create: options.map((option, index) => ({
                                        value: option.value,
                                        label: option.label,
                                        sortOrder: option.sortOrder ?? index,
                                    })),
                                },
                            }
                            : {}),
                    },
                    select: {
                        id: true,
                        key: true,
                        label: true,
                        dataType: true,
                        unit: true,
                        categoryId: true,
                        isFilterable: true,
                        sortOrder: true,
                        isActive: true,
                        options: {
                            orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
                            select: { id: true, attributeId: true, value: true, label: true, sortOrder: true },
                        },
                    },
                });
            }
            catch (error) {
                if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                    const target = error.meta?.target;
                    const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
                    if (fields.includes('value')) {
                        throw new marketplace_errors_1.TaxonomyConflictError('ATTRIBUTE_OPTION_TAKEN', 'That option value already exists for this attribute', 'value');
                    }
                }
                translateUniqueViolation(error, 'ATTRIBUTE_KEY_TAKEN', 'That attribute key is already in use', 'key');
            }
        });
    }
    async createVehicleAttributeOption(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForShare(tx, 'attributeDefinition', [input.attributeId]);
            const definition = await tx.vehicleAttributeDefinition.findUnique({
                where: { id: input.attributeId },
                select: { id: true, dataType: true },
            });
            if (!definition) {
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleAttributeDefinition');
            }
            if (definition.dataType !== 'ENUM') {
                throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_TYPE_MISMATCH', 'Options are only allowed for ENUM attributes', 'attributeId');
            }
            try {
                return await tx.vehicleAttributeOption.create({
                    data: {
                        attributeId: input.attributeId,
                        value: input.value,
                        label: input.label,
                        sortOrder: input.sortOrder ?? 0,
                    },
                    select: {
                        id: true,
                        attributeId: true,
                        value: true,
                        label: true,
                        sortOrder: true,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'ATTRIBUTE_OPTION_TAKEN', 'That option value already exists for this attribute', 'value');
            }
        });
    }
    async updateVehicleCategory(input) {
        return this.prisma.$transaction(async (tx) => {
            await lockForUpdate(tx, 'category', input.id);
            const current = await tx.vehicleCategory.findUnique({
                where: { id: input.id },
                select: { id: true, slug: true },
            });
            if (!current)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleCategory');
            if (input.slug !== undefined && input.slug !== current.slug) {
                const references = await tx.listing.count({ where: { categoryId: input.id } });
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError('VehicleCategory.slug', references);
                }
            }
            try {
                return await tx.vehicleCategory.update({
                    where: { id: input.id },
                    data: {
                        slug: input.slug,
                        name: input.name,
                        sortOrder: input.sortOrder,
                        isActive: input.isActive,
                    },
                    select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'CATEGORY_SLUG_TAKEN', 'That category slug is already in use', 'slug');
            }
        });
    }
    async updateVehicleAttributeOption(input) {
        return this.prisma.$transaction(async (tx) => {
            const located = await tx.vehicleAttributeOption.findUnique({
                where: { id: input.id },
                select: { attributeId: true },
            });
            if (!located || located.attributeId !== input.attributeId) {
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleAttributeOption');
            }
            await lockForUpdate(tx, 'attributeDefinition', input.attributeId);
            const definition = await tx.vehicleAttributeDefinition.findUnique({
                where: { id: input.attributeId },
                select: { id: true, key: true },
            });
            if (!definition)
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleAttributeDefinition');
            await lockForUpdate(tx, 'attributeOption', input.id);
            const current = await tx.vehicleAttributeOption.findUnique({
                where: { id: input.id },
                select: { id: true, attributeId: true, value: true },
            });
            if (!current || current.attributeId !== input.attributeId) {
                throw new marketplace_errors_1.TaxonomyNotFoundError('VehicleAttributeOption');
            }
            if (input.value !== undefined && input.value !== current.value) {
                const references = await countListingsUsingAttribute(tx, definition.key);
                if (references > 0) {
                    throw new marketplace_errors_1.TaxonomyParentImmutableError('VehicleAttributeOption.value', references);
                }
            }
            try {
                return await tx.vehicleAttributeOption.update({
                    where: { id: input.id },
                    data: { value: input.value, label: input.label, sortOrder: input.sortOrder },
                    select: {
                        id: true,
                        attributeId: true,
                        value: true,
                        label: true,
                        sortOrder: true,
                    },
                });
            }
            catch (error) {
                translateUniqueViolation(error, 'ATTRIBUTE_OPTION_TAKEN', 'That option value already exists for this attribute', 'value');
            }
        });
    }
    listPickerCategories() {
        return this.prisma.vehicleCategory.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: { id: true, slug: true, name: true, sortOrder: true },
        });
    }
    listPickerTypes(categoryId) {
        return this.prisma.vehicleType.findMany({
            where: { categoryId, isActive: true, category: { isActive: true } },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: { id: true, slug: true, name: true, sortOrder: true },
        });
    }
    listPickerMakes() {
        return this.prisma.vehicleMake.findMany({
            where: { isActive: true },
            orderBy: [{ name: 'asc' }],
            select: { id: true, slug: true, name: true },
        });
    }
    listPickerModels(makeId) {
        return this.prisma.vehicleModel.findMany({
            where: { makeId, isActive: true, make: { isActive: true } },
            orderBy: [{ name: 'asc' }],
            select: { id: true, slug: true, name: true, categoryId: true },
        });
    }
    listPickerBodyTypes(categoryId) {
        return this.prisma.vehicleBodyType.findMany({
            where: {
                isActive: true,
                OR: [{ categoryId: null }, { categoryId, category: { isActive: true } }],
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: { id: true, slug: true, name: true, sortOrder: true },
        });
    }
    listPickerAttributes(categoryId) {
        return this.prisma.vehicleAttributeDefinition.findMany({
            where: {
                isActive: true,
                ...(categoryId
                    ? { OR: [{ categoryId: null }, { categoryId, category: { isActive: true } }] }
                    : {}),
            },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
            select: {
                id: true,
                key: true,
                label: true,
                dataType: true,
                unit: true,
                isFilterable: true,
                sortOrder: true,
                options: {
                    orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
                    select: { value: true, label: true, sortOrder: true },
                },
            },
        });
    }
    listAdminCategories() {
        return this.prisma.vehicleCategory.findMany({
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                slug: true,
                name: true,
                sortOrder: true,
                isActive: true,
            },
        });
    }
    listAdminTypes(categoryId) {
        return this.prisma.vehicleType.findMany({
            where: categoryId ? { categoryId } : {},
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                categoryId: true,
                slug: true,
                name: true,
                sortOrder: true,
                isActive: true,
            },
        });
    }
    listAdminMakes() {
        return this.prisma.vehicleMake.findMany({
            orderBy: [{ name: 'asc' }],
            select: { id: true, slug: true, name: true, isActive: true },
        });
    }
    listAdminModels(makeId) {
        return this.prisma.vehicleModel.findMany({
            where: makeId ? { makeId } : {},
            orderBy: [{ name: 'asc' }],
            select: {
                id: true,
                makeId: true,
                categoryId: true,
                slug: true,
                name: true,
                isActive: true,
            },
        });
    }
    listAdminBodyTypes(categoryId) {
        return this.prisma.vehicleBodyType.findMany({
            where: categoryId ? { categoryId } : {},
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                categoryId: true,
                slug: true,
                name: true,
                sortOrder: true,
                isActive: true,
            },
        });
    }
    listAdminAttributes(categoryId) {
        return this.prisma.vehicleAttributeDefinition.findMany({
            where: categoryId ? { categoryId } : {},
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
            select: {
                id: true,
                key: true,
                label: true,
                dataType: true,
                unit: true,
                categoryId: true,
                isFilterable: true,
                sortOrder: true,
                isActive: true,
                options: {
                    orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
                    select: {
                        id: true,
                        attributeId: true,
                        value: true,
                        label: true,
                        sortOrder: true,
                    },
                },
            },
        });
    }
};
exports.TaxonomyService = TaxonomyService;
exports.TaxonomyService = TaxonomyService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TaxonomyService);
async function lockForShare(tx, entity, ids) {
    const unique = [...new Set(ids)].sort();
    if (unique.length === 0)
        return;
    const placeholders = unique.map((_, index) => `$${index + 1}::uuid`).join(', ');
    await tx.$queryRawUnsafe(`SELECT "id" FROM "${TABLE_NAME[entity]}" WHERE "id" IN (${placeholders}) ORDER BY "id" FOR SHARE`, ...unique);
}
async function lockForUpdate(tx, entity, id) {
    await tx.$queryRawUnsafe(`SELECT "id" FROM "${TABLE_NAME[entity]}" WHERE "id" = $1::uuid FOR UPDATE`, id);
}
async function countListingsUsingAttribute(tx, key) {
    const rows = await tx.$queryRaw `
    SELECT count(*)::bigint AS "count" FROM "Listing" WHERE "attributes" ? ${key}
  `;
    return Number(rows[0]?.count ?? 0n);
}
function assertActive(isActive, allowInactive, id, code, field) {
    if (isActive || allowInactive.has(id))
        return;
    throw new marketplace_errors_1.TaxonomyValidationError(code, 'The selected taxonomy entry is no longer available for new listings', field);
}
function sameJsonValue(left, right) {
    if (Object.is(left, right))
        return true;
    try {
        return JSON.stringify(left) === JSON.stringify(right);
    }
    catch {
        return false;
    }
}
function assertAttributeValue(key, definition, value) {
    const field = `attributes.${key}`;
    const mismatch = () => new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_TYPE_MISMATCH', `Attribute "${key}" does not match its declared ${definition.dataType} type`, field);
    switch (definition.dataType) {
        case 'STRING':
            if (typeof value !== 'string' ||
                Array.from(value).length > ATTRIBUTE_STRING_MAX_CODE_POINTS) {
                throw mismatch();
            }
            return;
        case 'NUMBER':
            if (typeof value !== 'number' || !Number.isFinite(value))
                throw mismatch();
            return;
        case 'BOOLEAN':
            if (typeof value !== 'boolean')
                throw mismatch();
            return;
        case 'ENUM':
            if (typeof value !== 'string' ||
                !definition.options.some((option) => option.value === value)) {
                throw new marketplace_errors_1.TaxonomyValidationError('ATTRIBUTE_VALUE_NOT_ALLOWED', `"${String(value)}" is not an allowed value for attribute "${key}"`, field);
            }
            return;
        default:
            throw mismatch();
    }
}
function translateUniqueViolation(error, code, message, field) {
    if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new marketplace_errors_1.TaxonomyConflictError(code, message, field);
    }
    throw error;
}
exports.TAXONOMY_LOCK_SEQUENCE = LOCK_SEQUENCE;
//# sourceMappingURL=taxonomy.service.js.map