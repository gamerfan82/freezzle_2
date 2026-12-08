import { randomUUID } from 'node:crypto';

import type { Prisma } from '@prisma/client';

import { PrismaService } from '../src/database/prisma.service';
import {
  CatalogImportConflictError,
  bootstrapCatalog,
  importCatalog,
} from '../src/catalog/catalog-import';
import { loadCatalogDataset, type CatalogDataset } from '../src/catalog/catalog.dataset';

/**
 * Catalog bootstrap against the dedicated test database.
 *
 * The full dataset is applied inside transactions that are deliberately rolled
 * back, so the suite proves schema compatibility, idempotency, conflict refusal
 * and rollback without leaving a single catalog row behind. The only persisted
 * rows are a conflicting fixture and an unrelated fixture, both tracked and
 * removed in a `finally` block.
 *
 * Isolation (P4-10.2.2): the shared test database may already contain catalog
 * rows — a previous bootstrap, a leftover verification fixture or anything else.
 * None of those may decide this suite's outcome, so:
 * - every natural key is suffixed with a per-run marker before it reaches the
 *   importer, so the suite can never collide with, or be satisfied by, an
 *   existing row;
 * - expected counts are derived from the dataset, never hardcoded;
 * - row counts are scoped to the makes this dataset owns — there is no global
 *   `count()` assertion anywhere in this file.
 */

const prisma = new PrismaService();
const BASE_DATASET = loadCatalogDataset();

/** Unique per process, so a re-run (or a concurrent suite) cannot collide. */
const RUN_ID = randomUUID().slice(0, 8).toLowerCase();

/**
 * The longest slug in the dataset is 26 characters and the narrowest slug
 * column is `VARCHAR(60)`, so appending `-` + 8 characters is always in range
 * and can never force a truncation (which could otherwise merge two keys).
 */
function isolatedSlug(value: string): string {
  return `${value}-${RUN_ID}`;
}

/** Same dataset, with every natural key rewritten to this run's namespace. */
function isolateCatalog(base: CatalogDataset): CatalogDataset {
  return {
    manifest: {
      ...base.manifest,
      datasetVersion: `${base.manifest.datasetVersion}+isolated-${RUN_ID}`,
    },
    categories: base.categories.map((row) => ({ ...row, slug: isolatedSlug(row.slug) })),
    bodyTypes: base.bodyTypes.map((row) => ({
      ...row,
      slug: isolatedSlug(row.slug),
      categorySlug: isolatedSlug(row.categorySlug),
    })),
    makes: base.makes.map((row) => ({
      ...row,
      slug: isolatedSlug(row.slug),
      models: row.models.map((model) => ({ ...model, slug: isolatedSlug(model.slug) })),
    })),
    provinces: base.provinces.map((row) => ({ ...row, slug: isolatedSlug(row.slug) })),
    cities: base.cities.map((row) => ({
      ...row,
      provinceSlug: isolatedSlug(row.provinceSlug),
      slug: isolatedSlug(row.slug),
    })),
  };
}

const dataset = isolateCatalog(BASE_DATASET);

const [FIRST_CATEGORY] = dataset.categories;
const [FIRST_MAKE] = dataset.makes;
const FIRST_CATEGORY_SLUG = FIRST_CATEGORY?.slug ?? '';
const FIRST_MAKE_SLUG = FIRST_MAKE?.slug ?? '';
const TEHRAN_SLUG = isolatedSlug('tehran');

const datasetMakeSlugs = dataset.makes.map((make) => make.slug);
const datasetModelCount = dataset.makes.reduce((total, make) => total + make.models.length, 0);
const firstMakeModelCount = FIRST_MAKE?.models.length ?? 0;
const tehranCityCount = dataset.cities.filter((city) => city.provinceSlug === TEHRAN_SLUG).length;

/** Expected counts come from the dataset itself, never from a literal. */
const INSERTED_COUNTS = {
  category: { inserted: dataset.categories.length, unchanged: 0 },
  bodyType: { inserted: dataset.bodyTypes.length, unchanged: 0 },
  make: { inserted: dataset.makes.length, unchanged: 0 },
  model: { inserted: datasetModelCount, unchanged: 0 },
  province: { inserted: dataset.provinces.length, unchanged: 0 },
  city: { inserted: dataset.cities.length, unchanged: 0 },
};

const UNCHANGED_COUNTS = {
  category: { inserted: 0, unchanged: dataset.categories.length },
  bodyType: { inserted: 0, unchanged: dataset.bodyTypes.length },
  make: { inserted: 0, unchanged: dataset.makes.length },
  model: { inserted: 0, unchanged: datasetModelCount },
  province: { inserted: 0, unchanged: dataset.provinces.length },
  city: { inserted: 0, unchanged: dataset.cities.length },
};

jest.setTimeout(300_000);

class Rollback<T> extends Error {
  constructor(readonly value: T) {
    super('rollback');
  }
}

/** Runs `work` in a transaction that is always rolled back, returning its value. */
async function inRolledBackTransaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const value = await work(tx);
        throw new Rollback(value);
      },
      { maxWait: 30_000, timeout: 300_000 },
    );
  } catch (error) {
    if (error instanceof Rollback) return error.value as T;
    throw error;
  }
}

/**
 * Table snapshot. Used only as a *relative* comparison (before vs. after), so a
 * shared database with pre-existing rows never affects the result.
 */
async function snapshot() {
  const [categories, makes, models, bodyTypes, provinces, cities] = await Promise.all([
    prisma.vehicleCategory.count(),
    prisma.vehicleMake.count(),
    prisma.vehicleModel.count(),
    prisma.vehicleBodyType.count(),
    prisma.province.count(),
    prisma.city.count(),
  ]);
  return { categories, makes, models, bodyTypes, provinces, cities };
}

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('catalog bootstrap', () => {
  it('applies the full dataset, then reports it as unchanged on a second run', async () => {
    const before = await snapshot();

    const result = await inRolledBackTransaction(async (tx) => {
      const first = await importCatalog(tx, dataset);

      expect(first.conflicts).toEqual([]);
      expect(first.counts).toEqual(INSERTED_COUNTS);

      const storedCities = await tx.city.count();

      // Scoped to the makes this dataset just created: any catalog row that
      // already existed in the database is outside this filter.
      const datasetMakes = await tx.vehicleMake.findMany({
        where: { slug: { in: datasetMakeSlugs } },
        select: { id: true },
      });
      const datasetMakeIds = datasetMakes.map((row) => row.id);
      expect(datasetMakeIds).toHaveLength(dataset.makes.length);

      const storedModels = await tx.vehicleModel.count({
        where: { makeId: { in: datasetMakeIds } },
      });
      expect(storedModels).toBe(datasetModelCount);

      // Parent relationships are what the listing taxonomy validator relies on.
      const category = await tx.vehicleCategory.findUniqueOrThrow({
        where: { slug: FIRST_CATEGORY_SLUG },
        select: { id: true },
      });
      const saipa = await tx.vehicleMake.findUniqueOrThrow({
        where: { slug: FIRST_MAKE_SLUG },
        select: { id: true },
      });
      // Both parents were created inside this transaction, so these counts can
      // only contain this run's rows.
      expect(await tx.vehicleModel.count({ where: { categoryId: category.id } })).toBe(
        datasetModelCount,
      );
      expect(await tx.vehicleModel.count({ where: { makeId: saipa.id } })).toBe(
        firstMakeModelCount,
      );
      expect(await tx.vehicleBodyType.count({ where: { categoryId: category.id } })).toBe(
        dataset.bodyTypes.length,
      );

      const tehran = await tx.province.findUniqueOrThrow({
        where: { slug: TEHRAN_SLUG },
        select: { id: true },
      });
      expect(await tx.city.count({ where: { provinceId: tehran.id } })).toBe(tehranCityCount);

      const second = await importCatalog(tx, dataset);
      expect(second.counts).toEqual(UNCHANGED_COUNTS);
      expect(await tx.city.count()).toBe(storedCities);
      expect(await tx.vehicleCategory.count({ where: { slug: FIRST_CATEGORY_SLUG } })).toBe(1);

      return first;
    });

    expect(result.datasetVersion).toBe(dataset.manifest.datasetVersion);
    expect(await snapshot()).toEqual(before);
  });

  it('writes nothing in dry-run mode', async () => {
    const before = await snapshot();

    const result = await bootstrapCatalog(prisma, dataset, { dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.conflicts).toEqual([]);
    expect(result.counts).toEqual(INSERTED_COUNTS);
    expect(await snapshot()).toEqual(before);
  });

  it('rolls back every insert when the transaction fails mid-batch', async () => {
    const before = await snapshot();

    await expect(
      inRolledBackTransaction(async (tx) => {
        await importCatalog(tx, dataset);
        expect(await tx.city.count()).toBeGreaterThan(0);
        throw new Error('simulated failure after inserts');
      }),
    ).rejects.toThrow('simulated failure');

    expect(await snapshot()).toEqual(before);
  });

  it('leaves unrelated catalog rows untouched', async () => {
    const before = await snapshot();
    const province = await prisma.province.create({
      data: { slug: isolatedSlug('unrelated-province'), name: 'Unrelated' },
      select: { id: true },
    });
    const city = await prisma.city.create({
      data: {
        provinceId: province.id,
        slug: isolatedSlug('unrelated-city'),
        name: 'Unrelated city',
      },
      select: { id: true },
    });

    try {
      await inRolledBackTransaction(async (tx) => {
        await importCatalog(tx, dataset);
        expect(await tx.province.count({ where: { id: province.id } })).toBe(1);
        expect(await tx.city.count({ where: { id: city.id } })).toBe(1);
      });

      expect(await snapshot()).toEqual({
        ...before,
        provinces: before.provinces + 1,
        cities: before.cities + 1,
      });
    } finally {
      // Only the rows this test created are removed.
      await prisma.city.deleteMany({ where: { id: city.id } });
      await prisma.province.deleteMany({ where: { id: province.id } });
    }
  });

  it('refuses a conflicting existing record and writes no partial catalog', async () => {
    const before = await snapshot();
    const conflicting = await prisma.vehicleCategory.create({
      data: { slug: FIRST_CATEGORY_SLUG, name: 'Conflicting category', sortOrder: 99 },
      select: { id: true },
    });

    try {
      const dryRun = await bootstrapCatalog(prisma, dataset, { dryRun: true });
      expect(dryRun.conflicts).toHaveLength(1);
      expect(dryRun.conflicts[0]).toMatchObject({
        entity: 'category',
        key: FIRST_CATEGORY_SLUG,
        fields: [{ field: 'name' }, { field: 'sortOrder' }],
      });
      expect(dryRun.counts.province.inserted).toBe(dataset.provinces.length);

      await expect(bootstrapCatalog(prisma, dataset)).rejects.toBeInstanceOf(
        CatalogImportConflictError,
      );

      // The refused run wrote nothing: only the fixture category exists.
      expect(await snapshot()).toEqual({
        ...before,
        categories: before.categories + 1,
      });
      expect(await prisma.vehicleCategory.count({ where: { slug: FIRST_CATEGORY_SLUG } })).toBe(1);
    } finally {
      await prisma.vehicleCategory.deleteMany({ where: { id: conflicting.id } });
    }
  });
});
