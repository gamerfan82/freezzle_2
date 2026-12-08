"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CatalogImportRaceError = exports.CatalogImportConflictError = exports.CATALOG_ENTITIES = void 0;
exports.bootstrapCatalog = bootstrapCatalog;
exports.importCatalog = importCatalog;
const client_1 = require("@prisma/client");
exports.CATALOG_ENTITIES = [
    'category',
    'bodyType',
    'make',
    'model',
    'province',
    'city',
];
class CatalogImportConflictError extends Error {
    result;
    constructor(result) {
        super(`Catalog import aborted: ${result.conflicts.length} existing record(s) conflict with dataset ${result.datasetVersion}. No rows were written.`);
        this.result = result;
        this.name = 'CatalogImportConflictError';
    }
}
exports.CatalogImportConflictError = CatalogImportConflictError;
const TRANSACTION_OPTIONS = { maxWait: 30_000, timeout: 300_000 };
class CatalogImportRaceError extends Error {
    constructor(cause) {
        super('Catalog import aborted: a concurrent write took a unique key first. No rows were written. Re-run the dry run to inspect the current catalog.', { cause });
        this.name = 'CatalogImportRaceError';
    }
}
exports.CatalogImportRaceError = CatalogImportRaceError;
async function bootstrapCatalog(prisma, dataset, options = {}) {
    try {
        return await prisma.$transaction((tx) => importCatalog(tx, dataset, options), TRANSACTION_OPTIONS);
    }
    catch (error) {
        if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new CatalogImportRaceError(error);
        }
        throw error;
    }
}
async function importCatalog(client, dataset, options = {}) {
    const dryRun = options.dryRun ?? false;
    const counts = emptyCounts();
    const conflicts = [];
    const category = dataset.categories[0];
    if (!category)
        throw new Error('Dataset has no category');
    const existingCategory = await client.vehicleCategory.findUnique({
        where: { slug: category.slug },
        select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
    });
    if (existingCategory) {
        recordMatch(counts.category, conflicts, 'category', category.slug, [
            { field: 'name', expected: category.name, actual: existingCategory.name },
            { field: 'sortOrder', expected: category.sortOrder, actual: existingCategory.sortOrder },
            { field: 'isActive', expected: category.isActive, actual: existingCategory.isActive },
        ]);
    }
    else {
        counts.category.inserted += 1;
    }
    const existingBodyTypes = await client.vehicleBodyType.findMany({
        where: { slug: { in: dataset.bodyTypes.map((bodyType) => bodyType.slug) } },
        select: { id: true, slug: true, name: true, sortOrder: true, categoryId: true, isActive: true },
    });
    const bodyTypeBySlug = new Map(existingBodyTypes.map((row) => [row.slug, row]));
    for (const bodyType of dataset.bodyTypes) {
        const existing = bodyTypeBySlug.get(bodyType.slug);
        if (!existing) {
            counts.bodyType.inserted += 1;
            continue;
        }
        const expectedCategoryId = existingCategory?.id ?? null;
        recordMatch(counts.bodyType, conflicts, 'bodyType', bodyType.slug, [
            { field: 'name', expected: bodyType.name, actual: existing.name },
            { field: 'sortOrder', expected: bodyType.sortOrder, actual: existing.sortOrder },
            { field: 'isActive', expected: bodyType.isActive, actual: existing.isActive },
            {
                field: 'categoryId',
                expected: expectedCategoryId ?? category.slug,
                actual: existing.categoryId,
            },
        ]);
    }
    const existingMakes = await client.vehicleMake.findMany({
        where: { slug: { in: dataset.makes.map((make) => make.slug) } },
        select: { id: true, slug: true, name: true, isActive: true },
    });
    const makeBySlug = new Map(existingMakes.map((row) => [row.slug, row]));
    for (const make of dataset.makes) {
        const existing = makeBySlug.get(make.slug);
        if (!existing)
            counts.make.inserted += 1;
        else {
            recordMatch(counts.make, conflicts, 'make', make.slug, [
                { field: 'name', expected: make.name, actual: existing.name },
                { field: 'isActive', expected: make.isActive, actual: existing.isActive },
            ]);
        }
        counts.model.inserted += make.models.length;
    }
    const existingMakeIds = existingMakes.map((row) => row.id);
    const existingModels = existingMakeIds.length > 0
        ? await client.vehicleModel.findMany({
            where: { makeId: { in: existingMakeIds } },
            select: {
                id: true,
                makeId: true,
                slug: true,
                name: true,
                categoryId: true,
                isActive: true,
            },
        })
        : [];
    const modelByKey = new Map(existingModels.map((row) => [`${row.makeId}\u0000${row.slug}`, row]));
    for (const make of dataset.makes) {
        const storedMake = makeBySlug.get(make.slug);
        if (!storedMake)
            continue;
        for (const model of make.models) {
            const existing = modelByKey.get(`${storedMake.id}\u0000${model.slug}`);
            if (!existing)
                continue;
            counts.model.inserted -= 1;
            recordMatch(counts.model, conflicts, 'model', `${make.slug}/${model.slug}`, [
                { field: 'name', expected: model.name, actual: existing.name },
                {
                    field: 'categoryId',
                    expected: existingCategory?.id ?? category.slug,
                    actual: existing.categoryId,
                },
                { field: 'isActive', expected: true, actual: existing.isActive },
            ]);
        }
    }
    const existingProvinces = await client.province.findMany({
        where: { slug: { in: dataset.provinces.map((province) => province.slug) } },
        select: { id: true, slug: true, name: true },
    });
    const provinceBySlug = new Map(existingProvinces.map((row) => [row.slug, row]));
    for (const province of dataset.provinces) {
        const existing = provinceBySlug.get(province.slug);
        if (!existing) {
            counts.province.inserted += 1;
            continue;
        }
        recordMatch(counts.province, conflicts, 'province', province.slug, [
            { field: 'name', expected: province.name, actual: existing.name },
        ]);
    }
    const existingProvinceIds = existingProvinces.map((row) => row.id);
    const existingCities = existingProvinceIds.length > 0
        ? await client.city.findMany({
            where: { provinceId: { in: existingProvinceIds } },
            select: { id: true, provinceId: true, slug: true, name: true, isActive: true },
        })
        : [];
    const cityByKey = new Map(existingCities.map((row) => [`${row.provinceId}\u0000${row.slug}`, row]));
    for (const city of dataset.cities) {
        const storedProvince = provinceBySlug.get(city.provinceSlug);
        const existing = storedProvince
            ? cityByKey.get(`${storedProvince.id}\u0000${city.slug}`)
            : undefined;
        if (!existing) {
            counts.city.inserted += 1;
            continue;
        }
        recordMatch(counts.city, conflicts, 'city', `${city.provinceSlug}/${city.slug}`, [
            { field: 'name', expected: city.name, actual: existing.name },
            { field: 'isActive', expected: true, actual: existing.isActive },
        ]);
    }
    const result = {
        datasetVersion: dataset.manifest.datasetVersion,
        dryRun,
        counts,
        conflicts,
    };
    if (conflicts.length > 0) {
        if (!dryRun)
            throw new CatalogImportConflictError(result);
        return result;
    }
    if (dryRun)
        return result;
    const categoryId = existingCategory
        ? existingCategory.id
        : (await client.vehicleCategory.create({
            data: {
                slug: category.slug,
                name: category.name,
                sortOrder: category.sortOrder,
                isActive: category.isActive,
            },
            select: { id: true },
        })).id;
    for (const bodyType of dataset.bodyTypes) {
        if (bodyTypeBySlug.has(bodyType.slug))
            continue;
        await client.vehicleBodyType.create({
            data: {
                slug: bodyType.slug,
                name: bodyType.name,
                categoryId,
                sortOrder: bodyType.sortOrder,
                isActive: bodyType.isActive,
            },
        });
    }
    for (const make of dataset.makes) {
        const existing = makeBySlug.get(make.slug);
        const makeId = existing
            ? existing.id
            : (await client.vehicleMake.create({
                data: { slug: make.slug, name: make.name, isActive: make.isActive },
                select: { id: true },
            })).id;
        for (const model of make.models) {
            if (modelByKey.has(`${makeId}\u0000${model.slug}`))
                continue;
            await client.vehicleModel.create({
                data: {
                    makeId,
                    categoryId,
                    slug: model.slug,
                    name: model.name,
                    isActive: true,
                },
            });
        }
    }
    for (const province of dataset.provinces) {
        const existing = provinceBySlug.get(province.slug);
        const provinceId = existing
            ? existing.id
            : (await client.province.create({
                data: { slug: province.slug, name: province.name },
                select: { id: true },
            })).id;
        for (const city of dataset.cities) {
            if (city.provinceSlug !== province.slug)
                continue;
            if (cityByKey.has(`${provinceId}\u0000${city.slug}`))
                continue;
            await client.city.create({
                data: {
                    provinceId,
                    slug: city.slug,
                    name: city.name,
                    isActive: true,
                },
            });
        }
    }
    return result;
}
function emptyCounts() {
    return {
        category: { inserted: 0, unchanged: 0 },
        bodyType: { inserted: 0, unchanged: 0 },
        make: { inserted: 0, unchanged: 0 },
        model: { inserted: 0, unchanged: 0 },
        province: { inserted: 0, unchanged: 0 },
        city: { inserted: 0, unchanged: 0 },
    };
}
function recordMatch(counts, conflicts, entity, key, fields) {
    const differing = fields.filter((entry) => entry.expected !== entry.actual);
    if (differing.length > 0) {
        conflicts.push({ entity, key, fields: differing });
        return;
    }
    counts.unchanged += 1;
}
//# sourceMappingURL=catalog-import.js.map