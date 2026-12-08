import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import {
  APPROVED_BODY_TYPES,
  APPROVED_CATEGORY,
  APPROVED_MAKE_MODELS,
  APPROVED_MAKE_SLUGS,
  EXPECTED_CATALOG_COUNTS,
  SCI_WORKBOOK,
  YEAR_FIELD,
} from './catalog.scope';

/**
 * Repository-tracked marketplace catalog dataset.
 *
 * The JSON files under `data/catalog` are the single source of truth for the
 * bootstrap import. Nothing here touches the database or the network: loading
 * and validation are pure file reads, so the dataset can be audited in tests.
 */

export const CATALOG_DATA_DIR = resolve(__dirname, '..', '..', 'data', 'catalog');

/** Same pattern the admin DTOs enforce for categories, makes, provinces and cities. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_CITY_SLUG_LENGTH = 60;

const TRANSLITERATION_SOURCES = ['geonames', 'code-fallback', 'code-fallback-lowscore'] as const;

export type TransliterationSource = (typeof TRANSLITERATION_SOURCES)[number];

const NAMED_URBAN_ZONES = new Set(['مشهد ثامن', 'یزد منطقه تاریخی']);
const SPACED_ZONE_SUFFIX = /\s+\d+$/;
const TRAILING_DIGIT = /\d$/;

export interface CatalogCategory {
  slug: string;
  name: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CatalogModel {
  slug: string;
  name: string;
  nameEn: string;
  status: string;
  notes?: string;
}

export interface CatalogMake {
  slug: string;
  name: string;
  nameEn: string;
  isActive: boolean;
  models: CatalogModel[];
}

export interface CatalogBodyType {
  slug: string;
  name: string;
  nameEn: string;
  sortOrder: number;
  categorySlug: string;
  isActive: boolean;
  definition: string;
}

export interface CatalogProvince {
  slug: string;
  code: string;
  name: string;
  nameEn: string;
  sourceName?: string;
}

export interface CatalogCity {
  provinceSlug: string;
  code: string;
  name: string;
  slug: string;
  baseSlug: string;
  transliterationSource: TransliterationSource;
  sourceName?: string;
}

export interface CatalogManifest {
  datasetVersion: string;
  approvedOn: string;
  expectedCounts: {
    categories: number;
    makes: number;
    models: number;
    bodyTypes: number;
    provinces: number;
    cities: number;
    cityTransliteration: {
      geonames: number;
      codeFallback: number;
      duplicateNameGroups: number;
      codeSuffixedSlugs: number;
    };
    sourceRecords: {
      coderec5Rows: number;
      excludedUrbanZones: number;
      importedCities: number;
    };
  };
  scope: {
    makes: Record<string, string[]>;
    bodyTypes: string[];
  };
  sources: {
    sci: {
      title: string;
      pageUrl: string;
      fileUrl: string;
      filename: string;
      sha256: string;
      retrievedAt: string;
    };
  };
  yearSemantics: {
    label: string;
    helper: string;
    frontendRange: { min: number; max: number };
    backendRange: { min: number; max: number; changed: boolean };
  };
}

export interface CatalogDataset {
  manifest: CatalogManifest;
  categories: CatalogCategory[];
  makes: CatalogMake[];
  bodyTypes: CatalogBodyType[];
  provinces: CatalogProvince[];
  cities: CatalogCity[];
}

/** Raw, unvalidated file contents. `validateCatalogDataset` accepts these. */
export interface CatalogDatasetFiles {
  manifest: unknown;
  categories: unknown;
  makes: unknown;
  bodyTypes: unknown;
  provinces: unknown;
  cities: unknown;
}

export class CatalogDatasetError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`Catalog dataset is invalid:\n- ${issues.join('\n- ')}`);
    this.name = 'CatalogDatasetError';
  }
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export function readCatalogDatasetFiles(dataDir: string = CATALOG_DATA_DIR): CatalogDatasetFiles {
  return {
    manifest: readJson(dataDir, 'manifest.json'),
    categories: readJson(dataDir, 'categories.json'),
    makes: readJson(dataDir, 'makes.json'),
    bodyTypes: readJson(dataDir, 'body-types.json'),
    provinces: readJson(dataDir, 'provinces.json'),
    cities: readJson(dataDir, 'cities.json'),
  };
}

export function loadCatalogDataset(dataDir: string = CATALOG_DATA_DIR): CatalogDataset {
  return validateCatalogDataset(readCatalogDatasetFiles(dataDir));
}

function readJson(dataDir: string, filename: string): unknown {
  const path = join(dataDir, filename);
  let text: string;

  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new CatalogDatasetError([
      `${filename}: cannot be read (${error instanceof Error ? error.message : String(error)})`,
    ]);
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new CatalogDatasetError([
      `${filename}: invalid JSON (${error instanceof Error ? error.message : String(error)})`,
    ]);
  }
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Validates the complete dataset and returns it typed.
 *
 * Everything that can be wrong without a database is checked here: approved
 * scope, counts, slug rules, natural-key uniqueness, parent references,
 * deterministic slug derivation, and exclusion of the SCI urban zones.
 */
export function validateCatalogDataset(files: CatalogDatasetFiles): CatalogDataset {
  const issues: string[] = [];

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

  if (issues.length > 0) throw new CatalogDatasetError(issues);

  return { manifest, categories, makes, bodyTypes, provinces, cities };
}

function parseManifest(raw: unknown, issues: string[]): CatalogManifest {
  const root = asRecord(raw, 'manifest', issues);
  const expected = asRecord(root.expectedCounts, 'manifest.expectedCounts', issues);
  const cityTransliteration = asRecord(
    expected.cityTransliteration,
    'manifest.expectedCounts.cityTransliteration',
    issues,
  );
  const sourceRecords = asRecord(
    expected.sourceRecords,
    'manifest.expectedCounts.sourceRecords',
    issues,
  );
  const sources = asRecord(root.sources, 'manifest.sources', issues);
  const sci = asRecord(sources.sci, 'manifest.sources.sci', issues);
  const scope = asRecord(root.scope, 'manifest.scope', issues);
  const scopeMakesRaw = asRecord(scope.makes, 'manifest.scope.makes', issues);
  const scopeMakes: Record<string, string[]> = {};
  for (const [makeSlug, value] of Object.entries(scopeMakesRaw)) {
    scopeMakes[makeSlug] = asStringArray(value, `manifest.scope.makes.${makeSlug}`, issues);
  }
  const year = asRecord(root.yearSemantics, 'manifest.yearSemantics', issues);
  const frontendRange = asRecord(
    year.frontendRange,
    'manifest.yearSemantics.frontendRange',
    issues,
  );
  const backendRange = asRecord(year.backendRange, 'manifest.yearSemantics.backendRange', issues);

  const parsed: CatalogManifest = {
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
        geonames: asInteger(
          cityTransliteration.geonames,
          'manifest.expectedCounts.cityTransliteration.geonames',
          issues,
        ),
        codeFallback: asInteger(
          cityTransliteration.codeFallback,
          'manifest.expectedCounts.cityTransliteration.codeFallback',
          issues,
        ),
        duplicateNameGroups: asInteger(
          cityTransliteration.duplicateNameGroups,
          'manifest.expectedCounts.cityTransliteration.duplicateNameGroups',
          issues,
        ),
        codeSuffixedSlugs: asInteger(
          cityTransliteration.codeSuffixedSlugs,
          'manifest.expectedCounts.cityTransliteration.codeSuffixedSlugs',
          issues,
        ),
      },
      sourceRecords: {
        coderec5Rows: asInteger(
          sourceRecords.coderec5Rows,
          'manifest.expectedCounts.sourceRecords.coderec5Rows',
          issues,
        ),
        excludedUrbanZones: asInteger(
          sourceRecords.excludedUrbanZones,
          'manifest.expectedCounts.sourceRecords.excludedUrbanZones',
          issues,
        ),
        importedCities: asInteger(
          sourceRecords.importedCities,
          'manifest.expectedCounts.sourceRecords.importedCities',
          issues,
        ),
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
        changed: asBoolean(
          backendRange.changed,
          'manifest.yearSemantics.backendRange.changed',
          issues,
        ),
      },
    },
  };

  // Provenance is pinned: a swapped workbook would otherwise go unnoticed.
  if (parsed.sources.sci.filename !== SCI_WORKBOOK.filename) {
    issues.push(
      `manifest.sources.sci.filename must be ${SCI_WORKBOOK.filename} (found ${parsed.sources.sci.filename})`,
    );
  }
  if (parsed.sources.sci.fileUrl !== SCI_WORKBOOK.fileUrl) {
    issues.push('manifest.sources.sci.fileUrl does not match the official SCI workbook URL');
  }
  if (parsed.sources.sci.sha256 !== SCI_WORKBOOK.sha256) {
    issues.push('manifest.sources.sci.sha256 does not match the verified workbook hash');
  }
  if (parsed.sources.sci.retrievedAt !== SCI_WORKBOOK.retrievedAt) {
    issues.push(
      `manifest.sources.sci.retrievedAt must be ${SCI_WORKBOOK.retrievedAt} (found ${parsed.sources.sci.retrievedAt})`,
    );
  }

  if (parsed.yearSemantics.label !== YEAR_FIELD.label) {
    issues.push(`manifest.yearSemantics.label must be "${YEAR_FIELD.label}"`);
  }
  if (parsed.yearSemantics.helper !== YEAR_FIELD.helper) {
    issues.push('manifest.yearSemantics.helper does not match the documented contract');
  }
  if (
    parsed.yearSemantics.frontendRange.min !== YEAR_FIELD.frontendRange.min ||
    parsed.yearSemantics.frontendRange.max !== YEAR_FIELD.frontendRange.max
  ) {
    issues.push('manifest.yearSemantics.frontendRange does not match the approved range');
  }
  if (
    parsed.yearSemantics.backendRange.min !== YEAR_FIELD.backendRange.min ||
    parsed.yearSemantics.backendRange.max !== YEAR_FIELD.backendRange.max ||
    parsed.yearSemantics.backendRange.changed
  ) {
    issues.push('manifest.yearSemantics.backendRange must stay 1300–2100 and unchanged');
  }

  return parsed;
}

function parseCategories(raw: unknown, issues: string[]): CatalogCategory[] {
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

function parseMakes(raw: unknown, issues: string[]): CatalogMake[] {
  return asArray(raw, 'makes', issues).map((value, index) => {
    const path = `makes[${index}]`;
    const row = asRecord(value, path, issues);
    const models = asArray(row.models, `${path}.models`, issues).map((modelValue, modelIndex) => {
      const modelPath = `${path}.models[${modelIndex}]`;
      const model = asRecord(modelValue, modelPath, issues);
      const parsed: CatalogModel = {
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

function parseBodyTypes(raw: unknown, issues: string[]): CatalogBodyType[] {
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

function parseProvinces(raw: unknown, issues: string[]): CatalogProvince[] {
  return asArray(raw, 'provinces', issues).map((value, index) => {
    const path = `provinces[${index}]`;
    const row = asRecord(value, path, issues);
    const province: CatalogProvince = {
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

function parseCities(raw: unknown, issues: string[]): CatalogCity[] {
  return asArray(raw, 'cities', issues).map((value, index) => {
    const path = `cities[${index}]`;
    const row = asRecord(value, path, issues);
    const city: CatalogCity = {
      provinceSlug: asString(row.provinceSlug, `${path}.provinceSlug`, issues, 60),
      code: asString(row.code, `${path}.code`, issues, 4),
      name: asString(row.name, `${path}.name`, issues, 80),
      slug: asString(row.slug, `${path}.slug`, issues, MAX_CITY_SLUG_LENGTH),
      baseSlug: asString(row.baseSlug, `${path}.baseSlug`, issues, MAX_CITY_SLUG_LENGTH),
      transliterationSource: asTransliterationSource(
        row.transliterationSource,
        `${path}.transliterationSource`,
        issues,
      ),
    };
    if (row.sourceName !== undefined) {
      city.sourceName = asString(row.sourceName, `${path}.sourceName`, issues, 80);
    }
    return city;
  });
}

function checkApprovedScope(
  input: {
    manifest: CatalogManifest;
    categories: CatalogCategory[];
    makes: CatalogMake[];
    bodyTypes: CatalogBodyType[];
  },
  issues: string[],
): void {
  const { manifest, categories, makes, bodyTypes } = input;

  const category = categories[0];
  if (categories.length === 1 && category) {
    if (category.slug !== APPROVED_CATEGORY.slug) {
      issues.push(`categories[0].slug must be "${APPROVED_CATEGORY.slug}"`);
    }
    if (category.name !== APPROVED_CATEGORY.name) {
      issues.push(`categories[0].name must be "${APPROVED_CATEGORY.name}"`);
    }
    if (category.sortOrder !== APPROVED_CATEGORY.sortOrder) {
      issues.push(`categories[0].sortOrder must be ${APPROVED_CATEGORY.sortOrder}`);
    }
    if (!category.isActive) issues.push('categories[0].isActive must be true');
  }

  compareStringSets(
    'makes',
    makes.map((make) => make.slug),
    [...APPROVED_MAKE_SLUGS],
    issues,
  );

  for (const make of makes) {
    const approved = APPROVED_MAKE_MODELS[make.slug];
    if (!approved) continue;
    compareStringSets(
      `makes.${make.slug}.models`,
      make.models.map((model) => model.slug),
      [...approved],
      issues,
    );
    if (!make.isActive) issues.push(`makes.${make.slug}.isActive must be true`);
    for (const model of make.models) {
      if (model.status !== 'confirmed' && model.status !== 'legacy') {
        issues.push(`makes.${make.slug}.models.${model.slug}.status must be confirmed or legacy`);
      }
    }
  }

  compareStringSets(
    'bodyTypes',
    bodyTypes.map((bodyType) => bodyType.slug),
    APPROVED_BODY_TYPES.map((bodyType) => bodyType.slug),
    issues,
  );

  for (const approved of APPROVED_BODY_TYPES) {
    const row = bodyTypes.find((bodyType) => bodyType.slug === approved.slug);
    if (!row) continue;
    if (row.sortOrder !== approved.sortOrder) {
      issues.push(`bodyTypes.${approved.slug}.sortOrder must be ${approved.sortOrder}`);
    }
    if (row.categorySlug !== APPROVED_CATEGORY.slug) {
      issues.push(`bodyTypes.${approved.slug}.categorySlug must be "${APPROVED_CATEGORY.slug}"`);
    }
    if (!row.isActive) issues.push(`bodyTypes.${approved.slug}.isActive must be true`);
  }

  // Manifest scope must agree with the code constants and with the files.
  compareStringSets(
    'manifest.scope.bodyTypes',
    manifest.scope.bodyTypes,
    [...APPROVED_BODY_TYPES.map((bodyType) => bodyType.slug)],
    issues,
  );
  compareStringSets(
    'manifest.scope.makes',
    Object.keys(manifest.scope.makes),
    [...APPROVED_MAKE_SLUGS],
    issues,
  );
  for (const makeSlug of APPROVED_MAKE_SLUGS) {
    const approved = APPROVED_MAKE_MODELS[makeSlug] ?? [];
    const fromManifest = manifest.scope.makes[makeSlug];
    if (!fromManifest) continue;
    compareStringSets(`manifest.scope.makes.${makeSlug}`, fromManifest, [...approved], issues);
  }

  const approvedTotal = APPROVED_MAKE_SLUGS.reduce(
    (total, makeSlug) => total + (APPROVED_MAKE_MODELS[makeSlug]?.length ?? 0),
    0,
  );
  if (approvedTotal !== EXPECTED_CATALOG_COUNTS.models) {
    issues.push(
      `approved model list totals ${approvedTotal}, expected ${EXPECTED_CATALOG_COUNTS.models}`,
    );
  }
}

function checkExpectedCounts(
  input: {
    manifest: CatalogManifest;
    categories: CatalogCategory[];
    makes: CatalogMake[];
    bodyTypes: CatalogBodyType[];
    provinces: CatalogProvince[];
    cities: CatalogCity[];
  },
  issues: string[],
): void {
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
  ] as const) {
    if (actual[key] !== EXPECTED_CATALOG_COUNTS[key]) {
      issues.push(`${key}: expected ${EXPECTED_CATALOG_COUNTS[key]}, found ${actual[key]}`);
    }
    if (manifest.expectedCounts[key] !== EXPECTED_CATALOG_COUNTS[key]) {
      issues.push(
        `manifest.expectedCounts.${key} must be ${EXPECTED_CATALOG_COUNTS[key]} (found ${manifest.expectedCounts[key]})`,
      );
    }
  }

  const geonames = input.cities.filter((city) => city.transliterationSource === 'geonames').length;
  const fallback = input.cities.length - geonames;
  if (
    manifest.expectedCounts.cityTransliteration.geonames !== EXPECTED_CATALOG_COUNTS.geonamesSlugs
  ) {
    issues.push(
      'manifest.expectedCounts.cityTransliteration.geonames does not match the approved count',
    );
  }
  if (
    manifest.expectedCounts.cityTransliteration.codeFallback !==
    EXPECTED_CATALOG_COUNTS.codeFallbackSlugs
  ) {
    issues.push(
      'manifest.expectedCounts.cityTransliteration.codeFallback does not match the approved count',
    );
  }
  if (geonames !== EXPECTED_CATALOG_COUNTS.geonamesSlugs) {
    issues.push(
      `GeoNames transliterations: expected ${EXPECTED_CATALOG_COUNTS.geonamesSlugs}, found ${geonames}`,
    );
  }
  if (fallback !== EXPECTED_CATALOG_COUNTS.codeFallbackSlugs) {
    issues.push(
      `code-fallback slugs: expected ${EXPECTED_CATALOG_COUNTS.codeFallbackSlugs}, found ${fallback}`,
    );
  }

  const { coderec5Rows, excludedUrbanZones, importedCities } =
    manifest.expectedCounts.sourceRecords;
  if (coderec5Rows - excludedUrbanZones !== EXPECTED_CATALOG_COUNTS.cities) {
    issues.push('manifest source records do not reconcile to 1,459 cities');
  }
  if (importedCities !== EXPECTED_CATALOG_COUNTS.cities) {
    issues.push('manifest.expectedCounts.sourceRecords.importedCities must be 1459');
  }
}

function checkProvinces(provinces: CatalogProvince[], issues: string[]): void {
  const slugs = new Set<string>();
  const codes = new Set<string>();

  for (const province of provinces) {
    if (!SLUG_PATTERN.test(province.slug)) issues.push(`province "${province.slug}": invalid slug`);
    if (!/^\d{2}$/.test(province.code)) {
      issues.push(
        `province "${province.slug}": code must be two digits (found "${province.code}")`,
      );
    }
    if (slugs.has(province.slug)) issues.push(`province slug "${province.slug}" is duplicated`);
    if (codes.has(province.code)) issues.push(`province code "${province.code}" is duplicated`);
    slugs.add(province.slug);
    codes.add(province.code);
  }
}

function checkCities(cities: CatalogCity[], provinces: CatalogProvince[], issues: string[]): void {
  const provinceSlugs = new Set(provinces.map((province) => province.slug));
  const codes = new Set<string>();
  const provinceSlugKeys = new Set<string>();
  const baseGroups = new Map<string, number>();
  const citiesPerProvince = new Map<string, number>();

  for (const city of cities) {
    const label = `${city.provinceSlug}/${city.code} "${city.name}"`;

    if (!SLUG_PATTERN.test(city.slug)) issues.push(`${label}: invalid slug "${city.slug}"`);
    if (city.slug.length > MAX_CITY_SLUG_LENGTH) {
      issues.push(`${label}: slug exceeds ${MAX_CITY_SLUG_LENGTH} characters`);
    }
    if (!/^\d{4}$/.test(city.code)) {
      issues.push(`${label}: city code must be four digits (found "${city.code}")`);
    }
    if (!provinceSlugs.has(city.provinceSlug)) {
      issues.push(`${label}: unknown province "${city.provinceSlug}"`);
    }
    if (city.name.length === 0) issues.push(`${label}: name must not be empty`);

    if (SPACED_ZONE_SUFFIX.test(city.name) || TRAILING_DIGIT.test(city.name)) {
      issues.push(`${label}: looks like an SCI urban zone, not a city`);
    }
    if (NAMED_URBAN_ZONES.has(city.name)) {
      issues.push(`${label}: named SCI urban zone must not be imported as a city`);
    }

    if (codes.has(city.code)) issues.push(`${label}: city code is duplicated`);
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

  // Slug derivation is deterministic: a collision group is suffixed with the
  // official city code for every member, everything else keeps its base slug.
  let suffixed = 0;
  let duplicateGroups = 0;
  for (const [groupKey, size] of baseGroups) {
    if (size > 1) duplicateGroups += 1;
    const [provinceSlug, baseSlug] = groupKey.split('\u0000');
    for (const city of cities) {
      if (city.provinceSlug !== provinceSlug || city.baseSlug !== baseSlug) continue;
      const expectedSlug = size > 1 ? `${baseSlug}-${city.code}` : baseSlug;
      if (city.slug !== expectedSlug) {
        issues.push(
          `${city.provinceSlug}/${city.code}: slug must be "${expectedSlug}" (found "${city.slug}")`,
        );
      }
      if (size > 1) suffixed += 1;
    }
  }

  if (duplicateGroups !== EXPECTED_CATALOG_COUNTS.duplicateNameGroups) {
    issues.push(
      `duplicate-name groups: expected ${EXPECTED_CATALOG_COUNTS.duplicateNameGroups}, found ${duplicateGroups}`,
    );
  }
  if (suffixed !== EXPECTED_CATALOG_COUNTS.codeSuffixedSlugs) {
    issues.push(
      `code-suffixed slugs: expected ${EXPECTED_CATALOG_COUNTS.codeSuffixedSlugs}, found ${suffixed}`,
    );
  }

  for (const province of provinces) {
    if (!citiesPerProvince.has(province.slug)) {
      issues.push(`province "${province.slug}" has no cities`);
    }
  }
}

// ---------------------------------------------------------------------------
// Small validation helpers
// ---------------------------------------------------------------------------

function asRecord(value: unknown, path: string, issues: string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    issues.push(`${path} must be an object`);
    return {};
  }
  return value as Record<string, unknown>;
}

function asArray(value: unknown, path: string, issues: string[]): unknown[] {
  if (!Array.isArray(value)) {
    issues.push(`${path} must be an array`);
    return [];
  }
  return value;
}

function asString(value: unknown, path: string, issues: string[], maxLength: number): string {
  if (typeof value !== 'string') {
    issues.push(`${path} must be a string`);
    return '';
  }
  if (value.trim().length === 0) issues.push(`${path} must not be empty`);
  if (value.length > maxLength) issues.push(`${path} exceeds ${maxLength} characters`);
  return value;
}

function asInteger(value: unknown, path: string, issues: string[]): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    issues.push(`${path} must be an integer`);
    return 0;
  }
  return value;
}

function asBoolean(value: unknown, path: string, issues: string[]): boolean {
  if (typeof value !== 'boolean') {
    issues.push(`${path} must be true or false`);
    return false;
  }
  return value;
}

function asStringArray(value: unknown, path: string, issues: string[]): string[] {
  const rows = asArray(value, path, issues);
  return rows.map((row, index) => {
    if (typeof row !== 'string') {
      issues.push(`${path}[${index}] must be a string`);
      return '';
    }
    return row;
  });
}

function asTransliterationSource(
  value: unknown,
  path: string,
  issues: string[],
): TransliterationSource {
  if (
    typeof value !== 'string' ||
    !TRANSLITERATION_SOURCES.includes(value as TransliterationSource)
  ) {
    issues.push(`${path} must be one of ${TRANSLITERATION_SOURCES.join(', ')}`);
    return 'code-fallback';
  }
  return value as TransliterationSource;
}

function compareStringSets(
  label: string,
  actual: readonly string[],
  expected: readonly string[],
  issues: string[],
): void {
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  const missing = [...expectedSet].filter((item) => !actualSet.has(item)).sort();
  const unexpected = [...actualSet].filter((item) => !expectedSet.has(item)).sort();
  if (missing.length > 0) issues.push(`${label}: missing ${missing.join(', ')}`);
  if (unexpected.length > 0) issues.push(`${label}: unexpected ${unexpected.join(', ')}`);
  if (actualSet.size !== actual.length) issues.push(`${label}: contains duplicate entries`);
}
