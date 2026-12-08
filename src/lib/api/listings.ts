/**
 * Typed reader for the public listing feed (P4-05.3).
 *
 * Mirrors `apps/api/src/marketplace/http/dto/listing-response.dto.ts` and
 * `search-listings.query.dto.ts` exactly:
 * - the response is `{ items: ListingSummaryDto[], nextCursor: string | null }`
 *   with no page number and no total count;
 * - the accepted query parameter list is closed;
 * - `nextCursor` is opaque. It is forwarded byte-for-byte and never decoded,
 *   rebuilt or trimmed, because the server fingerprints it with the sort and the
 *   effective filter set.
 *
 * The feed is public, so `auth: false` keeps access tokens out of the request
 * and a 401 can never trigger a refresh. Failures reject; a malformed payload
 * rejects as `CatalogResponseError` instead of pretending to be an empty page.
 */
import { apiRequest } from "./client";
import { CatalogResponseError } from "./catalogErrors";
import type { CurrencyCode } from "../money";

export const LISTING_PAGE_DEFAULT_LIMIT = 20;
export const LISTING_PAGE_MAX_LIMIT = 50;
/** The backend rejects a normalized search shorter than this (trigram index). */
export const LISTING_SEARCH_MIN_LENGTH = 3;

/** `LISTING_SORTS` from `listing-cursor.ts`. */
export const LISTING_SORTS = [
  "newest",
  "price_asc",
  "price_desc",
  "year_desc",
  "km_asc",
  "popular",
] as const;

export type ListingSort = (typeof LISTING_SORTS)[number];

/** Sorts this phase exposes: price/popular would compare mixed currencies. */
export const SUPPORTED_FEED_SORTS = ["newest", "year_desc", "km_asc"] as const;

export interface PublicListingMedia {
  id: string;
  sortOrder: number;
  isPrimary: boolean;
  /** Same-origin API path, used exactly as returned. */
  url: string;
}

export interface PublicListingPrice {
  /** Atomic-unit integer string, or `null` when the listing has no price. */
  amount: string | null;
  currency: CurrencyCode | null;
  negotiable: boolean;
}

export interface PublicListing {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: string;
  condition: string;
  categoryId: string;
  typeId: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId: string | null;
  year: number;
  mileageKm: number | null;
  transmission: string | null;
  fuelType: string | null;
  color: string | null;
  price: PublicListingPrice;
  cityId: string | null;
  freeZoneId: string | null;
  attributes: Record<string, unknown>;
  viewsCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  media: PublicListingMedia[];
}

export interface PublicListingPage {
  items: PublicListing[];
  nextCursor: string | null;
}

/** The closed set of parameters `GET /listings` accepts. */
export interface PublicListingQuery {
  q?: string;
  categoryId?: string;
  typeId?: string;
  makeId?: string;
  modelId?: string;
  bodyTypeId?: string;
  cityId?: string;
  provinceId?: string;
  freeZoneId?: string;
  condition?: string;
  transmission?: string[];
  fuelType?: string[];
  yearMin?: number;
  yearMax?: number;
  /** Atomic-unit decimal strings; require `currency`. */
  priceMin?: string;
  priceMax?: string;
  currency?: CurrencyCode;
  negotiable?: boolean;
  hasPhotos?: boolean;
  sort?: ListingSort;
  limit?: number;
  cursor?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMedia(value: unknown): value is PublicListingMedia {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.sortOrder === "number" &&
    typeof value.isPrimary === "boolean" &&
    typeof value.url === "string"
  );
}

function isPrice(value: unknown): value is PublicListingPrice {
  if (!isRecord(value)) return false;
  const amount = value.amount;
  const currency = value.currency;
  return (
    (amount === null || typeof amount === "string") &&
    (currency === null || typeof currency === "string") &&
    typeof value.negotiable === "boolean" &&
    // An amount without a currency (or the reverse) is not a valid price pair.
    (amount === null) === (currency === null)
  );
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

/**
 * Structural check of one public listing row; the detail reader reuses it so a
 * detail payload can never accept a shape the feed would reject. Exported for
 * `readListingDetail` only.
 */
export function isPublicListing(value: unknown): value is PublicListing {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.status !== "string" ||
    typeof value.condition !== "string" ||
    typeof value.categoryId !== "string" ||
    !isNullableString(value.typeId) ||
    typeof value.makeId !== "string" ||
    typeof value.modelId !== "string" ||
    !isNullableString(value.bodyTypeId) ||
    typeof value.year !== "number" ||
    !(value.mileageKm === null || typeof value.mileageKm === "number") ||
    !isNullableString(value.transmission) ||
    !isNullableString(value.fuelType) ||
    !isNullableString(value.color) ||
    !isPrice(value.price) ||
    !isNullableString(value.cityId) ||
    !isNullableString(value.freeZoneId) ||
    !isRecord(value.attributes) ||
    typeof value.viewsCount !== "number" ||
    !isNullableString(value.publishedAt) ||
    !isNullableString(value.expiresAt) ||
    !Array.isArray(value.media)
  ) {
    return false;
  }

  return value.media.every(isMedia);
}

/** Reads one documented page, rejecting a payload that is not that shape. */
export function readListingPage(path: string, body: unknown): PublicListingPage {
  if (!isRecord(body)) {
    throw new CatalogResponseError(path, "body is not an object");
  }
  if (!Array.isArray(body.items)) {
    throw new CatalogResponseError(path, "`items` is not an array");
  }
  if (!(body.nextCursor === null || typeof body.nextCursor === "string")) {
    throw new CatalogResponseError(path, "`nextCursor` is neither a string nor null");
  }

  const items = body.items.map((item, index) => {
    if (!isPublicListing(item)) {
      throw new CatalogResponseError(path, `item ${index} has an unexpected shape`);
    }
    return item;
  });

  return { items, nextCursor: body.nextCursor };
}

function clampLimit(limit: number | undefined): number | undefined {
  if (limit === undefined) return undefined;
  if (!Number.isFinite(limit)) return undefined;
  return Math.min(Math.max(Math.trunc(limit), 1), LISTING_PAGE_MAX_LIMIT);
}

/**
 * Serializes the supported parameters only.
 *
 * Unset (`undefined`), empty-string and empty-array values are omitted so the
 * server never receives `makeId=` or an unknown/blank filter. The cursor is set
 * verbatim; `URLSearchParams` only percent-encodes it for transport.
 */
export function buildListingSearch(query: PublicListingQuery = {}): string {
  const params = new URLSearchParams();

  const setString = (key: string, value: string | undefined) => {
    if (typeof value !== "string") return;
    if (value.length === 0) return;
    params.set(key, value);
  };

  setString("q", query.q);
  setString("categoryId", query.categoryId);
  setString("typeId", query.typeId);
  setString("makeId", query.makeId);
  setString("modelId", query.modelId);
  setString("bodyTypeId", query.bodyTypeId);
  setString("cityId", query.cityId);
  setString("provinceId", query.provinceId);
  setString("freeZoneId", query.freeZoneId);
  setString("condition", query.condition);

  const setList = (key: string, values: string[] | undefined) => {
    if (!values) return;
    const filled = values.filter((value) => typeof value === "string" && value.length > 0);
    if (filled.length === 0) return;
    params.set(key, filled.join(","));
  };

  setList("transmission", query.transmission);
  setList("fuelType", query.fuelType);

  if (typeof query.yearMin === "number") params.set("yearMin", String(query.yearMin));
  if (typeof query.yearMax === "number") params.set("yearMax", String(query.yearMax));

  setString("priceMin", query.priceMin);
  setString("priceMax", query.priceMax);
  setString("currency", query.currency);

  if (query.negotiable === true) params.set("negotiable", "true");
  if (query.hasPhotos === true) params.set("hasPhotos", "true");

  setString("sort", query.sort);

  const limit = clampLimit(query.limit);
  if (limit !== undefined) params.set("limit", String(limit));

  setString("cursor", query.cursor);

  const search = params.toString();
  return search ? `/listings?${search}` : "/listings";
}

export async function fetchListingPage(query: PublicListingQuery = {}): Promise<PublicListingPage> {
  const path = buildListingSearch(query);
  const body = await apiRequest<unknown>(path, { auth: false });
  return readListingPage(path, body);
}
