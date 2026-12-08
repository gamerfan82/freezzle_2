/**
 * Pure selection rules for the API-backed wizard pickers (P4-05.2).
 *
 * Kept free of React, fetch and storage so the dependent-selection rules can be
 * tested directly:
 * - the approved category is resolved by slug, never hard-coded as a UUID;
 * - changing a make drops the model selected for the previous make;
 * - changing a province drops the city selected for the previous province;
 * - a legacy value that is not in the current API list resolves to `null` and is
 *   therefore preserved by the UI instead of being replaced.
 */
import type { City, Province } from "./api/locations";
import type { TaxonomyBodyType, TaxonomyMake, TaxonomyModel } from "./api/taxonomy";

/** The single category approved for this phase (`data/catalog/categories.json`). */
export const APPROVED_CATEGORY_SLUG = "passenger-car";

export interface CatalogSelection {
  categoryId: string | null;
  makeId: string | null;
  modelId: string | null;
  provinceId: string | null;
  cityId: string | null;
}

export const emptyCatalogSelection: CatalogSelection = Object.freeze({
  categoryId: null,
  makeId: null,
  modelId: null,
  provinceId: null,
  cityId: null,
});

/** Selects a make; a different make invalidates the model chosen for the old one. */
export function selectMake(selection: CatalogSelection, makeId: string | null): CatalogSelection {
  if (makeId === selection.makeId) return selection;
  return { ...selection, makeId, modelId: null };
}

export function selectModel(selection: CatalogSelection, modelId: string | null): CatalogSelection {
  if (modelId === selection.modelId) return selection;
  return { ...selection, modelId };
}

/** Selects a province; a different province invalidates the city chosen for the old one. */
export function selectProvince(
  selection: CatalogSelection,
  provinceId: string | null,
): CatalogSelection {
  if (provinceId === selection.provinceId) return selection;
  return { ...selection, provinceId, cityId: null };
}

export function selectCity(selection: CatalogSelection, cityId: string | null): CatalogSelection {
  if (cityId === selection.cityId) return selection;
  return { ...selection, cityId };
}

function sameLabel(left: string, right: string): boolean {
  return left.trim() === right.trim();
}

/** Resolves a stored display name back to a make UUID, or `null` when it is legacy. */
export function findMakeIdByName(makes: readonly TaxonomyMake[], name: string): string | null {
  return makes.find((make) => sameLabel(make.name, name))?.id ?? null;
}

/** Resolves a stored model name within the already-loaded models of one make. */
export function findModelIdByName(models: readonly TaxonomyModel[], name: string): string | null {
  return models.find((model) => sameLabel(model.name, name))?.id ?? null;
}

export function findProvinceIdByName(
  provinces: readonly Province[],
  name: string,
): string | null {
  return provinces.find((province) => sameLabel(province.name, name))?.id ?? null;
}

export function findCityIdByName(cities: readonly City[], name: string): string | null {
  return cities.find((city) => sameLabel(city.name, name))?.id ?? null;
}

/** Same set as `CatalogResourceStatus`, kept local so this module stays React-free. */
export type PickerStatus = "idle" | "loading" | "ready" | "error";

/**
 * Which options a picker shows.
 *
 * A successful response (including an empty one) is authoritative and is used
 * alone — legacy constants are never merged in. Any other state (loading, error,
 * idle) keeps the picker usable with the existing legacy constants.
 */
export function pickCatalogOptions<T>(
  status: PickerStatus,
  apiOptions: readonly T[],
  legacyOptions: readonly T[],
): T[] {
  return status === "ready" ? [...apiOptions] : [...legacyOptions];
}

export interface BodyTypeDisplay {
  label: string;
  /** True when the stored value is not part of the current API catalog. */
  isLegacy: boolean;
}

/**
 * What to show for the stored body type.
 *
 * API rows are matched by slug (the legacy field already stores body-type ids
 * such as `sedan`), so a saved value keeps working. Anything unmatched is shown
 * with its legacy label and flagged, never swapped for another option.
 */
export function resolveBodyTypeDisplay(
  value: string,
  bodyTypes: readonly TaxonomyBodyType[],
  legacyBodyTypes: readonly { id: string; label: string }[],
): BodyTypeDisplay {
  if (!value) return { label: "", isLegacy: false };

  const fromApi = bodyTypes.find((bodyType) => bodyType.slug === value);
  if (fromApi) return { label: fromApi.name, isLegacy: false };

  const fromLegacy = legacyBodyTypes.find(
    (bodyType) => bodyType.id === value || sameLabel(bodyType.label, value),
  );
  if (fromLegacy) return { label: fromLegacy.label, isLegacy: true };

  return { label: value, isLegacy: true };
}
