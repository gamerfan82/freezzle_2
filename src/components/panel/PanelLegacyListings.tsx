"use client";

/**
 * P5-C1 — legacy browser-local listing records, demoted to a read-only section.
 *
 * These records live only in this browser. This component therefore imports no
 * write helper: there is no edit, renew, promote or delete path here, and
 * nothing it renders can change a server listing. It reads the same local store
 * the rest of the panel reads (`getMyListings`), which keeps its existing TTL
 * normalisation, and adds no new write of its own.
 */
import { useEffect, useState } from "react";
import Link from "next/link";

import { getMyListings, subscribeStore } from "@/lib/panelStore";
import { toPersianDigits } from "@/lib/persianDigits";
import {
  LEGACY_LOCAL_LISTINGS_BADGE,
  LEGACY_LOCAL_LISTINGS_EMPTY,
  LEGACY_LOCAL_LISTINGS_NOTE,
  LEGACY_LOCAL_LISTINGS_TITLE,
  LEGACY_LOCAL_ORIGIN_LABEL,
  LEGACY_LOCAL_PUBLIC_LINK_LABEL,
  toLegacyLocalListingRow,
  type LegacyLocalListingRow,
} from "@/lib/seller/sellerListingWorkspaceModel";

function LegacyLocalRow({ row }: { row: LegacyLocalListingRow }) {
  return (
    <li
      data-origin="local-legacy"
      data-local-status={row.status}
      className="rounded-[14px] border border-dashed border-[var(--line)] bg-[var(--card)] p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13.5px] font-bold break-words text-[var(--text)]">
              {row.title}
            </h3>
            <span className="rounded-full bg-[var(--paper)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]">
              {LEGACY_LOCAL_ORIGIN_LABEL}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--muted)]">
            {row.brandLabel && <span>{row.brandLabel}</span>}
            {row.yearLabel && <span>مدل {row.yearLabel}</span>}
            {row.cityLabel && <span>{row.cityLabel}</span>}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--paper)] px-2.5 py-1 text-[11px] font-bold text-[var(--muted)]">
          {row.statusLabel}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        {row.priceLabel ? (
          <span className="text-[14px] font-bold tracking-tight text-[var(--text)]">
            {row.priceLabel}
          </span>
        ) : (
          <span className="text-[12px] text-[var(--muted)]">قیمت محلی ثبت نشده است</span>
        )}
        <Link
          href={row.href}
          className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]"
        >
          {LEGACY_LOCAL_PUBLIC_LINK_LABEL}
        </Link>
      </div>
    </li>
  );
}

export function PanelLegacyListings() {
  const [rows, setRows] = useState<LegacyLocalListingRow[]>([]);

  useEffect(() => {
    const sync = () => setRows(getMyListings().map(toLegacyLocalListingRow));
    sync();
    return subscribeStore(sync);
  }, []);

  return (
    <section
      aria-label={LEGACY_LOCAL_LISTINGS_TITLE}
      data-origin="local-legacy"
      className="flex flex-col gap-3"
    >
      <div className="rounded-[14px] border border-dashed border-[var(--line)] bg-[var(--paper)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14.5px] font-bold text-[var(--text)]">
            {LEGACY_LOCAL_LISTINGS_TITLE}
          </h2>
          <span className="rounded-full bg-[var(--card)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--muted)]">
            {LEGACY_LOCAL_LISTINGS_BADGE}
          </span>
          <span className="rounded-full bg-[var(--card)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]">
            {toPersianDigits(rows.length)} رکورد محلی
          </span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--muted)]">
          {LEGACY_LOCAL_LISTINGS_NOTE}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-[var(--line)] bg-[var(--card)] py-8 text-center text-[12.5px] text-[var(--muted)]">
          {LEGACY_LOCAL_LISTINGS_EMPTY}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row) => (
            <LegacyLocalRow key={row.id} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}
