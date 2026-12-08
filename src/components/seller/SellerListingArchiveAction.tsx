"use client";

/**
 * P4-06.8.6 — the seller's archive action for one server listing.
 *
 * It is deliberately tiny and terminal-only: it has no media, submit, delete or
 * relist control, so no other workflow action can be reached from here. The
 * action needs an explicit confirmation, sends exactly one
 * `POST /seller/listings/:id/archive` per confirmation, and never retries on
 * its own — not after a 409, not after a timeout, not after a 5xx.
 *
 * The POST reply is not trusted as confirmation: the listing is re-read and
 * only a detail response whose status is `ARCHIVED` counts as success. When
 * that read fails the component says so and offers a GET-only check, and when
 * the listing is still archivable it offers one deliberate retry, which is the
 * only path that can send a second POST.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { archiveSellerListing, type SellerListing } from "@/lib/api/sellerListings";
import {
  SELLER_ARCHIVE_ACTION_LABEL,
  SELLER_ARCHIVE_CANCEL_LABEL,
  SELLER_ARCHIVE_CONFIRM_LABEL,
  SELLER_ARCHIVE_CONFIRM_MESSAGE,
  SELLER_ARCHIVE_CONFIRM_TITLE,
  SELLER_ARCHIVE_VERIFY_MESSAGE,
  describeSellerArchiveEligibility,
  describeSellerArchiveFailure,
  sellerArchiveBlockedMessage,
  sellerArchiveConflictMessage,
  sellerArchiveUnconfirmedMessage,
  verifySellerArchive,
} from "@/lib/seller/sellerListingArchiveModel";

const BUTTON_CLASS =
  "rounded-xl bg-[var(--green)] px-4 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[var(--green-light)] disabled:cursor-not-allowed disabled:opacity-60";
const QUIET_BUTTON_CLASS =
  "rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:opacity-60";

type Phase =
  | { kind: "idle" }
  | { kind: "confirming" }
  | { kind: "submitting" }
  | { kind: "error"; message: string; reload: boolean; code: string }
  | { kind: "verify-required"; message: string }
  | { kind: "unconfirmed"; message: string }
  | { kind: "conflict"; message: string };

export function SellerListingArchiveAction({
  listing,
  onArchived,
  onVerified,
  onReload,
}: {
  /** The server-confirmed listing currently on screen. */
  listing: SellerListing;
  /** Receives the re-read, server-confirmed `ARCHIVED` listing. */
  onArchived: (confirmed: SellerListing) => void;
  /**
   * Receives a re-read listing whose status is definitely not archivable. The
   * page replaces the stale status it was showing (so no outdated editable
   * state survives) and displays this explanation in place of this panel.
   */
  onVerified: (confirmed: SellerListing, message: string) => void;
  /** Re-reads the detail through the page (never re-sends the archive POST). */
  onReload: () => void;
}) {
  const eligibility = describeSellerArchiveEligibility(listing);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [checking, setChecking] = useState(false);
  /** Guards the POST: one deliberate confirmation is one request. */
  const postingRef = useRef(false);
  const checkingRef = useRef(false);
  /** Set once the server confirmed the archive, so no state is written after. */
  const completedRef = useRef(false);

  /** The control that opened the confirmation; focus returns to it on cancel. */
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  /** Result boxes, so focus never falls back to <body> after the dialog closes. */
  const alertRef = useRef<HTMLDivElement | null>(null);

  // Opening the dialog moves focus to its primary control, exactly like the
  // media-delete and submit confirmations.
  useEffect(() => {
    if (phase.kind === "confirming") confirmButtonRef.current?.focus();
  }, [phase.kind]);

  // A result that replaces the dialog is announced and focused; a confirmed
  // archive is announced by the page's own status banner instead.
  useEffect(() => {
    if (
      phase.kind === "error" ||
      phase.kind === "verify-required" ||
      phase.kind === "unconfirmed" ||
      phase.kind === "conflict"
    ) {
      alertRef.current?.focus();
    }
  }, [phase]);

  /** Closes the confirmation and puts focus back on the control that opened it. */
  const cancel = useCallback(() => {
    setPhase({ kind: "idle" });
    triggerRef.current?.focus();
  }, []);

  /**
   * Re-reads the listing and reports what the server says.
   *
   * `allowRetry` is false for a 409 (a definite refusal) and true for an
   * ambiguous outcome, where one more deliberate attempt is legitimate.
   */
  const verifyOutcome = useCallback(
    async (allowRetry: boolean) => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      setChecking(true);

      const verification = await verifySellerArchive({ listingId: listing.id });

      checkingRef.current = false;
      setChecking(false);

      switch (verification.state) {
        case "archived":
          completedRef.current = true;
          onArchived(verification.dto);
          return;
        case "unavailable":
          setPhase({ kind: "verify-required", message: SELLER_ARCHIVE_VERIFY_MESSAGE });
          return;
        case "eligible":
          setPhase(
            allowRetry
              ? {
                  kind: "unconfirmed",
                  message: sellerArchiveUnconfirmedMessage(verification.statusLabel),
                }
              : {
                  kind: "conflict",
                  message: sellerArchiveConflictMessage(verification.statusLabel),
                },
          );
          return;
        default:
          // A definite non-archivable status: the panel cannot stay, because
          // the status it was offered for no longer holds. The verified
          // listing is handed to the page, which refreshes the badge and the
          // edit/archive eligibility and shows the explanation itself.
          onVerified(
            verification.dto,
            sellerArchiveBlockedMessage(verification.statusLabel),
          );
      }
    },
    [listing.id, onArchived, onVerified],
  );

  const archive = useCallback(async () => {
    if (postingRef.current) return;
    postingRef.current = true;
    setPhase({ kind: "submitting" });

    try {
      // No automatic retry anywhere: this call is the only POST.
      await archiveSellerListing(listing.id);
      // The reply is server data, but the confirmation is the fresh detail.
      await verifyOutcome(true);
    } catch (error) {
      const failure = describeSellerArchiveFailure(error);
      if (failure.reconcile) {
        await verifyOutcome(failure.kind !== "conflict");
        return;
      }
      setPhase({
        kind: "error",
        message: failure.message,
        reload: failure.reload,
        code: failure.kind,
      });
    } finally {
      postingRef.current = false;
      if (!completedRef.current) {
        setPhase((current) => (current.kind === "submitting" ? { kind: "idle" } : current));
      }
    }
  }, [listing.id, verifyOutcome]);

  // No action at all for a status the backend would reject or cannot name.
  if (!eligibility.available) return null;

  const busy = phase.kind === "submitting";

  return (
    <section
      data-archive-action="available"
      data-archive-status={eligibility.status ?? ""}
      onKeyDown={(event) => {
        // Escape cancels the confirmation, wherever focus sits inside the panel.
        if (event.key === "Escape" && phase.kind === "confirming") {
          event.stopPropagation();
          cancel();
        }
      }}
      className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5"
    >
      <h2 className="text-[14px] font-bold text-[var(--text)]">بایگانی آگهی</h2>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
        بایگانی، آگهی را از فهرست عمومی خارج می‌کند و وضعیت آن را «بایگانی‌شده» می‌کند. این اقدام
        سمت سرور و پایانی است و با حذف پیش‌نویس محلی تفاوت دارد.
      </p>

      {/* The trigger stays mounted while confirming, so cancelling can return
          focus to the exact control the seller used (keyboard or pointer). */}
      <button
        ref={triggerRef}
        type="button"
        data-action="archive-listing"
        aria-haspopup="dialog"
        aria-expanded={phase.kind === "confirming"}
        disabled={busy}
        onClick={() => {
          if (phase.kind === "confirming") cancel();
          else setPhase({ kind: "confirming" });
        }}
        className={`mt-3 ${QUIET_BUTTON_CLASS}`}
      >
        {SELLER_ARCHIVE_ACTION_LABEL}
      </button>

      {(phase.kind === "confirming" || phase.kind === "submitting") && (
        <div
          role="alertdialog"
          aria-labelledby="seller-archive-confirm-title"
          aria-describedby="seller-archive-confirm-message"
          data-archive-confirm={busy ? "submitting" : "pending"}
          className="mt-3 rounded-xl border border-[var(--brass)] bg-[var(--brass-pale)] p-3.5"
        >
          <p
            id="seller-archive-confirm-title"
            className="text-[12.5px] font-bold text-[var(--brass)]"
          >
            {SELLER_ARCHIVE_CONFIRM_TITLE}
          </p>
          <p
            id="seller-archive-confirm-message"
            className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--brass)]"
          >
            {SELLER_ARCHIVE_CONFIRM_MESSAGE}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              ref={confirmButtonRef}
              type="button"
              data-action="archive-confirm"
              disabled={busy}
              onClick={() => void archive()}
              className={BUTTON_CLASS}
            >
              {busy ? "در حال بایگانی…" : SELLER_ARCHIVE_CONFIRM_LABEL}
            </button>
            <button
              type="button"
              data-action="archive-cancel"
              disabled={busy}
              onClick={cancel}
              className={QUIET_BUTTON_CLASS}
            >
              {SELLER_ARCHIVE_CANCEL_LABEL}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "verify-required" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-archive-error="verify-required"
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--text)]">
            {phase.message}
          </p>
          <button
            type="button"
            data-action="archive-check"
            disabled={checking}
            onClick={() => void verifyOutcome(true)}
            className={`mt-2.5 ${QUIET_BUTTON_CLASS}`}
          >
            {checking ? "در حال بررسی…" : "بررسی دوباره وضعیت"}
          </button>
        </div>
      )}

      {phase.kind === "unconfirmed" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-archive-error="unconfirmed"
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--brass-pale)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--brass)]">
            {phase.message}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-action="archive-retry"
              onClick={() => void archive()}
              className={BUTTON_CLASS}
            >
              تلاش دوباره بایگانی
            </button>
            <button
              type="button"
              data-action="archive-check"
              disabled={checking}
              onClick={() => void verifyOutcome(true)}
              className={QUIET_BUTTON_CLASS}
            >
              {checking ? "در حال بررسی…" : "بررسی دوباره وضعیت"}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "conflict" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-archive-error="conflict"
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--red-pale)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--red-text)]">
            {phase.message}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-action="archive-reload"
              onClick={onReload}
              className={QUIET_BUTTON_CLASS}
            >
              بارگذاری دوباره آگهی
            </button>
            <button
              type="button"
              data-action="archive-check"
              disabled={checking}
              onClick={() => void verifyOutcome(true)}
              className={QUIET_BUTTON_CLASS}
            >
              {checking ? "در حال بررسی…" : "بررسی دوباره وضعیت"}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-archive-error={phase.code}
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--red-pale)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--red-text)]">
            {phase.message}
          </p>
          {phase.reload && (
            <button
              type="button"
              data-action="archive-reload"
              onClick={onReload}
              className={`mt-2.5 ${QUIET_BUTTON_CLASS}`}
            >
              بارگذاری دوباره آگهی
            </button>
          )}
        </div>
      )}
    </section>
  );
}
