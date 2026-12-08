"use client";

/**
 * P4-07.3.3 — seller media lifecycle controls for one server-backed listing.
 *
 * Three operations only, and each one re-reads the listing immediately before it
 * is sent:
 *
 *   upload (one file) → set any available image as primary → delete a PENDING non-primary
 *
 * The policy lives in `sellerListingMediaModel` (one place, shared with the
 * tests); this component only renders it and performs the calls. It never
 * matches a local file to a server row, never adopts an unlinked server image,
 * never retries an ambiguous write and never touches localStorage: the legacy
 * local and dealer flows are separate and unchanged.
 *
 * No thumbnail is rendered for server media: the seller DTO exposes no usable
 * image URL and the UI never invents one, so pending/rejected images are
 * described by moderation state and metadata only.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import {
  deleteSellerListingMedia,
  setSellerListingPrimaryMedia,
  uploadSellerListingMedia,
  type SellerListing,
} from "@/lib/api/sellerListings";
import { toPersianDigits } from "@/lib/persianDigits";
import {
  SELLER_MEDIA_PREVIEW_NOTE,
  SELLER_MEDIA_STATUS_LABELS,
  sellerEnumLabel,
  toSellerListingMediaViews,
  type SellerListingMediaView,
} from "@/lib/seller/sellerListingDetailModel";
import {
  SELLER_MEDIA_ALLOWED_TYPES,
  SELLER_MEDIA_DELETE_CANCEL_LABEL,
  SELLER_MEDIA_DELETE_CONFIRM_LABEL,
  SELLER_MEDIA_DELETE_CONFIRM_MESSAGE,
  SELLER_MEDIA_DELETE_CONFIRM_TITLE,
  SELLER_MEDIA_DELETE_LABEL,
  SELLER_MEDIA_DELETE_SUCCESS_MESSAGE,
  SELLER_MEDIA_DELETE_UNVERIFIED_MESSAGE,
  SELLER_MEDIA_DELETING_LABEL,
  SELLER_MEDIA_EMPTY_LABEL,
  SELLER_MEDIA_FILE_INPUT_LABEL,
  SELLER_MEDIA_LIMIT_REACHED_LABEL,
  SELLER_MEDIA_MANAGER_HINT,
  SELLER_MEDIA_MANAGER_TITLE,
  SELLER_MEDIA_MAX_PER_LISTING,
  SELLER_MEDIA_PRIMARY_PUBLISHED_MESSAGE,
  SELLER_MEDIA_PRIMARY_SUCCESS_MESSAGE,
  SELLER_MEDIA_PRIMARY_UNVERIFIED_MESSAGE,
  SELLER_MEDIA_REFRESHING_LABEL,
  SELLER_MEDIA_REFRESH_FAILED_MESSAGE,
  SELLER_MEDIA_SETTING_PRIMARY_LABEL,
  SELLER_MEDIA_SET_PRIMARY_LABEL,
  SELLER_MEDIA_UPLOADING_LABEL,
  SELLER_MEDIA_UPLOADED_UNVERIFIED_MESSAGE,
  SELLER_MEDIA_UPLOAD_HINT,
  SELLER_MEDIA_UPLOAD_LABEL,
  SELLER_MEDIA_UPLOAD_TITLE,
  describeSellerMediaFailure,
  describeSellerMediaPolicy,
  describeSellerMediaRowActions,
  readFreshSellerMediaDetail,
  sellerMediaUploadSuccessMessage,
  validateSellerMediaFile,
} from "@/lib/seller/sellerListingMediaModel";

type Phase = "refresh" | "upload" | "primary" | "delete" | null;

type MessageTone = "success" | "error" | "status";

interface Message {
  tone: MessageTone;
  text: string;
}

interface Selection {
  file: File;
  name: string;
  error: string | null;
}

function mediaToneClass(status: string | null): string {
  switch (status) {
    case "APPROVED":
      return "bg-[var(--green-pale)] text-[var(--green-text)]";
    case "REJECTED":
      return "bg-[var(--red-pale)] text-[var(--red-text)]";
    default:
      return "bg-[var(--brass-pale)] text-[var(--brass)]";
  }
}

const BUTTON_CLASS =
  "rounded-xl bg-[var(--green)] px-3.5 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--green-light)] disabled:cursor-not-allowed disabled:opacity-60";
const QUIET_BUTTON_CLASS =
  "rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-60";
const DANGER_BUTTON_CLASS =
  "rounded-xl border border-[var(--red-text)] bg-[var(--card)] px-3 py-1.5 text-[12px] font-semibold text-[var(--red-text)] transition-colors disabled:cursor-not-allowed disabled:opacity-60";

function mediaNoun(media: SellerListingMediaView, position: number): string {
  // The server currently stores the same sortOrder (0) for every row, so the
  // position in the server's own ordering is the only unambiguous label.
  return media.isPrimary ? "تصویر اصلی" : `تصویر ${toPersianDigits(position + 1)}`;
}

export function SellerListingMediaManager({
  listing,
  onRefreshed,
  onReload,
}: {
  /** The server-confirmed listing currently on screen. */
  listing: SellerListing;
  /** Receives a fresh, server-confirmed listing; the page then shows it. */
  onRefreshed: (dto: SellerListing) => void;
  /** The page's own reload path, used when it is the right next step. */
  onReload: () => void;
}) {
  const policy = describeSellerMediaPolicy(listing);
  const media = toSellerListingMediaViews(listing.media);
  const mediaCount = media.length;
  const maxReached = mediaCount >= SELLER_MEDIA_MAX_PER_LISTING;

  const [phase, setPhase] = useState<Phase>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  /** One in-flight mutation at a time; the ref closes the click/render gap. */
  const running = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  const busy = phase !== null;

  useEffect(() => {
    if (confirmingDelete) confirmButtonRef.current?.focus();
  }, [confirmingDelete]);

  /** Closes the confirmation and puts focus back where the seller opened it. */
  const cancelDelete = useCallback(() => {
    setConfirmingDelete(null);
    deleteTriggerRef.current?.focus();
  }, []);

  /** Reads the detail again and hands it to the page; GET only, never a retry. */
  const refreshAfterFailure = useCallback(async () => {
    const fresh = await readFreshSellerMediaDetail(listing.id);
    if (fresh.ok) onRefreshed(fresh.dto);
    else setMessage((current) => current ?? { tone: "status", text: SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
  }, [listing.id, onRefreshed]);

  const chooseFile = useCallback(
    (file: File | null) => {
      setMessage(null);
      if (!file) {
        setSelection(null);
        return;
      }
      const check = validateSellerMediaFile(file, { mediaCount, policy });
      setSelection({
        file,
        name: typeof file.name === "string" && file.name ? file.name : "image",
        error: check.ok ? null : check.message,
      });
      if (!check.ok) setMessage({ tone: "error", text: check.message });
    },
    [mediaCount, policy],
  );

  const upload = useCallback(async () => {
    if (running.current || !selection || selection.error) return;
    if (!policy.upload) {
      setMessage({ tone: "error", text: policy.notice ?? SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
      return;
    }

    running.current = true;
    setPhase("upload");
    setMessage(null);

    try {
      // The status and image count that authorize this upload must be the
      // server's current ones, not the ones this page loaded earlier.
      const fresh = await readFreshSellerMediaDetail(listing.id);
      if (!fresh.ok) {
        setMessage({ tone: "error", text: SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
        return;
      }

      const freshPolicy = describeSellerMediaPolicy(fresh.dto);
      const freshRows = toSellerListingMediaViews(fresh.dto.media);
      const check = validateSellerMediaFile(selection.file, {
        mediaCount: freshRows.length,
        policy: freshPolicy,
      });
      if (!check.ok) {
        onRefreshed(fresh.dto);
        setMessage({ tone: "error", text: check.message });
        return;
      }

      const wasPublished = fresh.dto.status === "PUBLISHED";

      try {
        // Exactly one upload attempt. There is no retry anywhere in this flow.
        await uploadSellerListingMedia(listing.id, selection.file, selection.name);
      } catch (error) {
        const failure = describeSellerMediaFailure(error, "upload");
        setMessage({ tone: "error", text: failure.message });
        if (failure.ambiguous) {
          // The ambiguous file is cleared: the seller must look at the server
          // state before deliberately choosing a file again.
          setSelection(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }
        await refreshAfterFailure();
        return;
      }

      // The upload reply is one media row, not the listing: re-read it so the
      // page shows the server's own collection and moderation state.
      const after = await readFreshSellerMediaDetail(listing.id);
      if (!after.ok) {
        setMessage({ tone: "status", text: SELLER_MEDIA_UPLOADED_UNVERIFIED_MESSAGE });
        return;
      }
      onRefreshed(after.dto);
      setMessage({ tone: "success", text: sellerMediaUploadSuccessMessage(wasPublished) });
      setSelection(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      running.current = false;
      setPhase(null);
    }
  }, [listing.id, onRefreshed, policy, refreshAfterFailure, selection]);

  const setPrimary = useCallback(
    async (mediaId: string) => {
      if (running.current) return;
      if (!policy.primary) {
        setMessage({ tone: "error", text: policy.notice ?? SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
        return;
      }

      running.current = true;
      setPhase("primary");
      setBusyId(mediaId);
      setMessage(null);

      try {
        const fresh = await readFreshSellerMediaDetail(listing.id);
        if (!fresh.ok) {
          setMessage({ tone: "error", text: SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
          return;
        }

        // Authorization uses the fresh row, never this render's snapshot.
        const freshPolicy = describeSellerMediaPolicy(fresh.dto);
        const target = toSellerListingMediaViews(fresh.dto.media).find((row) => row.id === mediaId);
        const actions = target ? describeSellerMediaRowActions(freshPolicy, target) : null;

        if (!target || !actions?.canSetPrimary) {
          onRefreshed(fresh.dto);
          setMessage({
            tone: "error",
            text:
              actions?.note ??
              freshPolicy.notice ??
              "این تصویر در وضعیت فعلی نمی‌تواند تصویر اصلی شود؛ وضعیت تازه از سرور خوانده شد.",
          });
          return;
        }

        const wasPublished = fresh.dto.status === "PUBLISHED";

        try {
          await setSellerListingPrimaryMedia(listing.id, mediaId);
        } catch (error) {
          const failure = describeSellerMediaFailure(error, "primary");
          setMessage({ tone: "error", text: failure.message });
          await refreshAfterFailure();
          return;
        }

        const after = await readFreshSellerMediaDetail(listing.id);
        if (!after.ok) {
          setMessage({ tone: "status", text: SELLER_MEDIA_PRIMARY_UNVERIFIED_MESSAGE });
          return;
        }
        onRefreshed(after.dto);
        setMessage({
          tone: "success",
          text:
            wasPublished && after.dto.status === "PENDING_REVIEW"
              ? SELLER_MEDIA_PRIMARY_PUBLISHED_MESSAGE
              : SELLER_MEDIA_PRIMARY_SUCCESS_MESSAGE,
        });
      } finally {
        running.current = false;
        setBusyId(null);
        setPhase(null);
      }
    },
    [listing.id, onRefreshed, policy, refreshAfterFailure],
  );

  const removeMedia = useCallback(
    async (mediaId: string) => {
      if (running.current) return;
      if (!policy.delete) {
        setMessage({ tone: "error", text: policy.notice ?? SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
        return;
      }

      running.current = true;
      setPhase("delete");
      setBusyId(mediaId);
      setConfirmingDelete(null);
      // The dialog disappears immediately; the section title is the stable
      // landmark that keeps keyboard focus out of <body>.
      titleRef.current?.focus();
      setMessage(null);

      try {
        const fresh = await readFreshSellerMediaDetail(listing.id);
        if (!fresh.ok) {
          setMessage({ tone: "error", text: SELLER_MEDIA_REFRESH_FAILED_MESSAGE });
          return;
        }

        const freshPolicy = describeSellerMediaPolicy(fresh.dto);
        const target = toSellerListingMediaViews(fresh.dto.media).find((row) => row.id === mediaId);
        const actions = target ? describeSellerMediaRowActions(freshPolicy, target) : null;

        if (!target || !actions?.canDelete) {
          onRefreshed(fresh.dto);
          setMessage({
            tone: "error",
            text:
              actions?.note ??
              freshPolicy.notice ??
              "این تصویر در وضعیت فعلی قابل حذف نیست؛ وضعیت تازه از سرور خوانده شد.",
          });
          return;
        }

        try {
          await deleteSellerListingMedia(listing.id, mediaId);
        } catch (error) {
          const failure = describeSellerMediaFailure(error, "delete");
          setMessage({ tone: "error", text: failure.message });
          await refreshAfterFailure();
          return;
        }

        const after = await readFreshSellerMediaDetail(listing.id);
        if (!after.ok) {
          setMessage({ tone: "status", text: SELLER_MEDIA_DELETE_UNVERIFIED_MESSAGE });
          return;
        }
        onRefreshed(after.dto);
        setMessage({ tone: "success", text: SELLER_MEDIA_DELETE_SUCCESS_MESSAGE });
      } finally {
        running.current = false;
        setBusyId(null);
        setPhase(null);
      }
    },
    [listing.id, onRefreshed, policy, refreshAfterFailure],
  );

  return (
    <section
      dir="rtl"
      aria-labelledby="seller-media-manager-title"
      data-media-manager={policy.locked ? "locked" : "active"}
      data-media-policy-status={policy.status ?? ""}
      data-media-reason={policy.reason}
      className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5"
    >
      <h2
        id="seller-media-manager-title"
        ref={titleRef}
        tabIndex={-1}
        className="text-[14px] font-bold text-[var(--text)] outline-none"
      >
        {SELLER_MEDIA_MANAGER_TITLE}
      </h2>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
        {SELLER_MEDIA_MANAGER_HINT}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
        {SELLER_MEDIA_PREVIEW_NOTE}
      </p>

      {policy.notice && (
        <p
          data-media-notice={policy.reason}
          className="mt-2.5 rounded-xl bg-[var(--paper)] p-2.5 text-[11.5px] leading-relaxed text-[var(--muted)]"
        >
          {policy.notice}
        </p>
      )}

      {busy && (
        <p role="status" data-media-progress className="mt-2.5 text-[11.5px] text-[var(--muted)]">
          {phase === "upload"
            ? SELLER_MEDIA_UPLOADING_LABEL
            : phase === "primary"
              ? SELLER_MEDIA_SETTING_PRIMARY_LABEL
              : phase === "delete"
                ? SELLER_MEDIA_DELETING_LABEL
                : SELLER_MEDIA_REFRESHING_LABEL}
        </p>
      )}

      {media.length === 0 ? (
        <p data-media-empty className="mt-2.5 text-[12px] text-[var(--muted)]">
          {SELLER_MEDIA_EMPTY_LABEL}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {media.map((row, index) => {
            // Secondary images are numbered in display order; the primary row
            // is named separately, so numbering never has a gap.
            const position = media.slice(0, index).filter((item) => !item.isPrimary).length;
            const actions = describeSellerMediaRowActions(policy, row);
            const rowBusy = busy && busyId === row.id;
            const confirming = confirmingDelete === row.id;
            const statusLabel =
              sellerEnumLabel(SELLER_MEDIA_STATUS_LABELS, row.status) ?? "نامشخص";

            return (
              <li
                key={row.id}
                data-media-id={row.id}
                data-media-status={row.status ?? ""}
                data-media-primary={row.isPrimary ? "true" : "false"}
                className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--text)]">
                    {mediaNoun(row, position)}
                    {!row.isPrimary && <span className="text-[11px] text-[var(--muted)]"> (تصویر اصلی نیست)</span>}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${mediaToneClass(row.status)}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <div
                  className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]"
                  dir="ltr"
                >
                  <span>{row.mimeType}</span>
                  {row.sizeLabel && <span>{row.sizeLabel}</span>}
                  {row.dimensionsLabel && <span>{row.dimensionsLabel}px</span>}
                </div>
                {row.uploadedAtLabel && (
                  <p className="mt-1 text-[11px] text-[var(--muted)]">بارگذاری: {row.uploadedAtLabel}</p>
                )}

                <p data-media-note className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                  {actions.note}
                </p>

                {(actions.canSetPrimary || actions.canDelete) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {actions.canSetPrimary && (
                      <button
                        type="button"
                        data-action="set-primary-media"
                        data-media-id={row.id}
                        aria-label={`${SELLER_MEDIA_SET_PRIMARY_LABEL}: ${mediaNoun(row, position)}`}
                        disabled={busy}
                        onClick={() => void setPrimary(row.id)}
                        className={QUIET_BUTTON_CLASS}
                      >
                        {rowBusy && phase === "primary"
                          ? SELLER_MEDIA_SETTING_PRIMARY_LABEL
                          : SELLER_MEDIA_SET_PRIMARY_LABEL}
                      </button>
                    )}
                    {actions.canDelete && (
                      <button
                        type="button"
                        data-action="delete-media"
                        data-media-id={row.id}
                        aria-label={`${SELLER_MEDIA_DELETE_LABEL}: ${mediaNoun(row, position)}`}
                        aria-haspopup="dialog"
                        aria-expanded={confirming}
                        disabled={busy}
                        onClick={(event) => {
                          if (confirming) {
                            cancelDelete();
                            return;
                          }
                          deleteTriggerRef.current = event.currentTarget;
                          setConfirmingDelete(row.id);
                        }}
                        className={DANGER_BUTTON_CLASS}
                      >
                        {rowBusy && phase === "delete" ? SELLER_MEDIA_DELETING_LABEL : SELLER_MEDIA_DELETE_LABEL}
                      </button>
                    )}
                  </div>
                )}

                {confirming && (
                  <div
                    ref={dialogRef}
                    role="alertdialog"
                    aria-labelledby="seller-media-delete-title"
                    aria-describedby="seller-media-delete-message"
                    data-media-delete-confirm={row.id}
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && !busy) {
                        event.stopPropagation();
                        cancelDelete();
                      }
                    }}
                    className="mt-2 rounded-xl border border-[var(--brass)] bg-[var(--brass-pale)] p-3"
                  >
                    <p
                      id="seller-media-delete-title"
                      className="text-[12px] font-bold text-[var(--brass)]"
                    >
                      {SELLER_MEDIA_DELETE_CONFIRM_TITLE}
                    </p>
                    <p
                      id="seller-media-delete-message"
                      className="mt-1 text-[11.5px] leading-relaxed text-[var(--brass)]"
                    >
                      {SELLER_MEDIA_DELETE_CONFIRM_MESSAGE}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        ref={confirmButtonRef}
                        type="button"
                        data-action="delete-media-confirm"
                        data-media-id={row.id}
                        disabled={busy}
                        onClick={() => void removeMedia(row.id)}
                        className={DANGER_BUTTON_CLASS}
                      >
                        {SELLER_MEDIA_DELETE_CONFIRM_LABEL}
                      </button>
                      <button
                        type="button"
                        data-action="delete-media-cancel"
                        disabled={busy}
                        onClick={cancelDelete}
                        className={QUIET_BUTTON_CLASS}
                      >
                        {SELLER_MEDIA_DELETE_CANCEL_LABEL}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {policy.upload && !maxReached && (
        <div className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-3">
          <p className="text-[12px] font-bold text-[var(--text)]">{SELLER_MEDIA_UPLOAD_TITLE}</p>
          <p id="seller-media-upload-hint" className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
            {SELLER_MEDIA_UPLOAD_HINT}
          </p>
          <label
            htmlFor="seller-media-file"
            className="mt-2 block text-[11.5px] font-semibold text-[var(--text)]"
          >
            {SELLER_MEDIA_FILE_INPUT_LABEL}
          </label>
          <input
            id="seller-media-file"
            ref={fileInputRef}
            type="file"
            accept={SELLER_MEDIA_ALLOWED_TYPES.join(",")}
            aria-describedby="seller-media-upload-hint"
            disabled={busy}
            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-[11.5px] text-[var(--text)] file:mr-2 file:rounded-lg file:border file:border-[var(--line)] file:bg-[var(--paper)] file:px-3 file:py-1.5 file:text-[11.5px] file:font-semibold disabled:opacity-60"
          />
          {selection && (
            <p
              data-media-selection
              data-media-selection-error={selection.error ? "true" : "false"}
              className={`mt-1.5 text-[11px] ${
                selection.error ? "text-[var(--red-text)]" : "text-[var(--muted)]"
              }`}
            >
              {selection.name}
              {selection.error ? ` — ${selection.error}` : ""}
            </p>
          )}
          <button
            type="button"
            data-action="upload-media"
            disabled={busy || !selection || !!selection.error}
            onClick={() => void upload()}
            className={`mt-2 ${BUTTON_CLASS}`}
          >
            {phase === "upload" ? SELLER_MEDIA_UPLOADING_LABEL : SELLER_MEDIA_UPLOAD_LABEL}
          </button>
        </div>
      )}

      {policy.upload && maxReached && (
        <p data-media-limit-reached className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
          {SELLER_MEDIA_LIMIT_REACHED_LABEL}
        </p>
      )}

      {message && (
        <div
          role={message.tone === "error" ? "alert" : "status"}
          data-media-message={message.tone}
          className="mt-3"
        >
          <p
            className={`text-[12px] leading-relaxed font-semibold ${
              message.tone === "error"
                ? "text-[var(--red-text)]"
                : message.tone === "success"
                  ? "text-[var(--green-text)]"
                  : "text-[var(--text)]"
            }`}
          >
            {message.text}
          </p>
          {message.tone === "error" && (
            <button
              type="button"
              data-action="reload-detail"
              onClick={onReload}
              className={`mt-2 ${QUIET_BUTTON_CLASS}`}
            >
              بارگذاری دوباره آگهی
            </button>
          )}
        </div>
      )}
    </section>
  );
}
