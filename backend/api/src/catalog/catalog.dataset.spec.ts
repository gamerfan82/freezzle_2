import {
  CatalogDatasetError,
  MAX_CITY_SLUG_LENGTH,
  SLUG_PATTERN,
  loadCatalogDataset,
  readCatalogDatasetFiles,
  validateCatalogDataset,
  type CatalogDatasetFiles,
} from './catalog.dataset';
import {
  APPROVED_BODY_TYPES,
  APPROVED_CATEGORY,
  APPROVED_MAKE_MODELS,
  EXPECTED_CATALOG_COUNTS,
  SCI_WORKBOOK,
  YEAR_FIELD,
} from './catalog.scope';

/**
 * Dataset-only checks (no database). These are the audit tests for the
 * committed catalog files: scope, counts, slug policy and provenance.
 */

const dataset = loadCatalogDataset();

function mutated(edit: (files: CatalogDatasetFiles) => void): CatalogDatasetFiles {
  const files = readCatalogDatasetFiles();
  edit(files);
  return files;
}

function issuesOf(files: CatalogDatasetFiles): string[] {
  try {
    validateCatalogDataset(files);
  } catch (error) {
    if (error instanceof CatalogDatasetError) return [...error.issues];
    throw error;
  }
  return [];
}

describe('catalog manifest', () => {
  it('declares the approved dataset version and entity counts', () => {
    expect(dataset.manifest.datasetVersion).toBe('2026-11-18.p4-04.6');
    expect(dataset.manifest.expectedCounts).toMatchObject({
      categories: 1,
      makes: 3,
      models: 16,
      bodyTypes: 8,
      provinces: 31,
      cities: 1459,
      cityTransliteration: {
        geonames: 1206,
        codeFallback: 253,
        duplicateNameGroups: 3,
        codeSuffixedSlugs: 6,
      },
      sourceRecords: { coderec5Rows: 1672, excludedUrbanZones: 213, importedCities: 1459 },
    });
  });

  it('pins the official SCI workbook provenance', () => {
    expect(dataset.manifest.sources.sci).toMatchObject({
      filename: SCI_WORKBOOK.filename,
      fileUrl: SCI_WORKBOOK.fileUrl,
      sha256: SCI_WORKBOOK.sha256,
      retrievedAt: SCI_WORKBOOK.retrievedAt,
    });
    expect(dataset.manifest.sources.sci.sha256).toBe(
      'e58107e6d478366f98042c3f25b2f27032363976f0ce25dab91fc55ea03ad1df',
    );
  });

  it('documents the Gregorian year contract without changing the backend range', () => {
    expect(dataset.manifest.yearSemantics).toEqual({
      label: YEAR_FIELD.label,
      helper: YEAR_FIELD.helper,
      frontendRange: { min: 1950, max: 2027 },
      backendRange: { min: 1300, max: 2100, changed: false },
    });
  });
});

describe('approved scope', () => {
  it('contains exactly one passenger-car category', () => {
    expect(dataset.categories).toEqual([
      {
        slug: APPROVED_CATEGORY.slug,
        name: APPROVED_CATEGORY.name,
        nameEn: 'Passenger Car',
        sortOrder: APPROVED_CATEGORY.sortOrder,
        isActive: true,
      },
    ]);
  });

  it('contains exactly the three approved makes and sixteen models', () => {
    expect(dataset.makes.map((make) => make.slug).sort()).toEqual([
      'iran-khodro',
      'peugeot',
      'saipa',
    ]);

    for (const make of dataset.makes) {
      expect(make.models.map((model) => model.slug).sort()).toEqual(
        [...(APPROVED_MAKE_MODELS[make.slug] ?? [])].sort(),
      );
      expect(make.isActive).toBe(true);
    }

    expect(dataset.makes.reduce((total, make) => total + make.models.length, 0)).toBe(16);
  });

  it('keeps Peugeot models under the Peugeot marque with the 207i slug', () => {
    const peugeot = dataset.makes.find((make) => make.slug === 'peugeot');
    expect(peugeot?.models.map((model) => model.slug)).toEqual(['206', '207i', '405', '2008']);
    expect(peugeot?.models.some((model) => model.slug === '207')).toBe(false);
    expect(peugeot?.models.some((model) => model.slug === '206sd')).toBe(false);
    expect(dataset.makes.some((make) => make.slug === 'changan')).toBe(false);
    expect(
      dataset.makes.some((make) =>
        make.models.some((model) => model.slug === 'pars' || model.slug === 'tondar-90'),
      ),
    ).toBe(false);
  });

  it('marks Pride and Tiba as legacy and never claims current production', () => {
    const saipa = dataset.makes.find((make) => make.slug === 'saipa');
    const statuses = new Map(saipa?.models.map((model) => [model.slug, model.status]));

    expect(statuses.get('pride')).toBe('legacy');
    expect(statuses.get('tiba')).toBe('legacy');

    for (const make of dataset.makes) {
      for (const model of make.models) {
        expect(['confirmed', 'legacy']).toContain(model.status);
        expect(model.notes ?? '').not.toMatch(/current production/i);
      }
    }
  });

  it('contains exactly the eight approved body types in order', () => {
    expect(dataset.bodyTypes.map((bodyType) => bodyType.slug)).toEqual(
      APPROVED_BODY_TYPES.map((bodyType) => bodyType.slug),
    );
    expect(dataset.bodyTypes.map((bodyType) => bodyType.sortOrder)).toEqual(
      APPROVED_BODY_TYPES.map((bodyType) => bodyType.sortOrder),
    );
    expect(dataset.bodyTypes.every((bodyType) => bodyType.categorySlug === 'passenger-car')).toBe(
      true,
    );
    expect(dataset.bodyTypes.every((bodyType) => bodyType.isActive)).toBe(true);
    expect(dataset.bodyTypes.every((bodyType) => bodyType.definition.length > 0)).toBe(true);
  });
});

describe('geography', () => {
  it('contains all 31 provinces with unique slugs and codes', () => {
    expect(dataset.provinces).toHaveLength(31);
    expect(new Set(dataset.provinces.map((province) => province.slug)).size).toBe(31);
    expect(new Set(dataset.provinces.map((province) => province.code)).size).toBe(31);
    expect(dataset.provinces.map((province) => province.code).sort()).toEqual(
      Array.from({ length: 31 }, (_, index) => String(index).padStart(2, '0')),
    );
  });

  it('contains exactly 1,459 cities with valid parents', () => {
    expect(dataset.cities).toHaveLength(EXPECTED_CATALOG_COUNTS.cities);

    const provinceSlugs = new Set(dataset.provinces.map((province) => province.slug));
    for (const city of dataset.cities) {
      expect(provinceSlugs.has(city.provinceSlug)).toBe(true);
    }

    for (const province of dataset.provinces) {
      expect(dataset.cities.some((city) => city.provinceSlug === province.slug)).toBe(true);
    }
  });

  it('excludes every urban-zone record', () => {
    for (const city of dataset.cities) {
      expect(city.name).not.toMatch(/\s+\d+$/);
      expect(city.name).not.toMatch(/\d$/);
      expect(['مشهد ثامن', 'یزد منطقه تاریخی']).not.toContain(city.name);
    }

    expect(dataset.manifest.expectedCounts.sourceRecords).toEqual({
      coderec5Rows: 1672,
      excludedUrbanZones: 213,
      importedCities: 1459,
    });
  });

  it('has unique official city codes and (province, slug) keys', () => {
    const codes = dataset.cities.map((city) => city.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((code) => /^\d{4}$/.test(code))).toBe(true);

    const keys = dataset.cities.map((city) => `${city.provinceSlug}/${city.slug}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('city slug policy', () => {
  it('validates format, length and the frozen derivation for all 1,459 slugs', () => {
    for (const city of dataset.cities) {
      expect(city.slug).toMatch(SLUG_PATTERN);
      expect(city.slug.length).toBeLessThanOrEqual(MAX_CITY_SLUG_LENGTH);
      expect(city.slug.length).toBeGreaterThan(0);
    }

    const groups = new Map<string, number>();
    for (const city of dataset.cities) {
      const key = `${city.provinceSlug}/${city.baseSlug}`;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }

    for (const city of dataset.cities) {
      const size = groups.get(`${city.provinceSlug}/${city.baseSlug}`) ?? 0;
      const expectedSlug = size > 1 ? `${city.baseSlug}-${city.code}` : city.baseSlug;
      expect(city.slug).toBe(expectedSlug);
    }
  });

  it('records the approved GeoNames and code-fallback split', () => {
    const geonames = dataset.cities.filter((city) => city.transliterationSource === 'geonames');
    const fallback = dataset.cities.filter((city) => city.transliterationSource !== 'geonames');

    expect(geonames).toHaveLength(1206);
    expect(fallback).toHaveLength(253);
    expect(fallback.every((city) => city.baseSlug === `city-${city.code}`)).toBe(true);

    const suffixed = dataset.cities.filter((city) => city.slug !== city.baseSlug);
    expect(suffixed).toHaveLength(6);
  });

  it('uses the approved priority transliterations', () => {
    const slugFor = (provinceSlug: string, name: string): string | undefined =>
      dataset.cities.find((city) => city.provinceSlug === provinceSlug && city.name === name)?.slug;

    expect(slugFor('hormozgan', 'قشم')).toBe('qeshm');
    expect(slugFor('hormozgan', 'کیش')).toBe('kish');
    expect(slugFor('hormozgan', 'بندر عباس')).toBe('bandar-abbas');
    expect(slugFor('gilan', 'بندرانزلی')).toBe('bandar-anzali');
    expect(slugFor('tehran', 'تهران')).toBe('tehran');
    expect(slugFor('alborz', 'کرج')).toBe('karaj');
    expect(slugFor('fars', 'شیراز')).toBe('shiraz');
    expect(slugFor('razavi-khorasan', 'مشهد')).toBe('mashhad');
  });

  it('documents the single approved slug exception', () => {
    const files = readCatalogDatasetFiles();
    const manifest = files.manifest as {
      citySlugPolicy: { approvedExceptions: Array<{ cityCode: string; slug: string }> };
    };

    expect(manifest.citySlugPolicy.approvedExceptions).toEqual([
      expect.objectContaining({ cityCode: '1120', slug: 'bandar-anzali' }),
    ]);
  });
});

describe('dataset validation', () => {
  it('parses deterministically', () => {
    expect(loadCatalogDataset()).toEqual(dataset);
  });

  it('accepts the committed files', () => {
    expect(issuesOf(readCatalogDatasetFiles())).toEqual([]);
  });

  it('rejects an unstable or malformed city slug', () => {
    const files = mutated((raw) => {
      const cities = raw.cities as Array<Record<string, unknown>>;
      const first = cities[0];
      if (first) first.slug = 'Tehran_City';
    });

    expect(issuesOf(files).join('\n')).toMatch(/invalid slug/);
  });

  it('rejects a duplicated city code and a missing province parent', () => {
    const files = mutated((raw) => {
      const cities = raw.cities as Array<Record<string, unknown>>;
      const first = cities[0];
      const second = cities[1];
      if (first && second) {
        second.code = first.code;
        second.provinceSlug = 'not-a-province';
      }
    });

    const issues = issuesOf(files).join('\n');
    expect(issues).toMatch(/city code is duplicated/);
    expect(issues).toMatch(/unknown province/);
  });

  it('rejects an urban zone imported as a city', () => {
    const files = mutated((raw) => {
      const cities = raw.cities as Array<Record<string, unknown>>;
      const first = cities[0];
      if (first) first.name = 'شیراز6';
    });

    expect(issuesOf(files).join('\n')).toMatch(/urban zone/);
  });

  it('rejects an unapproved make or model', () => {
    const files = mutated((raw) => {
      const makes = raw.makes as Array<Record<string, unknown>>;
      const saipa = makes.find((make) => make.slug === 'saipa');
      const models = saipa?.models as Array<Record<string, unknown>> | undefined;
      models?.push({
        slug: 'tondar-90',
        name: 'تندر ۹۰',
        nameEn: 'Tondar 90',
        status: 'confirmed',
      });
    });

    expect(issuesOf(files).join('\n')).toMatch(/unexpected tondar-90/);
  });

  it('rejects a changed provenance hash', () => {
    const files = mutated((raw) => {
      const manifest = raw.manifest as {
        sources: { sci: { sha256: string } };
      };
      manifest.sources.sci.sha256 = '0'.repeat(64);
    });

    expect(issuesOf(files).join('\n')).toMatch(/sha256/);
  });
});
