"use client";

import { useRef, type SyntheticEvent } from "react";
import Link from "next/link";
import { compareHref } from "@/lib/compareLinks";

type Comparison = {
  id: string;
  left: { brand: string; model: string; color: string };
  right: { brand: string; model: string; color: string };
};

/** جفت‌های صفحه اصلی — متفاوت از مقایسه‌های پیشنهادی صفحه /compare */
const comparisons: Comparison[] = [
  {
    id: "1",
    left: { brand: "تویوتا", model: "لندکروزر", color: "#E8ECF0" },
    right: { brand: "نیسان", model: "پاترول", color: "#E4E9ED" },
  },
  {
    id: "2",
    left: { brand: "بی‌ام‌و", model: "X5", color: "#EDE8E3" },
    right: { brand: "مرسدس‌بنز", model: "GLE", color: "#E6EAF0" },
  },
  {
    id: "3",
    left: { brand: "لکسوس", model: "LX", color: "#EDE6E6" },
    right: { brand: "لندروور", model: "رنج‌روور", color: "#E5E9F0" },
  },
  {
    id: "4",
    left: { brand: "هیوندای", model: "سانتافه", color: "#E8EBEE" },
    right: { brand: "کیا", model: "سورنتو", color: "#E3ECE9" },
  },
  {
    id: "5",
    left: { brand: "پورشه", model: "کایین", color: "#E8ECF0" },
    right: { brand: "آئودی", model: "Q7", color: "#E2EBE8" },
  },
  {
    id: "6",
    left: { brand: "تویوتا", model: "پرادو", color: "#E4E9ED" },
    right: { brand: "میتسوبیشی", model: "پاجرو", color: "#E6EAF0" },
  },
  {
    id: "7",
    left: { brand: "نیسان", model: "ایکس‌تریل", color: "#EDE8E3" },
    right: { brand: "هوندا", model: "CR-V", color: "#E5E9F0" },
  },
  {
    id: "8",
    left: { brand: "مزدا", model: "CX-5", color: "#E8ECF0" },
    right: { brand: "فولکس‌واگن", model: "تیگوان", color: "#E3ECE9" },
  },
];

const BRAND_EN: Record<string, string> = {
  تویوتا: "toyota",
  نیسان: "nissan",
  "مرسدس‌بنز": "mercedes",
  "بی‌ام‌و": "bmw",
  لکسوس: "lexus",
  پورشه: "porsche",
  هیوندای: "hyundai",
  کیا: "kia",
  هوندا: "honda",
  میتسوبیشی: "mitsubishi",
  لندروور: "land-rover",
  آئودی: "audi",
  "فولکس‌واگن": "volkswagen",
  مزدا: "mazda",
};

/** نرمال‌سازی مدل برای مسیر public/compare-cars */
function modelFamilyEn(model: string): string {
  const m = model
    .replace(/‌/g, "-")
    .replace(/\s+/g, "-")
    .toLowerCase();
  const map: Record<string, string> = {
    لندکروزر: "land-cruiser",
    "land-cruiser": "land-cruiser",
    پرادو: "land-cruiser-prado",
    پاترول: "patrol",
    "ایکس‌تریل": "x-trail",
    x5: "x5",
    gle: "gle",
    lx: "lx",
    "رنج‌روور": "range-rover",
    سانتافه: "santa-fe",
    سورنتو: "sorento",
    کایین: "cayenne",
    q7: "q7",
    پاجرو: "pajero",
    "cr-v": "cr-v",
    "cx-5": "cx-5",
    تیگوان: "tiguan",
  };
  if (map[model.toLowerCase()]) return map[model.toLowerCase()];
  if (map[model]) return map[model];
  if (map[m]) return map[m];
  return m || "car";
}

/**
 * عکس لوکال از public/compare-cars/{brand}/{model}/angle_{N}.png
 */
function getCarPhotoUrl(brand: string, model: string, angle = 29): string {
  const make = BRAND_EN[brand] || "toyota";
  const family = modelFamilyEn(model);
  return `/compare-cars/${encodeURIComponent(make)}/${encodeURIComponent(family)}/angle_${angle}.png`;
}

function handleCarPhotoError(e: SyntheticEvent<HTMLImageElement>) {
  const el = e.currentTarget;
  el.style.display = "none";
  const fallback = el.parentElement?.querySelector("[data-fallback]");
  if (fallback) (fallback as HTMLElement).style.display = "flex";
}

function Silhouette({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 100"
      className={className}
      fill="none"
      stroke="#C08A3E"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 68h160" />
      <path d="M30 68V48l20-22h70l30 18 20 4v20" />
      <path d="M50 46h60l18 14H55z" />
      <circle cx="55" cy="70" r="12" />
      <circle cx="55" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
      <circle cx="145" cy="70" r="12" />
      <circle cx="145" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
    </svg>
  );
}

/** فلش ساده ضخیم با گوشه گرد */
function ArrowIcon({ className = "", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg
      className={className}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M15 5.5L7.5 12L15 18.5"
        stroke={color}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** تصویر خودرو از compare-cars با fallback به silhouette */
function CarThumb({
  brand,
  model,
  color,
}: {
  brand: string;
  model: string;
  color: string;
}) {
  const src = getCarPhotoUrl(brand, model, 29);
  return (
    <div
      className="relative h-[108px] md:h-[120px] max-sm:h-[96px] flex items-center justify-center overflow-hidden"
      style={{
        background: `linear-gradient(165deg, #F7F8FA 0%, ${color} 100%)`,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`${brand} ${model}`}
        className="w-[88%] max-w-[148px] h-[88%] object-contain object-center select-none pointer-events-none transition-transform duration-300 group-hover:scale-105 drop-shadow-[0_4px_12px_rgba(0,0,0,0.18)]"
        draggable={false}
        loading="lazy"
        decoding="async"
        onError={handleCarPhotoError}
      />
      <div
        data-fallback
        className="absolute inset-0 hidden items-center justify-center"
        style={{
          background: `linear-gradient(165deg, #F7F8FA 0%, ${color} 100%)`,
        }}
      >
        <Silhouette className="w-[80%] max-w-[136px] opacity-95 transition-transform duration-300 group-hover:scale-105" />
      </div>
    </div>
  );
}

export default function ComparisonSection() {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.min(360, el.clientWidth * 0.8) * dir;
    el.scrollBy({ left: -amount, behavior: "smooth" });
  };

  return (
    <section className="mt-12 pt-10 border-t border-[var(--line)] max-sm:mt-8 max-sm:pt-7">
      <div className="flex items-center justify-between gap-4 mb-6 max-sm:mb-4">
        <h2 className="text-[20px] md:text-[22px] max-sm:text-[18px] font-bold text-[var(--text)]">
          مقایسه خودرو
        </h2>

        <Link
          href="/compare"
          className="inline-flex items-center gap-2 px-4 py-2 max-sm:px-3 max-sm:py-1.5 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[13.5px] max-sm:text-[12.5px] font-semibold text-[var(--text)] hover:border-[var(--muted)] transition-colors whitespace-nowrap"
        >
          <span>مشاهده همه</span>
          <ArrowIcon className="opacity-70" color="var(--text)" />
        </Link>
      </div>

      <div className="relative px-6 md:px-10 max-sm:px-0 max-sm:-mx-3">
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          className="absolute start-0 top-[42%] -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-[0_4px_14px_rgba(20,23,28,0.12)] text-[var(--muted)] text-xl flex items-center justify-center hover:text-[var(--text)] hover:border-[var(--muted)] hidden md:flex"
          aria-label="قبلی"
        >
          ‹
        </button>

        <button
          type="button"
          onClick={() => scrollBy(1)}
          className="absolute end-0 top-[42%] -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-[0_4px_14px_rgba(20,23,28,0.12)] text-[var(--muted)] text-xl flex items-center justify-center hover:text-[var(--text)] hover:border-[var(--muted)] hidden md:flex"
          aria-label="بعدی"
        >
          ›
        </button>

        <div
          ref={trackRef}
          className="flex gap-7 overflow-x-auto pb-3 scrollbar-hide snap-x snap-mandatory max-sm:gap-3 max-sm:px-3 max-sm:pb-4 max-sm:scroll-px-3"
          style={{ scrollbarWidth: "none" }}
        >
          {comparisons.map((c) => (
            <article
              key={c.id}
              className="group snap-start shrink-0 w-[280px] md:w-[310px] max-sm:w-[calc(100vw-80px)] max-sm:max-w-[300px] bg-white border border-[var(--line)] rounded-[22px] p-4 max-sm:p-3 flex flex-col gap-3.5 max-sm:gap-3 shadow-[0_6px_24px_rgba(20,23,28,0.06)] hover:shadow-[0_18px_48px_rgba(20,23,28,0.14)] hover:-translate-y-1 transition-all duration-300"
            >
              <div className="relative rounded-[18px] overflow-hidden">
                <div className="grid grid-cols-2">
                  <CarThumb brand={c.left.brand} model={c.left.model} color={c.left.color} />
                  <div className="border-s border-black/8">
                    <CarThumb brand={c.right.brand} model={c.right.model} color={c.right.color} />
                  </div>
                </div>
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                  <span className="flex items-center justify-center w-10 h-10 max-sm:w-9 max-sm:h-9 rounded-full bg-white text-[11px] font-extrabold tracking-[0.14em] text-[var(--ink)] shadow-[0_4px_16px_rgba(0,0,0,0.22)] ring-2 ring-white/80">
                    VS
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
              </div>

              <div className="grid grid-cols-2 gap-2 px-1">
                <div className="text-center min-w-0">
                  <div className="text-[12px] text-[var(--muted)] truncate">
                    {c.left.brand}
                  </div>
                  <div className="text-[14px] font-extrabold text-[var(--text)] truncate mt-0.5 leading-snug">
                    {c.left.model}
                  </div>
                </div>
                <div className="text-center min-w-0">
                  <div className="text-[12px] text-[var(--muted)] truncate">
                    {c.right.brand}
                  </div>
                  <div className="text-[14px] font-extrabold text-[var(--text)] truncate mt-0.5 leading-snug">
                    {c.right.model}
                  </div>
                </div>
              </div>

              <Link
                href={compareHref(c.left, c.right)}
                className="mt-auto block text-center text-[13.5px] font-bold text-white bg-[var(--green)] rounded-full py-3 max-sm:py-2.5 shadow-[0_6px_18px_rgba(14,64,52,0.28)] hover:bg-[var(--green-light)] hover:shadow-[0_8px_22px_rgba(14,64,52,0.35)] transition-all"
              >
                مقایسه
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
