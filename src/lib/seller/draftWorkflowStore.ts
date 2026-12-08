/**
 * Persistence + default API wiring for the P4-06.7 draft workflow.
 *
 * The workflow record lives in a scoped localStorage key
 * (`freezzle_seller_draft_workflow__<scope>`), so it survives a refresh, a tab
 * reopen and a network failure without touching the local listing store. It
 * never contains image data, access tokens or refresh tokens — only the slug,
 * the server id, confirmed server media ids and a stage.
 *
 * A malformed or foreign record is treated as absent: the workflow restarts
 * from a fresh slug rather than trusting unknown data.
 */
import {
  createSellerListingDraft,
  fetchSellerListing,
  fetchSellerListings,
  submitSellerListing,
  updateSellerListingCommercial,
  uploadSellerListingMedia,
} from "../api/sellerListings";
import { currentStorageScope } from "../panelStore";
import type {
  DraftWorkflowApi,
  DraftWorkflowContext,
  SellerDraftDuplicateOverride,
  SellerDraftMediaRecord,
  SellerDraftServerMedia,
  SellerDraftServerStatus,
  SellerDraftStage,
  SellerDraftWorkflowRecord,
} from "./draftWorkflow";

const KEY_BASE = "freezzle_seller_draft_workflow";

const STAGES: ReadonlySet<string> = new Set<SellerDraftStage>([
  "DRAFT_PENDING",
  "CREATE_UNCERTAIN",
  "DRAFT_ABSENT",
  "DRAFT_CREATED",
  "COMMERCIAL_PENDING",
  "UPLOADING",
  "MEDIA_RECOVERY_REQUIRED",
  "MODERATION_PENDING",
  "READY_TO_SUBMIT",
  "SUBMITTED",
  "FAILED",
]);

/** Scoped storage key; exported for diagnostics, never for writes elsewhere. */
export function draftWorkflowKey(scope: string = currentStorageScope()): string {
  return `${KEY_BASE}__${scope}`;
}

function isServerMedia(value: unknown): value is SellerDraftServerMedia {
  if (!value || typeof value !== "object") return false;
  const media = value as Partial<SellerDraftServerMedia>;
  return (
    typeof media.id === "string" &&
    typeof media.isPrimary === "boolean" &&
    typeof media.sortOrder === "number" &&
    typeof media.mimeType === "string" &&
    typeof media.byteSize === "number" &&
    (media.status === "PENDING" || media.status === "APPROVED" || media.status === "REJECTED")
  );
}

const SERVER_STATUSES: ReadonlySet<string> = new Set<SellerDraftServerStatus>([
  "UNKNOWN",
  "CONFIRMED",
  "UNAVAILABLE",
]);

function isDuplicateOverride(value: unknown): value is SellerDraftDuplicateOverride {
  if (!value || typeof value !== "object") return false;
  const override = value as Partial<SellerDraftDuplicateOverride>;
  return (
    typeof override.imageIndex === "number" &&
    (override.mediaId === null || typeof override.mediaId === "string") &&
    typeof override.acceptedAt === "string" &&
    // Overrides written before P4-06.7.3 lack the binding fields; they are
    // discarded rather than trusted without a listing/count context.
    typeof override.serverListingId === "string" &&
    typeof override.imageCount === "number" &&
    // P4-06.7.4 binds a grant to the accepted server media snapshot; a grant
    // without one could not be revalidated and is discarded.
    typeof override.mediaFingerprint === "string" &&
    (override.consumedAt === null || typeof override.consumedAt === "string")
  );
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function isMediaRecord(value: unknown): value is SellerDraftMediaRecord {
  if (!value || typeof value !== "object") return false;
  const media = value as Partial<SellerDraftMediaRecord>;
  return (
    typeof media.imageIndex === "number" &&
    typeof media.mediaId === "string" &&
    typeof media.isPrimary === "boolean" &&
    typeof media.byteSize === "number" &&
    typeof media.mimeType === "string" &&
    (media.status === "PENDING" || media.status === "APPROVED" || media.status === "REJECTED")
  );
}

/** Strict enough that a partially written record is discarded, not resumed. */
export function parseDraftWorkflowRecord(raw: unknown): SellerDraftWorkflowRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<SellerDraftWorkflowRecord>;

  if (record.version !== 1) return null;
  if (typeof record.slug !== "string" || typeof record.createdAt !== "string") return null;
  if (typeof record.stage !== "string" || !STAGES.has(record.stage)) return null;
  if (record.serverListingId !== null && typeof record.serverListingId !== "string") return null;
  if (typeof record.imageCount !== "number") return null;
  if (!Array.isArray(record.uploadedMedia) || !record.uploadedMedia.every(isMediaRecord)) {
    return null;
  }

  return {
    version: 1,
    slug: record.slug,
    stage: record.stage as SellerDraftStage,
    createdAt: record.createdAt,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : record.createdAt,
    serverListingId: record.serverListingId ?? null,
    // Older records have no server snapshot, so media there is never current.
    serverListingStatus:
      typeof record.serverListingStatus === "string" ? record.serverListingStatus : null,
    serverMedia: Array.isArray(record.serverMedia)
      ? record.serverMedia.filter(isServerMedia)
      : [],
    serverStatus:
      typeof record.serverStatus === "string" && SERVER_STATUSES.has(record.serverStatus)
        ? (record.serverStatus as SellerDraftServerStatus)
        : "UNKNOWN",
    serverSyncedAt: typeof record.serverSyncedAt === "string" ? record.serverSyncedAt : null,
    imageCount: record.imageCount,
    pendingCommercialPatch: record.pendingCommercialPatch ?? null,
    uploadedMedia: record.uploadedMedia,
    ambiguousImageIndex:
      typeof record.ambiguousImageIndex === "number" ? record.ambiguousImageIndex : null,
    pendingUploadIndex:
      typeof record.pendingUploadIndex === "number" ? record.pendingUploadIndex : null,
    unlinkedServerMediaIds: stringArray(record.unlinkedServerMediaIds),
    missingLinkedMediaIds: stringArray(record.missingLinkedMediaIds),
    duplicateRiskOverrides: Array.isArray(record.duplicateRiskOverrides)
      ? record.duplicateRiskOverrides.filter(isDuplicateOverride)
      : [],
    skippedImageIndexes: Array.isArray(record.skippedImageIndexes)
      ? record.skippedImageIndexes.filter((index): index is number => typeof index === "number")
      : [],
    createOutcomeUncertain: record.createOutcomeUncertain === true,
    lastServerMediaIds: Array.isArray(record.lastServerMediaIds)
      ? record.lastServerMediaIds.filter((id): id is string => typeof id === "string")
      : [],
    submittedAt: typeof record.submittedAt === "string" ? record.submittedAt : null,
    lastError: record.lastError ?? null,
  };
}

export function loadDraftWorkflow(): SellerDraftWorkflowRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftWorkflowKey());
    if (!raw) return null;
    return parseDraftWorkflowRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** `true` only when the write reached localStorage; never swallows silently. */
export function saveDraftWorkflow(record: SellerDraftWorkflowRecord): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(draftWorkflowKey(), JSON.stringify(record));
    window.dispatchEvent(new Event("freezzle-store"));
    return true;
  } catch {
    return false;
  }
}

export function clearDraftWorkflow(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(draftWorkflowKey());
    window.dispatchEvent(new Event("freezzle-store"));
  } catch {
    /* ignore */
  }
}

/** The real seller endpoints; create/upload are single-attempt by design. */
export const sellerDraftApi: DraftWorkflowApi = {
  create: createSellerListingDraft,
  list: fetchSellerListings,
  get: fetchSellerListing,
  patchCommercial: updateSellerListingCommercial,
  upload: uploadSellerListingMedia,
  submit: submitSellerListing,
};

export function createDraftWorkflowContext(): DraftWorkflowContext {
  return { api: sellerDraftApi, save: saveDraftWorkflow };
}
