"use client";

import { useState, useEffect, useRef } from "react";
import type { FilterState } from "@/components/SearchBar";

const sortOptions = [
  { v: "newest", label: "جدیدترین آگهی" },
  { v: "price_asc", label: "ارزان‌ترین" },
  { v: "price_desc", label: "گران‌ترین" },
  { v: "year_desc", label: "جدیدترین سال ساخت" },
  { v: "year_asc", label: "قدیمی‌ترین سال ساخت" },
  { v: "km_asc", label: "کم‌کارکردترین" },
  { v: "km_desc", label: "پرکارکردترین" },
];

type ResultsHeaderProps = {
  totalCount?: number;
  cityLabel?: string;
  filters?: FilterState;
  sort?: string;
  onSortChange?: (sort: string) => void;
  restored?: boolean;
  /** Overrides the heading copy (the API feed is not free-zone-only). */
  title?: string;
  /** Only the sorts the current feed can honestly apply. */
  sortOptions?: { v: string; label: string }[];
  /** True when more results exist behind the cursor (there is no total count). */
  partialCount?: boolean;
};

const SAVED_SEARCH_KEY = "freezzle_saved_search";

export default function ResultsHeader({
  totalCount = 0,
  cityLabel = "همه مناطق",
  filters,
  sort = "newest",
  onSortChange,
  restored = false,
  title,
  sortOptions: sortOptionsProp,
  partialCount = false,
}: ResultsHeaderProps) {
  const [showSort, setShowSort] = useState(false);
  const [saved, setSaved] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const options = sortOptionsProp ?? sortOptions;
  const currentSortLabel =
    options.find((o) => o.v === sort)?.label || "جدیدترین آگهی";

  // چک کردن اینکه جستجوی فعلی قبلاً ذخیره شده یا نه
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_SEARCH_KEY);
      if (!raw) {
        setSaved(false);
        return;
      }
      const savedData = JSON.parse(raw);
      const isSame =
        JSON.stringify(savedData.filters ?? null) === JSON.stringify(filters ?? null) &&
        savedData.cityLabel === cityLabel &&
        savedData.sort === sort;
      setSaved(isSame);
    } catch {
      setSaved(false);
    }
  }, [filters, cityLabel, sort]);

  // بستن دراپ‌داون با کلیک بیرون
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowSort(false);
      }
    };
    if (showSort) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showSort]);

  const handleSortSelect = (value: string) => {
    onSortChange?.(value);
    setShowSort(false);
  };

  const handleSaveSearch = () => {
    if (saved) {
      try {
        localStorage.removeItem(SAVED_SEARCH_KEY);
      } catch {
        // ignore
      }
      setSaved(false);
      return;
    }

    const payload = {
      filters: filters ?? null,
      cityLabel,
      sort,
      savedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(SAVED_SEARCH_KEY, JSON.stringify(payload));
      setSaved(true);
    } catch {
      setSaved(true);
    }
  };

  return (
    <div className="max-w-[1180px] mx-auto px-6 max-sm:px-4 pt-3 pb-2">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-[13px] text-[var(--muted)] mb-2 max-sm:hidden">
        <span className="text-[var(--text)] font-medium">{cityLabel}</span>
        <span className="opacity-50">›</span>
        <span className="text-[var(--text)]">خودرو</span>
      </div>

      {/* عنوان + دکمه‌ها — لیست محلی (مناطق آزاد)، جدا از سفارش امارات */}
      <div className="flex items-center justify-between gap-4 flex-wrap max-sm:gap-3">
        <h1 className="text-[20px] max-sm:text-[18px] md:text-[22px] font-bold text-[var(--text)] flex items-center gap-2 flex-wrap max-sm:w-full">
          {title ?? "خودروهای موجود در مناطق آزاد"}
          {cityLabel !== "همه مناطق" && (
            <span className="text-[var(--muted)] font-medium text-[16px] max-sm:hidden">
              در {cityLabel}
            </span>
          )}
          <span className="text-[var(--muted)] font-medium text-[15px] md:text-[16px] max-sm:hidden">
            • {totalCount.toLocaleString("fa-IR")}
            {partialCount ? "+" : ""} آگهی
          </span>
        </h1>

        {/* فقط موبایل: تعداد آگهی در ردیف مرتب‌سازی */}
        <span className="sm:hidden text-[14px] font-medium text-[var(--muted)]">
          {totalCount.toLocaleString("fa-IR")}
          {partialCount ? "+" : ""} آگهی
          {cityLabel !== "همه مناطق" ? ` در ${cityLabel}` : ""}
        </span>

        <div className="flex items-center gap-2.5">
          {/* مرتب‌سازی */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setShowSort((prev) => !prev);
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-[var(--line)] bg-white text-[13.5px] font-semibold text-[var(--text)] hover:border-[var(--green)] transition-colors max-sm:px-0 max-sm:py-1.5 max-sm:border-0 max-sm:bg-transparent max-sm:rounded-none max-sm:text-[13.5px] max-sm:text-[var(--green)] whitespace-nowrap"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="opacity-70 shrink-0"
              >
                <path d="M3 6h18M6 12h12M10 18h4" />
              </svg>
              <span>
                <span className="max-sm:hidden">مرتب‌سازی: </span>
                {currentSortLabel}
              </span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className={`opacity-60 shrink-0 transition-transform ${showSort ? "rotate-180" : ""}`}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {showSort && (
              <>
              {/* فقط موبایل: پس‌زمینه تیره پشت شیت */}
              <div
                className="sm:hidden fixed inset-0 z-[99] bg-black/40"
                onClick={() => setShowSort(false)}
              />
              <div className="absolute top-[calc(100%+8px)] end-0 min-w-[220px] bg-white border border-[var(--line)] rounded-xl shadow-xl p-1.5 z-50 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:min-w-0 max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-0 max-sm:shadow-2xl max-sm:p-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:z-[100]">
                <div className="sm:hidden flex flex-col items-center gap-2 pb-2">
                  <span className="w-10 h-1 rounded-full bg-[var(--line)]" />
                  <span className="text-[15px] font-bold text-[var(--text)]">مرتب‌سازی</span>
                </div>
                {options.map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSortSelect(opt.v);
                    }}
                    className={`w-full text-right px-3.5 py-2.5 rounded-lg text-[13.5px] transition-colors flex items-center justify-between max-sm:py-3.5 max-sm:text-[15px] ${
                      sort === opt.v
                        ? "bg-[var(--green-pale)] text-[var(--green)] font-semibold"
                        : "hover:bg-[var(--paper)] text-[var(--text)]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {sort === opt.v && (
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                      >
                        <path d="M5 12l5 5L20 7" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
              </>
            )}
          </div>

          {/* ذخیره جستجو */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSaveSearch();
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full border text-[13.5px] font-semibold transition-colors max-sm:hidden whitespace-nowrap ${
              saved
                ? "border-[var(--brass)] text-[var(--brass)] bg-[var(--brass-pale)]"
                : "border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--green)]"
            }`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill={saved ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
            </svg>
            {saved ? "ذخیره شد" : "ذخیره جستجو"}
          </button>
        </div>
      </div>

      {/* پیام اعمال جستجوی ذخیره‌شده */}
      {restored && (
        <div className="mt-3 flex items-center gap-2 text-[13px] text-[var(--green)] bg-[var(--green-pale)] px-4 py-2.5 rounded-xl">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M5 12l5 5L20 7" />
          </svg>
          <span>جستجوی ذخیره‌شده شما اعمال شد</span>
        </div>
      )}
    </div>
  );
}
