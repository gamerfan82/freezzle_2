/**
 * Typed client for the server-backed admin moderation API (P4-09.2).
 *
 * Mirrors `apps/api/src/marketplace/http/dto/admin-moderation.dto.ts` exactly.
 * The backend is the authorization authority; these readers only keep the UI
 * from rendering a payload the API never promised. Every failure keeps the
 * backend status and machine-readable code through `ApiError`.
 *
 * Media files are fetched through the authenticated blob helper: the admin
 * route requires a bearer token, so the returned `media.url` is never used as
 * an `<img src>`.
 *
 * Moderation is one decision per listing. The backend exposes no photo
 * approve/reject route, so this client has none either.
 */
import { apiRequest, apiRequestBlob, type ApiBlobResult } from "./client";
import { CURRENCY_EXPONENTS, isAtomicAmount, type CurrencyCode } from "../money";

export type AdminListingStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "REJECTED"
  | "PUBLISHED"
  | "SUSPENDED"
  | "SOLD"
  | "ARCHIVED";

/** Statuses the queue endpoint accepts. */
export type AdminQueueStatus = Exclude<AdminListingStatus, "SOLD">;
export type AdminModerationStatus = AdminListingStatus;
export type AdminMediaStatus = "PENDING" | "APPROVED" | "REJECTED";

export type AdminModerationActionType =
  | "APPROVE"
  | "REJECT"
  | "SUSPEND"
  | "RESTORE"
  | "ARCHIVE"
  | "UNARCHIVE"
  | "MARK_SOLD"
  | "APPROVE_MEDIA"
  | "REJECT_MEDIA";

export interface AdminListingSeller {
  id: string;
  email: string;
  displayName: string | null;
}

export interface AdminListingMediaCounts {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  primaryApproved: boolean;
}

export interface AdminListingRejection {
  reason: string;
  rejectedAt: string;
}

export interface AdminListingPrice {
  amount: string | null;
  currency: CurrencyCode;
  negotiable: boolean;
}

export interface AdminListingSummary {
  id: string;
  slug: string;
  title: string;
  status: AdminListingStatus;
  seller: AdminListingSeller;
  categoryId: string;
  typeId: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId: string | null;
  year: number;
  condition: "NEW" | "USED";
  mileageKm: number | null;
  price: AdminListingPrice;
  rejection: AdminListingRejection | null;
  media: AdminListingMediaCounts;
  contentUpdatedAt: string;
  updatedAt: string;
  createdAt: string;
}

export interface AdminMedia {
  id: string;
  status: AdminMediaStatus;
  isPrimary: boolean;
  sortOrder: number;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  uploadedAt: string | null;
  purged: boolean;
  /** Admin-only path; requires a bearer request. Never render it directly. */
  url: string | null;
}

export interface AdminModerationAction {
  id: string;
  action: AdminModerationActionType;
  fromStatus: AdminListingStatus | null;
  toStatus: AdminListingStatus | null;
  reason: string | null;
  mediaId: string | null;
  administratorId: string;
  createdAt: string;
}

export interface AdminListingDetail extends AdminListingSummary {
  description: string;
  attributes: Record<string, unknown>;
  cityId: string | null;
  freeZoneId: string | null;
  transmission: "MANUAL" | "AUTOMATIC" | null;
  fuelType: "PETROL" | "DIESEL" | "HYBRID" | "ELECTRIC" | "CNG" | "LPG" | null;
  color: string | null;
  viewsCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  archiveReason: "SELLER" | "ADMIN" | "AUTO_EXPIRED" | null;
  soldAt: string | null;
  mediaList: AdminMedia[];
  moderationActions: AdminModerationAction[];
}

export interface AdminListingPage {
  items: AdminListingSummary[];
  nextCursor: string | null;
}

export interface AdminQueueQuery {
  status: AdminQueueStatus;
  cursor?: string;
  limit?: number;
}

export class AdminResponseError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "AdminResponseError";
  }
}

// ---------------------------------------------------------------------------
// Runtime guards
// ---------------------------------------------------------------------------

const QUEUE_STATUSES: ReadonlySet<string> = new Set<AdminQueueStatus>([
  "DRAFT",
  "PENDING_REVIEW",
  "REJECTED",
  "PUBLISHED",
  "SUSPENDED",
  "ARCHIVED",
]);

const MEDIA_STATUSES: ReadonlySet<string> = new Set<AdminMediaStatus>([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

const ACTION_TYPES: ReadonlySet<string> = new Set<AdminModerationActionType>([
  "APPROVE",
  "REJECT",
  "SUSPEND",
  "RESTORE",
  "ARCHIVE",
  "UNARCHIVE",
  "MARK_SOLD",
  "APPROVE_MEDIA",
  "REJECT_MEDIA",
]);

const ARCHIVE_REASONS: ReadonlySet<string> = new Set(["SELLER", "ADMIN", "AUTO_EXPIRED"]);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isCurrency(value: unknown): value is CurrencyCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, value);
}

function isQueueStatus(value: unknown): value is AdminQueueStatus {
  return typeof value === "string" && QUEUE_STATUSES.has(value);
}

function isMediaStatus(value: unknown): value is AdminMediaStatus {
  return typeof value === "string" && MEDIA_STATUSES.has(value);
}

function isActionType(value: unknown): value is AdminModerationActionType {
  return typeof value === "string" && ACTION_TYPES.has(value);
}

function isCondition(value: unknown): value is "NEW" | "USED" {
  return value === "NEW" || value === "USED";
}

function isSeller(value: unknown): value is AdminListingSeller {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.email) &&
    isNullableString(value.displayName)
  );
}

function isMediaCounts(value: unknown): value is AdminListingMediaCounts {
  return (
    isRecord(value) &&
    isFiniteNumber(value.total) &&
    isFiniteNumber(value.approved) &&
    isFiniteNumber(value.pending) &&
    isFiniteNumber(value.rejected) &&
    isBoolean(value.primaryApproved)
  );
}

function isRejection(value: unknown): value is AdminListingRejection | null {
  if (value === null) return true;
  return isRecord(value) && isString(value.reason) && isString(value.rejectedAt);
}

function isPrice(value: unknown): value is AdminListingPrice {
  if (!isRecord(value)) return false;
  if (value.amount !== null && !(isString(value.amount) && isAtomicAmount(value.amount))) {
    return false;
  }
  return isCurrency(value.currency) && isBoolean(value.negotiable);
}

function isSummary(value: unknown): value is AdminListingSummary {
  return (
    isRecord(value) &&
    UUID_PATTERN.test(String(value.id ?? "")) &&
    isString(value.slug) &&
    isString(value.title) &&
    isQueueStatus(value.status) &&
    isSeller(value.seller) &&
    isString(value.categoryId) &&
    isNullableString(value.typeId) &&
    isString(value.makeId) &&
    isString(value.modelId) &&
    isNullableString(value.bodyTypeId) &&
    isFiniteNumber(value.year) &&
    isCondition(value.condition) &&
    isNullableNumber(value.mileageKm) &&
    isPrice(value.price) &&
    isRejection(value.rejection) &&
    isMediaCounts(value.media) &&
    isString(value.contentUpdatedAt) &&
    isString(value.updatedAt) &&
    isString(value.createdAt)
  );
}

function isMedia(value: unknown): value is AdminMedia {
  return (
    isRecord(value) &&
    UUID_PATTERN.test(String(value.id ?? "")) &&
    isMediaStatus(value.status) &&
    isBoolean(value.isPrimary) &&
    isFiniteNumber(value.sortOrder) &&
    isString(value.mimeType) &&
    isFiniteNumber(value.byteSize) &&
    isNullableNumber(value.width) &&
    isNullableNumber(value.height) &&
    isNullableString(value.uploadedAt) &&
    isBoolean(value.purged) &&
    isNullableString(value.url)
  );
}

function isAction(value: unknown): value is AdminModerationAction {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isActionType(value.action) &&
    (value.fromStatus === null || isQueueStatus(value.fromStatus)) &&
    (value.toStatus === null || isQueueStatus(value.toStatus)) &&
    isNullableString(value.reason) &&
    isNullableString(value.mediaId) &&
    isString(value.administratorId) &&
    isString(value.createdAt)
  );
}

function isDetail(value: unknown): value is AdminListingDetail {
  if (!isSummary(value)) return false;
  const row = value as unknown as Record<string, unknown>;
  return (
    isString(row.description) &&
    isRecord(row.attributes) &&
    isNullableString(row.cityId) &&
    isNullableString(row.freeZoneId) &&
    (row.transmission === null ||
      row.transmission === "MANUAL" ||
      row.transmission === "AUTOMATIC") &&
    (row.fuelType === null ||
      row.fuelType === "PETROL" ||
      row.fuelType === "DIESEL" ||
      row.fuelType === "HYBRID" ||
      row.fuelType === "ELECTRIC" ||
      row.fuelType === "CNG" ||
      row.fuelType === "LPG") &&
    isNullableString(row.color) &&
    isFiniteNumber(row.viewsCount) &&
    isNullableString(row.publishedAt) &&
    isNullableString(row.expiresAt) &&
    isNullableString(row.archivedAt) &&
    (row.archiveReason === null ||
      (typeof row.archiveReason === "string" && ARCHIVE_REASONS.has(row.archiveReason))) &&
    isNullableString(row.soldAt) &&
    Array.isArray(row.mediaList) &&
    row.mediaList.every(isMedia) &&
    Array.isArray(row.moderationActions) &&
    row.moderationActions.every(isAction)
  );
}

function isPage(value: unknown): value is AdminListingPage {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isSummary) &&
    isNullableString(value.nextCursor)
  );
}

function read<T>(
  path: string,
  value: unknown,
  guard: (payload: unknown) => payload is T,
  label: string,
): T {
  if (!guard(value)) {
    throw new AdminResponseError(path, `The response is not a valid ${label}`);
  }
  return value;
}

export function isAdminUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export function adminQueuePath(query: AdminQueueQuery): string {
  const params = new URLSearchParams();
  params.set("status", query.status);
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  return `/admin/listings?${params.toString()}`;
}

export async function fetchAdminListingPage(
  query: AdminQueueQuery,
): Promise<AdminListingPage> {
  const path = adminQueuePath(query);
  return read(path, await apiRequest<unknown>(path), isPage, "admin listing page");
}

export function adminListingPath(listingId: string): string {
  return `/admin/listings/${encodeURIComponent(listingId)}`;
}

export async function fetchAdminListingDetail(
  listingId: string,
): Promise<AdminListingDetail> {
  if (!isAdminUuid(listingId)) {
    throw new AdminResponseError(adminListingPath(listingId), "The listing id is not a UUID");
  }
  const path = adminListingPath(listingId);
  return read(path, await apiRequest<unknown>(path), isDetail, "admin listing detail");
}

export async function approveAdminListing(
  listingId: string,
  expectedContentUpdatedAt: string,
): Promise<AdminListingDetail> {
  const path = `${adminListingPath(listingId)}/approve`;
  return read(
    path,
    await apiRequest<unknown>(path, {
      method: "POST",
      json: { expectedContentUpdatedAt },
    }),
    isDetail,
    "admin listing detail",
  );
}

export async function rejectAdminListing(
  listingId: string,
  reason: string,
  expectedContentUpdatedAt: string,
): Promise<AdminListingDetail> {
  const path = `${adminListingPath(listingId)}/reject`;
  return read(
    path,
    await apiRequest<unknown>(path, {
      method: "POST",
      json: { reason, expectedContentUpdatedAt },
    }),
    isDetail,
    "admin listing detail",
  );
}

export function adminMediaPath(mediaId: string): string {
  return `/admin/media/${encodeURIComponent(mediaId)}`;
}

/**
 * Authenticated image bytes; the caller owns the Blob URL lifecycle.
 *
 * This is the only admin media call. Photos are inspected here and decided as
 * part of the single listing decision; there is no per-photo approve/reject
 * endpoint (P4-UNIFIED).
 */
export function fetchAdminMediaBlob(
  mediaId: string,
  signal?: AbortSignal,
): Promise<ApiBlobResult> {
  return apiRequestBlob(`${adminMediaPath(mediaId)}/file`, {
    ...(signal ? { signal } : {}),
  });
}
