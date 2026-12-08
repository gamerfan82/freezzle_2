/**
 * Typed readers for the public taxonomy pickers (P4-05.2).
 *
 * These mirror `apps/api/src/marketplace/http/dto/taxonomy-response.dto.ts`
 * exactly: an `{ items: [...] }` envelope, UUIDs kept as UUIDs and names kept
 * as the backend returns them. No slug/name conversion happens here — that is
 * the callers' business, and only at a save boundary.
 *
 * Every request is public (`auth: false`), so no access token is attached and a
 * 401 never triggers a refresh. Failures reject; they are never turned into an
 * empty list.
 */
import { apiRequest } from "./client";
import { CatalogResponseError } from "./catalogErrors";

export interface TaxonomyCategory {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface TaxonomyMake {
  id: string;
  slug: string;
  name: string;
}

export interface TaxonomyModel {
  id: string;
  slug: string;
  name: string;
  /** `null` means the model is available in every category. */
  categoryId: string | null;
}

export interface TaxonomyBodyType {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface TaxonomyType {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSortedLabel(value: Record<string, unknown>): boolean {
  return (
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    typeof value.sortOrder === "number"
  );
}

function isCategory(value: unknown): value is TaxonomyCategory {
  return isRecord(value) && isSortedLabel(value);
}

function isBodyType(value: unknown): value is TaxonomyBodyType {
  return isRecord(value) && isSortedLabel(value);
}

function isMake(value: unknown): value is TaxonomyMake {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string"
  );
}

function isModel(value: unknown): value is TaxonomyModel {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    (value.categoryId === null || typeof value.categoryId === "string")
  );
}

function isType(value: unknown): value is TaxonomyType {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    typeof value.sortOrder === "number"
  );
}

/** Reads one `{ items }` response and validates each row before trusting it. */
async function readItems<T>(
  path: string,
  guard: (value: unknown) => value is T,
): Promise<T[]> {
  const body = await apiRequest<unknown>(path, { auth: false });
  const items = isRecord(body) ? body.items : undefined;

  if (!Array.isArray(items)) {
    throw new CatalogResponseError(path, "`items` is not an array");
  }

  return items.map((item, index) => {
    if (!guard(item)) {
      throw new CatalogResponseError(path, `item ${index} has an unexpected shape`);
    }
    return item;
  });
}

export function fetchCategories(): Promise<TaxonomyCategory[]> {
  return readItems("/taxonomy/categories", isCategory);
}

export function fetchMakes(): Promise<TaxonomyMake[]> {
  return readItems("/taxonomy/makes", isMake);
}

export function fetchModels(makeId: string): Promise<TaxonomyModel[]> {
  return readItems(`/taxonomy/models?makeId=${encodeURIComponent(makeId)}`, isModel);
}

export function fetchBodyTypes(categoryId: string): Promise<TaxonomyBodyType[]> {
  return readItems(`/taxonomy/body-types?categoryId=${encodeURIComponent(categoryId)}`, isBodyType);
}

export function fetchTypes(categoryId: string): Promise<TaxonomyType[]> {
  return readItems(`/taxonomy/types?categoryId=${encodeURIComponent(categoryId)}`, isType);
}
