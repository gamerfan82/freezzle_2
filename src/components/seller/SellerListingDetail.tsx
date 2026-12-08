"use client";

/**
 * P4-06.8.3 — the seller's own server-backed listing detail.
 *
 * This page is read-only apart from the two editors and the archive action: it
 * issues exactly one `GET /seller/listings/:id` per attempt, resolves
 * taxonomy/location names from the shared catalogue caches, and renders nothing
 * it was not given. It never writes to localStorage, never calls a local
 * listing helper and never constructs an image URL; archiving is the only
 * workflow action it offers.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import AuthModal, { getStoredDealer } from "@/components/AuthModal";
import { useSession } from "@/components/SessionProvider";
import { fetchSellerListing, type SellerListing } from "@/lib/api/sellerListings";
import { resolveSellerListingNames } from "@/lib/listingCatalog";
import {
  describeSellerListingDetailError,
  describeSellerListingEligibility,
  invalidSellerListingDetailError,
  invalidSellerListingIdError,
  isSellerListingDetailPayload,
  parseSellerListingRouteId,
  sellerListingDetailHref,
  toSellerListingDetail,
  type SellerListingDetailError,
  type SellerListingDetailView,
} from "@/lib/seller/sellerListingDetailModel";
import {
  resolveSellerListingsEligibility,
  type SellerListingsSession,
} from "@/lib/seller/sellerListingListModel";
import {
  describeSellerContentEditability,
  sellerContentSavedMessage,
} from "@/lib/seller/sellerListingContentEditModel";
import {
  SELLER_SUBMIT_DRAFT_SUCCESS_MESSAGE,
  SELLER_SUBMIT_SUCCESS_MESSAGE,
  describeSellerSubmitEligibility,
} from "@/lib/seller/sellerListingSubmitModel";
import {
  describeSellerCommercialEditability,
  sellerCommercialSavedMessage,
} from "@/lib/seller/sellerListingCommercialEditModel";
import {
  SELLER_ARCHIVE_SUCCESS_MESSAGE,
  describeSellerArchiveEligibility,
} from "@/lib/seller/sellerListingArchiveModel";
import { SellerListingArchiveAction } from "./SellerListingArchiveAction";
import { SellerListingContentEditor } from "./SellerListingContentEditor";
import { SellerListingCommercialEditor } from "./SellerListingCommercialEditor";
import { SellerListingMediaManager } from "./SellerListingMediaManager";
import { SellerListingResubmitAction } from "./SellerListingResubmitAction";

/**
 * P5-C1 — the seller's server listings now live in the «آگهی‌های من» tab, so a
 * direct visit returns there exactly like a drill-down from that list.
 */
export const SELLER_LISTINGS_BACK_HREF = "/panel?tab=listings";
export const SELLER_LISTINGS_BACK_LABEL = "بازگشت به آگهی‌های من";

const toFa = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

function statusToneClass(status: string | null): string {
  switch (status) {
    case "PUBLISHED":
    case "SOLD":
      return "bg-[var(--green-pale)] text-[var(--green-text)]";
    case "PENDING_REVIEW":
      return "bg-[var(--brass-pale)] text-[var(--brass)]";
    case "REJECTED":
    case "SUSPENDED":
      return "bg-[var(--red-pale)] text-[var(--red-text)]";
    default:
      return "bg-[var(--paper)] text-[var(--muted)]";
  }
}

function priceText(detail: SellerListingDetailView): string {
  const { formattedAmount, currencyLabel, negotiable } = detail.price;
  if (formattedAmount && currencyLabel) return `${toFa(formattedAmount)} ${currencyLabel}`;
  return negotiable ? "توافقی" : "قیمت ثبت نشده";
}

function BackLink() {
  return (
    <Link
      href={SELLER_LISTINGS_BACK_HREF}
      className="inline-flex w-fit items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="rotate-180 opacity-70"
        aria-hidden
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {SELLER_LISTINGS_BACK_LABEL}
    </Link>
  );
}

function FailureCard({
  error,
  onRetry,
  onSignIn,
}: {
  error: SellerListingDetailError;
  onRetry?: () => void;
  /** Offered for a session the backend rejected; never a second auth flow. */
  onSignIn?: () => void;
}) {
  return (
    <div className="flex flex-col items-stretch gap-3.5">
      <BackLink />
      <div
        role="alert"
        data-detail-error={error.kind}
        className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6"
      >
        <h1 className="text-[17px] font-bold text-[var(--text)]">{error.title}</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--muted)]">{error.message}</p>
        {error.retryable && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-xl bg-[var(--green)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--green-light)]"
          >
            تلاش دوباره
          </button>
        )}
        {error.kind === "unauthenticated" && onSignIn && (
          <button
            type="button"
            data-action="sign-in"
            onClick={onSignIn}
            className="mt-4 rounded-xl bg-[var(--green)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--green-light)]"
          >
            ورود به حساب
          </button>
        )}
      </div>
    </div>
  );
}

function DetailView({
  detail,
  onEdit,
  onEditCommercial,
  editNotice,
  savedNotice,
  savedKind,
  statusNotice,
  mediaManager,
  resubmitAction,
  savedNoticeRef,
  statusNoticeRef,
  statusNoticeKind,
}: {
  detail: SellerListingDetailView;
  /** Present only while the fetched status allows content edits. */
  onEdit?: () => void;
  /** Present only while the fetched status allows commercial edits. */
  onEditCommercial?: () => void;
  /** Why the listing cannot be edited; `null` while it can. */
  editNotice?: string | null;
  savedNotice?: string | null;
  /** Which editor (or workflow action) produced `savedNotice`. */
  savedKind?: "content" | "commercial" | "archived" | "resubmitted" | "submitted" | null;
  /** Why a verified server status replaced the one previously displayed. */
  statusNotice?: string | null;
  /** P4-07.3.3 — the media section, owned by the media manager. */
  mediaManager?: ReactNode;
  /** P4-07.5 / P4-07.6.1 — the submit action for a draft or rejected listing. */
  resubmitAction?: ReactNode;
  /** Focus targets owned by the page (success is announced, not just shown). */
  savedNoticeRef?: React.RefObject<HTMLDivElement | null>;
  statusNoticeRef?: React.RefObject<HTMLParagraphElement | null>;
  statusNoticeKind?: string;
}) {
  return (
    <article className="flex flex-col gap-3.5" data-origin="server">
      <BackLink />

      {savedNotice && (
        <div
          ref={savedNoticeRef}
          tabIndex={-1}
          role="status"
          data-saved={savedKind ?? "content"}
          className="rounded-2xl border border-[var(--line)] bg-[var(--green-pale)] p-3.5 text-[12.5px] leading-relaxed font-semibold text-[var(--green-text)] outline-none"
        >
          {savedNotice}
        </div>
      )}

      {statusNotice && (
        <p
          ref={statusNoticeRef}
          tabIndex={-1}
          role="alert"
          data-status-notice={statusNoticeKind ?? "archive-blocked"}
          className="rounded-2xl border border-[var(--line)] bg-[var(--brass-pale)] p-3.5 text-[12px] leading-relaxed font-semibold text-[var(--brass)] outline-none"
        >
          {statusNotice}
        </p>
      )}

      <header className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[17px] font-bold break-words text-[var(--text)] sm:text-[19px]">
                {detail.title || "بدون عنوان"}
              </h1>
              <span className="rounded-full bg-[var(--paper)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]">
                آگهی سروری
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">
              {detail.viewsLabel} بازدید
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <span
              data-listing-status={detail.status ?? ""}
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${statusToneClass(detail.status)}`}
            >
              {detail.statusLabel}
            </span>
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                data-action="edit-content"
                className="rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]"
              >
                ویرایش محتوا
              </button>
            )}
            {onEditCommercial && (
              <button
                type="button"
                onClick={onEditCommercial}
                data-action="edit-commercial"
                className="rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]"
              >
                ویرایش قیمت و کارکرد
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[18px] font-bold tracking-tight text-[var(--text)]">
            {priceText(detail)}
          </span>
          {detail.price.negotiable && detail.price.amount !== null && (
            <span className="rounded-full bg-[var(--brass-pale)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--brass)]">
              قابل مذاکره
            </span>
          )}
        </div>

        {detail.publicLink && (
          <Link
            href={detail.publicLink.href}
            className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--green-text)] transition-colors hover:border-[var(--green-text)]"
          >
            {detail.publicLink.label}
          </Link>
        )}
      </header>

      {editNotice && (
        <p
          data-edit-blocked="status"
          className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-3.5 text-[12px] leading-relaxed text-[var(--muted)]"
        >
          {editNotice}
        </p>
      )}

      {detail.rejection && (
        <section
          data-rejection-scope="listing"
          className="rounded-2xl border border-[var(--line)] bg-[var(--red-pale)] p-4"
        >
          <h2 className="text-[13.5px] font-bold text-[var(--red-text)]">دلیل رد شدن آگهی</h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed break-words [overflow-wrap:anywhere] text-[var(--red-text)]">
            {detail.rejection.reason || "بدون توضیح"}
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--red-text)]">
            این دلیل مربوط به خود آگهی است؛ وضعیت هر تصویر جداگانه در بخش «تصاویر سرور» نمایش داده
            می‌شود.
          </p>
          {detail.rejection.rejectedAtLabel && (
            <p className="mt-1 text-[11.5px] text-[var(--red-text)]">
              تاریخ رد شدن: {detail.rejection.rejectedAtLabel}
            </p>
          )}
        </section>
      )}

      {resubmitAction}

      {detail.archiveReason && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-4">
          <h2 className="text-[13.5px] font-bold text-[var(--text)]">وضعیت بایگانی</h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">{detail.archiveReason.label}</p>
        </section>
      )}

      {detail.status === "ARCHIVED" && (
        <section
          data-archive-state="archived"
          className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-4"
        >
          <h2 className="text-[13.5px] font-bold text-[var(--text)]">این آگهی بایگانی‌شده است</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--muted)]">
            وضعیت «بایگانی‌شده» پایانی است: آگهی از فهرست عمومی خارج شده و ویرایش محتوا، قیمت یا
            کارکرد آن از این صفحه ممکن نیست. هیچ آگهی یا پیش‌نویس محلی با این کار حذف نمی‌شود.
          </p>
        </section>
      )}

      <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <h2 className="text-[14px] font-bold text-[var(--text)]">مشخصات</h2>
        {detail.facts.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-[var(--muted)]">مشخصاتی ثبت نشده است.</p>
        ) : (
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {detail.facts.map((fact) => (
              <div
                key={fact.key}
                className="flex items-baseline justify-between gap-3 border-b border-dashed border-[var(--line)] pb-1.5"
              >
                <dt className="text-[12px] text-[var(--muted)]">{fact.label}</dt>
                <dd className="text-[12.5px] font-semibold text-[var(--text)]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {detail.description && (
          <>
            <h3 className="mt-4 text-[13px] font-bold text-[var(--text)]">توضیحات</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed whitespace-pre-line text-[var(--text)]">
              {detail.description}
            </p>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <h2 className="text-[14px] font-bold text-[var(--text)]">تاریخ‌ها</h2>
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {detail.dates.map((date) => (
            <li key={date.key} className="flex items-baseline justify-between gap-3 text-[12px]">
              <span className="text-[var(--muted)]">{date.label}</span>
              <span className="font-semibold text-[var(--text)]">{date.value}</span>
            </li>
          ))}
        </ul>
      </section>

      {mediaManager}
    </article>
  );
}

type LoadState =
  | { status: "loading" }
  | { status: "ready"; dto: SellerListing; detail: SellerListingDetailView }
  | { status: "failure"; error: SellerListingDetailError };

/** The two independent editors this page offers; never open at once. */
type SellerEditorKind = "content" | "commercial";

export function SellerListingDetail({
  listingId,
  session,
}: {
  listingId: string;
  session: SellerListingsSession;
}) {
  const listingKey = parseSellerListingRouteId(listingId);
  const eligibility = resolveSellerListingsEligibility(session);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<SellerEditorKind | null>(null);
  /** Status before the last successful content save; `undefined` = no banner. */
  const [savedFrom, setSavedFrom] = useState<string | null | undefined>(undefined);
  /** Which editor or workflow action produced the saved banner. */
  const [savedKind, setSavedKind] = useState<
    SellerEditorKind | "archived" | "resubmitted" | "submitted" | null
  >(null);
  /** Set when an edit button is pressed, so the form opens on fresh data. */
  const editIntentRef = useRef<SellerEditorKind | null>(null);
  /**
   * Set only when a verified server status replaced the displayed one without a
   * page load (a refused archive). Any reload or new action clears it.
   */
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  /** Which workflow action produced `statusNotice` (they read differently). */
  const [statusNoticeKind, setStatusNoticeKind] = useState<
    "archive-blocked" | "resubmit-blocked"
  >("archive-blocked");
  /** In-place sign-in for a session the backend actually rejected. */
  const [signInOpen, setSignInOpen] = useState(false);
  const savedNoticeRef = useRef<HTMLDivElement | null>(null);
  const statusNoticeRef = useRef<HTMLParagraphElement | null>(null);

  const retry = useCallback(() => {
    setStatusNotice(null);
    setAttempt((count) => count + 1);
  }, []);

  /**
   * The existing seller sign-in flow, opened without leaving this route: a
   * successful sign-in stays here and re-reads the same listing. Only a session
   * the backend rejected offers it; an unknown session state is never treated
   * as expired.
   */
  const signInModal = signInOpen ? (
    <AuthModal
      open
      onClose={() => setSignInOpen(false)}
      variant="sell"
      preventRedirect
      redirectTo={listingKey ? sellerListingDetailHref(listingKey) : SELLER_LISTINGS_BACK_HREF}
      onSuccess={() => {
        setSignInOpen(false);
        retry();
      }}
    />
  ) : null;

  // A submission or archive is announced: the success banner receives focus
  // once — and only once — the server-confirmed status is on screen.
  useEffect(() => {
    if (savedKind === "resubmitted" || savedKind === "submitted" || savedKind === "archived") {
      savedNoticeRef.current?.focus();
    }
  }, [savedKind]);

  // A verified status that replaced the displayed one is announced as well.
  useEffect(() => {
    if (statusNotice) statusNoticeRef.current?.focus();
  }, [statusNotice]);

  /**
   * Always re-reads the listing before a form opens: the baseline of an edit
   * must be the server's current values, not whatever the page loaded earlier.
   */
  const startEdit = useCallback(
    (kind: SellerEditorKind) => {
      editIntentRef.current = kind;
      setSavedKind(null);
      retry();
    },
    [retry],
  );

  useEffect(() => {
    // An invalid identifier or an ineligible session never reaches the API.
    if (!listingKey || !eligibility.eligible) return;

    let cancelled = false;
    setState({ status: "loading" });

    fetchSellerListing(listingKey)
      .then(async (dto) => {
        if (!isSellerListingDetailPayload(dto, listingKey)) {
          throw invalidSellerListingDetailError();
        }
        // Names come from the shared catalogue caches; a catalogue failure only
        // costs a label and never fails the listing.
        const names = await resolveSellerListingNames(dto);
        if (cancelled) return;
        setState({ status: "ready", dto, detail: toSellerListingDetail(dto, names) });
        const intent = editIntentRef.current;
        if (intent) {
          editIntentRef.current = null;
          setEditing(intent);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        editIntentRef.current = null;
        setState({ status: "failure", error: describeSellerListingDetailError(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [listingKey, eligibility.eligible, attempt]);

  if (!listingKey) return <FailureCard error={invalidSellerListingIdError()} />;

  if (!eligibility.eligible) {
    if (eligibility.reason === "session-initializing") {
      return (
        <div className="flex flex-col gap-3.5">
          <BackLink />
          <div
            role="status"
            className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)] py-12 text-center text-[13px] text-[var(--muted)]"
          >
            در حال بررسی نشست…
          </div>
        </div>
      );
    }
    return (
      <>
        <FailureCard
          error={describeSellerListingEligibility(eligibility.reason)}
          onSignIn={() => setSignInOpen(true)}
        />
        {signInModal}
      </>
    );
  }

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-3.5">
        <BackLink />
        <div
          role="status"
          className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)] py-12 text-center text-[13px] text-[var(--muted)]"
        >
          در حال بارگذاری آگهی…
        </div>
      </div>
    );
  }

  if (state.status === "failure") {
    return (
      <>
        <FailureCard
          error={state.error}
          onRetry={retry}
          onSignIn={() => setSignInOpen(true)}
        />
        {signInModal}
      </>
    );
  }

  const editability = describeSellerContentEditability(state.dto);
  const commercialEditability = describeSellerCommercialEditability(state.dto);

  /** Renders a server-confirmed listing and closes the form. */
  const showConfirmed = (confirmed: SellerListing) => {
    setEditing(null);
    void resolveSellerListingNames(confirmed).then((names) => {
      setState({
        status: "ready",
        dto: confirmed,
        detail: toSellerListingDetail(confirmed, names),
      });
    });
  };

  if (editing === "content") {
    return (
      <div className="flex flex-col gap-3.5">
        <BackLink />
        <SellerListingContentEditor
          baseline={state.dto}
          notice={editability.editable ? editability.notice : null}
          onCancel={() => setEditing(null)}
          onReload={retry}
          onSaved={(confirmed) => {
            // The save happened on the server: leave the route as-is and show
            // the server-confirmed values (and the status they imply).
            setSavedFrom(state.dto.status ?? null);
            setSavedKind("content");
            showConfirmed(confirmed);
          }}
        />
      </div>
    );
  }

  if (editing === "commercial") {
    return (
      <div className="flex flex-col gap-3.5">
        <BackLink />
        <SellerListingCommercialEditor
          baseline={state.dto}
          notice={commercialEditability.editable ? commercialEditability.notice : null}
          onCancel={() => setEditing(null)}
          onReload={retry}
          onSaved={(confirmed) => {
            // A commercial edit never changes the review state, so the banner
            // only reports the saved values (and that the status is unchanged).
            setSavedFrom(undefined);
            setSavedKind("commercial");
            showConfirmed(confirmed);
          }}
        />
      </div>
    );
  }

  const archiveEligibility = describeSellerArchiveEligibility(state.dto);

  return (
    <div className="flex flex-col gap-3.5">
      <DetailView
        detail={state.detail}
        onEdit={editability.editable ? () => startEdit("content") : undefined}
        onEditCommercial={
          commercialEditability.editable ? () => startEdit("commercial") : undefined
        }
        editNotice={
          editability.editable || commercialEditability.editable
            ? null
            : commercialEditability.notice ?? editability.notice
        }
        savedKind={savedKind}
        statusNotice={statusNotice}
        statusNoticeKind={statusNoticeKind}
        savedNoticeRef={savedNoticeRef}
        statusNoticeRef={statusNoticeRef}
        mediaManager={
          <SellerListingMediaManager
            listing={state.dto}
            onRefreshed={showConfirmed}
            onReload={retry}
          />
        }
        resubmitAction={
          // Both statuses `POST /submit` accepts are offered here; the action
          // itself re-reads and re-checks the status before it posts.
          describeSellerSubmitEligibility(state.dto).statusAllowed ? (
            <SellerListingResubmitAction
              listing={state.dto}
              onRefreshed={showConfirmed}
              onSubmitted={(confirmed) => {
                // Only the server-confirmed PENDING_REVIEW listing clears the
                // rejection notice; the page renders that response as-is.
                setSavedFrom(undefined);
                setSavedKind(state.dto.status === "DRAFT" ? "submitted" : "resubmitted");
                setStatusNotice(null);
                showConfirmed(confirmed);
              }}
              onVerified={(confirmed, message) => {
                // The listing left REJECTED (or became otherwise ineligible):
                // show the verified status and stop offering the action.
                setSavedFrom(undefined);
                setSavedKind(null);
                setStatusNoticeKind("resubmit-blocked");
                setStatusNotice(message);
                showConfirmed(confirmed);
              }}
              onReload={retry}
            />
          ) : undefined
        }
        savedNotice={
          savedKind === "resubmitted"
            ? SELLER_SUBMIT_SUCCESS_MESSAGE
            : savedKind === "submitted"
              ? SELLER_SUBMIT_DRAFT_SUCCESS_MESSAGE
              : savedKind === "archived"
              ? SELLER_ARCHIVE_SUCCESS_MESSAGE
              : savedKind === "content" && savedFrom !== undefined
                ? sellerContentSavedMessage(savedFrom, state.detail.status)
                : savedKind === "commercial"
                  ? sellerCommercialSavedMessage(state.detail.status)
                  : null
        }
      />

      {archiveEligibility.available && (
        <SellerListingArchiveAction
          // A different status (or listing) is a different archive attempt.
          key={`${state.dto.id}:${state.dto.status ?? ""}:${state.dto.updatedAt ?? ""}`}
          listing={state.dto}
          onArchived={(confirmed) => {
            // Only a re-read whose status is ARCHIVED counts; the listing stays
            // on this route and no local record is touched.
            setSavedFrom(undefined);
            setSavedKind("archived");
            setStatusNotice(null);
            showConfirmed(confirmed);
          }}
          onVerified={(confirmed, message) => {
            // The action was refused and the re-read proved a different,
            // non-archivable status: show that status (and the edit rules it
            // implies) instead of leaving a stale editable listing on screen.
            setSavedFrom(undefined);
            setSavedKind(null);
            setStatusNoticeKind("archive-blocked");
            setStatusNotice(message);
            showConfirmed(confirmed);
          }}
          onReload={retry}
        />
      )}
    </div>
  );
}

/** Route mount point: the shared session plus the legacy dealer flag. */
export function PanelServerListingDetail({ listingId }: { listingId: string }) {
  const { status, user } = useSession();
  const [hasDealerSession] = useState(() => getStoredDealer() !== null);

  const session = useMemo<SellerListingsSession>(
    () => ({ sessionStatus: status, role: user?.role ?? null, hasDealerSession }),
    [status, user, hasDealerSession],
  );

  return <SellerListingDetail listingId={listingId} session={session} />;
}
