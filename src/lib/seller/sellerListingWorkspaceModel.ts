/**
 * P5-C1 — view model of the customer "آگهی‌های من" workspace.
 *
 * The workspace has exactly two, never-merged sources:
 *
 * - server listings, rendered from `GET /seller/listings` (the existing
 *   `SellerListingsSection`), keyed by backend UUID;
 * - legacy browser-local records, rendered read-only under a separate,
 *   explicitly labelled section.
 *
 * This module only decides presentation, and every decision it makes is
 * delegated to the model that already owns the rule:
 *
 * - content edits → `describeSellerContentEditability`
 * - commercial edits → `describeSellerCommercialEditability`
 * - submission → `describeSellerSubmitEligibility`
 * - archive → `describeSellerArchiveEligibility`
 * - media → the status set the controller refuses (SUSPENDED, SOLD, ARCHIVED)
 *
 * No status transition is invented here, and no count is derived from a page:
 * `GET /seller/listings` returns `{ items, nextCursor }` and nothing else, so a
 * status total would only ever describe the page that happens to be loaded.
 * The workspace therefore shows no per-status totals and says so.
 */
import { toPersianDigits } from "../persianDigits";
import { describeSellerArchiveEligibility } from "./sellerListingArchiveModel";
import { describeSellerCommercialEditability } from "./sellerListingCommercialEditModel";
import { describeSellerContentEditability } from "./sellerListingContentEditModel";
import { sellerListingDetailHref } from "./sellerListingDetailModel";
import { isSellerListingStatus } from "./sellerListingListModel";
import { describeSellerSubmitEligibility } from "./sellerListingSubmitModel";

// ---------------------------------------------------------------------------
// Honest counts
// ---------------------------------------------------------------------------

/**
 * The list endpoint carries no aggregate, so the workspace never shows a
 * per-status number. This line is the visible explanation of that decision.
 */
export const SELLER_LISTINGS_COUNTS_NOTE =
  "این فهرست صفحه‌به‌صفحه از سرور خوانده می‌شود؛ تعداد کل هر وضعیت در این مرحله نمایش داده نمی‌شود.";

// ---------------------------------------------------------------------------
// Available actions per backend status
// ---------------------------------------------------------------------------

export interface SellerListingRowActions {
  /** Explicit source: these capabilities always describe a server record. */
  origin: "server";
  /** Exact backend status, or `null` when the payload carried none. */
  status: string | null;
  contentEditable: boolean;
  commercialEditable: boolean;
  /** `POST /submit` accepts exactly DRAFT and REJECTED. */
  submitAvailable: boolean;
  archiveAvailable: boolean;
  /** The image workflow is refused for SUSPENDED, SOLD and ARCHIVED. */
  mediaManageable: boolean;
  /** Persian labels of what the detail page offers right now, in panel order. */
  labels: string[];
  /** Label of the row's only action: opening its detail route. */
  primaryActionLabel: string;
  /** `/panel/listings/<backend-uuid>` — never a local id, never a slug. */
  href: string;
}

export const SELLER_ROW_ACTION_LABELS = {
  content: "ویرایش محتوا",
  commercial: "ویرایش قیمت و کارکرد",
  submit: "ارسال برای بررسی",
  media: "مدیریت تصاویر",
  archive: "بایگانی",
} as const;

/** The detail route's own label per status; it never promises a transition. */
export const SELLER_ROW_PRIMARY_ACTION_LABELS: Record<string, string> = {
  DRAFT: "ادامه پیش‌نویس",
  PENDING_REVIEW: "مشاهده وضعیت بررسی",
  PUBLISHED: "مدیریت آگهی",
  REJECTED: "اصلاح و ارسال دوباره",
  SUSPENDED: "مشاهده جزئیات",
  SOLD: "مشاهده جزئیات",
  ARCHIVED: "مشاهده جزئیات",
};

export const SELLER_ROW_UNKNOWN_PRIMARY_ACTION_LABEL = "مشاهده جزئیات";

/** Statuses whose media workflow the controller refuses. */
const SELLER_MEDIA_READ_ONLY_STATUSES: readonly string[] = [
  "SUSPENDED",
  "SOLD",
  "ARCHIVED",
];

/**
 * Describes what the seller can do with one server row *now*.
 *
 * Only `id` and `status` are read: the row model carries no media detail, so
 * the submit capability is the status half of the rule (the detail page checks
 * the image policy before it posts). An unknown or missing status fails closed
 * — no capability and no transition is claimed.
 */
export function describeSellerListingRowActions(row: {
  id: string;
  status?: unknown;
}): SellerListingRowActions {
  const status = typeof row.status === "string" ? row.status : null;

  const content = describeSellerContentEditability({ status });
  const commercial = describeSellerCommercialEditability({ status });
  const submit = describeSellerSubmitEligibility({ status });
  const archive = describeSellerArchiveEligibility({ status });
  // Media fails closed as well: only a known backend status outside the refused
  // set may reach the image workflow.
  const mediaManageable =
    isSellerListingStatus(status) && !SELLER_MEDIA_READ_ONLY_STATUSES.includes(status);

  const labels: string[] = [];
  if (content.editable) labels.push(SELLER_ROW_ACTION_LABELS.content);
  if (commercial.editable) labels.push(SELLER_ROW_ACTION_LABELS.commercial);
  if (submit.statusAllowed) labels.push(SELLER_ROW_ACTION_LABELS.submit);
  if (mediaManageable) labels.push(SELLER_ROW_ACTION_LABELS.media);
  if (archive.available) labels.push(SELLER_ROW_ACTION_LABELS.archive);

  return {
    origin: "server",
    status,
    contentEditable: content.editable,
    commercialEditable: commercial.editable,
    submitAvailable: submit.statusAllowed,
    archiveAvailable: archive.available,
    mediaManageable,
    labels,
    primaryActionLabel:
      status !== null && Object.prototype.hasOwnProperty.call(
        SELLER_ROW_PRIMARY_ACTION_LABELS,
        status,
      )
        ? SELLER_ROW_PRIMARY_ACTION_LABELS[status]
        : SELLER_ROW_UNKNOWN_PRIMARY_ACTION_LABEL,
    href: sellerListingDetailHref(row.id),
  };
}

// ---------------------------------------------------------------------------
// Legacy local records (read-only, separate, never counted as server rows)
// ---------------------------------------------------------------------------

export const LEGACY_LOCAL_LISTINGS_TITLE = "آگهی‌های محلی این دستگاه";
export const LEGACY_LOCAL_LISTINGS_BADGE = "فقط خواندنی";
export const LEGACY_LOCAL_ORIGIN_LABEL = "رکورد محلی";

export const LEGACY_LOCAL_LISTINGS_NOTE =
  "این رکوردها فقط در مرورگر همین دستگاه ذخیره شده‌اند؛ در سرور فری‌زل ثبت یا منتشر نشده‌اند و در فهرست آگهی‌های سروری و آمار آن‌ها شمرده نمی‌شوند. در این مرحله ویرایش، تمدید، ارتقا یا حذف آن‌ها از این بخش ممکن نیست و وضعیت آگهی‌های سروری را تغییر نمی‌دهند.";

export const LEGACY_LOCAL_LISTINGS_EMPTY = "رکورد آگهی محلی روی این دستگاه ذخیره نشده است.";
export const LEGACY_LOCAL_PUBLIC_LINK_LABEL = "مشاهده صفحه آگهی";

/** The local store's own vocabulary, kept apart from the backend one. */
export const LEGACY_LOCAL_STATUS_LABELS: Record<string, string> = {
  active: "فعال (محلی)",
  pending: "در انتظار تأیید (محلی)",
  expired: "منقضی‌شده (محلی)",
  draft: "پیش‌نویس (محلی)",
};

export const LEGACY_LOCAL_UNKNOWN_STATUS_LABEL = "وضعیت محلی نامشخص";

export function legacyLocalStatusLabel(status: unknown): string {
  return typeof status === "string" &&
    Object.prototype.hasOwnProperty.call(LEGACY_LOCAL_STATUS_LABELS, status)
    ? LEGACY_LOCAL_STATUS_LABELS[status]
    : LEGACY_LOCAL_UNKNOWN_STATUS_LABEL;
}

export interface LegacyLocalListingRow {
  /** Explicit origin: this row is never a server listing. */
  origin: "local-legacy";
  /** Read-only in this phase: nothing here mutates or publishes it. */
  readOnly: true;
  id: string;
  title: string;
  brandLabel: string;
  yearLabel: string | null;
  priceLabel: string | null;
  cityLabel: string | null;
  /** Raw local status, kept verbatim for diagnostics. */
  status: string;
  statusLabel: string;
  /** The existing local/public page route; no `/panel/new?edit=` path. */
  href: string;
}

export interface LegacyLocalListingInput {
  id: string;
  status?: string;
  title?: string;
  brand?: string;
  model?: string;
  year?: number | string;
  price?: number | string;
  priceCurrency?: string;
  cityLabel?: string;
}

const LEGACY_PRICE_CURRENCY_LABELS: Record<string, string> = {
  toman: "تومان",
  usd: "دلار",
  aed: "درهم",
};

function groupedFa(value: number): string {
  return toPersianDigits(Math.round(value).toLocaleString("en-US"));
}

/** The local price exactly as stored; `null` when there is nothing to show. */
export function legacyLocalPriceLabel(listing: LegacyLocalListingInput): string | null {
  if (listing.priceCurrency === "negotiable") return "توافقی";
  const amount = Number(listing.price);
  if (!Number.isFinite(amount)) return null;
  if (amount <= 0 && listing.priceCurrency !== "toman") return null;
  const currency =
    LEGACY_PRICE_CURRENCY_LABELS[listing.priceCurrency ?? "toman"] ??
    LEGACY_PRICE_CURRENCY_LABELS.toman;
  return `${groupedFa(amount)} ${currency}`;
}

/** Maps one local record for display only; it never becomes a server row. */
export function toLegacyLocalListingRow(
  listing: LegacyLocalListingInput,
): LegacyLocalListingRow {
  const id = typeof listing.id === "string" ? listing.id : "";
  const title =
    (typeof listing.title === "string" && listing.title.trim()) ||
    `${listing.brand ?? ""} ${listing.model ?? ""}`.trim() ||
    "بدون عنوان";
  const year =
    typeof listing.year === "number" && Number.isFinite(listing.year)
      ? String(listing.year)
      : typeof listing.year === "string" && listing.year.trim()
        ? listing.year.trim()
        : null;

  return {
    origin: "local-legacy",
    readOnly: true,
    id,
    title,
    brandLabel: `${listing.brand ?? ""} ${listing.model ?? ""}`.trim(),
    yearLabel: year === null ? null : toPersianDigits(year),
    priceLabel: legacyLocalPriceLabel(listing),
    cityLabel:
      typeof listing.cityLabel === "string" && listing.cityLabel.trim()
        ? listing.cityLabel.trim()
        : null,
    status: typeof listing.status === "string" ? listing.status : "",
    statusLabel: legacyLocalStatusLabel(listing.status),
    href: `/car/${encodeURIComponent(id)}?from=panel`,
  };
}

export interface MyListingsPartition<TServer, TLocal> {
  /** Server rows, unchanged and in server order. */
  server: TServer[];
  /** Local rows, marked read-only; never merged into `server`. */
  local: Array<TLocal & { origin: "local-legacy"; readOnly: true }>;
  /** Ids present in both sources; reported, never de-duplicated across sources. */
  collisions: string[];
}

/**
 * Keeps the two sources apart by construction.
 *
 * The server array is passed through untouched, so a local record can never be
 * counted, sorted or rendered as a server listing. A shared id is reported to
 * the caller instead of being resolved by guessing which record is real.
 */
export function partitionMyListings<
  TServer extends { id: string },
  TLocal extends { id: string },
>(
  server: readonly TServer[],
  local: readonly TLocal[],
): MyListingsPartition<TServer, TLocal> {
  const serverIds = new Set(server.map((row) => row.id));
  const collisions = local
    .map((row) => row.id)
    .filter((id) => serverIds.has(id));

  return {
    server: [...server],
    local: local.map((row) => ({ ...row, origin: "local-legacy" as const, readOnly: true as const })),
    collisions,
  };
}
