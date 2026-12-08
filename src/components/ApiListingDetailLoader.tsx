"use client";

/**
 * Loads one public API listing by slug and renders the detail page (P4-05.4).
 *
 * States: loading, ready, not-found (the backend's uniform 404, which also
 * covers expired/hidden listings) and a recoverable failure with a retry.
 * A failed request never falls back to local listings or stored favorites: the
 * page shows the failure instead of someone else's row.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import ApiListingDetail from "@/components/ApiListingDetail";
import { fetchListingDetail } from "@/lib/api/listingDetail";
import { resolveListingNames } from "@/lib/listingCatalog";
import {
  adaptListingDetail,
  classifyDetailFailure,
  type ApiListingViewModel,
  type DetailFailure,
} from "@/lib/listingDetailModel";

type Props = {
  slug: string;
  backHref?: string;
  backLabel?: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "ready"; listing: ApiListingViewModel }
  | { status: "failure"; reason: DetailFailure };

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div dir="rtl" className="max-w-[1180px] mx-auto px-6 py-16 min-h-[50vh] text-center">
    {children}
  </div>
);

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--green)] text-white text-[14px] font-semibold hover:bg-[var(--green-light)]"
    >
      {label}
    </Link>
  );
}

export default function ApiListingDetailLoader({
  slug,
  backHref = "/",
  backLabel = "بازگشت به آگهی‌ها",
}: Props) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    fetchListingDetail(slug)
      .then(async (dto) => {
        // Names come from the catalog caches the feed already loads; a catalog
        // failure only costs a label and never fails the listing.
        const names = await resolveListingNames(dto);
        if (!cancelled) setState({ status: "ready", listing: adaptListingDetail(dto, names) });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "failure", reason: classifyDetailFailure(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  if (state.status === "loading") {
    return (
      <Shell>
        <p data-testid="api-detail-loading" className="text-[14px] text-[var(--muted)]">
          در حال بارگذاری آگهی…
        </p>
      </Shell>
    );
  }

  if (state.status === "failure") {
    if (state.reason === "not-found") {
      return (
        <Shell>
          <div data-testid="api-detail-not-found">
            <h1 className="text-[24px] font-bold text-[var(--text)] mb-3">آگهی پیدا نشد</h1>
            <p className="text-[14.5px] text-[var(--muted)] mb-8">
              این آگهی حذف شده، منقضی شده یا دیگر عمومی نیست.
            </p>
            <BackLink href={backHref} label={backLabel} />
          </div>
        </Shell>
      );
    }

    return (
      <Shell>
        <div data-testid="api-detail-error" data-reason={state.reason}>
          <h1 className="text-[22px] font-bold text-[var(--text)] mb-3">
            بارگذاری آگهی ناموفق بود
          </h1>
          <p className="text-[14.5px] text-[var(--muted)] mb-8">
            {state.reason === "server"
              ? "سرور نتوانست این آگهی را برگرداند. لطفاً دوباره تلاش کنید."
              : "ارتباط با سرور برقرار نشد. اتصال خود را بررسی کنید و دوباره تلاش کنید."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              data-testid="api-detail-retry"
              onClick={retry}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--green)] text-white text-[14px] font-semibold hover:bg-[var(--green-light)]"
            >
              تلاش دوباره
            </button>
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[var(--line)] text-[var(--text)] text-[14px] font-semibold"
            >
              {backLabel}
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  return <ApiListingDetail listing={state.listing} backHref={backHref} backLabel={backLabel} />;
}
