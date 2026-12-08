"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { getDealerPublicPath } from "@/lib/dealerSlug";

type Props = {
  /** نام کاربری ورود — فقط برای fallback */
  username: string;
  /** اسلاگ عمومی صفحه نمایشگاه */
  slug?: string;
  /** نام لاتین نمایشگاه — برای ساخت اسلاگ در صورت نبود slug */
  exhibitionNameLatin?: string;
  /** نام نمایشگاه برای نمایش */
  exhibitionName?: string;
};

/**
 * باکس لینک صفحه عمومی نمایشگاه
 * مسیر: /dealer/[slug]
 * داخل داشبورد پنل نمایشگاه (سمت راست) قرار می‌گیرد.
 */
export default function DealerLinkCard({
  username,
  slug,
  exhibitionNameLatin,
  exhibitionName,
}: Props) {
  const [copied, setCopied] = useState(false);

  const path = useMemo(() => {
    return getDealerPublicPath({ slug, exhibitionNameLatin, username });
  }, [slug, exhibitionNameLatin, username]);

  const fullUrl = useMemo(() => {
    if (!path) return "";
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  }, [path]);

  const handleCopy = async () => {
    if (!fullUrl) return;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = fullUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        /* ignore */
      }
    }
  };

  if (!path) return null;

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 h-fit sticky top-4">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-[var(--green-pale)] text-[var(--green-text)] flex items-center justify-center shrink-0">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
        </div>
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-[var(--text)]">
            لینک نمایشگاه
          </h3>
          <p className="text-[12px] text-[var(--muted)] mt-0.5 leading-5">
            این لینک را با مشتری‌ها به اشتراک بگذارید
          </p>
        </div>
      </div>

      {exhibitionName && (
        <p className="text-[13px] font-semibold text-[var(--text)] mb-2 truncate">
          {exhibitionName}
        </p>
      )}

      {/* URL box */}
      <div className="flex items-stretch gap-2 mb-3">
        <div
          className="flex-1 min-w-0 bg-[var(--paper)] border border-[var(--line)] rounded-xl px-3 py-2.5 text-[12.5px] text-[var(--text)] font-medium truncate select-all"
          dir="ltr"
          title={fullUrl}
        >
          {fullUrl || path}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className={`shrink-0 px-3.5 rounded-xl text-[13px] font-bold transition-colors ${
            copied
              ? "bg-[var(--green)] text-white"
              : "bg-[var(--ink)] text-white hover:bg-black"
          }`}
        >
          {copied ? "کپی شد" : "کپی"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <Link
          href={path}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl border border-[var(--line)] bg-white text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
            <path d="M15 3h6v6" />
            <path d="M10 14L21 3" />
          </svg>
          مشاهده صفحه عمومی
        </Link>
      </div>

      <p className="text-[11.5px] text-[var(--muted)] mt-3 leading-5">
        فقط آگهی‌های فعال شما در این صفحه نمایش داده می‌شود. اسلاگ لینک را از بخش «اطلاعات نمایشگاه» می‌توانید تغییر دهید.
      </p>
    </div>
  );
}
