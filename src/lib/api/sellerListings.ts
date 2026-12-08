/**
 * Typed client for the authenticated seller listing endpoints (P4-06.4).
 *
 * Mirrors the NestJS controller and DTOs in
 * `apps/api/src/marketplace/http/seller-listings.controller.ts` and
 * `dto/seller-listing-request.dto.ts` / `dto/seller-listing-response.dto.ts`:
 *
 * - the seller comes from the access token; no seller id is ever sent;
 * - ids are backend UUID strings, kept separate from the public `slug`;
 * - price amounts stay exact atomic-unit decimal strings — never numbers;
 * - nullable fields stay nullable (no defaults are filled in);
 * - media carries its moderation `status`/`isPrimary` and never a public URL;
 * - statuses are returned exactly as the server owns them; this module never
 *   maps them to the local `pending|active|expired|draft` vocabulary.
 *
 * Transport, authentication and refresh are the shared `apiRequest` client:
 * relative `/api/v1` paths (Next.js rewrite), in-memory access token and one
 * refresh attempt on a 401. There is deliberately no retry for any other
 * failure: create and upload are not idempotent, so a network error or a 5xx
 * propagates to the caller as one attempt. Only an unambiguous 401 (rejected
 * before the handler ran) is retried once after a successful refresh.
 *
 * The low-level layer stays UI-free: failures are `ApiError`s with the
 * backend's status/code preserved, plus `classifySellerApiError` for a
 * structured category. Persian copy belongs to the caller.
 */
import { ApiError, apiRequest } from "./client";

// ---------------------------------------------------------------------------
// Backend enums (exact Prisma values)
// ---------------------------------------------------------------------------

export type SellerListingStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "REJECTED"
  | "SUSPENDED"
  | "SOLD"
  | "ARCHIVED";

export type SellerListingCondition = "NEW" | "USED";
export type SellerListingTransmission = "MANUAL" | "AUTOMATIC";
export type SellerListingFuelType =
  | "PETROL"
  | "DIESEL"
  | "HYBRID"
  | "ELECTRIC"
  | "CNG"
  | "LPG";
export type SellerListingCurrency = "IRR" | "TOMAN" | "USD" | "AED";
export type SellerListingMediaStatus = "PENDING" | "APPROVED" | "REJECTED";
export type SellerListingArchiveReason = "SELLER" | "ADMIN" | "AUTO_EXPIRED";

// ---------------------------------------------------------------------------
// Request contracts
// ---------------------------------------------------------------------------

/** Atomic-unit integer string plus its currency; both are sent together. */
export interface SellerListingPriceInput {
  /** `^(0|[1-9]\d*)$`, at most 10^15. TOMAN/IRR whole units, USD/AED cents/fils. */
  amount: string;
  currency: SellerListingCurrency;
  negotiable?: boolean;
}

/** Body of `POST /seller/listings`. `sellerId`, `status` and audit fields are absent by design. */
export interface CreateSellerListingDraftInput {
  /** Unique public route identifier; this module never generates one. */
  slug: string;
  title: string;
  description: string;
  condition: SellerListingCondition;
  year: number;
  categoryId: string;
  typeId?: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId?: string | null;
  mileageKm?: number | null;
  transmission?: SellerListingTransmission | null;
  fuelType?: SellerListingFuelType | null;
  color?: string | null;
  /** Omit entirely for a listing without a price (the server has no default currency). */
  price?: SellerListingPriceInput;
  cityId?: string | null;
  freeZoneId?: string | null;
  attributes?: Record<string, unknown>;
}

/** Body of `PATCH /seller/listings/:id/content`; `null` clears a nullable field. */
export interface UpdateSellerListingContentInput {
  title?: string;
  description?: string;
  condition?: SellerListingCondition;
  year?: number;
  transmission?: SellerListingTransmission | null;
  fuelType?: SellerListingFuelType | null;
  color?: string | null;
  categoryId?: string;
  typeId?: string | null;
  makeId?: string;
  modelId?: string;
  bodyTypeId?: string | null;
  attributes?: Record<string, unknown>;
}

/**
 * Body of `PATCH /seller/listings/:id/commercial`.
 *
 * `price: null` removes the price pair; omitting it keeps the stored price.
 * A flag-only update (`priceNegotiable`) is supported by the server.
 */
export interface UpdateSellerListingCommercialInput {
  price?: SellerListingPriceInput | null;
  priceNegotiable?: boolean;
  mileageKm?: number | null;
}

/** Query of `GET /seller/listings`; the cursor is bound to `status`. */
export interface SellerListingsQuery {
  status?: SellerListingStatus;
  /** 1..50 (server default 20). Clamped by {@link buildSellerListingsSearch}. */
  limit?: number;
  cursor?: string;
}

// ---------------------------------------------------------------------------
// Response contracts (SellerListingDto / SellerListingPageDto)
// ---------------------------------------------------------------------------

export interface SellerListingPrice {
  /** Exact atomic-unit decimal string, or `null` when the listing has no price. */
  amount: string | null;
  currency: SellerListingCurrency | null;
  negotiable: boolean;
}

export interface SellerListingMedia {
  id: string;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isPrimary: boolean;
  status: SellerListingMediaStatus;
  uploadedAt: string | null;
}

export interface SellerListingRejection {
  reason: string;
  rejectedAt: string;
}

export interface SellerListing {
  /** Backend UUID for every seller call; never the public slug. */
  id: string;
  /** Public route identifier; read-only here and never generated client-side. */
  slug: string;
  title: string;
  description: string;
  status: SellerListingStatus;
  condition: SellerListingCondition;
  categoryId: string;
  typeId: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId: string | null;
  year: number;
  mileageKm: number | null;
  transmission: SellerListingTransmission | null;
  fuelType: SellerListingFuelType | null;
  color: string | null;
  price: SellerListingPrice;
  cityId: string | null;
  freeZoneId: string | null;
  attributes: Record<string, unknown>;
  viewsCount: number;
  /** Purged audit rows are omitted by the server; no public URL is included. */
  media: SellerListingMedia[];
  publishedAt: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  archiveReason: SellerListingArchiveReason | null;
  soldAt: string | null;
  rejection: SellerListingRejection | null;
  createdAt: string;
  updatedAt: string;
}

export interface SellerListingPage {
  items: SellerListing[];
  nextCursor: string | null;
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const LISTINGS_PATH = "/seller/listings";
export const SELLER_LISTINGS_MAX_LIMIT = 50;

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

export function sellerListingPath(listingId: string): string {
  return `${LISTINGS_PATH}/${encodeSegment(listingId)}`;
}

export function sellerListingContentPath(listingId: string): string {
  return `${sellerListingPath(listingId)}/content`;
}

export function sellerListingCommercialPath(listingId: string): string {
  return `${sellerListingPath(listingId)}/commercial`;
}

export function sellerListingMediaPath(listingId: string): string {
  return `${sellerListingPath(listingId)}/media`;
}

export function sellerListingMediaDeletePath(listingId: string, mediaId: string): string {
  return `${sellerListingMediaPath(listingId)}/${encodeSegment(mediaId)}`;
}

export function sellerListingMediaPrimaryPath(listingId: string, mediaId: string): string {
  return `${sellerListingMediaDeletePath(listingId, mediaId)}/primary`;
}

/**
 * Builds `GET /seller/listings` with only the supported parameters.
 *
 * Blank/undefined values are omitted; the cursor is percent-encoded verbatim
 * (the server signed it). `limit` is clamped to the documented 1..50 range so
 * a caller bug cannot turn into a 400 that hides the intended page size.
 */
export function buildSellerListingsSearch(query: SellerListingsQuery = {}): string {
  const params = new URLSearchParams();

  if (query.status) params.set("status", query.status);

  if (query.limit !== undefined && Number.isFinite(query.limit)) {
    const limit = Math.min(
      SELLER_LISTINGS_MAX_LIMIT,
      Math.max(1, Math.trunc(query.limit)),
    );
    params.set("limit", String(limit));
  }

  if (query.cursor) params.set("cursor", query.cursor);

  const search = params.toString();
  return search ? `${LISTINGS_PATH}?${search}` : LISTINGS_PATH;
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

/** `POST /seller/listings` — creates an owned `DRAFT`. No automatic retry. */
export function createSellerListingDraft(
  input: CreateSellerListingDraftInput,
): Promise<SellerListing> {
  return apiRequest<SellerListing>(LISTINGS_PATH, { method: "POST", json: input });
}

/** `GET /seller/listings` — one page of the seller's listings, newest update first. */
export function fetchSellerListings(
  query: SellerListingsQuery = {},
): Promise<SellerListingPage> {
  return apiRequest<SellerListingPage>(buildSellerListingsSearch(query));
}

/** `GET /seller/listings/:id` — one owned listing; a foreign id is a 404. */
export function fetchSellerListing(listingId: string): Promise<SellerListing> {
  return apiRequest<SellerListing>(sellerListingPath(listingId));
}

/** `PATCH /seller/listings/:id/content` — review-gated content fields. */
export function updateSellerListingContent(
  listingId: string,
  input: UpdateSellerListingContentInput,
): Promise<SellerListing> {
  return apiRequest<SellerListing>(sellerListingContentPath(listingId), {
    method: "PATCH",
    json: input,
  });
}

/** `PATCH /seller/listings/:id/commercial` — price/negotiable/mileage, no re-review. */
export function updateSellerListingCommercial(
  listingId: string,
  input: UpdateSellerListingCommercialInput,
): Promise<SellerListing> {
  return apiRequest<SellerListing>(sellerListingCommercialPath(listingId), {
    method: "PATCH",
    json: input,
  });
}

/**
 * `POST /seller/listings/:id/media` — one image per request.
 *
 * The multipart field is exactly `file`; the browser must add the boundary, so
 * no `Content-Type` header is set. A `File` keeps its own name; a bare `Blob`
 * should be given a filename. The server stores it as `PENDING` and makes the
 * first upload the primary image. No automatic retry.
 */
export function uploadSellerListingMedia(
  listingId: string,
  file: Blob,
  fileName?: string,
): Promise<SellerListingMedia> {
  const form = new FormData();
  if (fileName) {
    form.append("file", file, fileName);
  } else {
    form.append("file", file);
  }

  return apiRequest<SellerListingMedia>(sellerListingMediaPath(listingId), {
    method: "POST",
    form,
  });
}

/** `PUT /seller/listings/:id/media/:mediaId/primary` — target must already be `APPROVED`. */
export function setSellerListingPrimaryMedia(
  listingId: string,
  mediaId: string,
): Promise<SellerListingMedia> {
  return apiRequest<SellerListingMedia>(
    sellerListingMediaPrimaryPath(listingId, mediaId),
    { method: "PUT" },
  );
}

/** `DELETE /seller/listings/:id/media/:mediaId` — 204, only pending non-primary images. */
export async function deleteSellerListingMedia(
  listingId: string,
  mediaId: string,
): Promise<void> {
  await apiRequest<void>(sellerListingMediaDeletePath(listingId, mediaId), {
    method: "DELETE",
  });
}

/** `POST /seller/listings/:id/submit` — requires an approved primary image. */
export function submitSellerListing(listingId: string): Promise<SellerListing> {
  return apiRequest<SellerListing>(`${sellerListingPath(listingId)}/submit`, {
    method: "POST",
  });
}

/** `POST /seller/listings/:id/archive` — records `archiveReason = SELLER`. */
export function archiveSellerListing(listingId: string): Promise<SellerListing> {
  return apiRequest<SellerListing>(`${sellerListingPath(listingId)}/archive`, {
    method: "POST",
  });
}

// ---------------------------------------------------------------------------
// Error classification
// ---------------------------------------------------------------------------

/** Structured failure categories for callers; the underlying `ApiError` is unchanged. */
export type SellerApiFailureKind =
  | "unauthenticated"
  | "forbidden"
  | "not-found"
  | "validation"
  | "invalid-state"
  | "slug-conflict"
  | "media-too-large"
  | "media-unsupported"
  | "media-unavailable"
  | "network"
  | "server"
  | "unknown";

/** 400 codes that describe the uploaded file rather than listing content. */
const MEDIA_VALIDATION_CODES = new Set([
  "MEDIA_FILE_REQUIRED",
  "MEDIA_UPLOAD_INVALID",
  "UNSUPPORTED_MEDIA_TYPE",
  "INVALID_IMAGE_DATA",
  "INVALID_IMAGE_DIMENSIONS",
]);

/**
 * Classifies a seller-call failure without inventing a message.
 *
 * `ApiError.status`/`code` are the backend's own; a thrown `TypeError` is the
 * browser's fetch failure (network/offline), and a 5xx is `server`. Auth
 * failures are reported separately from authorization failures.
 */
export function classifySellerApiError(error: unknown): SellerApiFailureKind {
  if (error instanceof ApiError) {
    if (error.code === "MEDIA_STORAGE_UNAVAILABLE") return "media-unavailable";

    switch (error.status) {
      case 400:
        return error.code && MEDIA_VALIDATION_CODES.has(error.code)
          ? "media-unsupported"
          : "validation";
      case 401:
        return "unauthenticated";
      case 403:
        return "forbidden";
      case 404:
        return "not-found";
      case 409:
        return error.code === "SLUG_TAKEN" ? "slug-conflict" : "invalid-state";
      case 413:
        return "media-too-large";
      default:
        return error.status >= 500 ? "server" : "unknown";
    }
  }

  if (error instanceof TypeError) return "network";

  return "unknown";
}
