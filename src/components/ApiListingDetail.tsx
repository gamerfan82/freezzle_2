"use client";

/**
 * Presentational page for one public API listing (P4-05.4).
 *
 * It renders only what `adaptListingDetail` mapped from the backend response:
 * no fabricated seller, phone number, location, specification or badge, and no
 * contact, chat, favorite, share or view-counter action — the public API has no
 * capability behind any of them yet. Local listings keep `/car/[id]` and all of
 * their existing actions untouched.
 */
import Link from "next/link";

import type { ApiListingViewModel } from "@/lib/listingDetailModel";

type Props = {
  listing: ApiListingViewModel;
  backHref?: string;
  backLabel?: string;
};

function PriceBlock({ price }: { price: ApiListingViewModel["price"] }) {
  if (price.negotiable && price.label === null) {
    return (
      <span className="text-[22px] font-extrabold text-[var(--text)]">توافقی</span>
    );
  }

  if (price.label === null) {
    return (
      <span className="text-[15px] font-semibold text-[var(--muted)]">قیمت اعلام نشده</span>
    );
  }

  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[24px] font-extrabold tracking-tight text-[var(--text)]">
        {price.label}
      </span>
      {price.currencyLabel ? (
        <span className="text-[13px] font-medium text-[var(--muted)]">
          {price.currencyLabel}
        </span>
      ) : null}
      {price.negotiable ? (
        <span className="text-[12px] font-semibold text-[var(--green-text)]">قابل مذاکره</span>
      ) : null}
    </div>
  );
}

export default function ApiListingDetail({
  listing,
  backHref = "/",
  backLabel = "بازگشت به آگهی‌ها",
}: Props) {
  const [hero, ...rest] = listing.media;

  return (
    <article
      dir="rtl"
      data-testid="api-listing-detail"
      data-listing-slug={listing.slug}
      className="max-w-[1180px] mx-auto px-6 py-6 pb-16 max-sm:px-3"
    >
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--green-text)] hover:underline mb-4"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
        {backLabel}
      </Link>

      <h1 className="text-[24px] sm:text-[28px] font-extrabold text-[var(--text)] leading-snug">
        {listing.title}
      </h1>

      <div data-testid="api-detail-price" className="mt-3">
        <PriceBlock price={listing.price} />
      </div>

      <section className="mt-6" aria-label="تصاویر آگهی">
        {hero ? (
          <div className="rounded-2xl overflow-hidden border border-[var(--line)] bg-[var(--card)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              data-testid="api-detail-hero"
              src={hero.url}
              alt={listing.title}
              className="w-full aspect-[16/10] object-cover"
            />
          </div>
        ) : (
          <div
            data-testid="api-detail-no-media"
            className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)] py-16 text-center text-[13.5px] text-[var(--muted)]"
          >
            تصویری برای این آگهی ثبت نشده است
          </div>
        )}

        {rest.length > 0 ? (
          <ul className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 list-none p-0">
            {rest.map((item) => (
              <li
                key={item.id}
                className="rounded-xl overflow-hidden border border-[var(--line)] bg-[var(--card)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  data-testid="api-detail-media"
                  src={item.url}
                  alt={`${listing.title} — تصویر ${item.id}`}
                  className="w-full aspect-[4/3] object-cover"
                />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {listing.specs.length > 0 ? (
        <section data-testid="api-detail-specs" className="mt-8">
          <h2 className="text-[14px] font-bold text-[var(--text)] mb-3">مشخصات</h2>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 m-0">
            {listing.specs.map((spec) => (
              <div
                key={spec.label}
                className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] pb-2"
              >
                <dt className="text-[12.5px] text-[var(--muted)]">{spec.label}</dt>
                <dd className="text-[13px] font-semibold text-[var(--text)] m-0">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {listing.description.trim() ? (
        <section data-testid="api-detail-description" className="mt-8">
          <h2 className="text-[14px] font-bold text-[var(--text)] mb-3">توضیحات</h2>
          <p className="text-[13.5px] leading-7 text-[var(--text)] whitespace-pre-line">
            {listing.description}
          </p>
        </section>
      ) : null}

      {listing.sellerName ? (
        <section data-testid="api-detail-seller" className="mt-8">
          <h2 className="text-[12.5px] font-bold text-[var(--muted)] mb-2">فروشنده</h2>
          <p className="text-[14px] font-semibold text-[var(--text)]">{listing.sellerName}</p>
        </section>
      ) : null}
    </article>
  );
}
