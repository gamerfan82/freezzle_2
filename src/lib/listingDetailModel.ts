/**
 * Adapter from the public API detail response to the detail page's
 * presentation model (P4-05.4).
 *
 * Rules:
 * - only backend-provided public fields are mapped; a missing value stays
 *   missing (`null`/omitted) and is never filled in;
 * - money keeps its exact atomic string plus its currency code — it is never
 *   parsed into a JavaScript number, rounded, or converted;
 * - `id` (UUID) and `slug` stay separate identifiers: the slug is the public
 *   route, the UUID is never displayed or linked;
 * - media URLs are used exactly as the backend returned them;
 * - the seller is only the public `displayName`, or nothing at all.
 */
import type { PublicListingDetail } from "./api/listingDetail";
import { ApiError } from "./api/client";
import { resolvePublicPrice, orderMediaByPrimary, type PublicPriceView } from "./listingsAdapter";
import type { ResolvedListingNames } from "./listingCatalog";
import { toPersianDigits as toFa } from "./persianDigits";

/** Persian labels for the closed backend enums; unknown values stay raw. */
const CONDITION_LABELS: Record<string, string> = { NEW: "نو", USED: "کارکرده" };
const TRANSMISSION_LABELS: Record<string, string> = {
  MANUAL: "دستی",
  AUTOMATIC: "اتوماتیک",
};
const FUEL_LABELS: Record<string, string> = {
  PETROL: "بنزین",
  DIESEL: "دیزل",
  HYBRID: "هیبرید",
  ELECTRIC: "برقی",
  CNG: "سی‌ان‌جی",
  LPG: "ال‌پی‌جی",
};

export interface ApiDetailSpec {
  label: string;
  value: string;
}

export interface ApiDetailMedia {
  id: string;
  /** Same-origin public media endpoint, used exactly as returned. */
  url: string;
  isPrimary: boolean;
}

/** The shared price view: the card and this page read the same fields. */
export type ApiDetailPrice = PublicPriceView;

export interface ApiListingViewModel {
  source: "api";
  /** Backend UUID: kept for identity only, never shown or routed. */
  id: string;
  /** Public route identifier of this listing. */
  slug: string;
  title: string;
  description: string;
  /** "new" | "used" as labelled from the backend enum. */
  conditionLabel: string | null;
  price: ApiDetailPrice;
  media: ApiDetailMedia[];
  /** First image (backend primary, else first by sort order), or `null`. */
  hero: string | null;
  specs: ApiDetailSpec[];
  /** Public seller display name; `null` when the backend published none. */
  sellerName: string | null;
}

/**
 * Only what the backend actually returned, plus catalog names that the shared
 * catalog cache resolved for the backend's ids — no invented specifications.
 */
function adaptSpecs(dto: PublicListingDetail, names: ResolvedListingNames): ApiDetailSpec[] {
  const specs: ApiDetailSpec[] = [];

  // Catalog names are added only when the shared cache actually resolved them.
  if (names.makeName) specs.push({ label: "برند", value: names.makeName });
  if (names.modelName) specs.push({ label: "مدل", value: names.modelName });

  specs.push({ label: "سال ساخت", value: toFa(dto.year) });

  if (dto.mileageKm !== null) {
    specs.push({
      label: "کارکرد",
      value: `${toFa(dto.mileageKm.toLocaleString("en-US"))} کیلومتر`,
    });
  }

  const condition = CONDITION_LABELS[dto.condition] ?? dto.condition;
  if (condition) specs.push({ label: "وضعیت", value: condition });

  const transmission = dto.transmission
    ? (TRANSMISSION_LABELS[dto.transmission] ?? dto.transmission)
    : "";
  if (transmission) specs.push({ label: "گیربکس", value: transmission });

  const fuel = dto.fuelType ? (FUEL_LABELS[dto.fuelType] ?? dto.fuelType) : "";
  if (fuel) specs.push({ label: "سوخت", value: fuel });

  const color = dto.color?.trim();
  if (color) specs.push({ label: "رنگ بدنه", value: color });

  if (names.cityName) specs.push({ label: "شهر", value: names.cityName });
  if (names.bodyTypeName) specs.push({ label: "نوع بدنه", value: names.bodyTypeName });

  return specs;
}

/** Maps one public detail response onto the detail page's view model. */
export function adaptListingDetail(
  dto: PublicListingDetail,
  names: ResolvedListingNames = {},
): ApiListingViewModel {
  const media = orderMediaByPrimary(dto.media);
  const sellerName = dto.seller.displayName?.trim() || null;

  return {
    source: "api",
    id: dto.id,
    slug: dto.slug,
    title: dto.title,
    description: dto.description ?? "",
    conditionLabel: CONDITION_LABELS[dto.condition] ?? dto.condition ?? null,
    price: resolvePublicPrice(dto.price),
    media,
    hero: media.length > 0 ? media[0].url : null,
    specs: adaptSpecs(dto, names),
    sellerName,
  };
}

/** Why a detail request failed, as far as the backend lets a client know. */
export type DetailFailure = "not-found" | "network" | "server";

/**
 * Classifies a detail failure.
 *
 * The backend answers every non-public listing — unknown, draft, expired, sold,
 * deleted — with the same 404, so those cases are one `not-found` state rather
 * than an invented distinction. Anything the network could not deliver is
 * `network` (retryable); a 5xx or an unusable payload is `server`.
 */
export function classifyDetailFailure(error: unknown): DetailFailure {
  if (error instanceof ApiError) {
    if (error.status === 404) return "not-found";
    if (error.status >= 500) return "server";
    return "network";
  }
  if (error instanceof Error && error.name === "CatalogResponseError") return "server";
  return "network";
}
