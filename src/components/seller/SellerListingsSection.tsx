"use client";

/**
 * P4-06.8.2 — read-only, server-backed seller listings inside the user panel.
 *
 * This section is deliberately isolated from the local listing workflow:
 * it reads only `GET /seller/listings` through the shared typed client, keeps
 * every row keyed by its backend UUID, and never touches `panelStore` (no
 * `getMyListing`, no `saveMyListing`, no `deleteMyListing`).
 *
 * P4-06.8.3 adds exactly one navigation target to a server row: its own
 * read-only detail page `/panel/listings/<backend-uuid>`. Local rows keep
 * their existing routes; no write action and no image is rendered here.
 *
 * Eligibility is decided by `resolveSellerListingsEligibility`; an ineligible
 * session renders nothing and issues no request.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import { getStoredDealer } from "@/components/AuthModal";
import { useSession } from "@/components/SessionProvider";
import type { SellerListingStatus } from "@/lib/api/sellerListings";
import {
  SELLER_LISTINGS_PAGE_SIZE,
  SELLER_LISTING_STATUSES,
  SellerListingsLoader,
  resolveSellerListingsEligibility,
  sellerListingStatusLabel,
  type SellerListingRow,
  type SellerListingsSession,
} from "@/lib/seller/sellerListingListModel";
import { sellerListingDetailHref } from "@/lib/seller/sellerListingDetailModel";
import {
  SELLER_LISTINGS_COUNTS_NOTE,
  describeSellerListingRowActions,
} from "@/lib/seller/sellerListingWorkspaceModel";

const toFa = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

/** Chip filters: "all" plus every backend status, in panel order. */
const STATUS_FILTERS: readonly (SellerListingStatus | null)[] = [
  null,
  ...SELLER_LISTING_STATUSES,
];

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

/** Exact grouped amount when the server sent one; never a rounded number. */
function priceText(row: SellerListingRow): string {
  const { formattedAmount, currencyLabel, negotiable } = row.price;
  if (formattedAmount && currencyLabel) return `${toFa(formattedAmount)} ${currencyLabel}`;
  return negotiable ? "توافقی" : "قیمت ثبت نشده";
}

function SellerListingCard({ row }: { row: SellerListingRow }) {
  // What the detail route offers for this exact backend status; the matrices
  // themselves live in the content/commercial/submit/archive models.
  const actions = describeSellerListingRowActions(row);

  return (
    <li data-origin="server" data-backend-status={row.status ?? ""}>
      <Link
        href={sellerListingDetailHref(row.id)}
        className="block rounded-[14px] border border-[var(--line)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--muted)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[14.5px] font-bold break-words text-[var(--text)]">
                {row.title || "بدون عنوان"}
              </h3>
              <span className="rounded-full bg-[var(--paper)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]">
                آگهی سروری
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--muted)]">
              {row.createdAtLabel && <span>ثبت: {row.createdAtLabel}</span>}
              {row.updatedAtLabel && <span>آخرین به‌روزرسانی: {row.updatedAtLabel}</span>}
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${statusToneClass(row.status)}`}
          >
            {row.statusLabel}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[16px] font-bold tracking-tight text-[var(--text)]">
            {priceText(row)}
          </span>
          {row.price.negotiable && row.price.amount !== null && (
            <span className="rounded-full bg-[var(--brass-pale)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--brass)]">
              قابل مذاکره
            </span>
          )}
        </div>

        {row.rejection && (
          <div className="mt-3 rounded-lg bg-[var(--red-pale)] px-3 py-2">
            <p className="text-[12px] font-semibold break-words [overflow-wrap:anywhere] text-[var(--red-text)]">
              دلیل رد شدن: {row.rejection.reason || "بدون توضیح"}
            </p>
            {row.rejection.rejectedAtLabel && (
              <p className="mt-0.5 text-[11px] text-[var(--red-text)]">
                تاریخ رد شدن: {row.rejection.rejectedAtLabel}
              </p>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {actions.labels.length === 0 ? (
              <span className="text-[11px] text-[var(--muted)]">
                در این وضعیت اقدامی برای فروشنده وجود ندارد
              </span>
            ) : (
              actions.labels.map((label) => (
                <span
                  key={label}
                  className="rounded-lg bg-[var(--paper)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]"
                >
                  {label}
                </span>
              ))
            )}
          </div>
          <span className="text-[11.5px] font-bold text-[var(--brass)]">
            {actions.primaryActionLabel} ←
          </span>
        </div>
      </Link>
    </li>
  );
}

export function SellerListingsSection({ session }: { session: SellerListingsSession }) {
  const eligibility = resolveSellerListingsEligibility(session);
  const eligible = eligibility.eligible;

  const loader = useMemo(
    () => new SellerListingsLoader({ limit: SELLER_LISTINGS_PAGE_SIZE }),
    [],
  );
  const state = useSyncExternalStore(
    loader.subscribe,
    loader.getSnapshot,
    loader.getServerSnapshot,
  );

  useEffect(() => {
    // No request is ever sent for an ineligible session.
    if (!eligible) return;
    loader.ensureLoaded();
  }, [eligible, loader]);

  if (!eligible) return null;

  const { items, phase, error, moreError, nextCursor } = state;
  const loadingFirst = phase === "loading-first";
  const loadingMore = phase === "loading-more";

  return (
    <section aria-label="آگهی‌های سرور" data-origin="server" className="flex flex-col gap-3.5">
      <div className="rounded-[14px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-bold text-[var(--text)]">آگهی‌های سرور</h2>
              <span className="rounded-full bg-[var(--brass-pale)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--brass)]">
                از سرور فری‌زل
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">
              این فهرست مستقیماً از حساب شما در سرور خوانده می‌شود و جدا از آگهی‌های محلی این
              دستگاه است.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loader.refresh()}
            disabled={loadingFirst}
            aria-busy={loadingFirst}
            className="shrink-0 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingFirst ? "در حال به‌روزرسانی…" : "به‌روزرسانی"}
          </button>
        </div>

        <div
          className="mt-3.5 flex flex-wrap gap-2"
          role="group"
          aria-label="فیلتر وضعیت آگهی‌های سرور"
        >
          {STATUS_FILTERS.map((value) => {
            const active = state.status === value;
            return (
              <button
                key={value ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => loader.setStatus(value)}
                className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? "border-[var(--brass)] bg-[var(--brass)] text-white"
                    : "border-[var(--line)] bg-[var(--paper)] text-[var(--text)] hover:border-[var(--muted)]"
                }`}
              >
                {value === null ? "همه" : sellerListingStatusLabel(value)}
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--muted)]">
          {SELLER_LISTINGS_COUNTS_NOTE}
        </p>
      </div>

      {loadingFirst ? (
        <div
          role="status"
          className="rounded-[14px] border border-dashed border-[var(--line)] bg-[var(--card)] py-12 text-center text-[13px] text-[var(--muted)]"
        >
          در حال دریافت آگهی‌ها از سرور…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[var(--line)] bg-[var(--red-pale)] p-4"
        >
          <p className="text-[13px] font-semibold text-[var(--red-text)]">{error.message}</p>
          {error.retryable && (
            <button
              type="button"
              onClick={() => loader.refresh()}
              className="mt-2.5 rounded-lg bg-[var(--red-text)] px-3.5 py-2 text-[12.5px] font-bold text-white transition-opacity hover:opacity-90"
            >
              تلاش دوباره
            </button>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-[var(--line)] bg-[var(--card)] py-12 text-center text-[13px] text-[var(--muted)]">
          {state.status === null
            ? "هنوز آگهی سروری ندارید"
            : "در این وضعیت آگهی سروری وجود ندارد"}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((row) => (
            <SellerListingCard key={row.id} row={row} />
          ))}
        </ul>
      )}

      {!loadingFirst && !error && moreError && (
        <div
          role="alert"
          className="rounded-[14px] border border-[var(--line)] bg-[var(--red-pale)] p-4"
        >
          <p className="text-[13px] font-semibold text-[var(--red-text)]">{moreError.message}</p>
          <button
            type="button"
            onClick={() => loader.loadMore()}
            className="mt-2.5 rounded-lg bg-[var(--red-text)] px-3.5 py-2 text-[12.5px] font-bold text-white transition-opacity hover:opacity-90"
          >
            تلاش دوباره
          </button>
        </div>
      )}

      {!loadingFirst && !error && !moreError && nextCursor && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => loader.loadMore()}
            disabled={loadingMore}
            aria-busy={loadingMore}
            className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingMore ? "در حال بارگذاری…" : "نمایش آگهی‌های بیشتر"}
          </button>
        </div>
      )}
    </section>
  );
}

/**
 * Panel mount point: reads the shared session and the legacy dealer flag, then
 * delegates to the section. The dealer panel keeps its own local-only flow.
 */
export function PanelServerListings() {
  const { status, user } = useSession();
  const [hasDealerSession] = useState(() => getStoredDealer() !== null);

  const session = useMemo<SellerListingsSession>(
    () => ({
      sessionStatus: status,
      role: user?.role ?? null,
      hasDealerSession,
    }),
    [status, user, hasDealerSession],
  );

  return <SellerListingsSection session={session} />;
}
