"use client";

/**
 * Local, user-owned listings shown on the homepage (P4-05.3).
 *
 * They keep their own section and are never merged into a backend cursor page:
 * their ids come from `localStorage`, their prices are legacy Toman numbers and
 * they are not published on the API. The card for each one still links to the
 * local `/car/[id]` detail page, which is the only detail view that knows them.
 */
import type { Listing } from "@/lib/listings";
import ListingCard from "@/components/ListingCard";

export default function LocalListingsSection({ listings }: { listings: Listing[] }) {
  if (listings.length === 0) return null;

  return (
    <section
      className="max-w-[1180px] mx-auto px-6 pb-8 max-sm:px-3"
      aria-labelledby="my-listings-heading"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="my-listings-heading"
          className="text-[16px] font-bold text-[var(--text)]"
        >
          آگهی‌های شما
        </h2>
        <span className="text-[12px] text-[var(--muted)]">
          ثبت‌شده در این دستگاه — جدا از آگهی‌های منتشرشده در سرور
        </span>
      </div>

      <div className="flex flex-col gap-4 max-sm:gap-3">
        {listings.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>

      <div className="mt-4 border-b border-[var(--line)]" />
    </section>
  );
}
