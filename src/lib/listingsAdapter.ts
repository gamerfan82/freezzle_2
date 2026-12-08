/**
 * Adapter between the public listing API and the existing listing-card model
 * (P4-05.3).
 *
 * Only fields the backend actually supplies are mapped. The card's legacy shape
 * is kept, with a handful of optional additions (`PublicListingFields`) instead
 * of faking data:
 * - names arrive as taxonomy/location UUIDs, so the caller resolves them; an
 *   unresolved name stays empty rather than being invented;
 * - money stays an exact atomic string with its currency (no Toman conversion,
 *   no JavaScript float);
 * - a missing mileage, image, seller, phone, view count or promotion badge is
 *   never filled in.
 */
import type { Listing } from "./listings";
import type { PublicListing, PublicListingPrice } from "./api/listings";
import {
  CURRENCY_LABELS,
  formatAtomicAmount,
  isCurrencyCode,
  type CurrencyCode,
} from "./money";

export interface PublicListingLookups {
  makeName?: (makeId: string) => string | undefined;
  modelName?: (modelId: string) => string | undefined;
  cityName?: (cityId: string | null) => string | undefined;
  bodyTypeName?: (bodyTypeId: string | null) => string | undefined;
}

/**
 * Media in display order: the backend's primary image first, then the rest in
 * the order the API returned it. Shared by the card and the detail page so both
 * show the same hero for the same listing.
 */
export function orderMediaByPrimary<T extends { isPrimary: boolean }>(
  media: readonly T[],
): T[] {
  const items = [...media];
  const primaryIndex = items.findIndex((item) => item.isPrimary);
  if (primaryIndex > 0) {
    return [items[primaryIndex], ...items.slice(0, primaryIndex), ...items.slice(primaryIndex + 1)];
  }
  return items;
}

/**
 * Image URLs in display order. URLs are used exactly as returned (same-origin
 * API paths), never converted to data URLs.
 */
export function orderPublicMedia(dto: PublicListing): string[] {
  return orderMediaByPrimary(dto.media).map((item) => item.url);
}

/**
 * The shared price view of one public listing.
 *
 * The atomic amount string stays exact and is never parsed into a number; a
 * price that cannot be shown exactly is marked `unavailable` instead of being
 * rounded. Both the card and the detail page render from this shape.
 */
export interface PublicPriceView {
  amount: string | null;
  currency: CurrencyCode | null;
  currencyLabel: string | null;
  label: string | null;
  negotiable: boolean;
  unavailable: boolean;
}

export function resolvePublicPrice(price: PublicListingPrice): PublicPriceView {
  const { amount, currency, negotiable } = price;

  if (amount === null || currency === null) {
    // No amount: only the backend's own `negotiable` flag may say «توافقی».
    return {
      amount: null,
      currency: null,
      currencyLabel: null,
      label: null,
      negotiable,
      unavailable: !negotiable,
    };
  }

  const code: CurrencyCode | null = isCurrencyCode(currency) ? currency : null;
  const label = code ? formatAtomicAmount(amount, code) : null;

  return {
    amount,
    currency: code,
    currencyLabel: code ? CURRENCY_LABELS[code] : null,
    label,
    negotiable,
    unavailable: label === null,
  };
}

function resolvePrice(
  dto: PublicListing,
): Pick<
  Listing,
  "price" | "priceAtomic" | "priceLabel" | "priceCurrencyLabel" | "priceCurrencyCode" | "priceUnavailable" | "priceCurrency"
> {
  const view = resolvePublicPrice(dto.price);

  // No amount: the card shows "توافقی" only when the API says it is negotiable.
  if (view.amount === null) {
    return view.negotiable
      ? { price: 0, priceCurrency: "negotiable" }
      : { price: 0, priceUnavailable: true };
  }

  return {
    // Kept for the legacy type only; display always uses the string fields.
    price: 0,
    priceAtomic: view.amount,
    ...(view.label ? { priceLabel: view.label } : {}),
    ...(view.currency
      ? { priceCurrencyCode: view.currency, priceCurrencyLabel: view.currencyLabel ?? "" }
      : {}),
    ...(view.label ? {} : { priceUnavailable: true }),
    ...(view.negotiable ? { priceCurrency: "negotiable" as const } : {}),
  };
}

/** Maps one public API listing onto the listing-card model. */
export function adaptPublicListing(
  dto: PublicListing,
  lookups: PublicListingLookups = {},
): Listing {
  const priceFields = resolvePrice(dto);

  return {
    id: dto.id,
    title: dto.title,
    brand: lookups.makeName?.(dto.makeId) ?? "",
    // The UUID keeps API listings distinct from legacy slug-like brand ids.
    brandId: dto.makeId,
    model: lookups.modelName?.(dto.modelId) ?? "",
    year: dto.year,
    ...priceFields,
    km: dto.mileageKm ?? 0,
    kmKnown: dto.mileageKm !== null,
    city: "",
    cityLabel: lookups.cityName?.(dto.cityId) ?? "",
    bodyType: lookups.bodyTypeName?.(dto.bodyTypeId) ?? "",
    images: orderPublicMedia(dto),
    description: dto.description || undefined,
    postedAt: dto.publishedAt ?? undefined,
    createdAt: dto.publishedAt ?? undefined,
    publicSlug: dto.slug,
    source: "api",
    // No local href: this row is routed by `detailRouteFor` to `/car/<slug>`
    // from `publicSlug`, and must never be resolved by a local id lookup.
    detailHref: null,
    // Deliberately absent: verified, phone/contact, viewsCount, premium/vip,
    // isDealer, features/specs the API does not return.
  };
}

export function adaptPublicListingPage(
  items: readonly PublicListing[],
  lookups: PublicListingLookups = {},
): Listing[] {
  return items.map((item) => adaptPublicListing(item, lookups));
}
