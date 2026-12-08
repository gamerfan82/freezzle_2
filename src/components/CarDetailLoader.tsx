"use client";

/**
 * `/car/[id]` — the primary vehicle detail page (P4-VEHICLE-VIEW-02).
 *
 * The route segment is the backend's public `slug`, and the listing is read
 * from `GET /api/v1/listings/:slug`. States:
 * - loading;
 * - ready, rendered through the legacy `ListingDetail` UI in API data mode;
 * - not-found — the backend's uniform 404 for unknown/draft/expired/sold/
 *   deleted listings, with no local fallback of any kind;
 * - a retryable network/server failure, never shown as "آگهی پیدا نشد".
 *
 * A request is ignored when the slug changes before it settles, so a slow
 * response can never replace the page with another listing's data.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import ListingDetail from "@/components/ListingDetail";
import { fetchListingDetail } from "@/lib/api/listingDetail";
import { resolveSellerListingNames } from "@/lib/listingCatalog";
import { classifyDetailFailure, type DetailFailure } from "@/lib/listingDetailModel";
import {
  adaptLegacyCarDetail,
  legacyCarDetailToListing,
  type LegacyCarDetail,
} from "@/lib/legacyCarDetailModel";

type Props = {
  /** Public listing slug from the route segment (already percent-decoded). */
  slug: string;
  backHref?: string;
  backLabel?: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "ready"; listing: LegacyCarDetail }
  | { status: "failure"; reason: DetailFailure };

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div dir="rtl" className="max-w-[1180px] mx-auto px-6 py-24 min-h-[50vh] text-center">
    {children}
  </div>
);

export default function CarDetailLoader({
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
        const names = await resolveSellerListingNames({
          categoryId: dto.categoryId,
          makeId: dto.makeId,
          modelId: dto.modelId,
          bodyTypeId: dto.bodyTypeId,
          cityId: dto.cityId,
          freeZoneId: dto.freeZoneId,
        });
        if (!cancelled) {
          setState({ status: "ready", listing: adaptLegacyCarDetail(dto, names) });
        }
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
        <p data-testid="legacy-car-loading" className="text-[14px] text-[var(--muted)]">
          در حال بارگذاری آگهی…
        </p>
      </Shell>
    );
  }

  if (state.status === "failure") {
    // The same Persian not-found page `car/[id]/not-found.tsx` shows.
    if (state.reason === "not-found") {
      return (
        <Shell>
          <div data-testid="legacy-car-not-found">
            <h1 className="text-[24px] font-bold text-[var(--text)] mb-3">آگهی پیدا نشد</h1>
            <p className="text-[14.5px] text-[var(--muted)] mb-8">
              این آگهی حذف شده یا آدرس اشتباه است.
            </p>
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--green)] text-white text-[14px] font-semibold hover:bg-[var(--green-light)]"
            >
              {backLabel}
            </Link>
          </div>
        </Shell>
      );
    }

    return (
      <Shell>
        <div data-testid="legacy-car-error" data-reason={state.reason}>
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
              data-testid="legacy-car-retry"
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

  return (
    <ListingDetail
      listing={legacyCarDetailToListing(state.listing)}
      api={state.listing}
      backHref={backHref}
      backLabel={backLabel}
    />
  );
}
