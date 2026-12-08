/**
 * The only bridge from API catalog selections to the legacy localStorage
 * listing shape (P4-05.2).
 *
 * A saved `MyListing` stores display names and legacy ids:
 * - `brand` / `model` / `province` are display names;
 * - `bodyType` is a legacy id such as `sedan`, `suv`, `pickup`;
 * - `cityLabel` is a display name.
 *
 * API UUIDs therefore never enter the legacy payload. When a selection has no
 * matching row (legacy draft, failed request), the existing form value is kept
 * verbatim.
 */
import type { Province } from "./api/locations";
import type { TaxonomyMake, TaxonomyModel } from "./api/taxonomy";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function looksLikeUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export interface LegacyCatalogFallback {
  brand: string;
  model: string;
  bodyType: string;
  province: string;
  city: string;
  /** Free-zone display name, used only when no city was typed. */
  zoneName?: string;
}

export interface LegacyCatalogFields {
  brand: string;
  model: string;
  bodyType: string;
  province: string;
  cityLabel: string;
}

export interface LegacyCatalogInput {
  selection: {
    makeId: string | null;
    modelId: string | null;
    provinceId: string | null;
    bodyTypeSlug: string;
  };
  makes: readonly TaxonomyMake[];
  models: readonly TaxonomyModel[];
  provinces: readonly Province[];
  fallback: LegacyCatalogFallback;
}

/**
 * Province for an edit save.
 *
 * An explicit API province selection wins; otherwise the value already stored
 * on the listing is preserved (so editing an old draft never assigns a new
 * province). The zone-derived fallback is used only when neither exists.
 */
export function resolveEditProvince(input: {
  provinceId: string | null;
  selectedProvince: string;
  existingProvince?: string;
  fallbackProvince: string;
}): string {
  if (input.provinceId && input.selectedProvince) return input.selectedProvince;
  return input.existingProvince || input.fallbackProvince;
}

export function toLegacyCatalogFields(input: LegacyCatalogInput): LegacyCatalogFields {
  const { selection, fallback } = input;

  const make = selection.makeId
    ? input.makes.find((candidate) => candidate.id === selection.makeId)
    : undefined;

  // `input.models` is already scoped to the selected make by the API request,
  // so a model id can only resolve inside that make's list.
  const model = selection.modelId
    ? input.models.find((candidate) => candidate.id === selection.modelId)
    : undefined;

  const province = selection.provinceId
    ? input.provinces.find((candidate) => candidate.id === selection.provinceId)
    : undefined;

  // A UUID in the body-type slot would be a bug: never persist it.
  const bodyType =
    selection.bodyTypeSlug && !looksLikeUuid(selection.bodyTypeSlug)
      ? selection.bodyTypeSlug
      : fallback.bodyType;

  return {
    brand: make?.name ?? fallback.brand,
    model: model?.name ?? fallback.model,
    bodyType,
    province: province?.name ?? fallback.province,
    cityLabel: fallback.city || fallback.zoneName || "",
  };
}
