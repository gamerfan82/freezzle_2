"use client";

/**
 * Public homepage feed (P4-05.3).
 *
 * Renders server-cursor pages only: no client-side slicing, no page numbers and
 * no inferred "total". Advertisement slots are built per fetched page with the
 * existing `buildFeed` helper, so their placement inside a page is unchanged.
 */
import { useEffect, useMemo, useState } from "react";
import type { Listing } from "@/lib/listings";
import type { Banner } from "@/lib/adminConfig";
import { getActiveBanners } from "@/lib/adminConfig";
import ListingCard from "@/components/ListingCard";
import AdBanner from "@/components/AdBanner";
import ComparisonSection from "@/components/ComparisonSection";
import { buildFeed, type FeedItem } from "@/components/ListingsGrid";
import type { ListingFeedStatus } from "@/lib/feed/listingFeed";

type PublicListingsFeedProps = {
  /** Adapted pages, in cursor order. */
  pages: Listing[][];
  status: ListingFeedStatus;
  error: string | null;
  nextCursor: string | null;
  loadingMore: boolean;
  hasFilters: boolean;
  /** Persian reasons why some active filters could not be sent to the API. */
  notes: string[];
  cityZone?: string;
  onLoadMore: () => void;
  onRetry: () => void;
};

export default function PublicListingsFeed({
  pages,
  status,
  error,
  nextCursor,
  loadingMore,
  hasFilters,
  notes,
  cityZone = "All",
  onLoadMore,
  onRetry,
}: PublicListingsFeedProps) {
  const zone = cityZone && cityZone !== "" ? cityZone : "All";

  const [localBanners, setLocalBanners] = useState<Banner[]>([]);
  const [nationalBanners, setNationalBanners] = useState<Banner[]>([]);

  useEffect(() => {
    function load() {
      try {
        setNationalBanners(getActiveBanners("listing_list", "All"));
        setLocalBanners(zone === "All" ? [] : getActiveBanners("listing_list", zone));
      } catch {
        setLocalBanners([]);
        setNationalBanners([]);
      }
    }
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "freezzle_ad_banners") load();
    };
    window.addEventListener("storage", onStorage);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [zone]);

  const feed = useMemo<FeedItem[]>(() => {
    if (pages.length === 0) return [];
    return pages.flatMap((items, index) =>
      buildFeed(items, index + 1, zone, localBanners, nationalBanners),
    );
  }, [pages, zone, localBanners, nationalBanners]);

  const itemCount = useMemo(
    () => pages.reduce((total, page) => total + page.length, 0),
    [pages],
  );

  const busy = status === "loading" || status === "idle";

  return (
    <section
      className="max-w-[1180px] mx-auto px-6 pb-16 max-sm:px-3"
      aria-label="فید آگهی‌های منتشرشده"
      aria-busy={busy || loadingMore}
    >
      {notes.length > 0 && (
        <ul
          role="status"
          className="mb-4 space-y-1.5 rounded-[12px] border border-dashed border-[var(--line)] bg-[var(--card)] px-4 py-3 text-[12.5px] leading-6 text-[var(--muted)]"
        >
          {notes.map((note) => (
            <li key={note}>• {note}</li>
          ))}
        </ul>
      )}

      {busy && (
        <div className="py-16 text-center text-[var(--muted)] text-[14px]">
          در حال دریافت آگهی‌ها...
        </div>
      )}

      {status === "error" && (
        <div
          role="alert"
          className="py-14 px-6 text-center bg-[var(--card)] border border-dashed border-[var(--line)] rounded-[14px] space-y-4"
        >
          <p className="text-[14px] font-semibold text-[var(--text)]">
            دریافت آگهی‌ها با خطا مواجه شد
          </p>
          <p className="text-[12.5px] text-[var(--muted)] leading-6 break-words">
            {error ?? "اتصال به سرور برقرار نشد."}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--green)] text-white text-[13px] font-semibold hover:bg-[var(--green-light)] transition-colors"
          >
            تلاش دوباره
          </button>
        </div>
      )}

      {status === "ready" && itemCount === 0 && (
        <div className="py-16 px-6 text-center bg-[var(--card)] border border-dashed border-[var(--line)] rounded-[14px]">
          <p className="text-[14px] font-semibold text-[var(--text)]">
            {hasFilters ? "آگهی‌ای با این فیلترها پیدا نشد" : "هنوز آگهی منتشرشده‌ای وجود ندارد"}
          </p>
          <p className="mt-2 text-[12.5px] text-[var(--muted)]">
            {hasFilters
              ? "فیلترها را تغییر دهید یا جستجو را پاک کنید."
              : "به‌محض انتشار آگهی‌های تأییدشده، اینجا نمایش داده می‌شوند."}
          </p>
        </div>
      )}

      {itemCount > 0 && (
        <>
          <div className="flex flex-col gap-4 max-sm:gap-3">
            {feed.map((item) =>
              item.kind === "listing" ? (
                <ListingCard
                  key={item.data.id}
                  listing={item.data}
                  listPage={1}
                />
              ) : (
                <AdBanner
                  key={item.key}
                  variant={item.variant}
                  banner={item.banner}
                />
              ),
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--line)] bg-[var(--card)] px-4 py-3 text-[12.5px] text-[var(--muted)]"
            >
              <span>دریافت صفحهٔ بعد با خطا مواجه شد؛ آگهی‌های نمایش‌داده‌شده معتبر هستند.</span>
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2 rounded-full border border-[var(--line)] font-semibold text-[var(--text)] hover:border-[var(--green)] transition-colors"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          <div className="mt-8 flex flex-col items-center gap-2">
            {nextCursor ? (
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                className="min-w-[220px] px-6 py-3 rounded-full bg-[var(--ink)] text-white text-[13.5px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loadingMore ? "در حال دریافت..." : "نمایش آگهی‌های بیشتر"}
              </button>
            ) : (
              <span className="text-[12.5px] text-[var(--muted)]">
                همهٔ آگهی‌های این فید نمایش داده شد
              </span>
            )}
          </div>

          <ComparisonSection />
        </>
      )}
    </section>
  );
}
