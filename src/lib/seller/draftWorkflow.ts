/**
 * P4-06.7 — recoverable seller draft workflow.
 *
 * Bridges the wizard's form (through the P4-06.5 mapper / P4-06.6 preflight) to
 * the authenticated seller endpoints, without ever retrying a non-idempotent
 * request blindly:
 *
 * - the slug is generated exactly once (`car-<uuid>`) and persisted *before*
 *   `POST /seller/listings`; every recovery attempt reuses it;
 * - an ambiguous create is resolved by an exact-slug lookup across pages, never
 *   by title or fuzzy matching, and never by re-POSTing;
 * - the negotiable-only commercial patch is applied only after the draft
 *   exists, and its recovery retries the PATCH alone;
 * - media is uploaded one image at a time, sequentially, persisting each
 *   confirmed media id before the next request;
 * - an ambiguous upload is never retried silently and is never matched by
 *   filename/size: the caller must confirm the server media id explicitly.
 *
 * The module is framework-free: no React, no storage, no fetch. The caller
 * injects the API, the persistence (`save`) and the clock/id factory.
 */
import {
  classifySellerApiError,
  type CreateSellerListingDraftInput,
  type SellerListing,
  type SellerListingMedia,
  type SellerListingMediaStatus,
  type SellerListingPage,
  type SellerListingStatus,
  type SellerListingsQuery,
  type UpdateSellerListingCommercialInput,
} from "../api/sellerListings";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Backend per-file limit (`listing-media.policy` / upload DTO). */
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
/** Backend accepts exactly these image types. */
export const SUPPORTED_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Page size used by the exact-slug lookup. */
export const SLUG_LOOKUP_PAGE_LIMIT = 50;
/** Safety cap: a listing collection this deep is treated as inconclusive. */
export const SLUG_LOOKUP_MAX_PAGES = 100;

const SLUG_PATTERN = /^car-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---------------------------------------------------------------------------
// Eligibility (source separation)
// ---------------------------------------------------------------------------

export type SellerFlowMode = "SERVER" | "LOCAL";

export type SellerFlowLocalReason =
  | "session-initializing"
  | "unauthenticated"
  | "not-a-user"
  | "dealer-session"
  | "edit-mode";

export interface SellerFlowEligibilityInput {
  sessionStatus: "initializing" | "authenticated" | "unauthenticated";
  /** Backend role of the signed-in user, when known. */
  role?: string | null;
  /** Editing an existing local listing keeps the local-only flow. */
  isEditMode: boolean;
  /** A legacy dealer session exists in localStorage. */
  hasDealerSession: boolean;
}

/**
 * Decides whether the authenticated server workflow may be offered.
 *
 * Only a regular `USER` session that is not a dealer and not editing a local
 * listing qualifies. Everything else keeps the existing local-only flow; this
 * function never mutates authentication or storage.
 */
export function resolveSellerFlow(
  input: SellerFlowEligibilityInput,
): { mode: SellerFlowMode; reason: SellerFlowLocalReason | null } {
  if (input.sessionStatus === "initializing") {
    return { mode: "LOCAL", reason: "session-initializing" };
  }
  if (input.sessionStatus !== "authenticated") {
    return { mode: "LOCAL", reason: "unauthenticated" };
  }
  if (input.role !== "USER") return { mode: "LOCAL", reason: "not-a-user" };
  if (input.hasDealerSession) return { mode: "LOCAL", reason: "dealer-session" };
  if (input.isEditMode) return { mode: "LOCAL", reason: "edit-mode" };
  return { mode: "SERVER", reason: null };
}

// ---------------------------------------------------------------------------
// Persisted workflow record
// ---------------------------------------------------------------------------

/**
 * Where the workflow stands. Every value except `DRAFT_PENDING`,
 * `CREATE_UNCERTAIN` and `SUBMITTED` means a server listing id is known.
 */
export type SellerDraftStage =
  /** Slug persisted, create not confirmed yet (possibly never sent). */
  | "DRAFT_PENDING"
  /** Create outcome unknown: the lookup itself failed or was inconclusive. */
  | "CREATE_UNCERTAIN"
  /** Lookup proved the draft does not exist; a deliberate retry is allowed. */
  | "DRAFT_ABSENT"
  /** Server draft confirmed; media/commercial work may remain. */
  | "DRAFT_CREATED"
  /** Negotiable-only PATCH failed; retry the PATCH only. */
  | "COMMERCIAL_PENDING"
  /** Sequential upload in progress or paused on an image error. */
  | "UPLOADING"
  /** An upload ended ambiguously; explicit reconciliation is required. */
  | "MEDIA_RECOVERY_REQUIRED"
  /** Uploads finished; the primary image is waiting for moderation. */
  | "MODERATION_PENDING"
  /** Primary media approved; submission is allowed. */
  | "READY_TO_SUBMIT"
  /** Submitted for review; moderation is asynchronous. */
  | "SUBMITTED"
  /** Definitive failure (validation/auth); no retry is implied. */
  | "FAILED";

export type SellerDraftErrorCode =
  | "CREATE_UNCERTAIN"
  | "SLUG_CONFLICT"
  | "LOOKUP_FAILED"
  | "COMMERCIAL_PATCH_FAILED"
  | "MEDIA_UPLOAD_AMBIGUOUS"
  | "MEDIA_UPLOAD_REJECTED"
  | "STORAGE_UNAVAILABLE"
  | "IMAGE_COUNT_MISMATCH"
  | "RISK_GRANT_STALE"
  | "DETAIL_UNTRUSTED"
  | "MEDIA_LOCAL_UNREADABLE"
  | "MEDIA_LOCAL_TOO_LARGE"
  | "MEDIA_LOCAL_UNSUPPORTED"
  | "MEDIA_LINK_REJECTED"
  | "SUBMIT_REJECTED"
  | "NOT_READY";

export interface SellerDraftWorkflowError {
  code: SellerDraftErrorCode;
  /** Machine category from `classifySellerApiError` when a request failed. */
  kind?: string;
  /** Index of the wizard image the failure belongs to, when relevant. */
  imageIndex?: number;
}

/** One confirmed server image, keyed by the wizard image it came from. */
export interface SellerDraftMediaRecord {
  imageIndex: number;
  mediaId: string;
  status: SellerListingMediaStatus;
  isPrimary: boolean;
  byteSize: number;
  mimeType: string;
}

/**
 * Whether the persisted media fields currently reflect the server.
 *
 * `UNKNOWN` means no detail request has succeeded for this workflow yet (or the
 * record predates P4-06.7.1); `UNAVAILABLE` means the last attempt failed, so
 * the stored media is stale and must not be presented as server-confirmed.
 */
export type SellerDraftServerStatus = "UNKNOWN" | "CONFIRMED" | "UNAVAILABLE";

/** One media row exactly as `GET /seller/listings/:id` returned it. */
export interface SellerDraftServerMedia {
  id: string;
  status: SellerListingMediaStatus;
  isPrimary: boolean;
  sortOrder: number;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
}

/** How a local image (or a server row) is related to the server listing. */
export type ImageUploadState =
  /** A server media id is reliably linked to this image. */
  | "CONFIRMED_LINKED"
  /** No upload request has been issued for this image. */
  | "UPLOAD_NOT_STARTED"
  /** A request was issued but its outcome cannot be established. */
  | "UPLOAD_OUTCOME_UNKNOWN"
  /** A server media row exists that cannot be reliably linked to an image. */
  | "SERVER_MEDIA_UNLINKED"
  /** The seller explicitly chose not to upload this image. */
  | "SKIPPED";

/**
 * A deliberate, seller-approved duplicate risk for one image and one row.
 *
 * `mediaId === null` records the override for an unknown outcome whose server
 * row has not been identified. It never authorizes any other row or image.
 */
export interface SellerDraftDuplicateOverride {
  imageIndex: number;
  /** The exact unlinked row this risk was accepted for; `null` = unknown row. */
  mediaId: string | null;
  acceptedAt: string;
  /** Bound to the listing and image selection that existed when accepted. */
  serverListingId: string;
  imageCount: number;
  /**
   * Fingerprint of the complete server media collection the seller accepted
   * (see {@link serverMediaFingerprint}). A grant whose fingerprint no longer
   * matches a fresh detail read is dead; it is never re-bound silently.
   */
  mediaFingerprint: string;
  /** Set the moment the override authorizes a request; never reusable. */
  consumedAt: string | null;
}

/** Why an upload for a given image may not start right now. */
export type UploadBlocker =
  | "NO_LISTING"
  | "SERVER_UNAVAILABLE"
  | "COMMERCIAL_PENDING"
  | "PREVIOUS_UPLOAD_PENDING"
  | "UPLOAD_OUTCOME_UNKNOWN"
  | "UNLINKED_SERVER_MEDIA"
  | "MISSING_LINKED_MEDIA"
  | "IMAGE_COUNT_MISMATCH"
  | "GRANT_STALE";

export interface SellerDraftWorkflowRecord {
  version: 1;
  /** `car-<uuid>`; generated once and reused by every recovery attempt. */
  slug: string;
  stage: SellerDraftStage;
  createdAt: string;
  updatedAt: string;
  /** Server UUID, set only after the server confirmed it. */
  serverListingId: string | null;
  /** Server-owned listing status from the last successful detail fetch. */
  serverListingStatus: SellerListingStatus | null;
  /** Media collection exactly as the server returned it (never inferred). */
  serverMedia: SellerDraftServerMedia[];
  /** Freshness of `serverMedia` / `uploadedMedia` against the server. */
  serverStatus: SellerDraftServerStatus;
  /** When the last successful detail fetch happened. */
  serverSyncedAt: string | null;
  /** Number of wizard images the workflow was started for (never the images). */
  imageCount: number;
  /** Negotiable-only setting that the create DTO cannot express. */
  pendingCommercialPatch: UpdateSellerListingCommercialInput | null;
  /** Confirmed uploads, one per wizard image index. */
  uploadedMedia: SellerDraftMediaRecord[];
  /** Image whose upload outcome is ambiguous (network/5xx). */
  ambiguousImageIndex: number | null;
  /**
   * Image index persisted immediately before an upload request leaves.
   * A non-null value on load means the outcome must be treated as unknown.
   */
  pendingUploadIndex: number | null;
  /** Server media ids that no local image claims (never auto-matched). */
  unlinkedServerMediaIds: string[];
  /** Linked media ids that disappeared from the latest server detail. */
  missingLinkedMediaIds: string[];
  /** Explicit seller decisions to accept a duplicate risk. */
  duplicateRiskOverrides: SellerDraftDuplicateOverride[];
  /** Images the seller explicitly chose to leave out after an ambiguous upload. */
  skippedImageIndexes: number[];
  /** Create attempt ended without a confirmed answer. */
  createOutcomeUncertain: boolean;
  /** Server media ids that are no longer in the confirmed set (diagnostics). */
  lastServerMediaIds: string[];
  submittedAt: string | null;
  lastError: SellerDraftWorkflowError | null;
}

// ---------------------------------------------------------------------------
// Injected dependencies
// ---------------------------------------------------------------------------

export interface DraftWorkflowApi {
  create(input: CreateSellerListingDraftInput): Promise<SellerListing>;
  list(query: SellerListingsQuery): Promise<SellerListingPage>;
  get(listingId: string): Promise<SellerListing>;
  patchCommercial(
    listingId: string,
    input: UpdateSellerListingCommercialInput,
  ): Promise<SellerListing>;
  upload(listingId: string, file: Blob, fileName: string): Promise<SellerListingMedia>;
  submit(listingId: string): Promise<SellerListing>;
}

export interface DraftWorkflowContext {
  api: DraftWorkflowApi;
  /**
   * Persists the record; returns `false` when storage refused the write.
   * Called before every non-idempotent request, and its result is checked
   * there: an unpersisted attempt marker must never authorize a request.
   */
  save(record: SellerDraftWorkflowRecord): boolean;
  now?: () => string;
  /** UUID factory for the slug; defaults to `crypto.randomUUID`. */
  uuid?: () => string;
}

function timestamp(ctx: DraftWorkflowContext): string {
  return (ctx.now ?? (() => new Date().toISOString()))();
}

function randomUuid(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] as number) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

/** `car-<UUID>` — the only slug shape this workflow ever produces. */
export function newSellerListingSlug(uuid: () => string = randomUuid): string {
  return `car-${uuid()}`;
}

export function isSellerListingSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}

// ---------------------------------------------------------------------------
// Record helpers
// ---------------------------------------------------------------------------

function touch(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
  patch: Partial<SellerDraftWorkflowRecord>,
): SellerDraftWorkflowRecord {
  const next: SellerDraftWorkflowRecord = {
    ...record,
    ...patch,
    updatedAt: timestamp(ctx),
  };
  persist(next, ctx);
  return next;
}

/** `true` only when the storage layer confirmed the write. */
function persist(record: SellerDraftWorkflowRecord, ctx: DraftWorkflowContext): boolean {
  try {
    return ctx.save(record) === true;
  } catch {
    return false;
  }
}

function staged(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
  patch: Partial<SellerDraftWorkflowRecord>,
): SellerDraftWorkflowRecord {
  return { ...record, ...patch, updatedAt: timestamp(ctx) };
}

export function emptyDraftWorkflow(
  imageCount: number,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  const now = timestamp(ctx);
  return {
    version: 1,
    slug: newSellerListingSlug(ctx.uuid),
    stage: "DRAFT_PENDING",
    createdAt: now,
    updatedAt: now,
    serverListingId: null,
    serverListingStatus: null,
    serverMedia: [],
    serverStatus: "UNKNOWN",
    serverSyncedAt: null,
    imageCount,
    pendingCommercialPatch: null,
    uploadedMedia: [],
    ambiguousImageIndex: null,
    pendingUploadIndex: null,
    unlinkedServerMediaIds: [],
    missingLinkedMediaIds: [],
    duplicateRiskOverrides: [],
    skippedImageIndexes: [],
    createOutcomeUncertain: false,
    lastServerMediaIds: [],
    submittedAt: null,
    lastError: null,
  };
}

// ---------------------------------------------------------------------------
// Exact-slug lookup (recovery only)
// ---------------------------------------------------------------------------

/**
 * Finds the seller's own listing by exact slug across every page.
 *
 * Returns `null` only when the whole collection was read successfully and no
 * item matched. Any request failure or a capped/inconsistent pagination throws,
 * so the caller can keep the pending state instead of pretending absence.
 */
export async function findSellerListingBySlug(
  api: DraftWorkflowApi,
  slug: string,
): Promise<SellerListing | null> {
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < SLUG_LOOKUP_MAX_PAGES; page += 1) {
    const result = await api.list(
      cursor ? { limit: SLUG_LOOKUP_PAGE_LIMIT, cursor } : { limit: SLUG_LOOKUP_PAGE_LIMIT },
    );

    const match = result.items.find((item) => item.slug === slug);
    if (match) return match;

    if (!result.nextCursor) return null;
    if (seenCursors.has(result.nextCursor)) {
      throw new Error("Seller listing cursor repeated; lookup is inconclusive");
    }
    seenCursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }

  throw new Error("Seller listing lookup exceeded the page cap; lookup is inconclusive");
}

/**
 * Resolves an ambiguous create by exact slug.
 *
 * - found → adopt the server id (never POST again);
 * - conclusive absence → `DRAFT_ABSENT`, which enables a deliberate retry with
 *   the same slug;
 * - lookup failure → keeps `CREATE_UNCERTAIN` so the seller can retry recovery.
 */
export async function recoverDraftCreation(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  if (record.serverListingId) return record;

  let match: SellerListing | null;
  try {
    match = await findSellerListingBySlug(ctx.api, record.slug);
  } catch {
    return touch(record, ctx, {
      stage: "CREATE_UNCERTAIN",
      createOutcomeUncertain: true,
      lastError: { code: "LOOKUP_FAILED", kind: "unknown" },
    });
  }

  if (match) {
    return touch(record, ctx, {
      stage: "DRAFT_CREATED",
      serverListingId: match.id,
      // The id is confirmed, but no detail has been read for it yet.
      serverStatus: "UNKNOWN",
      serverMedia: [],
      serverListingStatus: null,
      serverSyncedAt: null,
      createOutcomeUncertain: false,
      lastError: null,
    });
  }

  return touch(record, ctx, {
    stage: "DRAFT_ABSENT",
    createOutcomeUncertain: false,
    lastError: { code: "CREATE_UNCERTAIN", kind: "not-found" },
  });
}

// ---------------------------------------------------------------------------
// Draft creation
// ---------------------------------------------------------------------------

/**
 * Starts a workflow or reuses the stored one.
 *
 * The slug is generated **once** and written to storage here, before any
 * request. An existing record keeps its slug forever; a confirmed server id is
 * never re-created.
 */
export function beginDraftWorkflow(
  ctx: DraftWorkflowContext,
  options: {
    imageCount: number;
    commercialPatch: UpdateSellerListingCommercialInput | null;
    existing?: SellerDraftWorkflowRecord | null;
  },
): SellerDraftWorkflowRecord {
  const existing = options.existing ?? null;

  if (existing?.serverListingId) {
    return touch(existing, ctx, {
      imageCount: options.imageCount,
      pendingCommercialPatch:
        existing.pendingCommercialPatch ??
        (options.commercialPatch && existing.stage !== "SUBMITTED"
          ? options.commercialPatch
          : null),
    });
  }

  if (existing) {
    // Same slug, same record: only the image count/patch intent may change.
    return touch(existing, ctx, {
      imageCount: options.imageCount,
      pendingCommercialPatch: existing.pendingCommercialPatch ?? options.commercialPatch,
    });
  }

  const created = emptyDraftWorkflow(options.imageCount, ctx);
  created.pendingCommercialPatch = options.commercialPatch;
  ctx.save(created);
  return created;
}

/**
 * Sends `POST /seller/listings` exactly once for the stored slug.
 *
 * On an ambiguous outcome (network/5xx/slug conflict) it runs the exact-slug
 * lookup immediately. It never re-POSTs, and a request with an unknown
 * outcome is never reported as a confirmed draft.
 */
export async function createDraft(
  record: SellerDraftWorkflowRecord,
  input: CreateSellerListingDraftInput,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  if (record.serverListingId) return record;
  if (input.slug !== record.slug) {
    return touch(record, ctx, {
      stage: "FAILED",
      lastError: { code: "NOT_READY" },
    });
  }

  // The slug must be on disk before the request leaves the browser.
  const pending = staged(record, ctx, {
    stage: "DRAFT_PENDING",
    createOutcomeUncertain: false,
    lastError: null,
  });

  if (!persist(pending, ctx)) {
    return {
      ...record,
      stage: "FAILED",
      lastError: { code: "STORAGE_UNAVAILABLE" },
    };
  }

  try {
    const listing = await ctx.api.create(input);
    const created = staged(pending, ctx, {
      stage: "DRAFT_CREATED",
      serverListingId: listing.id,
      // The create response only proves the id; media is read by the detail call.
      serverStatus: "UNKNOWN",
      serverMedia: [],
      serverListingStatus: null,
      serverSyncedAt: null,
      createOutcomeUncertain: false,
      lastError: null,
    });

    if (!persist(created, ctx)) {
      // The draft exists on the server. Keep its identity in memory (never
      // re-create) and surface that it is not yet durable locally.
      return { ...created, lastError: { code: "STORAGE_UNAVAILABLE" } };
    }

    return created;
  } catch (error) {
    const kind = classifySellerApiError(error);

    if (kind === "network" || kind === "server" || kind === "slug-conflict") {
      const uncertain = touch(pending, ctx, {
        stage: "CREATE_UNCERTAIN",
        createOutcomeUncertain: true,
        lastError: { code: kind === "slug-conflict" ? "SLUG_CONFLICT" : "CREATE_UNCERTAIN", kind },
      });
      return recoverDraftCreation(uncertain, ctx);
    }

    return touch(pending, ctx, {
      stage: "FAILED",
      lastError: { code: "NOT_READY", kind },
    });
  }
}

// ---------------------------------------------------------------------------
// Commercial patch (negotiable-only)
// ---------------------------------------------------------------------------

/**
 * Applies the commercial patch the create DTO cannot express.
 *
 * Fixed-price listings have `pendingCommercialPatch === null` and this is a
 * no-op — no request is made. A failure keeps the server id and the pending
 * patch, so recovery retries the PATCH only.
 */
export async function applyPendingCommercialPatch(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  if (!record.pendingCommercialPatch) return record;
  if (!record.serverListingId) return record;

  const patch = record.pendingCommercialPatch;
  const pending = touch(record, ctx, { lastError: null });

  try {
    await ctx.api.patchCommercial(record.serverListingId, patch);
    return touch(pending, ctx, {
      stage: pending.stage === "COMMERCIAL_PENDING" ? "DRAFT_CREATED" : pending.stage,
      pendingCommercialPatch: null,
      lastError: null,
    });
  } catch (error) {
    return touch(pending, ctx, {
      stage: "COMMERCIAL_PENDING",
      lastError: { code: "COMMERCIAL_PATCH_FAILED", kind: classifySellerApiError(error) },
    });
  }
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

export interface UploadableImage {
  blob: Blob;
  fileName: string;
  mimeType: string;
}

export type LocalImageResult =
  | { ok: true; image: UploadableImage }
  | { ok: false; code: "MEDIA_LOCAL_UNREADABLE" | "MEDIA_LOCAL_TOO_LARGE" | "MEDIA_LOCAL_UNSUPPORTED" };

function extensionFor(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

function decodeBase64(value: string): Uint8Array | null {
  try {
    const atobFn = (globalThis as { atob?: (input: string) => string }).atob;
    if (typeof atobFn !== "function") return null;
    const binary = atobFn(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Turns a wizard preview data URL into the exact image the seller sees.
 *
 * The wizard keeps only the compressed data URL (the original `File` is
 * discarded), so this is the only byte source that matches the preview.
 * Unsupported MIME types and oversized payloads are reported, never skipped.
 */
export function imageDataUrlToUpload(dataUrl: string, index: number): LocalImageResult {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.*)$/i.exec(dataUrl.trim());
  if (!match) return { ok: false, code: "MEDIA_LOCAL_UNREADABLE" };

  const mimeType = (match[1] as string).toLowerCase();
  if (!(SUPPORTED_MEDIA_TYPES as readonly string[]).includes(mimeType)) {
    return { ok: false, code: "MEDIA_LOCAL_UNSUPPORTED" };
  }

  const bytes = decodeBase64(match[2] as string);
  if (!bytes || bytes.length === 0) return { ok: false, code: "MEDIA_LOCAL_UNREADABLE" };
  if (bytes.length > MAX_MEDIA_BYTES) return { ok: false, code: "MEDIA_LOCAL_TOO_LARGE" };

  // A fresh view over an owned ArrayBuffer keeps the Blob constructor typed.
  const owned = new Uint8Array(bytes);

  return {
    ok: true,
    image: {
      blob: new Blob([owned], { type: mimeType }),
      fileName: `image-${index + 1}.${extensionFor(mimeType)}`,
      mimeType,
    },
  };
}

function confirmedIndexes(record: SellerDraftWorkflowRecord): Set<number> {
  return new Set(record.uploadedMedia.map((media) => media.imageIndex));
}

function recordMedia(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  media: Pick<SellerListingMedia, "id" | "status" | "isPrimary" | "byteSize" | "mimeType">,
): SellerDraftMediaRecord {
  return {
    imageIndex,
    mediaId: media.id,
    status: media.status,
    isPrimary: media.isPrimary,
    byteSize: media.byteSize,
    mimeType: media.mimeType,
  };
}

// ---------------------------------------------------------------------------
// Upload safety invariant
// ---------------------------------------------------------------------------

/** Server rows the latest detail returned that no local image claims. */
export function unlinkedServerMedia(
  record: SellerDraftWorkflowRecord,
): SellerDraftServerMedia[] {
  const unlinked = new Set(record.unlinkedServerMediaIds);
  return record.serverMedia.filter((media) => unlinked.has(media.id));
}

/** `CONFIRMED_LINKED` only when the media id is in the reliable link table. */
export function serverMediaLinkState(
  record: SellerDraftWorkflowRecord,
  mediaId: string,
): ImageUploadState {
  return record.uploadedMedia.some((media) => media.mediaId === mediaId)
    ? "CONFIRMED_LINKED"
    : "SERVER_MEDIA_UNLINKED";
}

/** The relation of one local image to the server listing. */
export function imageUploadState(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
): ImageUploadState {
  if (record.uploadedMedia.some((media) => media.imageIndex === imageIndex)) {
    return "CONFIRMED_LINKED";
  }
  if (record.ambiguousImageIndex === imageIndex || record.pendingUploadIndex === imageIndex) {
    return "UPLOAD_OUTCOME_UNKNOWN";
  }
  if (record.skippedImageIndexes.includes(imageIndex)) return "SKIPPED";
  return "UPLOAD_NOT_STARTED";
}

/**
 * Deterministic fingerprint of a complete server media collection.
 *
 * Only server-returned identity fields are used — media id, moderation status,
 * primary flag and sort order, in the order the server delivered them. Nothing
 * local (file name, byte size, MIME type, dimensions or a wizard image index)
 * contributes, so the value cannot be satisfied by a local guess. It is a
 * comparison key, not evidence: only a fresh detail read can produce the value
 * it is compared against.
 */
export function serverMediaFingerprint(media: readonly SellerDraftServerMedia[]): string {
  return media
    .map((row) => [row.id, row.status, row.isPrimary ? "1" : "0", String(row.sortOrder)].join(":"))
    .join("|");
}

/**
 * An override is valid only for its exact image, its exact row (or the
 * unknown-outcome context), the same listing, the same image count and the same
 * server media snapshot, and only until it has been consumed by one request.
 */
export function hasDuplicateRiskOverride(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  mediaId: string | null,
): boolean {
  const fingerprint = serverMediaFingerprint(record.serverMedia);
  return record.duplicateRiskOverrides.some(
    (override) =>
      override.imageIndex === imageIndex &&
      override.mediaId === mediaId &&
      override.serverListingId === record.serverListingId &&
      override.imageCount === record.imageCount &&
      override.mediaFingerprint === fingerprint &&
      override.consumedAt === null,
  );
}

/**
 * Everything that currently forbids sending bytes for `imageIndex`.
 *
 * An unlinked server row blocks every image except the exact (row, image) pair
 * the seller explicitly accepted a duplicate risk for. It is never cleared by
 * a refresh, a new detail response, or a changed image order.
 */
export function uploadBlockers(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  currentImageCount?: number,
): UploadBlocker[] {
  const blockers: UploadBlocker[] = [];
  if (!record.serverListingId) blockers.push("NO_LISTING");
  if (currentImageCount !== undefined && currentImageCount !== record.imageCount) {
    blockers.push("IMAGE_COUNT_MISMATCH");
  }
  if (record.serverStatus !== "CONFIRMED") blockers.push("SERVER_UNAVAILABLE");
  if (record.pendingCommercialPatch) blockers.push("COMMERCIAL_PENDING");
  if (record.pendingUploadIndex !== null) blockers.push("PREVIOUS_UPLOAD_PENDING");
  if (record.ambiguousImageIndex !== null) blockers.push("UPLOAD_OUTCOME_UNKNOWN");
  if (record.missingLinkedMediaIds.length > 0) blockers.push("MISSING_LINKED_MEDIA");
  if (
    record.unlinkedServerMediaIds.some(
      (mediaId) => !hasDuplicateRiskOverride(record, imageIndex, mediaId),
    )
  ) {
    blockers.push("UNLINKED_SERVER_MEDIA");
  }
  return blockers;
}

export interface UploadMediaResult {
  record: SellerDraftWorkflowRecord;
  /** `true` when every image (minus explicit skips) has a confirmed media id. */
  complete: boolean;
  /** Set when a request was refused before leaving the browser. */
  blocked: { imageIndex: number; blockers: UploadBlocker[] } | null;
}

interface UploadOneImageResult {
  record: SellerDraftWorkflowRecord;
  blocked: { imageIndex: number; blockers: UploadBlocker[] } | null;
}

/**
 * Re-reads the server immediately before an override-authorized request.
 *
 * A grant is never consumed on the strength of a previously cached
 * `CONFIRMED` snapshot: the complete media collection is fetched again,
 * validated with {@link isTrustedSellerListing} and fingerprinted. A failed or
 * untrusted read leaves the grant unconsumed and the upload blocked; a changed
 * collection invalidates the grant (it is never re-bound or replaced) and keeps
 * the refreshed snapshot for the seller to review.
 */
export async function revalidateDuplicateRisk(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  ctx: DraftWorkflowContext,
): Promise<{ ok: boolean; record: SellerDraftWorkflowRecord; blockers: UploadBlocker[] }> {
  const grants = record.duplicateRiskOverrides.filter(
    (override) =>
      override.imageIndex === imageIndex &&
      override.consumedAt === null &&
      override.serverListingId === record.serverListingId &&
      override.imageCount === record.imageCount,
  );
  // Ordinary uploads carry no grant, so they take no extra detail request.
  if (grants.length === 0) return { ok: true, record, blockers: [] };

  const listingId = record.serverListingId;
  if (!listingId) return { ok: false, record, blockers: ["NO_LISTING"] };

  let listing: SellerListing;
  try {
    listing = await ctx.api.get(listingId);
  } catch (error) {
    // A failed read is not evidence of the accepted snapshot.
    return {
      ok: false,
      record: touch(record, ctx, {
        serverStatus: "UNAVAILABLE",
        lastError: { code: "LOOKUP_FAILED", kind: classifySellerApiError(error), imageIndex },
      }),
      blockers: ["SERVER_UNAVAILABLE"],
    };
  }

  if (!isTrustedSellerListing(listing, listingId)) {
    return {
      ok: false,
      record: touch(record, ctx, {
        serverStatus: "UNAVAILABLE",
        lastError: { code: "DETAIL_UNTRUSTED", kind: "invalid-payload", imageIndex },
      }),
      blockers: ["SERVER_UNAVAILABLE"],
    };
  }

  const refreshed = withServerListing(record, listing, ctx);
  const fingerprint = serverMediaFingerprint(refreshed.serverMedia);
  if (!grants.some((grant) => grant.mediaFingerprint === fingerprint)) {
    const unknownGranted = grants.some((grant) => grant.mediaId === null);
    const invalidated: SellerDraftWorkflowRecord = {
      ...refreshed,
      // The old permission is dead; it is deliberately not replaced by a new one.
      duplicateRiskOverrides: refreshed.duplicateRiskOverrides.filter(
        (override) => !(override.imageIndex === imageIndex && override.consumedAt === null),
      ),
      // A retry authorized for an unknown outcome returns to unresolved, so no
      // upload can happen without a new explicit decision.
      ambiguousImageIndex:
        unknownGranted && refreshed.ambiguousImageIndex === null
          ? imageIndex
          : refreshed.ambiguousImageIndex,
      stage: "MEDIA_RECOVERY_REQUIRED",
      lastError: { code: "RISK_GRANT_STALE", kind: "server-changed", imageIndex },
    };

    if (!persist(invalidated, ctx)) {
      // The invalidation is not durable: stay fail-closed and do not present
      // the refreshed snapshot as confirmed.
      return {
        ok: false,
        record: { ...invalidated, serverStatus: "UNAVAILABLE" },
        blockers: ["GRANT_STALE"],
      };
    }

    return { ok: false, record: invalidated, blockers: ["GRANT_STALE"] };
  }

  // Equal snapshot: the refreshed view replaces the cached one, but the grant
  // stays unconsumed until the pre-request write stores the attempt marker.
  return { ok: true, record: refreshed, blockers: [] };
}

/**
 * One upload request, with the attempt persisted **before** it is sent.
 *
 * A successful response links its media id to the image. A network/5xx outcome
 * becomes `ambiguousImageIndex`, which keeps every later upload blocked until
 * the seller resolves it explicitly.
 */
async function uploadOneImage(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  dataUrl: string,
  ctx: DraftWorkflowContext,
): Promise<UploadOneImageResult> {
  const listingId = record.serverListingId as string;

  const local = imageDataUrlToUpload(dataUrl, imageIndex);
  if (!local.ok) {
    return {
      record: touch(record, ctx, {
        stage: "UPLOADING",
        lastError: { code: local.code, imageIndex },
      }),
      blocked: null,
    };
  }

  // An override may only authorize a request against the server state the
  // seller actually accepted, so it is revalidated by a fresh read *here*,
  // immediately before the request, never from a cached snapshot.
  const revalidated = await revalidateDuplicateRisk(record, imageIndex, ctx);
  if (!revalidated.ok) {
    return {
      record: revalidated.record,
      blocked: { imageIndex, blockers: revalidated.blockers },
    };
  }
  const current = revalidated.record;

  const consumedAt = timestamp(ctx);
  // The request may be interrupted; this marker is what survives a refresh.
  // Any override that authorizes this image is consumed in the same write,
  // and only after the fresh read above confirmed its snapshot.
  const pending = staged(current, ctx, {
    stage: "UPLOADING",
    pendingUploadIndex: imageIndex,
    lastError: null,
    duplicateRiskOverrides: current.duplicateRiskOverrides.map((override) =>
      override.imageIndex === imageIndex && override.consumedAt === null
        ? { ...override, consumedAt }
        : override,
    ),
  });

  // If the attempt marker cannot be stored, the request is not sent at all.
  if (!persist(pending, ctx)) {
    return {
      record: { ...current, lastError: { code: "STORAGE_UNAVAILABLE", imageIndex } },
      blocked: null,
    };
  }

  try {
    const media = await ctx.api.upload(listingId, local.image.blob, local.image.fileName);
    const linked = staged(pending, ctx, {
      uploadedMedia: [...pending.uploadedMedia, recordMedia(pending, imageIndex, media)],
      pendingUploadIndex: null,
      unlinkedServerMediaIds: pending.unlinkedServerMediaIds.filter((id) => id !== media.id),
      stage: "UPLOADING",
      lastError: null,
    });

    if (!persist(linked, ctx)) {
      // The server may have stored the image, but the link is not durable.
      // Never retry it; keep it unresolved so recovery cannot duplicate it.
      return {
        record: {
          ...linked,
          pendingUploadIndex: null,
          ambiguousImageIndex: imageIndex,
          stage: "MEDIA_RECOVERY_REQUIRED",
          lastError: { code: "STORAGE_UNAVAILABLE", imageIndex },
        },
        blocked: null,
      };
    }

    return { record: linked, blocked: null };
  } catch (error) {
    const kind = classifySellerApiError(error);

    if (kind === "network" || kind === "server") {
      return {
        record: touch(pending, ctx, {
          stage: "MEDIA_RECOVERY_REQUIRED",
          pendingUploadIndex: null,
          ambiguousImageIndex: imageIndex,
          lastError: { code: "MEDIA_UPLOAD_AMBIGUOUS", kind, imageIndex },
        }),
        blocked: null,
      };
    }

    return {
      record: touch(pending, ctx, {
        stage: "UPLOADING",
        pendingUploadIndex: null,
        lastError: { code: "MEDIA_UPLOAD_REJECTED", kind, imageIndex },
      }),
      blocked: null,
    };
  }
}

/**
 * Uploads the remaining images **sequentially**.
 *
 * Each confirmed media id is persisted before the next request starts, and the
 * whole sequence refuses to start while any unresolved server-media/upload
 * outcome exists (see {@link uploadBlockers}).
 */
export async function uploadMediaSequence(
  record: SellerDraftWorkflowRecord,
  images: readonly string[],
  ctx: DraftWorkflowContext,
): Promise<UploadMediaResult> {

  let current = record;

  for (let index = 0; index < images.length; index += 1) {
    if (confirmedIndexes(current).has(index)) continue;
    if (current.skippedImageIndexes.includes(index)) continue;

    const blockers = uploadBlockers(current, index, images.length);
    if (blockers.length > 0) {
      return { record: current, complete: false, blocked: { imageIndex: index, blockers } };
    }

    const upload = await uploadOneImage(current, index, images[index] ?? "", ctx);
    current = upload.record;
    if (upload.blocked) {
      return { record: current, complete: false, blocked: upload.blocked };
    }

    // A definitive rejection, an ambiguous outcome, or a link that could not
    // be persisted ends the sequence; the next call would otherwise upload the
    // following image blindly.
    if (
      current.ambiguousImageIndex === index ||
      !current.uploadedMedia.some((media) => media.imageIndex === index)
    ) {
      return { record: current, complete: false, blocked: null };
    }
  }

  // A linked media id that vanished from the server is a reconciliation error:
  // the sequence must not claim completion, and the image is never re-uploaded.
  if (current.missingLinkedMediaIds.length > 0) {
    return { record: current, complete: false, blocked: null };
  }

  current = touch(current, ctx, {
    stage: current.stage === "COMMERCIAL_PENDING" ? "COMMERCIAL_PENDING" : "MODERATION_PENDING",
    lastError: null,
  });
  return { record: current, complete: true, blocked: null };
}

/**
 * Uploads exactly one image, for an explicit recovery decision.
 *
 * It applies the same blocker table as the sequence, so a targeted retry can
 * never slip past an unlinked row it was not authorized for.
 */
export async function uploadSingleImage(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  images: readonly string[],
  ctx: DraftWorkflowContext,
): Promise<UploadMediaResult> {
  if (confirmedIndexes(record).has(imageIndex)) {
    return { record, complete: true, blocked: null };
  }

  const blockers = uploadBlockers(record, imageIndex, images.length);
  if (blockers.length > 0) {
    return { record, complete: false, blocked: { imageIndex, blockers } };
  }

  const next = await uploadOneImage(record, imageIndex, images[imageIndex] ?? "", ctx);
  return {
    record: next.record,
    complete: next.record.uploadedMedia.some((media) => media.imageIndex === imageIndex),
    blocked: next.blocked,
  };
}

// ---------------------------------------------------------------------------
// Moderation / submission gating
// ---------------------------------------------------------------------------

export type DraftSubmitReadiness =
  | "NO_MEDIA"
  | "PRIMARY_MISSING"
  | "PRIMARY_PENDING"
  | "PRIMARY_REJECTED"
  | "READY";

/** Submission follows the backend `PRIMARY_ONLY` policy exactly. */
export function evaluateDraftSubmit(record: SellerDraftWorkflowRecord): DraftSubmitReadiness {
  if (record.uploadedMedia.length === 0) return "NO_MEDIA";
  const primary = record.uploadedMedia.find((media) => media.isPrimary);
  if (!primary) return "PRIMARY_MISSING";
  if (primary.status === "REJECTED") return "PRIMARY_REJECTED";
  if (primary.status !== "APPROVED") return "PRIMARY_PENDING";
  return "READY";
}

/**
 * Strict runtime shape check for a detail payload.
 *
 * The client never trusts a response merely because the request resolved: a
 * missing/malformed media collection must not be read as "no images". The
 * backend returns the whole `media` array (it is not paginated), so a valid
 * array — including an empty one — is a complete snapshot for that request.
 * Concurrent changes after the response remain out of scope (no ETag/version).
 */
export function isTrustedSellerListing(value: unknown, expectedId?: string): boolean {
  if (!value || typeof value !== "object") return false;
  const listing = value as Partial<SellerListing>;
  if (typeof listing.id !== "string") return false;
  if (expectedId !== undefined && listing.id !== expectedId) return false;
  if (typeof listing.slug !== "string") return false;
  if (!Array.isArray(listing.media)) return false;
  return listing.media.every(
    (media) =>
      !!media &&
      typeof media === "object" &&
      typeof media.id === "string" &&
      typeof media.isPrimary === "boolean" &&
      typeof media.sortOrder === "number" &&
      (media.status === "PENDING" ||
        media.status === "APPROVED" ||
        media.status === "REJECTED"),
  );
}

function toServerMedia(media: SellerListingMedia): SellerDraftServerMedia {
  return {
    id: media.id,
    status: media.status,
    isPrimary: media.isPrimary,
    sortOrder: media.sortOrder,
    mimeType: media.mimeType,
    byteSize: media.byteSize,
    width: media.width,
    height: media.height,
  };
}

/**
 * Applies a trusted detail response to the record; never persists.
 *
 * `serverMedia` is exactly what the backend sent (including an empty
 * collection); `uploadedMedia` is only reconciled by media id, so a confirmed
 * wizard image keeps its index and no media row is invented.
 */
function withServerListing(
  record: SellerDraftWorkflowRecord,
  listing: SellerListing,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  const byId = new Map(listing.media.map((media) => [media.id, media]));
  const uploadedMedia = record.uploadedMedia.map((media) => {
    const server = byId.get(media.mediaId);
    if (!server) return media;
    return {
      ...media,
      status: server.status,
      isPrimary: server.isPrimary,
      byteSize: server.byteSize,
      mimeType: server.mimeType,
    };
  });

  const linkedIds = new Set(uploadedMedia.map((media) => media.mediaId));
  const serverIds = new Set(listing.media.map((media) => media.id));
  const syncedAt = timestamp(ctx);

  return {
    ...record,
    uploadedMedia,
    // A server row with no reliable link is never matched by name, size, type,
    // dimensions or position; it simply blocks until the seller decides.
    unlinkedServerMediaIds: listing.media
      .filter((media) => !linkedIds.has(media.id))
      .map((media) => media.id),
    // A linked id vanishing from the server is a reconciliation error, not an
    // invitation to upload the image again.
    missingLinkedMediaIds: uploadedMedia
      .filter((media) => !serverIds.has(media.mediaId))
      .map((media) => media.mediaId),
    serverMedia: listing.media.map(toServerMedia),
    serverListingStatus: listing.status,
    serverStatus: "CONFIRMED",
    serverSyncedAt: syncedAt,
    lastServerMediaIds: listing.media.map((media) => media.id),
    updatedAt: syncedAt,
  };
}

/**
 * Reads the server listing and makes its response the source of truth.
 *
 * The returned `serverMedia` is exactly what the backend sent (including an
 * empty collection); `uploadedMedia` is only reconciled by media id, so a
 * confirmed wizard image keeps its index and no media row is invented.
 * A failed request marks the state `UNAVAILABLE` and keeps every previously
 * confirmed id: nothing is reset, nothing is re-created, nothing is retried.
 */
export async function syncServerState(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  if (!record.serverListingId) return record;

  let listing: SellerListing;
  try {
    listing = await ctx.api.get(record.serverListingId);
  } catch (error) {
    return touch(record, ctx, {
      serverStatus: "UNAVAILABLE",
      lastError: { code: "LOOKUP_FAILED", kind: classifySellerApiError(error) },
    });
  }

  if (!isTrustedSellerListing(listing, record.serverListingId)) {
    return touch(record, ctx, {
      serverStatus: "UNAVAILABLE",
      lastError: { code: "DETAIL_UNTRUSTED", kind: "invalid-payload" },
    });
  }

  const refreshed = withServerListing(record, listing, ctx);
  const serverIds = new Set(listing.media.map((media) => media.id));
  const fingerprint = serverMediaFingerprint(refreshed.serverMedia);

  const next: SellerDraftWorkflowRecord = {
    ...refreshed,
    // An override whose row no longer exists, whose unknown-outcome context has
    // been resolved, or whose accepted snapshot no longer matches the server is
    // stale and must not authorize anything.
    duplicateRiskOverrides: refreshed.duplicateRiskOverrides.filter((override) =>
      override.serverListingId === record.serverListingId &&
      override.imageCount === record.imageCount &&
      override.mediaFingerprint === fingerprint &&
      (override.mediaId === null
        ? refreshed.ambiguousImageIndex !== null
        : serverIds.has(override.mediaId)),
    ),
  };

  next.stage = stageAfterRefresh(next);
  persist(next, ctx);
  return next;
}

/** Backwards-compatible name used by earlier callers/tests. */
export const refreshMediaStatuses = syncServerState;

function stageAfterRefresh(record: SellerDraftWorkflowRecord): SellerDraftStage {
  if (record.stage === "SUBMITTED" || record.stage === "FAILED") return record.stage;
  if (record.pendingCommercialPatch) return "COMMERCIAL_PENDING";
  if (record.pendingUploadIndex !== null) return "MEDIA_RECOVERY_REQUIRED";
  if (record.ambiguousImageIndex !== null) return "MEDIA_RECOVERY_REQUIRED";
  if (
    record.unlinkedServerMediaIds.length > 0 ||
    record.missingLinkedMediaIds.length > 0
  ) {
    return "MEDIA_RECOVERY_REQUIRED";
  }

  if (record.uploadedMedia.length === 0) {
    // The draft exists but has no uploaded image (yet).
    return record.serverListingId ? "DRAFT_CREATED" : record.stage;
  }

  const outstanding =
    record.imageCount - record.uploadedMedia.length - record.skippedImageIndexes.length;
  if (outstanding > 0) return "UPLOADING";

  // Anything short of an approved primary is still moderation, including a
  // missing/rejected primary; submission stays blocked either way.
  return evaluateDraftSubmit(record) === "READY" ? "READY_TO_SUBMIT" : "MODERATION_PENDING";
}

export type SubmitResult =
  | { ok: true; record: SellerDraftWorkflowRecord }
  | {
      ok: false;
      record: SellerDraftWorkflowRecord;
      reason: DraftSubmitReadiness | "NO_LISTING" | "SERVER_UNAVAILABLE";
    };

/**
 * Submits only when the primary image is approved. A listing without any image
 * is never submitted silently: the backend would reject it with `NO_MEDIA`.
 */
export async function submitDraft(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<SubmitResult> {
  if (!record.serverListingId) return { ok: false, record, reason: "NO_LISTING" };
  // Submission is decided from server-confirmed media only.
  if (record.serverStatus !== "CONFIRMED") {
    return { ok: false, record, reason: "SERVER_UNAVAILABLE" };
  }

  const readiness = evaluateDraftSubmit(record);
  if (readiness !== "READY") return { ok: false, record, reason: readiness };

  try {
    await ctx.api.submit(record.serverListingId);
    const submitted = touch(record, ctx, {
      stage: "SUBMITTED",
      submittedAt: timestamp(ctx),
      lastError: null,
    });
    return { ok: true, record: submitted };
  } catch (error) {
    return {
      ok: false,
      record: touch(record, ctx, {
        lastError: { code: "SUBMIT_REJECTED", kind: classifySellerApiError(error) },
      }),
      reason: "NO_LISTING",
    };
  }
}

// ---------------------------------------------------------------------------
// Ambiguous upload reconciliation
// ---------------------------------------------------------------------------

export interface AmbiguousUploadCandidates {
  /** Server media not linked to any wizard image yet. */
  unknown: SellerListingMedia[];
  /** Media that are confirmed (diagnostics only). */
  known: SellerListingMedia[];
}

/**
 * Reads the server listing and lists media that no confirmed record claims.
 *
 * It never decides on the seller's behalf: the API has no idempotency token and
 * no content hash, so a single unknown row cannot be proven to be this upload.
 */
export async function inspectAmbiguousUpload(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<AmbiguousUploadCandidates> {
  if (!record.serverListingId) return { unknown: [], known: [] };

  const listing = await ctx.api.get(record.serverListingId);
  const knownIds = new Set(record.uploadedMedia.map((media) => media.mediaId));
  return {
    unknown: listing.media.filter((media) => !knownIds.has(media.id)),
    known: listing.media.filter((media) => knownIds.has(media.id)),
  };
}

/**
 * Explicit seller decision: link one server media id to one local image.
 *
 * The association is validated against the *latest* server detail: the id must
 * exist there, must not already be linked and the image index must be in range.
 * Nothing is ever inferred from the row's metadata or its position.
 */
export async function linkServerMedia(
  record: SellerDraftWorkflowRecord,
  mediaId: string,
  imageIndex: number,
  ctx: DraftWorkflowContext,
  currentImageCount?: number,
): Promise<SellerDraftWorkflowRecord> {
  if (!record.serverListingId) return record;
  if (record.uploadedMedia.some((media) => media.mediaId === mediaId)) return record;
  if (currentImageCount !== undefined && currentImageCount !== record.imageCount) {
    return touch(record, ctx, {
      lastError: { code: "IMAGE_COUNT_MISMATCH", kind: "count-mismatch", imageIndex },
    });
  }
  if (!Number.isInteger(imageIndex) || imageIndex < 0 || imageIndex >= record.imageCount) {
    return touch(record, ctx, {
      lastError: { code: "MEDIA_LINK_REJECTED", kind: "invalid-index", imageIndex },
    });
  }

  let listing: SellerListing;
  try {
    listing = await ctx.api.get(record.serverListingId);
  } catch (error) {
    return touch(record, ctx, {
      lastError: { code: "LOOKUP_FAILED", kind: classifySellerApiError(error) },
    });
  }

  const media = listing.media.find((item) => item.id === mediaId);
  if (!media) {
    return touch(record, ctx, {
      lastError: { code: "MEDIA_LINK_REJECTED", kind: "not-found", imageIndex },
    });
  }

  return touch(record, ctx, {
    uploadedMedia: [...record.uploadedMedia, recordMedia(record, imageIndex, media)],
    unlinkedServerMediaIds: record.unlinkedServerMediaIds.filter((id) => id !== mediaId),
    ambiguousImageIndex:
      record.ambiguousImageIndex === imageIndex ? null : record.ambiguousImageIndex,
    stage: "UPLOADING",
    lastError: null,
  });
}

/**
 * Explicit seller decision: adopt one server media id as the upload that had an
 * unknown outcome. The id must exist on the server and must not already be
 * linked, so the wizard image and the server row cannot drift silently.
 */
export async function adoptAmbiguousMedia(
  record: SellerDraftWorkflowRecord,
  mediaId: string,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  const index = record.ambiguousImageIndex;
  if (index === null) return record;
  return linkServerMedia(record, mediaId, index, ctx);
}

/**
 * Persists a deliberate duplicate risk for exactly one (image, media row) pair.
 *
 * It is the only way past an unlinked row, and it is never applied implicitly:
 * the panel requires an explicit confirmation naming that row.
 */
export function acceptDuplicateRisk(
  record: SellerDraftWorkflowRecord,
  imageIndex: number,
  mediaId: string | null,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  if (!record.serverListingId) return record;
  if (!Number.isInteger(imageIndex) || imageIndex < 0 || imageIndex >= record.imageCount) {
    return record;
  }
  // A grant must be bound to a snapshot the server actually returned; a stored
  // record that was never read cannot authorize anything.
  if (record.serverStatus !== "CONFIRMED" || record.serverSyncedAt === null) return record;
  // Only a row that is actually unclaimed may be risk-accepted.
  if (mediaId !== null && !record.unlinkedServerMediaIds.includes(mediaId)) return record;
  if (hasDuplicateRiskOverride(record, imageIndex, mediaId)) return record;
  return touch(record, ctx, {
    duplicateRiskOverrides: [
      ...record.duplicateRiskOverrides,
      {
        imageIndex,
        mediaId,
        acceptedAt: timestamp(ctx),
        serverListingId: record.serverListingId,
        imageCount: record.imageCount,
        mediaFingerprint: serverMediaFingerprint(record.serverMedia),
        consumedAt: null,
      },
    ],
  });
}

/**
 * Conclusive resolution of an unknown outcome: the server has no unlinked row,
 * so the interrupted attempt demonstrably produced nothing and the image may be
 * uploaded again without duplicate risk.
 */
export async function resolveUnknownOutcome(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): Promise<SellerDraftWorkflowRecord> {
  const index = record.ambiguousImageIndex;
  if (index === null || !record.serverListingId) return record;

  let listing: SellerListing;
  try {
    listing = await ctx.api.get(record.serverListingId);
  } catch (error) {
    return touch(record, ctx, {
      lastError: { code: "LOOKUP_FAILED", kind: classifySellerApiError(error) },
    });
  }

  // A malformed/incomplete payload is not evidence of absence.
  if (!isTrustedSellerListing(listing, record.serverListingId)) {
    return touch(record, ctx, {
      lastError: { code: "DETAIL_UNTRUSTED", kind: "invalid-payload", imageIndex: index },
    });
  }

  const linked = new Set(record.uploadedMedia.map((media) => media.mediaId));
  const unknown = listing.media.filter((media) => !linked.has(media.id));
  if (unknown.length > 0) {
    // The attempt may have succeeded; absence cannot be concluded.
    return touch(record, ctx, {
      lastError: { code: "MEDIA_UPLOAD_AMBIGUOUS", kind: "unresolved", imageIndex: index },
    });
  }

  return touch(record, ctx, {
    ambiguousImageIndex: null,
    skippedImageIndexes: record.skippedImageIndexes.filter((skipped) => skipped !== index),
    stage: "UPLOADING",
    lastError: null,
  });
}

/**
 * Turns an interrupted request (persisted `pendingUploadIndex`) into an unknown
 * outcome. Called when a workflow is reopened; it never retries anything.
 */
export function normalizeInterruptedAttempt(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  if (record.pendingUploadIndex === null) return record;
  const index = record.pendingUploadIndex;
  return touch(record, ctx, {
    pendingUploadIndex: null,
    ambiguousImageIndex: record.ambiguousImageIndex ?? index,
    stage: "MEDIA_RECOVERY_REQUIRED",
    lastError: { code: "MEDIA_UPLOAD_AMBIGUOUS", kind: "interrupted", imageIndex: index },
  });
}

/**
 * P4-10.4.2-G — `true` once a local image index is bound to server media.
 *
 * The wizard's array is the only stable identity available, so once an index has
 * been sent (confirmed, pending, ambiguous, skipped, unlinked or granted a
 * duplicate-risk override) reordering or adding/removing images would silently
 * re-point confirmed links. That — and only that — is the reason to freeze the
 * selection.
 */
export function hasBoundSellerImageIndexes(record: SellerDraftWorkflowRecord): boolean {
  return (
    record.uploadedMedia.length > 0 ||
    record.pendingUploadIndex !== null ||
    record.ambiguousImageIndex !== null ||
    record.skippedImageIndexes.length > 0 ||
    record.unlinkedServerMediaIds.length > 0 ||
    record.missingLinkedMediaIds.length > 0 ||
    record.duplicateRiskOverrides.length > 0
  );
}

/**
 * Whether the wizard must refuse a new image selection.
 *
 * A server draft existing is NOT enough: a freshly created draft has no bound
 * index yet, and its images are chosen right here before the first upload, so
 * freezing on `serverListingId` alone turned every editable draft — and every
 * new attempt in a browser that still held an older workflow record — into a
 * dead end. The selection is frozen only when
 *
 * - an index is already bound to server media ({@link hasBoundSellerImageIndexes}), or
 * - the server has answered and the listing's status forbids media changes
 *   (`PENDING_REVIEW`, `PUBLISHED`, `REJECTED`, `SUSPENDED`, `SOLD`, `ARCHIVED`).
 *
 * An unknown or unreachable status never freezes: the panel re-reads the server
 * before any upload, and a cached snapshot must not be mistaken for a refusal.
 */
export function isImageSelectionLocked(record: SellerDraftWorkflowRecord | null): boolean {
  if (!record) return false;
  if (hasBoundSellerImageIndexes(record)) return true;
  if (!record.serverListingId) return false;
  if (record.serverStatus !== "CONFIRMED") return false;
  return resolveServerActionPolicy(record).upload === false;
}

/**
 * Keeps the persisted `imageCount` equal to the wizard's selection while no
 * index is bound.
 *
 * Uploads refuse to start when the local count differs from the recorded one
 * (`IMAGE_COUNT_MISMATCH`), so a seller who adds or removes a photo before the
 * first upload must have that count written down. Once an index is bound the
 * function is a no-op: the array must not change at all then.
 */
export function withSellerDraftImageCount(
  record: SellerDraftWorkflowRecord,
  imageCount: number,
  ctx: DraftWorkflowContext,
): { record: SellerDraftWorkflowRecord; persisted: boolean } {
  if (hasBoundSellerImageIndexes(record)) return { record, persisted: false };
  if (!Number.isInteger(imageCount) || imageCount < 0) return { record, persisted: false };
  if (record.imageCount === imageCount) return { record, persisted: false };

  const next = touch(record, ctx, { imageCount });
  return { record: next, persisted: true };
}

/**
 * Explicit seller decision: upload this image again.
 *
 * Requires a persisted duplicate-risk override for the unknown row; without
 * one it is a no-op, so a click can never become a blind retry.
 */
export function retryAmbiguousImage(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  const index = record.ambiguousImageIndex;
  if (index === null) return record;
  if (!hasDuplicateRiskOverride(record, index, null)) return record;

  // The grant is deliberately **not** consumed here: consumption happens only
  // after the fresh server read that precedes the actual upload, in the same
  // durable write as the attempt marker.
  const next = staged(record, ctx, {
    ambiguousImageIndex: null,
    skippedImageIndexes: record.skippedImageIndexes.filter((skipped) => skipped !== index),
    stage: "UPLOADING",
    lastError: null,
  });

  // Without a durable record of the retry decision it must not proceed.
  if (!persist(next, ctx)) return record;
  return next;
}

/**
 * Explicit seller decision: leave this local image out of the server listing.
 *
 * The unknown outcome is deliberately **not** cleared: a server row may still
 * exist for it, so uploads stay blocked until the seller resolves it (adopt the
 * row, prove absence, or accept the duplicate risk explicitly).
 */
export function skipAmbiguousImage(
  record: SellerDraftWorkflowRecord,
  ctx: DraftWorkflowContext,
): SellerDraftWorkflowRecord {
  const index = record.ambiguousImageIndex;
  if (index === null) return record;
  return touch(record, ctx, {
    skippedImageIndexes: [...new Set([...record.skippedImageIndexes, index])],
    stage: "MEDIA_RECOVERY_REQUIRED",
  });
}

/** Uploads that are still outstanding for the current image selection. */
export function pendingImageIndexes(
  record: SellerDraftWorkflowRecord,
  imageCount: number,
): number[] {
  const done = confirmedIndexes(record);
  const skipped = new Set(record.skippedImageIndexes);
  const pending: number[] = [];
  for (let index = 0; index < imageCount; index += 1) {
    if (!done.has(index) && !skipped.has(index)) pending.push(index);
  }
  return pending;
}

// ---------------------------------------------------------------------------
// P4-07.2 — publication separation, local-image recovery, status gating
// ---------------------------------------------------------------------------

/** Why the legacy local publication must not run for this submission. */
export type LocalPublishBlockReason =
  /** The session is server-eligible: publication belongs to the backend only. */
  | "server-flow-required"
  /** A server workflow record exists (draft or later); one submission only. */
  | "server-workflow-active"
  /** The server draft create may still be running or unresolved. */
  | "server-create-in-progress";

export interface LocalPublishGuardInput {
  /** `resolveSellerFlow(...).mode` for the current session. */
  flowMode: SellerFlowMode;
  /** `resolveSellerFlow(...).reason`, used only to recognise legacy-only paths. */
  flowReason?: SellerFlowLocalReason | null;
  /** The persisted workflow record read at the moment of the click. */
  workflow: SellerDraftWorkflowRecord | null;
}

/**
 * Sessions that can never enter the server flow; a leftover record from an
 * earlier session must not break their unchanged local path.
 */
const LEGACY_ONLY_REASONS: readonly SellerFlowLocalReason[] = [
  "not-a-user",
  "dealer-session",
  "edit-mode",
];

export interface LocalPublishGuardResult {
  allowed: boolean;
  reason: LocalPublishBlockReason | null;
}

/**
 * Decides whether `saveMyListing` may run for the current wizard submission.
 *
 * It is deliberately independent of the UI: a server-eligible session that has
 * ever persisted a workflow record — before the create request, during it, or
 * after the server confirmed the draft — may not publish a second, local
 * listing. Dealer, non-USER and edit-mode sessions keep the unchanged legacy
 * path even if such a record exists; a session that is merely expired or still
 * resolving does not (it shares this phone's storage scope).
 *
 * Only an explicit `clearDraftWorkflow()` returns the seller to the local path;
 * no failure state (absent, uncertain, failed) silently re-enables it.
 */
export function resolveLocalPublication(
  input: LocalPublishGuardInput,
): LocalPublishGuardResult {
  const workflow = input.workflow;

  // P4-10.4.2-C — a server-eligible session never publishes locally, and the
  // absence of a persisted record is not an authorization. The record only
  // says *how far* the one allowed server submission has got.
  if (input.flowMode === "SERVER") {
    if (!workflow) return { allowed: false, reason: "server-flow-required" };
    if (serverCreateInProgress(workflow)) {
      return { allowed: false, reason: "server-create-in-progress" };
    }
    return { allowed: false, reason: "server-workflow-active" };
  }

  if (!workflow) return { allowed: true, reason: null };
  if (
    input.flowMode === "LOCAL" &&
    input.flowReason &&
    LEGACY_ONLY_REASONS.includes(input.flowReason)
  ) {
    return { allowed: true, reason: null };
  }
  // Unauthenticated and still-initializing sessions are *not* legacy-only: the
  // record belongs to this phone's scope, so a local write would duplicate it.
  if (serverCreateInProgress(workflow)) {
    return { allowed: false, reason: "server-create-in-progress" };
  }
  return { allowed: false, reason: "server-workflow-active" };
}

/** The server draft create may still be running or its outcome is unknown. */
function serverCreateInProgress(workflow: SellerDraftWorkflowRecord): boolean {
  return (
    !workflow.serverListingId &&
    (workflow.stage === "DRAFT_PENDING" ||
      workflow.stage === "CREATE_UNCERTAIN" ||
      workflow.pendingUploadIndex !== null)
  );
}

/**
 * What the step-5 publish action may do for this session.
 *
 * `server` is the only publication path for a server-eligible session and it
 * never depends on a persisted record; `legacy-packages` is the untouched
 * local modal for sessions that can never enter the server flow; `blocked`
 * keeps a shared phone scope from writing a second listing.
 */
export type WizardPublishAction =
  | "server"
  | "legacy-edit-save"
  | "legacy-packages"
  | "blocked";

export interface WizardPublishActionInput {
  flowMode: SellerFlowMode;
  flowReason?: SellerFlowLocalReason | null;
  /** The record read at the moment of the click, never render state. */
  workflow: SellerDraftWorkflowRecord | null;
  isEditMode: boolean;
}

export function resolveWizardPublishAction(
  input: WizardPublishActionInput,
): WizardPublishAction {
  if (input.flowMode === "SERVER") return "server";
  if (input.isEditMode) return "legacy-edit-save";
  const guard = resolveLocalPublication({
    flowMode: input.flowMode,
    flowReason: input.flowReason,
    workflow: input.workflow,
  });
  return guard.allowed ? "legacy-packages" : "blocked";
}

/**
 * How well the seller's backend session is known right now.
 *
 * `unverified` is deliberately distinct from `expired`: the session check
 * itself failed (offline, timeout, 5xx), so expiry is not known.
 */
export type SellerSessionVerification = "pending" | "confirmed" | "expired" | "unverified";

export type SellerSessionState =
  /** Dealer, non-USER or edit-mode: the path that never uses the server flow. */
  | "LEGACY_ONLY"
  /** Confirmed session for a regular USER. */
  | "AUTHENTICATED"
  /** The backend rejected the session (refresh/`me` answered 401/403). */
  | "EXPIRED"
  /** The session is still being restored. */
  | "INITIALIZING"
  /** The session could not be checked; expiry is unknown. */
  | "UNVERIFIED";

export interface SellerSessionStateInput {
  sessionStatus: "initializing" | "authenticated" | "unauthenticated";
  sessionVerification: SellerSessionVerification;
  role?: string | null;
  isEditMode: boolean;
  hasDealerSession: boolean;
}

/**
 * Classifies the session for the wizard without inventing a verdict.
 *
 * Only a backend rejection becomes `EXPIRED`. Everything unresolved fails
 * closed as `INITIALIZING`/`UNVERIFIED`, and the legacy-only paths keep their
 * existing behaviour regardless of the backend session.
 */
export function resolveSellerSessionState(
  input: SellerSessionStateInput,
): SellerSessionState {
  if (input.isEditMode) return "LEGACY_ONLY";
  if (input.hasDealerSession) return "LEGACY_ONLY";
  if (input.sessionStatus === "authenticated" && input.role !== "USER") {
    return "LEGACY_ONLY";
  }
  if (input.sessionStatus === "initializing" || input.sessionVerification === "pending") {
    return "INITIALIZING";
  }
  if (input.sessionStatus === "authenticated") return "AUTHENTICATED";
  return input.sessionVerification === "unverified" ? "UNVERIFIED" : "EXPIRED";
}

/** Server draft actions exist only for a confirmed regular-USER session. */
export function sellerSessionAllowsServerActions(state: SellerSessionState): boolean {
  return state === "AUTHENTICATED";
}

/**
 * Whether the wizard still holds the local images the workflow needs.
 *
 * The record only stores `imageCount`; it never stores image data. So a stored
 * count larger than the images currently in the wizard — the normal outcome of
 * a reload, a new tab or another device — means the bytes are gone. Counts are
 * never treated as evidence that the same files came back.
 */
export type LocalImageAvailability = "AVAILABLE" | "MISSING";

export function localImageRecoveryState(
  record: SellerDraftWorkflowRecord | null,
  localImageCount: number,
): LocalImageAvailability {
  if (!record || !record.serverListingId) return "AVAILABLE";
  if (record.imageCount <= localImageCount) return "AVAILABLE";
  // Once every image is confirmed or explicitly skipped no local bytes are
  // needed any more, so a missing selection is no longer a blocker.
  const outstanding =
    record.imageCount - record.uploadedMedia.length - record.skippedImageIndexes.length;
  return outstanding > 0 ? "MISSING" : "AVAILABLE";
}

/** Why the confirmed server status forbids draft upload/submit actions. */
export type ServerActionBlock =
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "REJECTED"
  | "SUSPENDED"
  | "SOLD"
  | "ARCHIVED"
  /** No confirmed status was read (never synced, or the detail failed). */
  | "STATUS_UNKNOWN";

export interface ServerActionPolicy {
  /** Media may be uploaded from this workflow right now. */
  upload: boolean;
  /** The draft may be submitted for review right now. */
  submit: boolean;
  /** Set whenever the status forbids both; `null` only for `DRAFT`. */
  block: ServerActionBlock | null;
}

/**
 * Derives the allowed draft actions from the **confirmed server status**.
 *
 * The local stage is not evidence: a stored `READY_TO_SUBMIT` with a server
 * listing that is already `PENDING_REVIEW` must not offer upload or submit
 * again. Everything that is not an unsubmitted `DRAFT` fails closed, including
 * an unknown/unread status. This never changes a backend rule.
 */
export function resolveServerActionPolicy(
  record: SellerDraftWorkflowRecord,
): ServerActionPolicy {
  if (record.serverStatus !== "CONFIRMED") {
    return { upload: false, submit: false, block: "STATUS_UNKNOWN" };
  }
  switch (record.serverListingStatus) {
    case "DRAFT":
      return { upload: true, submit: true, block: null };
    case "PENDING_REVIEW":
      return { upload: false, submit: false, block: "PENDING_REVIEW" };
    case "PUBLISHED":
      return { upload: false, submit: false, block: "PUBLISHED" };
    case "REJECTED":
      return { upload: false, submit: false, block: "REJECTED" };
    case "SUSPENDED":
      return { upload: false, submit: false, block: "SUSPENDED" };
    case "SOLD":
      return { upload: false, submit: false, block: "SOLD" };
    case "ARCHIVED":
      return { upload: false, submit: false, block: "ARCHIVED" };
    default:
      return { upload: false, submit: false, block: "STATUS_UNKNOWN" };
  }
}

/** The existing seller detail page; the only place a server draft is edited. */
export function sellerListingDetailPath(listingId: string): string {
  return `/panel/listings/${listingId}`;
}
