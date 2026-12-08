/**
 * Shared, in-memory catalog sources for the public pickers (P4-05.2).
 *
 * One cache instance per collection means a failure in one collection cannot
 * discard another: provinces can stay loaded while cities fail, and makes can
 * stay loaded while models fail.
 *
 * Nothing here touches localStorage; refreshes happen only through the
 * `invalidate*` helpers (used by the picker retry actions).
 */
import { CatalogCache } from "./api/catalogCache";
import {
  fetchCities,
  fetchFreeZones,
  fetchProvinces,
  type City,
  type FreeZone,
  type Province,
} from "./api/locations";
import {
  fetchBodyTypes,
  fetchCategories,
  fetchMakes,
  fetchModels,
  fetchTypes,
  type TaxonomyBodyType,
  type TaxonomyCategory,
  type TaxonomyMake,
  type TaxonomyModel,
  type TaxonomyType,
} from "./api/taxonomy";

const categoriesCache = new CatalogCache<void, TaxonomyCategory[]>(() => fetchCategories());
const makesCache = new CatalogCache<void, TaxonomyMake[]>(() => fetchMakes());
const bodyTypesCache = new CatalogCache<string, TaxonomyBodyType[]>((categoryId) =>
  fetchBodyTypes(categoryId),
);
const typesCache = new CatalogCache<string, TaxonomyType[]>((categoryId) =>
  fetchTypes(categoryId),
);
const modelsCache = new CatalogCache<string, TaxonomyModel[]>((makeId) => fetchModels(makeId));
const provincesCache = new CatalogCache<void, Province[]>(() => fetchProvinces());
const citiesCache = new CatalogCache<string, City[]>((provinceId) => fetchCities(provinceId));
const freeZonesCache = new CatalogCache<void, FreeZone[]>(() => fetchFreeZones());

export function getCategories(): Promise<TaxonomyCategory[]> {
  return categoriesCache.get(undefined);
}

export function getMakes(): Promise<TaxonomyMake[]> {
  return makesCache.get(undefined);
}

export function getBodyTypes(categoryId: string): Promise<TaxonomyBodyType[]> {
  return bodyTypesCache.get(categoryId);
}

export function getTypes(categoryId: string): Promise<TaxonomyType[]> {
  return typesCache.get(categoryId);
}

export function getModels(makeId: string): Promise<TaxonomyModel[]> {
  return modelsCache.get(makeId);
}

export function getProvinces(): Promise<Province[]> {
  return provincesCache.get(undefined);
}

export function getCities(provinceId: string): Promise<City[]> {
  return citiesCache.get(provinceId);
}

/** Every active city; keyed separately from the province-scoped lists. */
export function getAllCities(): Promise<City[]> {
  return citiesCache.get("");
}

export function getFreeZones(): Promise<FreeZone[]> {
  return freeZonesCache.get(undefined);
}

export function invalidateCategories(): void {
  categoriesCache.invalidateAll();
}

export function invalidateMakes(): void {
  makesCache.invalidateAll();
}

export function invalidateBodyTypes(): void {
  bodyTypesCache.invalidateAll();
}

export function invalidateTypes(): void {
  typesCache.invalidateAll();
}

export function invalidateModels(): void {
  modelsCache.invalidateAll();
}

export function invalidateProvinces(): void {
  provincesCache.invalidateAll();
}

export function invalidateCities(): void {
  citiesCache.invalidateAll();
}

export function invalidateFreeZones(): void {
  freeZonesCache.invalidateAll();
}

/** Drops every catalog collection (used by tests and a future "refresh all"). */
export function invalidateAllCatalogCaches(): void {
  categoriesCache.invalidateAll();
  makesCache.invalidateAll();
  bodyTypesCache.invalidateAll();
  typesCache.invalidateAll();
  modelsCache.invalidateAll();
  provincesCache.invalidateAll();
  citiesCache.invalidateAll();
  freeZonesCache.invalidateAll();
}
