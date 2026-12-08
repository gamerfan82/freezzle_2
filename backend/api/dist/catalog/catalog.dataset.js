"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CatalogDatasetError = exports.MAX_CITY_SLUG_LENGTH = exports.SLUG_PATTERN = exports.CATALOG_DATA_DIR = void 0;
exports.readCatalogDatasetFiles = readCatalogDatasetFiles;
exports.loadCatalogDataset = loadCatalogDataset;
exports.validateCatalogDataset = validateCatalogDataset;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const catalog_scope_1 = require("./catalog.scope");
exports.CATALOG_DATA_DIR = (0, node_path_1.resolve)(__dirname, '..', '..', 'data', 'catalog');
exports.SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
exports.MAX_CITY_SLUG_LENGTH = 60;
const TRANSLITERATION_SOURCES = ['geonames', 'code-fallback', 'code-fallback-lowscore'];
const NAMED_URBAN_ZONES = new Set(['مشهد ثامن', 'یزد منطقه تاریخی']);
const SPACED_ZONE_SUFFIX = /\s+\d+$/;
const TRAILING_DIGIT = /\d$/;
class CatalogDatasetError extends Error {
    issues;
    constructor(issues) {
        super(`Catalog dataset is invalid:\n- ${issues.join('\n- ')}`);
        this.issues = issues;
        this.name = 'CatalogDatasetError';
    }
}
exports.CatalogDatasetError = CatalogDatasetError;
function readCatalogDatasetFiles(dataDir = exports.CATALOG_DATA_DIR) {
    return {
        manifest: readJson(dataDir, 'manifest.json'),
        categories: readJson(dataDir, 'categories.json'),
        makes: readJson(dataDir, 'makes.json'),
        bodyTypes: readJson(dataDir, 'body-types.json'),
        provinces: readJson(dataDir, 'provinces.json'),
        cities: readJson(dataDir, 'cities.json'),
    };
}
function loadCatalogDataset(dataDir = exports.CATALOG_DATA_DIR) {
    return validateCatalogDataset(readCatalogDatasetFiles(dataDir));
}
function readJson(dataDir, filename) {
    const path = (0, node_path_1.join)(dataDir, filename);
    let text;
    try {
        text = (0, node_fs_1.readFileSync)(path, 'utf8');
    }
    catch (error) {
        throw new CatalogDatasetError([
            `${filename}: cannot be read (${error instanceof Error ? error.message : String(error)})`,
        ]);
    }
    try {
        return JSON.parse(text);
    }
    catch (error) {
        throw new CatalogDatasetError([
            `${filename}: invalid JSON (${error instanceof Error ? error.message : String(error)})`,
        ]);
    }
}
function validateCatalogDataset(files) {
    const issues = [];
    const manifest = parseManifest(files.manifest, issues);
    const categories = parseCategories(files.categories, issues);
    const makes = parseMakes(files.makes, issues);
    const bodyTypes = parseBodyTypes(files.bodyTypes, issues);
    const provinces = parseProvinces(files.provinces, issues);
    const cities = parseCities(files.cities, issues);
    checkApprovedScope({ manifest, categories, makes, bodyTypes }, issues);
    checkExpectedCounts({ manifest, categories, makes, bodyTypes, provinces, cities }, issues);
    checkProvinces(provinces, issues);
    checkCities(cities, provinces, issues);
    if (issues.length > 0)
        throw new CatalogDatasetError(issues);
    return { manifest, categories, makes, bodyTypes, provinces, cities };
}
function parseManifest(raw, issues) {
    const root = asRecord(raw, 'manifest', issues);
    const expected = asRecord(root.expectedCounts, 'manifest.expectedCounts', issues);
    const cityTransliteration = asRecord(expected.cityTransliteration, 'manifest.expectedCounts.cityTransliteration', issues);
    const sourceRecords = asRecord(expected.sourceRecords, 'manifest.expectedCounts.sourceRecords', issues);
    const sources = asRecord(root.sources, 'manifest.sources', issues);
    const sci = asRecord(sources.sci, 'manifest.sources.sci', issues);
    const scope = asRecord(root.scope, 'manifest.scope', issues);
    const scopeMakesRaw = asRecord(scope.makes, 'manifest.scope.makes', issues);
    const scopeMakes = {};
    for (const [makeSlug, value] of Object.entries(scopeMakesRaw)) {
        scopeMakes[makeSlug] = asStringArray(value, `manifest.scope.makes.${makeSlug}`, issues);
    }
    const year = asRecord(root.yearSemantics, 'manifest.yearSemantics', issues);
    const frontendRange = asRecord(year.frontendRange, 'manifest.yearSemantics.frontendRange', issues);
    const backendRange = asRecord(year.backendRange, 'manifest.yearSemantics.backendRange', issues);
    const parsed = {
        datasetVersion: asString(root.datasetVersion, 'manifest.datasetVersion', issues, 60),
        approvedOn: asString(root.approvedOn, 'manifest.approvedOn', issues, 40),
        expectedCounts: {
            categories: asInteger(expected.categories, 'manifest.expectedCounts.categories', issues),
            makes: asInteger(expected.makes, 'manifest.expectedCounts.makes', issues),
            models: asInteger(expected.models, 'manifest.expectedCounts.models', issues),
            bodyTypes: asInteger(expected.bodyTypes, 'manifest.expectedCounts.bodyTypes', issues),
            provinces: asInteger(expected.provinces, 'manifest.expectedCounts.provinces', issues),
            cities: asInteger(expected.cities, 'manifest.expectedCounts.cities', issues),
            cityTransliteration: {
                geonames: asInteger(cityTransliteration.geonames, 'manifest.expectedCounts.cityTransliteration.geonames', issues),
                codeFallback: asInteger(cityTransliteration.codeFallback, 'manifest.expectedCounts.cityTransliteration.codeFallback', issues),
                duplicateNameGroups: asInteger(cityTransliteration.duplicateNameGroups, 'manifest.expectedCounts.cityTransliteration.duplicateNameGroups', issues),
                codeSuffixedSlugs: asInteger(cityTransliteration.codeSuffixedSlugs, 'manifest.expectedCounts.cityTransliteration.codeSuffixedSlugs', issues),
            },
            sourceRecords: {
                coderec5Rows: asInteger(sourceRecords.coderec5Rows, 'manifest.expectedCounts.sourceRecords.coderec5Rows', issues),
                excludedUrbanZones: asInteger(sourceRecords.excludedUrbanZones, 'manifest.expectedCounts.sourceRecords.excludedUrbanZones', issues),
                importedCities: asInteger(sourceRecords.importedCities, 'manifest.expectedCounts.sourceRecords.importedCities', issues),
            },
        },
        scope: {
            makes: scopeMakes,
            bodyTypes: asStringArray(scope.bodyTypes, 'manifest.scope.bodyTypes', issues),
        },
        sources: {
            sci: {
                title: asString(sci.title, 'manifest.sources.sci.title', issues, 200),
                pageUrl: asString(sci.pageUrl, 'manifest.sources.sci.pageUrl', issues, 500),
                fileUrl: asString(sci.fileUrl, 'manifest.sources.sci.fileUrl', issues, 500),
                filename: asString(sci.filename, 'manifest.sources.sci.filename', issues, 200),
                sha256: asString(sci.sha256, 'manifest.sources.sci.sha256', issues, 64),
                retrievedAt: asString(sci.retrievedAt, 'manifest.sources.sci.retrievedAt', issues, 40),
            },
        },
        yearSemantics: {
            label: asString(year.label, 'manifest.yearSemantics.label', issues, 120),
            helper: asString(year.helper, 'manifest.yearSemantics.helper', issues, 300),
            frontendRange: {
                min: asInteger(frontendRange.min, 'manifest.yearSemantics.frontendRange.min', issues),
                max: asInteger(frontendRange.max, 'manifest.yearSemantics.frontendRange.max', issues),
            },
            backendRange: {
                min: asInteger(backendRange.min, 'manifest.yearSemantics.backendRange.min', issues),
                max: asInteger(backendRange.max, 'manifest.yearSemantics.backendRange.max', issues),
                changed: asBoolean(backendRange.changed, 'manifest.yearSemantics.backendRange.changed', issues),
            },
        },
    };
    if (parsed.sources.sci.filename !== catalog_scope_1.SCI_WORKBOOK.filename) {
        issues.push(`manifest.sources.sci.filename must be ${catalog_scope_1.SCI_WORKBOOK.filename} (found ${parsed.sources.sci.filename})`);
    }
    if (parsed.sources.sci.fileUrl !== catalog_scope_1.SCI_WORKBOOK.fileUrl) {
        issues.push('manifest.sources.sci.fileUrl does not match the official SCI workbook URL');
    }
    if (parsed.sources.sci.sha256 !== catalog_scope_1.SCI_WORKBOOK.sha256) {
        issues.push('manifest.sources.sci.sha256 does not match the verified workbook hash');
    }
    if (parsed.sources.sci.retrievedAt !== catalog_scope_1.SCI_WORKBOOK.retrievedAt) {
        issues.push(`manifest.sources.sci.retrievedAt must be ${catalog_scope_1.SCI_WORKBOOK.retrievedAt} (found ${parsed.sources.sci.retrievedAt})`);
    }
    if (parsed.yearSemantics.label !== catalog_scope_1.YEAR_FIELD.label) {
        issues.push(`manifest.yearSemantics.label must be "${catalog_scope_1.YEAR_FIELD.label}"`);
    }
    if (parsed.yearSemantics.helper !== catalog_scope_1.YEAR_FIELD.helper) {
        issues.push('manifest.yearSemantics.helper does not match the documented contract');
    }
    if (parsed.yearSemantics.frontendRange.min !== catalog_scope_1.YEAR_FIELD.frontendRange.min ||
        parsed.yearSemantics.frontendRange.max !== catalog_scope_1.YEAR_FIELD.frontendRange.max) {
        issues.push('manifest.yearSemantics.frontendRange does not match the approved range');
    }
    if (parsed.yearSemantics.backendRange.min !== catalog_scope_1.YEAR_FIELD.backendRange.min ||
        parsed.yearSemantics.backendRange.max !== catalog_scope_1.YEAR_FIELD.backendRange.max ||
        parsed.yearSemantics.backendRange.changed) {
        issues.push('manifest.yearSemantics.backendRange must stay 1300–2100 and unchanged');
    }
    return parsed;
}
function parseCategories(raw, issues) {
    return asArray(raw, 'categories', issues).map((value, index) => {
        const path = `categories[${index}]`;
        const row = asRecord(value, path, issues);
        return {
            slug: asString(row.slug, `${path}.slug`, issues, 60),
            name: asString(row.name, `${path}.name`, issues, 80),
            nameEn: asString(row.nameEn, `${path}.nameEn`, issues, 80),
            sortOrder: asInteger(row.sortOrder, `${path}.sortOrder`, issues),
            isActive: asBoolean(row.isActive, `${path}.isActive`, issues),
        };
    });
}
function parseMakes(raw, issues) {
    return asArray(raw, 'makes', issues).map((value, index) => {
        const path = `makes[${index}]`;
        const row = asRecord(value, path, issues);
        const models = asArray(row.models, `${path}.models`, issues).map((modelValue, modelIndex) => {
            const modelPath = `${path}.models[${modelIndex}]`;
            const model = asRecord(modelValue, modelPath, issues);
            const parsed = {
                slug: asString(model.slug, `${modelPath}.slug`, issues, 80),
                name: asString(model.name, `${modelPath}.name`, issues, 100),
                nameEn: asString(model.nameEn, `${modelPath}.nameEn`, issues, 100),
                status: asString(model.status, `${modelPath}.status`, issues, 40),
            };
            if (model.notes !== undefined) {
                parsed.notes = asString(model.notes, `${modelPath}.notes`, issues, 400);
            }
            return parsed;
        });
        return {
            slug: asString(row.slug, `${path}.slug`, issues, 60),
            name: asString(row.name, `${path}.name`, issues, 80),
            nameEn: asString(row.nameEn, `${path}.nameEn`, issues, 80),
            isActive: asBoolean(row.isActive, `${path}.isActive`, issues),
            models,
        };
    });
}
function parseBodyTypes(raw, issues) {
    return asArray(raw, 'body-types', issues).map((value, index) => {
        const path = `bodyTypes[${index}]`;
        const row = asRecord(value, path, issues);
        return {
            slug: asString(row.slug, `${path}.slug`, issues, 40),
            name: asString(row.name, `${path}.name`, issues, 60),
            nameEn: asString(row.nameEn, `${path}.nameEn`, issues, 60),
            sortOrder: asInteger(row.sortOrder, `${path}.sortOrder`, issues),
            categorySlug: asString(row.categorySlug, `${path}.categorySlug`, issues, 60),
            isActive: asBoolean(row.isActive, `${path}.isActive`, issues),
            definition: asString(row.definition, `${path}.definition`, issues, 300),
        };
    });
}
function parseProvinces(raw, issues) {
    return asArray(raw, 'provinces', issues).map((value, index) => {
        const path = `provinces[${index}]`;
        const row = asRecord(value, path, issues);
        const province = {
            slug: asString(row.slug, `${path}.slug`, issues, 60),
            code: asString(row.code, `${path}.code`, issues, 2),
            name: asString(row.name, `${path}.name`, issues, 80),
            nameEn: asString(row.nameEn, `${path}.nameEn`, issues, 80),
        };
        if (row.sourceName !== undefined) {
            province.sourceName = asString(row.sourceName, `${path}.sourceName`, issues, 80);
        }
        return province;
    });
}
function parseCities(raw, issues) {
    return asArray(raw, 'cities', issues).map((value, index) => {
        const path = `cities[${index}]`;
        const row = asRecord(value, path, issues);
        const city = {
            provinceSlug: asString(row.provinceSlug, `${path}.provinceSlug`, issues, 60),
            code: asString(row.code, `${path}.code`, issues, 4),
            name: asString(row.name, `${path}.name`, issues, 80),
            slug: asString(row.slug, `${path}.slug`, issues, exports.MAX_CITY_SLUG_LENGTH),
            baseSlug: asString(row.baseSlug, `${path}.baseSlug`, issues, exports.MAX_CITY_SLUG_LENGTH),
            transliterationSource: asTransliterationSource(row.transliterationSource, `${path}.transliterationSource`, issues),
        };
        if (row.sourceName !== undefined) {
            city.sourceName = asString(row.sourceName, `${path}.sourceName`, issues, 80);
        }
        return city;
    });
}
function checkApprovedScope(input, issues) {
    const { manifest, categories, makes, bodyTypes } = input;
    const category = categories[0];
    if (categories.length === 1 && category) {
        if (category.slug !== catalog_scope_1.APPROVED_CATEGORY.slug) {
            issues.push(`categories[0].slug must be "${catalog_scope_1.APPROVED_CATEGORY.slug}"`);
        }
        if (category.name !== catalog_scope_1.APPROVED_CATEGORY.name) {
            issues.push(`categories[0].name must be "${catalog_scope_1.APPROVED_CATEGORY.name}"`);
        }
        if (category.sortOrder !== catalog_scope_1.APPROVED_CATEGORY.sortOrder) {
            issues.push(`categories[0].sortOrder must be ${catalog_scope_1.APPROVED_CATEGORY.sortOrder}`);
        }
        if (!category.isActive)
            issues.push('categories[0].isActive must be true');
    }
    compareStringSets('makes', makes.map((make) => make.slug), [...catalog_scope_1.APPROVED_MAKE_SLUGS], issues);
    for (const make of makes) {
        const approved = catalog_scope_1.APPROVED_MAKE_MODELS[make.slug];
        if (!approved)
            continue;
        compareStringSets(`makes.${make.slug}.models`, make.models.map((model) => model.slug), [...approved], issues);
        if (!make.isActive)
            issues.push(`makes.${make.slug}.isActive must be true`);
        for (const model of make.models) {
            if (model.status !== 'confirmed' && model.status !== 'legacy') {
                issues.push(`makes.${make.slug}.models.${model.slug}.status must be confirmed or legacy`);
            }
        }
    }
    compareStringSets('bodyTypes', bodyTypes.map((bodyType) => bodyType.slug), catalog_scope_1.APPROVED_BODY_TYPES.map((bodyType) => bodyType.slug), issues);
    for (const approved of catalog_scope_1.APPROVED_BODY_TYPES) {
        const row = bodyTypes.find((bodyType) => bodyType.slug === approved.slug);
        if (!row)
            continue;
        if (row.sortOrder !== approved.sortOrder) {
            issues.push(`bodyTypes.${approved.slug}.sortOrder must be ${approved.sortOrder}`);
        }
        if (row.categorySlug !== catalog_scope_1.APPROVED_CATEGORY.slug) {
            issues.push(`bodyTypes.${approved.slug}.categorySlug must be "${catalog_scope_1.APPROVED_CATEGORY.slug}"`);
        }
        if (!row.isActive)
            issues.push(`bodyTypes.${approved.slug}.isActive must be true`);
    }
    compareStringSets('manifest.scope.bodyTypes', manifest.scope.bodyTypes, [...catalog_scope_1.APPROVED_BODY_TYPES.map((bodyType) => bodyType.slug)], issues);
    compareStringSets('manifest.scope.makes', Object.keys(manifest.scope.makes), [...catalog_scope_1.APPROVED_MAKE_SLUGS], issues);
    for (const makeSlug of catalog_scope_1.APPROVED_MAKE_SLUGS) {
        const approved = catalog_scope_1.APPROVED_MAKE_MODELS[makeSlug] ?? [];
        const fromManifest = manifest.scope.makes[makeSlug];
        if (!fromManifest)
            continue;
        compareStringSets(`manifest.scope.makes.${makeSlug}`, fromManifest, [...approved], issues);
    }
    const approvedTotal = catalog_scope_1.APPROVED_MAKE_SLUGS.reduce((total, makeSlug) => total + (catalog_scope_1.APPROVED_MAKE_MODELS[makeSlug]?.length ?? 0), 0);
    if (approvedTotal !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.models) {
        issues.push(`approved model list totals ${approvedTotal}, expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS.models}`);
    }
}
function checkExpectedCounts(input, issues) {
    const { manifest } = input;
    const actual = {
        categories: input.categories.length,
        makes: input.makes.length,
        models: input.makes.reduce((total, make) => total + make.models.length, 0),
        bodyTypes: input.bodyTypes.length,
        provinces: input.provinces.length,
        cities: input.cities.length,
    };
    for (const key of [
        'categories',
        'makes',
        'models',
        'bodyTypes',
        'provinces',
        'cities',
    ]) {
        if (actual[key] !== catalog_scope_1.EXPECTED_CATALOG_COUNTS[key]) {
            issues.push(`${key}: expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS[key]}, found ${actual[key]}`);
        }
        if (manifest.expectedCounts[key] !== catalog_scope_1.EXPECTED_CATALOG_COUNTS[key]) {
            issues.push(`manifest.expectedCounts.${key} must be ${catalog_scope_1.EXPECTED_CATALOG_COUNTS[key]} (found ${manifest.expectedCounts[key]})`);
        }
    }
    const geonames = input.cities.filter((city) => city.transliterationSource === 'geonames').length;
    const fallback = input.cities.length - geonames;
    if (manifest.expectedCounts.cityTransliteration.geonames !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.geonamesSlugs) {
        issues.push('manifest.expectedCounts.cityTransliteration.geonames does not match the approved count');
    }
    if (manifest.expectedCounts.cityTransliteration.codeFallback !==
        catalog_scope_1.EXPECTED_CATALOG_COUNTS.codeFallbackSlugs) {
        issues.push('manifest.expectedCounts.cityTransliteration.codeFallback does not match the approved count');
    }
    if (geonames !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.geonamesSlugs) {
        issues.push(`GeoNames transliterations: expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS.geonamesSlugs}, found ${geonames}`);
    }
    if (fallback !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.codeFallbackSlugs) {
        issues.push(`code-fallback slugs: expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS.codeFallbackSlugs}, found ${fallback}`);
    }
    const { coderec5Rows, excludedUrbanZones, importedCities } = manifest.expectedCounts.sourceRecords;
    if (coderec5Rows - excludedUrbanZones !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.cities) {
        issues.push('manifest source records do not reconcile to 1,459 cities');
    }
    if (importedCities !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.cities) {
        issues.push('manifest.expectedCounts.sourceRecords.importedCities must be 1459');
    }
}
function checkProvinces(provinces, issues) {
    const slugs = new Set();
    const codes = new Set();
    for (const province of provinces) {
        if (!exports.SLUG_PATTERN.test(province.slug))
            issues.push(`province "${province.slug}": invalid slug`);
        if (!/^\d{2}$/.test(province.code)) {
            issues.push(`province "${province.slug}": code must be two digits (found "${province.code}")`);
        }
        if (slugs.has(province.slug))
            issues.push(`province slug "${province.slug}" is duplicated`);
        if (codes.has(province.code))
            issues.push(`province code "${province.code}" is duplicated`);
        slugs.add(province.slug);
        codes.add(province.code);
    }
}
function checkCities(cities, provinces, issues) {
    const provinceSlugs = new Set(provinces.map((province) => province.slug));
    const codes = new Set();
    const provinceSlugKeys = new Set();
    const baseGroups = new Map();
    const citiesPerProvince = new Map();
    for (const city of cities) {
        const label = `${city.provinceSlug}/${city.code} "${city.name}"`;
        if (!exports.SLUG_PATTERN.test(city.slug))
            issues.push(`${label}: invalid slug "${city.slug}"`);
        if (city.slug.length > exports.MAX_CITY_SLUG_LENGTH) {
            issues.push(`${label}: slug exceeds ${exports.MAX_CITY_SLUG_LENGTH} characters`);
        }
        if (!/^\d{4}$/.test(city.code)) {
            issues.push(`${label}: city code must be four digits (found "${city.code}")`);
        }
        if (!provinceSlugs.has(city.provinceSlug)) {
            issues.push(`${label}: unknown province "${city.provinceSlug}"`);
        }
        if (city.name.length === 0)
            issues.push(`${label}: name must not be empty`);
        if (SPACED_ZONE_SUFFIX.test(city.name) || TRAILING_DIGIT.test(city.name)) {
            issues.push(`${label}: looks like an SCI urban zone, not a city`);
        }
        if (NAMED_URBAN_ZONES.has(city.name)) {
            issues.push(`${label}: named SCI urban zone must not be imported as a city`);
        }
        if (codes.has(city.code))
            issues.push(`${label}: city code is duplicated`);
        codes.add(city.code);
        const provinceSlugKey = `${city.provinceSlug}\u0000${city.slug}`;
        if (provinceSlugKeys.has(provinceSlugKey)) {
            issues.push(`${label}: slug "${city.slug}" is duplicated inside the province`);
        }
        provinceSlugKeys.add(provinceSlugKey);
        citiesPerProvince.set(city.provinceSlug, (citiesPerProvince.get(city.provinceSlug) ?? 0) + 1);
        const groupKey = `${city.provinceSlug}\u0000${city.baseSlug}`;
        baseGroups.set(groupKey, (baseGroups.get(groupKey) ?? 0) + 1);
    }
    let suffixed = 0;
    let duplicateGroups = 0;
    for (const [groupKey, size] of baseGroups) {
        if (size > 1)
            duplicateGroups += 1;
        const [provinceSlug, baseSlug] = groupKey.split('\u0000');
        for (const city of cities) {
            if (city.provinceSlug !== provinceSlug || city.baseSlug !== baseSlug)
                continue;
            const expectedSlug = size > 1 ? `${baseSlug}-${city.code}` : baseSlug;
            if (city.slug !== expectedSlug) {
                issues.push(`${city.provinceSlug}/${city.code}: slug must be "${expectedSlug}" (found "${city.slug}")`);
            }
            if (size > 1)
                suffixed += 1;
        }
    }
    if (duplicateGroups !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.duplicateNameGroups) {
        issues.push(`duplicate-name groups: expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS.duplicateNameGroups}, found ${duplicateGroups}`);
    }
    if (suffixed !== catalog_scope_1.EXPECTED_CATALOG_COUNTS.codeSuffixedSlugs) {
        issues.push(`code-suffixed slugs: expected ${catalog_scope_1.EXPECTED_CATALOG_COUNTS.codeSuffixedSlugs}, found ${suffixed}`);
    }
    for (const province of provinces) {
        if (!citiesPerProvince.has(province.slug)) {
            issues.push(`province "${province.slug}" has no cities`);
        }
    }
}
function asRecord(value, path, issues) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        issues.push(`${path} must be an object`);
        return {};
    }
    return value;
}
function asArray(value, path, issues) {
    if (!Array.isArray(value)) {
        issues.push(`${path} must be an array`);
        return [];
    }
    return value;
}
function asString(value, path, issues, maxLength) {
    if (typeof value !== 'string') {
        issues.push(`${path} must be a string`);
        return '';
    }
    if (value.trim().length === 0)
        issues.push(`${path} must not be empty`);
    if (value.length > maxLength)
        issues.push(`${path} exceeds ${maxLength} characters`);
    return value;
}
function asInteger(value, path, issues) {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
        issues.push(`${path} must be an integer`);
        return 0;
    }
    return value;
}
function asBoolean(value, path, issues) {
    if (typeof value !== 'boolean') {
        issues.push(`${path} must be true or false`);
        return false;
    }
    return value;
}
function asStringArray(value, path, issues) {
    const rows = asArray(value, path, issues);
    return rows.map((row, index) => {
        if (typeof row !== 'string') {
            issues.push(`${path}[${index}] must be a string`);
            return '';
        }
        return row;
    });
}
function asTransliterationSource(value, path, issues) {
    if (typeof value !== 'string' ||
        !TRANSLITERATION_SOURCES.includes(value)) {
        issues.push(`${path} must be one of ${TRANSLITERATION_SOURCES.join(', ')}`);
        return 'code-fallback';
    }
    return value;
}
function compareStringSets(label, actual, expected, issues) {
    const actualSet = new Set(actual);
    const expectedSet = new Set(expected);
    const missing = [...expectedSet].filter((item) => !actualSet.has(item)).sort();
    const unexpected = [...actualSet].filter((item) => !expectedSet.has(item)).sort();
    if (missing.length > 0)
        issues.push(`${label}: missing ${missing.join(', ')}`);
    if (unexpected.length > 0)
        issues.push(`${label}: unexpected ${unexpected.join(', ')}`);
    if (actualSet.size !== actual.length)
        issues.push(`${label}: contains duplicate entries`);
}
//# sourceMappingURL=catalog.dataset.js.map