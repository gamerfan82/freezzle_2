/**
 * P4-06.8.3 — view model for one seller's server-backed listing detail.
 *
 * The detail response is the only source. Nothing is filled in from the local
 * listing store, from the list page's cached rows, or from a catalogue guess:
 *
 * - `id` (backend UUID) and `slug` (public route) stay separate identifiers;
 *   the seller route is built from the UUID only;
 * - the backend status is kept verbatim and only labelled, never mapped onto
 *   the local `active|pending|expired|draft` vocabulary;
 * - money keeps the exact atomic-unit string plus its currency (reusing the
 *   list view model's price mapping), never a JavaScript number;
 * - unknown enum values are shown as the raw backend value instead of being
 *   converted into a different one;
 * - a set taxonomy/location id that the shared catalogue cannot resolve renders
 *   as an explicit "unavailable" label — never as the UUID;
 * - the public page link exists only for a `PUBLISHED` listing with a valid,
 *   future `expiresAt`, and is built with the existing public route helper;
 * - media is metadata only: the seller DTO carries no usable image URL and the
 *   public media endpoint does not serve unmoderated images, so no src is ever
 *   constructed.
 */
import { classifySellerApiError, type SellerListing, type SellerListingMedia } from "../api/sellerListings";
import { apiDetailHref } from "../detailRoute";
import type { ResolvedSellerListingNames } from "../listingCatalog";
import { toPersianDigits } from "../persianDigits";
import type { SellerFlowLocalReason } from "./draftWorkflow";
import {
  formatSellerListingDate,
  sellerListingStatusLabel,
  toSellerListingPriceView,
  type SellerListingPriceView,
  type SellerListingsErrorKind,
} from "./sellerListingListModel";

// ---------------------------------------------------------------------------
// Route identity
// ---------------------------------------------------------------------------

/**
 * A backend UUID is the only identifier this route accepts: 8-4-4-4-12 hex.
 *
 * A public slug (`car-…`), a local `my-…` id or anything else is rejected, so a
 * slug can never reach `GET /seller/listings/:id` and a UUID can never be
 * mistaken for one.
 */
const LISTING_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseSellerListingRouteId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return LISTING_UUID_PATTERN.test(id) ? id : null;
}

/** `/panel/listings/<uuid>` — the seller detail route, never a slug route. */
export function sellerListingDetailHref(listingId: string): string {
  return `/panel/listings/${encodeURIComponent(listingId)}`;
}

// ---------------------------------------------------------------------------
// Enum labels (unknown values keep their raw backend form)
// ---------------------------------------------------------------------------

export const SELLER_CONDITION_LABELS: Record<string, string> = {
  NEW: "نو",
  USED: "کارکرده",
};

export const SELLER_TRANSMISSION_LABELS: Record<string, string> = {
  MANUAL: "دستی",
  AUTOMATIC: "اتوماتیک",
};

export const SELLER_FUEL_LABELS: Record<string, string> = {
  PETROL: "بنزین",
  DIESEL: "دیزل",
  HYBRID: "هیبرید",
  ELECTRIC: "برقی",
  CNG: "سی‌ان‌جی",
  LPG: "ال‌پی‌جی",
};

export const SELLER_ARCHIVE_REASON_LABELS: Record<string, string> = {
  SELLER: "بایگانی توسط فروشنده",
  ADMIN: "بایگانی توسط مدیر",
  AUTO_EXPIRED: "بایگانی خودکار پس از انقضا",
};

export const SELLER_MEDIA_STATUS_LABELS: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأییدشده",
  REJECTED: "ردشده",
};

/** Calendar-free label for a value the server sent but sent nothing readable for. */
export const SELLER_UNKNOWN_VALUE_LABEL = "نامشخص";

/**
 * A known label for a known value; the raw value for an unknown one; `null`
 * when the server sent nothing. An unknown value is never replaced by another.
 */
export function sellerEnumLabel(
  labels: Record<string, string>,
  value: unknown,
): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  return Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : value;
}

// ---------------------------------------------------------------------------
// Facts / dates / media
// ---------------------------------------------------------------------------

export interface SellerListingDetailFact {
  key: string;
  label: string;
  value: string;
}

export interface SellerListingDetailDate {
  key: string;
  label: string;
  value: string;
}

function resolvedName(name: string | undefined): string | null {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed ? trimmed : null;
}

/** A set id with no catalogue match is labelled, never rendered as the UUID. */
function taxonomyValue(id: string | null, name: string | undefined): string | null {
  if (!id) return null;
  return resolvedName(name) ?? SELLER_UNKNOWN_VALUE_LABEL;
}

/** Only fields the server actually returned, with resolvable labels. */
export function buildSellerListingFacts(
  dto: SellerListing,
  names: ResolvedSellerListingNames = {},
): SellerListingDetailFact[] {
  const facts: SellerListingDetailFact[] = [];
  const push = (key: string, label: string, value: string | null) => {
    if (value) facts.push({ key, label, value });
  };

  push("condition", "وضعیت خودرو", sellerEnumLabel(SELLER_CONDITION_LABELS, dto.condition));
  push(
    "year",
    "سال ساخت",
    typeof dto.year === "number" && Number.isFinite(dto.year) ? toPersianDigits(dto.year) : null,
  );
  push("category", "دسته‌بندی", taxonomyValue(dto.categoryId, names.categoryName));
  push("make", "برند", taxonomyValue(dto.makeId, names.makeName));
  push("model", "مدل", taxonomyValue(dto.modelId, names.modelName));
  push("bodyType", "نوع بدنه", taxonomyValue(dto.bodyTypeId, names.bodyTypeName));

  if (typeof dto.mileageKm === "number" && Number.isFinite(dto.mileageKm)) {
    push(
      "mileage",
      "کارکرد",
      `${toPersianDigits(dto.mileageKm.toLocaleString("en-US"))} کیلومتر`,
    );
  }

  push("transmission", "گیربکس", sellerEnumLabel(SELLER_TRANSMISSION_LABELS, dto.transmission));
  push("fuelType", "سوخت", sellerEnumLabel(SELLER_FUEL_LABELS, dto.fuelType));
  push(
    "color",
    "رنگ بدنه",
    typeof dto.color === "string" && dto.color.trim() ? dto.color.trim() : null,
  );
  push("city", "شهر", taxonomyValue(dto.cityId, names.cityName));
  push("freeZone", "منطقه آزاد", taxonomyValue(dto.freeZoneId, names.freeZoneName));

  return facts;
}

/** Every timestamp the server sent, in a stable display order. */
export function buildSellerListingDates(dto: SellerListing): SellerListingDetailDate[] {
  const dates: SellerListingDetailDate[] = [];
  const push = (key: string, label: string, iso: unknown) => {
    const value = formatSellerListingDate(iso);
    if (value) dates.push({ key, label, value });
  };

  push("createdAt", "تاریخ ثبت", dto.createdAt);
  push("updatedAt", "آخرین به‌روزرسانی", dto.updatedAt);
  push("publishedAt", "تاریخ انتشار", dto.publishedAt);
  push("expiresAt", "پایان اعتبار", dto.expiresAt);
  push("archivedAt", "تاریخ بایگانی", dto.archivedAt);
  push("soldAt", "تاریخ فروش", dto.soldAt);

  return dates;
}

export interface SellerListingMediaView {
  /** Media UUID; the row is not a URL and carries none. */
  id: string;
  status: string | null;
  statusLabel: string;
  isPrimary: boolean;
  mimeType: string;
  sizeLabel: string | null;
  dimensionsLabel: string | null;
  sortOrder: number;
  uploadedAtLabel: string | null;
}

/** Bytes as a human-readable Persian size, computed from the server's number. */
export function formatSellerMediaSize(bytes: unknown): string | null {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${toPersianDigits(Math.round(bytes))} بایت`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${toPersianDigits(Math.round(kilobytes))} کیلوبایت`;
  return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
}

/** Metadata only: no `url` is derived from the media id or anything else. */
export function toSellerListingMediaViews(
  media: readonly SellerListingMedia[] | unknown,
): SellerListingMediaView[] {
  if (!Array.isArray(media)) return [];

  return media
    .filter((row): row is SellerListingMedia => !!row && typeof row === "object" && typeof row.id === "string")
    .map((row) => ({
      id: row.id,
      status: typeof row.status === "string" ? row.status : null,
      statusLabel:
        sellerEnumLabel(SELLER_MEDIA_STATUS_LABELS, row.status) ?? SELLER_UNKNOWN_VALUE_LABEL,
      isPrimary: row.isPrimary === true,
      mimeType: typeof row.mimeType === "string" && row.mimeType ? row.mimeType : SELLER_UNKNOWN_VALUE_LABEL,
      sizeLabel: formatSellerMediaSize(row.byteSize),
      dimensionsLabel:
        typeof row.width === "number" && typeof row.height === "number"
          ? `${toPersianDigits(row.width)}×${toPersianDigits(row.height)}`
          : null,
      sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 0,
      uploadedAtLabel: formatSellerListingDate(row.uploadedAt),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export const SELLER_MEDIA_PREVIEW_NOTE =
  "پیش‌نمایش تصاویر فروشنده فعلاً در دسترس نیست؛ فقط مشخصات فایل‌های بارگذاری‌شده نمایش داده می‌شود.";

// ---------------------------------------------------------------------------
// Public link
// ---------------------------------------------------------------------------

export interface SellerListingPublicLink {
  href: string;
  label: string;
}

/**
 * The public page of this listing, only while it is genuinely public.
 *
 * The decision is made from the fetched detail response — not from the list
 * cache or a local status: the status must be exactly `PUBLISHED` and
 * `expiresAt` must parse to a moment in the future. Anything else gets no link
 * at all, so no dead or misleading public link is rendered.
 */
export function sellerListingPublicLink(
  dto: Pick<SellerListing, "status" | "slug" | "expiresAt">,
  now: Date = new Date(),
): SellerListingPublicLink | null {
  if (dto.status !== "PUBLISHED") return null;

  const slug = typeof dto.slug === "string" ? dto.slug.trim() : "";
  if (!slug) return null;

  if (typeof dto.expiresAt !== "string" || dto.expiresAt === "") return null;
  const expiresAt = new Date(dto.expiresAt);
  if (Number.isNaN(expiresAt.getTime())) return null;
  if (expiresAt.getTime() <= now.getTime()) return null;

  return { href: apiDetailHref(slug), label: "مشاهده صفحه عمومی آگهی" };
}

// ---------------------------------------------------------------------------
// Detail view model
// ---------------------------------------------------------------------------

export interface SellerListingRejectionDetail {
  reason: string;
  rejectedAtLabel: string | null;
}

export interface SellerListingArchiveDetail {
  /** Raw backend value, kept for diagnostics. */
  raw: string;
  label: string;
}

export interface SellerListingDetailView {
  /** Explicit source: this view never contains local listing data. */
  origin: "server";
  /** Backend UUID — the seller route identity. */
  id: string;
  /** Public slug — read-only here; the public link is the only place it routes. */
  slug: string;
  title: string;
  description: string;
  /** Exact backend status (or `null` when absent); never local vocabulary. */
  status: string | null;
  statusLabel: string;
  price: SellerListingPriceView;
  facts: SellerListingDetailFact[];
  dates: SellerListingDetailDate[];
  rejection: SellerListingRejectionDetail | null;
  archiveReason: SellerListingArchiveDetail | null;
  views: number;
  viewsLabel: string;
  media: SellerListingMediaView[];
  /** Always `false` in this phase: the DTO has no seller-usable image URL. */
  mediaPreviewAvailable: false;
  publicLink: SellerListingPublicLink | null;
}

export function toSellerListingDetail(
  dto: SellerListing,
  names: ResolvedSellerListingNames = {},
  now: Date = new Date(),
): SellerListingDetailView {
  const rejection =
    dto.rejection && typeof dto.rejection.reason === "string"
      ? {
          reason: dto.rejection.reason,
          rejectedAtLabel: formatSellerListingDate(dto.rejection.rejectedAt),
        }
      : null;

  const archiveReasonLabel = sellerEnumLabel(SELLER_ARCHIVE_REASON_LABELS, dto.archiveReason);
  const views =
    typeof dto.viewsCount === "number" && Number.isFinite(dto.viewsCount) ? dto.viewsCount : 0;

  return {
    origin: "server",
    id: dto.id,
    slug: typeof dto.slug === "string" ? dto.slug : "",
    title: typeof dto.title === "string" ? dto.title : "",
    description: typeof dto.description === "string" ? dto.description : "",
    status: typeof dto.status === "string" ? dto.status : null,
    statusLabel: sellerListingStatusLabel(dto.status),
    price: toSellerListingPriceView(dto.price),
    facts: buildSellerListingFacts(dto, names),
    dates: buildSellerListingDates(dto),
    rejection,
    archiveReason:
      archiveReasonLabel && typeof dto.archiveReason === "string"
        ? { raw: dto.archiveReason, label: archiveReasonLabel }
        : null,
    views,
    viewsLabel: toPersianDigits(views.toLocaleString("en-US")),
    media: toSellerListingMediaViews(dto.media),
    mediaPreviewAvailable: false,
    publicLink: sellerListingPublicLink(dto, now),
  };
}

// ---------------------------------------------------------------------------
// Payload validation (fail safe, never an empty page)
// ---------------------------------------------------------------------------

function isMediaRecord(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const media = value as Partial<SellerListingMedia>;
  return (
    typeof media.id === "string" &&
    typeof media.isPrimary === "boolean" &&
    typeof media.sortOrder === "number" &&
    // An unknown moderation value is displayed as unknown, not rejected here.
    typeof media.status === "string"
  );
}

/**
 * Trusts a detail response only when it is the listing that was asked for.
 *
 * A response for another id, a non-array media collection or a missing status
 * is a malformed payload: the page reports it instead of rendering a partial
 * listing as if it were the seller's.
 */
export function isSellerListingDetailPayload(
  value: unknown,
  expectedId: string,
): value is SellerListing {
  if (!value || typeof value !== "object") return false;
  const listing = value as Partial<SellerListing>;
  if (listing.id !== expectedId) return false;
  if (typeof listing.slug !== "string") return false;
  if (typeof listing.title !== "string") return false;
  if (typeof listing.createdAt !== "string") return false;
  if (typeof listing.status !== "string") return false;
  if (!Array.isArray(listing.media)) return false;
  return listing.media.every(isMediaRecord);
}

// ---------------------------------------------------------------------------
// Failures
// ---------------------------------------------------------------------------

export type SellerListingDetailErrorKind = SellerListingsErrorKind | "invalid-id";

export interface SellerListingDetailError {
  kind: SellerListingDetailErrorKind;
  title: string;
  message: string;
  retryable: boolean;
}

/** Carries a pre-classified failure through a promise chain unchanged. */
export class SellerListingDetailFailure extends Error {
  readonly detail: SellerListingDetailError;

  constructor(detail: SellerListingDetailError) {
    super(detail.message);
    this.name = "SellerListingDetailFailure";
    this.detail = detail;
  }
}

export function invalidSellerListingIdError(): SellerListingDetailError {
  return {
    kind: "invalid-id",
    title: "شناسه آگهی نامعتبر است",
    message: "نشانی این صفحه معتبر نیست.",
    retryable: false,
  };
}

export function invalidSellerListingDetailError(): SellerListingDetailFailure {
  return new SellerListingDetailFailure({
    kind: "invalid-response",
    title: "بارگذاری ناموفق بود",
    message: "پاسخ سرور قابل خواندن نبود. دوباره تلاش کنید.",
    retryable: true,
  });
}

/**
 * Access states for a session that may not use the seller endpoints at all.
 * The message never reveals what exists on the server.
 */
export function describeSellerListingEligibility(
  reason: SellerFlowLocalReason,
): SellerListingDetailError {
  switch (reason) {
    case "session-initializing":
    case "unauthenticated":
      return {
        kind: "unauthenticated",
        title: "نشست شما معتبر نیست",
        message: "برای مشاهده این آگهی وارد حساب خود شوید.",
        retryable: false,
      };
    case "dealer-session":
      return {
        kind: "forbidden",
        title: "دسترسی مجاز نیست",
        message: "این بخش فقط برای حساب کاربری عادی است.",
        retryable: false,
      };
    default:
      return {
        kind: "forbidden",
        title: "دسترسی مجاز نیست",
        message: "این حساب اجازه مشاهده آگهی‌های سرور را ندارد.",
        retryable: false,
      };
  }
}

/**
 * Classifies a failed detail request.
 *
 * The backend answers every listing the seller may not read — unknown, another
 * seller's, deleted — with the same 404, so it is one neutral `not-found` state
 * that neither distinguishes ownership nor is retried blindly.
 */
export function describeSellerListingDetailError(error: unknown): SellerListingDetailError {
  if (error instanceof SellerListingDetailFailure) return error.detail;

  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind,
        title: "نشست شما معتبر نیست",
        message: "برای مشاهده این آگهی دوباره وارد حساب خود شوید.",
        retryable: false,
      };
    case "forbidden":
      return {
        kind,
        title: "دسترسی مجاز نیست",
        message: "این حساب اجازه مشاهده این آگهی را ندارد.",
        retryable: false,
      };
    case "not-found":
      return {
        kind,
        title: "آگهی پیدا نشد",
        message: "این آگهی وجود ندارد یا در دسترس حساب شما نیست.",
        retryable: false,
      };
    case "network":
      return {
        kind,
        title: "بارگذاری ناموفق بود",
        message: "ارتباط با سرور برقرار نشد. اتصال خود را بررسی کنید.",
        retryable: true,
      };
    case "server":
      return {
        kind,
        title: "بارگذاری ناموفق بود",
        message: "سرور موقتاً پاسخ نمی‌دهد. کمی بعد دوباره تلاش کنید.",
        retryable: true,
      };
    default:
      return {
        kind,
        title: "بارگذاری ناموفق بود",
        message: "دریافت این آگهی از سرور ممکن نشد.",
        retryable: true,
      };
  }
}
