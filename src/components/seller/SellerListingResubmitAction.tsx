"use client";

/**
 * P4-07.5 / P4-07.6.1 — explicit submission of a `DRAFT` or `REJECTED` server listing.
 *
 * The action exists only for the two statuses `POST /submit` accepts and only on
 * the seller's own detail page. Both statuses share this one flow; only the copy
 * differs (`sellerSubmitCopy`). Every activation follows the same order:
 *
 *   1. one in-flight attempt (a ref guard, so a double click cannot post twice);
 *   2. fresh `GET /seller/listings/:id` — the mounted DTO is never trusted;
 *   3. the listing must still be the status this panel was opened for
 *      (otherwise the page adopts the verified status and no POST is sent);
 *   4. the media policy is re-evaluated from that fresh response — if it is not
 *      satisfied the exact reason is shown and nothing is posted;
 *   5. exactly one `POST /seller/listings/:id/submit`;
 *   6. a second fresh `GET`; only `PENDING_REVIEW` is success;
 *   7. the page receives the confirmed DTO, so the rejection notice disappears
 *      only when the server itself cleared it.
 *
 * A failed POST is never retried automatically. Ambiguous outcomes (network,
 * timeout, 5xx) and definite 409s are reconciled by re-reading the detail; the
 * only way to send a second POST is the seller pressing the retry button, which
 * repeats the fresh read first.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import AuthModal from "@/components/AuthModal";
import { submitSellerListing, type SellerListing } from "@/lib/api/sellerListings";
import { toPersianDigits } from "@/lib/persianDigits";
import {
  SELLER_SUBMIT_CANCEL_LABEL,
  SELLER_SUBMIT_CHECKING_LABEL,
  SELLER_SUBMIT_CHECK_LABEL,
  SELLER_SUBMIT_FRESH_READ_FAILED_MESSAGE,
  SELLER_SUBMIT_RELOAD_LABEL,
  SELLER_SUBMIT_SIGN_IN_LABEL,
  describeSellerSubmitEligibility,
  describeSellerSubmitFailure,
  sellerSubmitCopy,
  sellerSubmitStatusChangedMessage,
  sellerSubmitUnconfirmedMessage,
  sellerSubmitVerifyMessage,
  verifySellerSubmit,
} from "@/lib/seller/sellerListingSubmitModel";

const BUTTON_CLASS =
  "rounded-xl bg-[var(--green)] px-4 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[var(--green-light)] disabled:cursor-not-allowed disabled:opacity-60";
const QUIET_BUTTON_CLASS =
  "rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-60";

type Phase =
  | { kind: "idle" }
  | { kind: "confirming" }
  | { kind: "running" }
  | { kind: "blocked"; message: string; code: string; retry: boolean }
  | { kind: "verify-required"; message: string }
  | { kind: "error"; message: string; code: string; reload: boolean; signIn: boolean };

export function SellerListingResubmitAction({
  listing,
  onRefreshed,
  onSubmitted,
  onVerified,
  onReload,
}: {
  /** The server-confirmed listing currently on screen. */
  listing: SellerListing;
  /** A fresh read that is still `REJECTED`: the page shows its media state. */
  onRefreshed: (dto: SellerListing) => void;
  /** Receives the re-read listing whose status the server confirmed as PENDING_REVIEW. */
  onSubmitted: (confirmed: SellerListing) => void;
  /** Receives a re-read listing that is no longer submittable at all. */
  onVerified: (confirmed: SellerListing, message: string) => void;
  /** Re-reads the detail through the page (never sends a submission). */
  onReload: () => void;
}) {
  const eligibility = describeSellerSubmitEligibility(listing);
  // The same flow, read for the status this panel was opened for.
  const copy = sellerSubmitCopy(eligibility.status);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [checking, setChecking] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  /** One in-flight attempt; the ref closes the click/render gap. */
  const runningRef = useRef(false);
  const checkingRef = useRef(false);
  /** Set once the server confirmed PENDING_REVIEW, so nothing overwrites it. */
  const completedRef = useRef(false);

  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (phase.kind === "confirming") confirmButtonRef.current?.focus();
  }, [phase.kind]);

  // A blocked/ambiguous/error result is announced and focused, so the seller is
  // never left with an unexplained state and focus never falls back to <body>.
  useEffect(() => {
    if (phase.kind === "blocked" || phase.kind === "verify-required" || phase.kind === "error") {
      alertRef.current?.focus();
    }
  }, [phase]);

  /** Applies a fresh, non-error verification to the page. */
  const applyVerification = useCallback(
    (verification: Awaited<ReturnType<typeof verifySellerSubmit>>): boolean => {
      switch (verification.state) {
        case "submitted":
          completedRef.current = true;
          onSubmitted(verification.dto);
          return true;
        case "other-status":
          completedRef.current = true;
          onVerified(
            verification.dto,
            sellerSubmitStatusChangedMessage(verification.statusLabel, copy.actionNoun),
          );
          return true;
        case "unchanged":
          onRefreshed(verification.dto);
          return false;
        default:
          setPhase({ kind: "verify-required", message: sellerSubmitVerifyMessage(copy.actionNoun) });
          return false;
      }
    },
    [onRefreshed, onSubmitted, onVerified],
  );

  /** GET-only status check, offered whenever the outcome is unknown. */
  const checkStatus = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);

    const verification = await verifySellerSubmit({ listingId: listing.id });

    checkingRef.current = false;
    setChecking(false);

    if (applyVerification(verification)) return;

    if (verification.state === "unchanged") {
      setPhase({
        kind: "blocked",
        code: "UNCONFIRMED",
        message: sellerSubmitUnconfirmedMessage(
        verification.eligibility.statusLabel,
        copy.actionNoun,
      ),
        retry: verification.eligibility.canSubmit,
      });
    }
  }, [applyVerification, listing.id]);

  /**
   * The one flow: fresh read → status/media gate → single POST → fresh read.
   *
   * `fromRetry` only changes the wording of a blocked outcome; it never skips
   * the fresh read, so a retry can never post against a stale state.
   */
  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setPhase({ kind: "running" });

    try {
      // 1-3: fresh state, still the seller's own REJECTED listing.
      const before = await verifySellerSubmit({ listingId: listing.id });

      if (before.state === "unavailable") {
        setPhase({
          kind: "error",
          code: "FRESH_READ_FAILED",
          message: SELLER_SUBMIT_FRESH_READ_FAILED_MESSAGE,
          reload: true,
          signIn: false,
        });
        return;
      }

      if (before.state === "submitted" || before.state === "other-status") {
        applyVerification(before);
        return;
      }

      // The action belongs to one status: if the server now reports another one
      // (even another submittable one), the page adopts that state and no POST is
      // sent — the seller must confirm again for the new status.
      if (before.dto.status !== eligibility.status) {
        // The finally block returns the panel to idle, so the adopted status can
        // offer its own action (e.g. DRAFT → REJECTED) instead of a stuck dialog.
        onVerified(
          before.dto,
          sellerSubmitStatusChangedMessage(before.eligibility.statusLabel, copy.actionNoun),
        );
        return;
      }

      // 4-5: the media policy decides, and only from this fresh response.
      if (!before.eligibility.canSubmit) {
        onRefreshed(before.dto);
        setPhase({
          kind: "blocked",
          code: "PRECONDITION",
          message: `${before.eligibility.blockedMessage ?? ""} هیچ درخواستی ارسال نشد.`.trim(),
          retry: false,
        });
        return;
      }

      try {
        // The only POST of this attempt; never repeated by this function.
        await submitSellerListing(listing.id);
      } catch (error) {
        const failure = describeSellerSubmitFailure(error);

        if (!failure.reconcile) {
          setPhase({
            kind: "error",
            message: failure.message,
            code: failure.code,
            reload: failure.reload,
            signIn: failure.signIn,
          });
          return;
        }

        // Definitive 409 or ambiguous failure: re-read before deciding.
        const after = await verifySellerSubmit({ listingId: listing.id });

        if (after.state === "unavailable") {
          setPhase({ kind: "verify-required", message: sellerSubmitVerifyMessage(copy.actionNoun) });
          return;
        }

        if (after.state !== "unchanged") {
          applyVerification(after);
          return;
        }

        // Still a source status: the page adopts the freshly read media state,
        // and the refusal is explained from that same response.
        onRefreshed(after.dto);
        const canRetry = after.eligibility.canSubmit;
        const blockedMessage = after.eligibility.blockedMessage;

        setPhase({
          kind: "blocked",
          code: failure.code,
          message:
            failure.kind === "media-blocked" && blockedMessage
              ? `${failure.message} ${blockedMessage}`
              : sellerSubmitUnconfirmedMessage(
                  after.eligibility.statusLabel,
                  copy.actionNoun,
                ),
          retry: canRetry,
        });
        return;
      }

      // 6-7: the POST reply is never the confirmation.
      const after = await verifySellerSubmit({ listingId: listing.id });

      if (after.state === "unavailable") {
        setPhase({ kind: "verify-required", message: sellerSubmitVerifyMessage(copy.actionNoun) });
        return;
      }

      if (after.state !== "unchanged") {
        applyVerification(after);
        return;
      }

      // A successful reply with a still-REJECTED detail is not success.
      setPhase({
        kind: "blocked",
        code: "UNCONFIRMED",
        message: sellerSubmitUnconfirmedMessage(after.eligibility.statusLabel, copy.actionNoun),
        retry: after.eligibility.canSubmit,
      });
    } finally {
      runningRef.current = false;
      if (!completedRef.current) {
        setPhase((current) => (current.kind === "running" ? { kind: "idle" } : current));
      }
    }
  }, [applyVerification, listing.id, onRefreshed, eligibility.status, copy.actionNoun]);

  // The panel belongs to the two submittable statuses only; any other status
  // (and an unreadable one) fails closed.
  if (!eligibility.statusAllowed) return null;

  const busy = phase.kind === "running";
  const readiness = eligibility.media;

  return (
    <section
      dir="rtl"
      aria-labelledby="seller-resubmit-title"
      data-resubmit-action="available"
      data-resubmit-status={listing.status}
      data-resubmit-readiness={readiness.state}
      data-resubmit-blocked={eligibility.canSubmit ? "false" : "true"}
      className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5"
    >
      <h2 id="seller-resubmit-title" className="text-[14px] font-bold text-[var(--text)]">
        {copy.sectionTitle}
      </h2>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
        {copy.hint}
      </p>

      <dl
        id="seller-resubmit-readiness"
        className="mt-3 flex flex-col gap-1.5 rounded-xl bg-[var(--paper)] p-3 text-[11.5px]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[var(--muted)]">وضعیت آگهی</dt>
          <dd
            data-resubmit-status-label
            className={`font-semibold ${
              eligibility.reason === "rejected"
                ? "text-[var(--red-text)]"
                : "text-[var(--brass)]"
            }`}
          >
            {eligibility.statusLabel}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[var(--muted)]">شرط تصویر اصلی</dt>
          <dd
            data-resubmit-primary={readiness.primaryStatus ?? "none"}
            className={`font-semibold ${readiness.ready ? "text-[var(--green-text)]" : "text-[var(--red-text)]"}`}
          >
            {readiness.label}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[var(--muted)]">تعداد تصاویر</dt>
          <dd className="font-semibold text-[var(--text)]">
            {toPersianDigits(readiness.mediaCount)}
          </dd>
        </div>
        {readiness.pendingSecondaryCount > 0 && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--muted)]">تصاویر غیراصلی در انتظار بررسی</dt>
            <dd className="font-semibold text-[var(--text)]">
              {toPersianDigits(readiness.pendingSecondaryCount)} (مانع ارسال نیست)
            </dd>
          </div>
        )}
      </dl>

      <ul className="mt-2.5 flex list-disc flex-col gap-1 pe-4 text-[11px] leading-relaxed text-[var(--muted)]">
        {copy.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>

      {!eligibility.canSubmit && eligibility.blockedMessage && (
        <p
          role="status"
          data-resubmit-blocked-note={readiness.state}
          className="mt-2.5 rounded-xl bg-[var(--red-pale)] p-2.5 text-[11.5px] leading-relaxed font-semibold text-[var(--red-text)]"
        >
          {eligibility.blockedMessage}
        </p>
      )}

      {eligibility.canSubmit && eligibility.readyNote && (
        <p
          role="status"
          data-resubmit-ready-note
          className="mt-2.5 text-[11px] leading-relaxed text-[var(--muted)]"
        >
          {eligibility.readyNote}
        </p>
      )}

      {phase.kind === "idle" && (
        <button
          type="button"
          data-action="resubmit-listing"
          aria-describedby="seller-resubmit-readiness"
          onClick={() => setPhase({ kind: "confirming" })}
          className={`mt-3 ${BUTTON_CLASS}`}
        >
          {copy.actionLabel}
        </button>
      )}

      {(phase.kind === "confirming" || phase.kind === "running") && (
        <div
          role="alertdialog"
          aria-labelledby="seller-resubmit-confirm-title"
          aria-describedby="seller-resubmit-confirm-message"
          data-resubmit-confirm={busy ? "running" : "pending"}
          className="mt-3 rounded-xl border border-[var(--brass)] bg-[var(--brass-pale)] p-3.5"
        >
          <p id="seller-resubmit-confirm-title" className="text-[12.5px] font-bold text-[var(--brass)]">
            {copy.confirmTitle}
          </p>
          <p
            id="seller-resubmit-confirm-message"
            className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--brass)]"
          >
            {copy.confirmMessage}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              ref={confirmButtonRef}
              type="button"
              data-action="resubmit-confirm"
              disabled={busy}
              onClick={() => void run()}
              className={BUTTON_CLASS}
            >
              {busy ? copy.runningLabel : copy.confirmLabel}
            </button>
            <button
              type="button"
              data-action="resubmit-cancel"
              disabled={busy}
              onClick={() => setPhase({ kind: "idle" })}
              className={QUIET_BUTTON_CLASS}
            >
              {SELLER_SUBMIT_CANCEL_LABEL}
            </button>
          </div>
          {busy && (
            <p role="status" data-resubmit-progress className="mt-2 text-[11.5px] text-[var(--brass)]">
              {copy.runningLabel}
            </p>
          )}
        </div>
      )}

      {phase.kind === "blocked" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-resubmit-error="blocked"
          data-resubmit-code={phase.code}
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--text)]">
            {phase.message}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {phase.retry && (
              <button
                type="button"
                data-action="resubmit-retry"
                onClick={() => void run()}
                className={BUTTON_CLASS}
              >
                {copy.retryLabel}
              </button>
            )}
            <button
              type="button"
              data-action="resubmit-check"
              disabled={checking}
              onClick={() => void checkStatus()}
              className={QUIET_BUTTON_CLASS}
            >
              {checking ? SELLER_SUBMIT_CHECKING_LABEL : SELLER_SUBMIT_CHECK_LABEL}
            </button>
            <button
              type="button"
              data-action="resubmit-reload"
              onClick={onReload}
              className={QUIET_BUTTON_CLASS}
            >
              {SELLER_SUBMIT_RELOAD_LABEL}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "verify-required" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-resubmit-error="verify-required"
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--text)]">
            {phase.message}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-action="resubmit-check"
              disabled={checking}
              onClick={() => void checkStatus()}
              className={QUIET_BUTTON_CLASS}
            >
              {checking ? SELLER_SUBMIT_CHECKING_LABEL : SELLER_SUBMIT_CHECK_LABEL}
            </button>
            <button
              type="button"
              data-action="resubmit-reload"
              onClick={onReload}
              className={QUIET_BUTTON_CLASS}
            >
              {SELLER_SUBMIT_RELOAD_LABEL}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          data-resubmit-error={phase.code}
          className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--red-pale)] p-3.5 outline-none"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--red-text)]">
            {phase.message}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {phase.signIn && (
              <button
                type="button"
                data-action="resubmit-sign-in"
                onClick={() => setSignInOpen(true)}
                className={BUTTON_CLASS}
              >
                {SELLER_SUBMIT_SIGN_IN_LABEL}
              </button>
            )}
            {phase.reload && (
              <button
                type="button"
                data-action="resubmit-reload"
                onClick={onReload}
                className={QUIET_BUTTON_CLASS}
              >
                {SELLER_SUBMIT_RELOAD_LABEL}
              </button>
            )}
          </div>
        </div>
      )}

      {/* The existing seller sign-in flow, opened in place; the route is kept. */}
      {signInOpen && (
        <AuthModal
          open
          onClose={() => setSignInOpen(false)}
          variant="sell"
          preventRedirect
          redirectTo={`/panel/listings/${listing.id}`}
          onSuccess={() => {
            setSignInOpen(false);
            setPhase({ kind: "idle" });
            onReload();
          }}
        />
      )}
    </section>
  );
}
