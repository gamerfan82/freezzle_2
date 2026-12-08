/**
 * Adapter from the public API detail response to the legacy `/car/[id]` page
 * (P4-VEHICLE-VIEW-02).
 *
 * The route segment is the backend's public `slug`; the UUID stays an internal
 * identity that is never displayed or linked. Only fields the backend actually
 * returns are mapped — plus the catalog/location names the shared caches
 * resolved — so the legacy UI can render honest empty states instead of the
 * fabricated specifications its static catalogue mode invents.
 *
 * Money keeps the exact atomic string and its currency code (`IRR`, `TOMAN`,
 * `USD`, `AED`) through the shared `resolvePublicPrice` helper; nothing is
 * parsed into a JavaScript number, rounded or converted.
 */
import type { PublicListingDetail } from "./api/listingDetail";
import type { Listing } from "./listings";
import {
  orderMediaByPrimary,
  resolvePublicPrice,
  type PublicPriceView,
} from "./listingsAdapter";
import { toPersianDigits } from "./persianDigits";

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

/** Display names resolved from the shared catalog/location caches. */
export interface LegacyCarNames {
  makeName?: string;
  modelName?: string;
  cityName?: string;
  bodyTypeName?: string;
  freeZoneName?: string;
}

/**
 * Everything the legacy detail page may show for one backend listing.
 * Every field is either a real backend value or `null`.
 */
export interface LegacyCarDetail {
  source: "api";
  /** Backend UUID: identity only, never rendered or routed. */
  id: string;
  /** Public route identifier; the only value that appears in a URL. */
  slug: string;
  title: string;
  description: string;
  conditionLabel: string | null;
  makeName: string | null;
  modelName: string | null;
  bodyTypeName: string | null;
  cityName: string | null;
  freeZoneName: string | null;
  year: number;
  mileageKm: number | null;
  transmissionLabel: string | null;
  fuelLabel: string | null;
  color: string | null;
  price: PublicPriceView;
  /** Same-origin media URLs in display order (primary first). */
  media: string[];
  viewsCount: number | null;
  publishedAt: string | null;
  /** The only seller field the backend publishes. */
  sellerName: string | null;
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

function enumLabel(labels: Record<string, string>, value: string | null): string | null {
  const raw = text(value);
  if (!raw) return null;
  return labels[raw] ?? raw;
}

/** Maps one public detail response onto the legacy page's model. */
export function adaptLegacyCarDetail(
  dto: PublicListingDetail,
  names: LegacyCarNames = {},
): LegacyCarDetail {
  return {
    source: "api",
    id: dto.id,
    slug: dto.slug,
    title: dto.title ?? "",
    description: dto.description ?? "",
    conditionLabel: enumLabel(CONDITION_LABELS, dto.condition),
    makeName: text(names.makeName),
    modelName: text(names.modelName),
    bodyTypeName: text(names.bodyTypeName),
    cityName: text(names.cityName),
    freeZoneName: text(names.freeZoneName),
    year: dto.year,
    mileageKm: dto.mileageKm,
    transmissionLabel: enumLabel(TRANSMISSION_LABELS, dto.transmission),
    fuelLabel: enumLabel(FUEL_LABELS, dto.fuelType),
    color: text(dto.color),
    price: resolvePublicPrice(dto.price),
    media: orderMediaByPrimary(dto.media).map((item) => item.url),
    viewsCount: dto.viewsCount,
    publishedAt: dto.publishedAt,
    sellerName: text(dto.seller?.displayName),
  };
}

/** Honest mileage label: `null` is "unknown", never "zero kilometres". */
export function formatMileageLabel(km: number | null): string {
  if (km === null) return "نامشخص";
  return `${toPersianDigits(km.toLocaleString("en-US"))} کیلومتر`;
}

/** Description paragraphs, keeping the seller's own line breaks. */
export function descriptionParagraphs(description: string): string[] {
  return description
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Favorites snapshot fields for a row produced by this adapter.
 *
 * The favourites row prints `priceLabel`, or falls back to the numeric `price`
 * (0 for every API row) — which is why the exact label must travel with the
 * snapshot. An API listing without an amount gets the same honest word the
 * detail page shows, never "۰ تومان". Local rows keep their existing snapshot.
 */
export function legacyCarFavoritePriceFields(
  listing: Pick<Listing, "source" | "priceLabel" | "priceCurrency" | "priceCurrencyLabel">,
): { priceLabel?: string; priceCurrencyLabel?: string } {
  if (listing.source !== "api") return {};
  return {
    priceLabel: listing.priceLabel ?? (listing.priceCurrency === "negotiable" ? "توافقی" : "—"),
    // An empty label keeps the currency unit out of an unavailable price.
    priceCurrencyLabel: listing.priceCurrencyLabel ?? "",
  };
}

/**
 * Structural sentinels the legacy numeric fields require (P4-VEHICLE-VIEW-02.2).
 *
 * The legacy `Listing` type types `km` and `price` as numbers, so an unknown
 * value has no representation of its own. These two constants fill that hole and
 * are the *only* place a zero may mean "nothing": they are never displayed.
 */
const UNKNOWN_MILEAGE_KM = 0;
const UNKNOWN_PRICE = 0;

/**
 * The legacy `Listing` row the shared UI components need.
 *
 * Deliberately absent: features, engine/trim/plate/address, body condition,
 * dealer/VIP/premium/verified badges, seller phone and local view counters —
 * the backend returns none of them, so inventing them here would be a lie.
 * `detailHref: null` keeps this row out of the local-only routes of the older
 * components; `publicSlug` is what `/car/<slug>` is built from.
 *
 * Numeric invariant (do not read these without the flag):
 * - `km` is `UNKNOWN_MILEAGE_KM` exactly when `kmKnown === false`; a genuine
 *   zero-kilometre listing carries `kmKnown: true`.
 * - `price` is always `UNKNOWN_PRICE` for API rows: the amount that may be shown
 *   lives only in `priceLabel`/`priceAtomic` (the exact atomic string, never a
 *   floating-point number), with `priceUnavailable`/`priceCurrency:"negotiable"`
 *   covering the null-amount cases.
 * Renderers must branch on `kmKnown` and on the price label/flag — never on the
 * numeric sentinel — so no page can show "۰ کیلومتر" or "۰ تومان" for a value
 * the backend did not send.
 */
export function legacyCarDetailToListing(detail: LegacyCarDetail): Listing {
  const { price } = detail;

  const priceFields: Pick<
    Listing,
    | "price"
    | "priceAtomic"
    | "priceLabel"
    | "priceCurrencyLabel"
    | "priceCurrencyCode"
    | "priceUnavailable"
    | "priceCurrency"
  > = price.label
    ? {
        price: UNKNOWN_PRICE,
        ...(price.amount ? { priceAtomic: price.amount } : {}),
        priceLabel: price.label,
        ...(price.currency
          ? { priceCurrencyCode: price.currency, priceCurrencyLabel: price.currencyLabel ?? "" }
          : {}),
      }
    : price.negotiable
      ? { price: UNKNOWN_PRICE, priceCurrency: "negotiable" }
      : { price: UNKNOWN_PRICE, priceUnavailable: true };

  return {
    id: detail.id,
    source: "api",
    publicSlug: detail.slug,
    detailHref: null,
    title: detail.title,
    brand: detail.makeName ?? "",
    brandId: "",
    model: detail.modelName ?? "",
    year: detail.year,
    ...priceFields,
    km: detail.mileageKm ?? UNKNOWN_MILEAGE_KM,
    kmKnown: detail.mileageKm !== null,
    city: "",
    cityLabel: detail.cityName ?? "",
    bodyType: detail.bodyTypeName ?? "",
    images: detail.media,
    ...(detail.description.trim() ? { description: detail.description } : {}),
    ...(detail.color ? { color: detail.color } : {}),
    ...(detail.fuelLabel ? { fuel: detail.fuelLabel } : {}),
    ...(detail.transmissionLabel ? { transmission: detail.transmissionLabel } : {}),
    ...(detail.publishedAt ? { postedAt: detail.publishedAt, createdAt: detail.publishedAt } : {}),
  };
}
