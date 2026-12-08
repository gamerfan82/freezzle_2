"use client";

import { useId, useState } from "react";
import Link from "next/link";

const links = {
  buy: [
    { href: "/#search-section", label: "خودروهای موجود در مناطق آزاد" },
    { href: "/order?view=browse", label: "خودروهای موجود در امارات" },
    { href: "/order?view=home#budget-section", label: "خودروهای متناسب با بودجه شما" },
    { href: "/dealers", label: "نمایشگاه‌های خودرو" },
    { href: "/compare", label: "مقایسه خودرو" },
    { href: "/order", label: "سفارش خودرو از امارات" },
  ],
  sell: [
    { href: "/panel/new", label: "ثبت آگهی فروش" },
    { href: "/sell-guide", label: "راهنمای فروش" },
  ],
  zones: [
    { href: "/?city=qeshm#search-section", label: "قشم" },
    { href: "/?city=kish#search-section", label: "کیش" },
    { href: "/?city=aras#search-section", label: "ارس" },
    { href: "/?city=arvand#search-section", label: "اروند" },
    { href: "/?city=maku#search-section", label: "ماکو" },
    { href: "/?city=anzali#search-section", label: "انزلی" },
    { href: "/?city=chabahar#search-section", label: "چابهار" },
    { href: "/?city=mazandaran#search-section", label: "مازندران" },
    { href: "/?city=incheborun#search-section", label: "اینچه‌برون" },
    { href: "/?city=bushehr#search-section", label: "بوشهر" },
    { href: "/?city=qasreshirin#search-section", label: "قصر شیرین" },
    { href: "/?city=other#search-section", label: "سایر مناطق" },
  ],
  company: [
    { href: "/about", label: "درباره ما" },
    { href: "/contact", label: "تماس با ما" },
    { href: "/complaints", label: "ثبت شکایات" },
    { href: "/terms", label: "قوانین و مقررات" },
    { href: "/privacy", label: "حریم خصوصی" },
  ],
};

const socials: { type: "whatsapp" | "instagram" | "telegram" | "bale"; href: string; label: string }[] = [
  { type: "whatsapp", href: "#", label: "واتساپ" },
  { type: "instagram", href: "#", label: "اینستاگرام" },
  { type: "telegram", href: "#", label: "تلگرام" },
  { type: "bale", href: "#", label: "بله" },
];

const INTRO_TEXT =
  "جامع‌ترین پلتفرم خرید و فروش خودرو در مناطق آزاد ایران؛ بازاری تخصصی که فقط در آن خودروهای با پلاک مناطق آزاد معامله می‌شود. کاربران می‌توانند علاوه بر خرید و فروش داخلی، خودروهای موجود در بازار خلیج فارس (امارات، قطر، عمان، کویت و بحرین) را مشاهده کرده، سفارش ثبت کنند و از مشاوره تخصصی بهره‌مند شوند.";

function SocialIcon({ type }: { type: "telegram" | "instagram" | "whatsapp" | "bale" }) {
  // id یکتا برای هر آیکون — وگرنه نسخه‌ی مخفی (موبایل) گرادیان را از دسکتاپ می‌گیرد
  const gradId = `ig-grad-${useId().replace(/:/g, "")}`;
  if (type === "telegram") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#2AABEE">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06-.01.24 0 .38z" />
      </svg>
    );
  }
  if (type === "instagram") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F58529" />
            <stop offset="50%" stopColor="#DD2A7B" />
            <stop offset="100%" stopColor="#8134AF" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="18" height="18" rx="5" stroke={`url(#${gradId})`} strokeWidth="1.8" />
        <circle cx="12" cy="12" r="4" stroke={`url(#${gradId})`} strokeWidth="1.8" />
        <circle cx="17.5" cy="6.5" r="1.2" fill={`url(#${gradId})`} />
      </svg>
    );
  }
  if (type === "bale") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
        {/* Bale logo: rounded body + sharp tip pointing up-left (matches provided image) */}
        <path
          d="M12 4c4.4 0 8 3.4 8 7.6 0 4.2-3.6 7.6-8 7.6s-8-3.4-8-7.6c0-1.6.5-3.1 1.4-4.3L4 3.2l3.2 1.5C8.3 4.2 10 4 12 4z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 12.3l2.4 2.3 5.1-5.4"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366">
      <path d="M17.6 6.3A7.8 7.8 0 0012.1 4C7.6 4 4 7.5 4 12c0 1.4.4 2.8 1 4L4 20l4.2-1.1c1.2.6 2.5 1 3.9 1 4.4 0 8-3.5 8-8 0-2.1-.9-4.1-2.5-5.6zm-5.5 12.3c-1.2 0-2.4-.3-3.4-.9l-.2-.1-2.5.7.7-2.4-.2-.2a6.4 6.4 0 01-1-3.4c0-3.6 2.9-6.5 6.6-6.5 1.8 0 3.4.7 4.6 1.9a6.4 6.4 0 012 4.6c0 3.6-3 6.5-6.6 6.5zm3.6-4.9c-.2-.1-1.2-.6-1.4-.7-.2-.1-.3-.1-.5.1-.1.2-.5.7-.6.8-.1.1-.2.2-.4.1-.2-.1-.8-.3-1.6-1-.6-.5-1-1.2-1.1-1.4-.1-.2 0-.3.1-.4l.3-.4c.1-.1.1-.2.2-.3.1-.1 0-.2 0-.3 0-.1-.5-1.2-.7-1.6-.2-.4-.4-.4-.5-.4h-.4c-.1 0-.3.1-.5.3-.2.2-.6.6-.6 1.4 0 .8.6 1.6.7 1.7.1.1 1.2 1.9 3 2.6 1.8.7 1.8.5 2.1.4.3-.1 1.2-.5 1.3-1 .2-.5.2-.9.1-1z" />
    </svg>
  );
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-white text-[13px] font-bold tracking-wide mb-5 relative pb-2.5 after:content-[''] after:absolute after:bottom-0 after:right-0 after:w-5 after:h-[2px] after:bg-[var(--brass)] after:rounded-full">
      {children}
    </h3>
  );
}

function scrollToSearchSection() {
  const el = document.getElementById("search-section");
  if (!el) return;
  const headerOffset = 72;
  const y = el.getBoundingClientRect().top + window.scrollY - headerOffset;
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}

function FooterLinkList({ items }: { items: { href: string; label: string }[] }) {
  return (
    <ul className="space-y-3">
      {items.map((l) => {
        const isSearchHash = l.href.includes("#search-section");
        return (
          <li key={l.label}>
            <Link
              href={l.href}
              // جلوگیری از پرش اسکرول صفحه فعلی به بالا قبل از رفتن به مقصد
              scroll={false}
              onClick={(e) => {
                if (!isSearchHash) {
                  // برای صفحات دیگر: موقعیت فعلی را نگه دار تا انیمیشن پرش دیده نشود
                  // مقصد خودش از بالا شروع می‌شود (کامپوننت جدید)
                  return;
                }
                if (typeof window === "undefined") return;
                const path = window.location.pathname || "/";
                if (path !== "/" && path !== "") return;

                // اگر query فرق دارد (مثلاً ?city=kish) ناوبری عادی انجام شود
                try {
                  const target = new URL(l.href, window.location.origin);
                  const sameQuery =
                    target.searchParams.toString() ===
                    new URLSearchParams(window.location.search).toString();
                  if (!sameQuery) return;
                } catch {
                  /* ignore */
                }

                // همان صفحه + همان query → اسکرول اجباری (حتی اگر hash تکراری باشد)
                e.preventDefault();
                if (window.location.hash !== "#search-section") {
                  window.location.hash = "search-section";
                }
                requestAnimationFrame(() => scrollToSearchSection());
                setTimeout(scrollToSearchSection, 80);
              }}
              className={`text-[13px] text-[#b9c0c4]/80 hover:text-[var(--brass-light)] transition-colors${
                l.label === "خودروهای متناسب با بودجه شما" ? " whitespace-nowrap" : ""
              }`}
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** ---------- فقط موبایل (< sm) ---------- */

function AccordionItem({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-white/10">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 py-4 text-right"
      >
        <span className="text-white text-[14px] font-bold">{title}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-[#b9c0c4]/70 transition-transform duration-300 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="pb-5 pt-0.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function MobileFooter() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const toggle = (id: string) => setOpenId((cur) => (cur === id ? null : id));

  return (
    <div className="sm:hidden">
      {/* لوگو + معرفی کوتاه */}
      <div className="flex flex-col gap-3">
        <Link href="/" className="inline-flex items-baseline gap-0.5 w-fit">
          <span className="text-white text-[24px] font-extrabold tracking-tight">فری‌زل</span>
          <span className="text-[var(--brass)] text-[24px] font-extrabold">.</span>
        </Link>

        <div>
          <p
            className={`text-[13px] leading-[1.9] text-[#b9c0c4]/80 ${
              introOpen ? "" : "line-clamp-3"
            }`}
          >
            {INTRO_TEXT}
          </p>
          <button
            type="button"
            onClick={() => setIntroOpen((v) => !v)}
            className="mt-1 text-[12.5px] font-semibold text-[var(--brass-light)]"
          >
            {introOpen ? "نمایش کمتر" : "نمایش بیشتر"}
          </button>
        </div>

        <div className="inline-flex items-center gap-2 w-full text-[12px] text-white/90 bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--brass-light)] shrink-0" />
          شنبه تا چهارشنبه، از ساعت ۹ الی ۱۴ پاسخگوی شما هستیم.
        </div>
      </div>

      {/* آکاردئون لینک‌ها */}
      <div className="mt-6 border-t border-white/10">
        <AccordionItem id="buy" title="خرید" open={openId === "buy"} onToggle={toggle}>
          <FooterLinkList items={links.buy} />
        </AccordionItem>
        <AccordionItem id="sell" title="فروش" open={openId === "sell"} onToggle={toggle}>
          <FooterLinkList items={links.sell} />
        </AccordionItem>
        <AccordionItem id="zones" title="مناطق آزاد" open={openId === "zones"} onToggle={toggle}>
          <div className="grid grid-cols-2 gap-x-4">
            <FooterLinkList items={links.zones.slice(0, 6)} />
            <FooterLinkList items={links.zones.slice(6)} />
          </div>
        </AccordionItem>
        <AccordionItem id="company" title="فری‌زل" open={openId === "company"} onToggle={toggle}>
          <FooterLinkList items={links.company} />
        </AccordionItem>
      </div>

      {/* تماس + شبکه‌های اجتماعی */}
      <div className="mt-6 flex flex-col gap-4">
        <ul className="space-y-3 text-[13px]">
          <li>
            <a
              href="tel:+982191001234"
              className="inline-flex items-center gap-2 text-[#b9c0c4]/80 hover:text-[var(--brass-light)] transition-colors"
              dir="ltr"
            >
              <span>۰۲۱-۹۱۰۰۱۲۳۴</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="shrink-0 opacity-60"
                aria-hidden
              >
                <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
              </svg>
            </a>
          </li>
          <li>
            <a
              href="mailto:info@freezzle.ir"
              className="inline-flex items-center gap-2 text-[#b9c0c4]/80 hover:text-[var(--brass-light)] transition-colors"
              dir="ltr"
            >
              <span>info@freezzle.ir</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="shrink-0 opacity-60"
                aria-hidden
              >
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <path d="M22 6l-10 7L2 6" />
              </svg>
            </a>
          </li>
        </ul>

        <div className="flex items-center gap-2.5">
          {socials.map((s) => (
            <a
              key={s.type}
              href={s.href}
              aria-label={s.label}
              className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <SocialIcon type={s.type} />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Footer() {
  const year = new Date()
    .getFullYear()
    .toLocaleString("fa-IR", { useGrouping: false });

  return (
    <footer className="bg-[var(--ink)] text-[#b9c0c4] mt-16 max-sm:mt-10">
      <div className="max-w-[1180px] mx-auto px-6 pt-14 pb-12 max-sm:px-5 max-sm:pt-8 max-sm:pb-6">
        {/* موبایل */}
        <MobileFooter />

        {/* دسکتاپ / تبلت */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-y-12 gap-x-8 max-sm:hidden">
          {/* ستون ۱ — معرفی فری‌زل */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <Link href="/" className="inline-flex items-baseline gap-0.5 w-fit">
              <span className="text-white text-[26px] font-extrabold tracking-tight">
                فری‌زل
              </span>
              <span className="text-[var(--brass)] text-[26px] font-extrabold">.</span>
            </Link>

            <p className="text-[13.5px] leading-[1.9] max-w-[340px] text-[#b9c0c4]/80">
              {INTRO_TEXT}
            </p>

            <div className="inline-flex items-center gap-2 w-fit text-[12.5px] text-white/90 bg-white/5 border border-white/10 rounded-lg px-3.5 py-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--brass-light)] shrink-0" />
              شنبه تا چهارشنبه، از ساعت ۹ الی ۱۴ پاسخگوی شما هستیم.
            </div>

            {/* جای خالی برای نمادهای اعتماد (اینماد، ساماندهی و ...) — بعداً اضافه شود */}
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {/* 
                مثال بعد از اضافه کردن:
                <a href="..." target="_blank" rel="noopener noreferrer">
                  <img src="/badges/enamad.png" alt="اینماد" className="h-12 w-auto opacity-90 hover:opacity-100 transition-opacity" />
                </a>
                <a href="..." target="_blank" rel="noopener noreferrer">
                  <img src="/badges/samandehi.png" alt="ساماندهی" className="h-12 w-auto opacity-90 hover:opacity-100 transition-opacity" />
                </a>
                <a href="..." target="_blank" rel="noopener noreferrer">
                  <img src="/badges/ecunion.png" alt="اتحادیه کسب و کارهای مجازی" className="h-12 w-auto opacity-90 hover:opacity-100 transition-opacity" />
                </a>
              */}
            </div>
          </div>

          {/* ستون ۲ — خرید */}
          <div className="lg:col-span-2">
            <FooterHeading>خرید</FooterHeading>
            <FooterLinkList items={links.buy} />
          </div>

          {/* ستون ۳ — فروش */}
          <div className="lg:col-span-2">
            <FooterHeading>فروش</FooterHeading>
            <FooterLinkList items={links.sell} />
          </div>

          {/* ستون ۴ — مناطق آزاد (کمی فاصله از ستون تماس) */}
          <div className="lg:col-span-2 me-4">
            <FooterHeading>مناطق آزاد</FooterHeading>
            <div className="grid grid-cols-2 gap-x-4">
              <FooterLinkList items={links.zones.slice(0, 6)} />
              <FooterLinkList items={links.zones.slice(6)} />
            </div>
          </div>

          {/* ستون ۵ — تماس و اطلاعات (سمت چپ) */}
          <div className="lg:col-span-2 flex flex-col">
            <FooterHeading>تماس و اطلاعات</FooterHeading>

            <ul className="space-y-3 text-[13px] mb-6">
              <li>
                <a
                  href="tel:+982191001234"
                  className="inline-flex items-center gap-2 text-[#b9c0c4]/80 hover:text-[var(--brass-light)] transition-colors"
                  dir="ltr"
                >
                  <span>۰۲۱-۹۱۰۰۱۲۳۴</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="shrink-0 opacity-60"
                    aria-hidden
                  >
                    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
                  </svg>
                </a>
              </li>
              <li>
                <a
                  href="mailto:info@freezzle.ir"
                  className="inline-flex items-center gap-2 text-[#b9c0c4]/80 hover:text-[var(--brass-light)] transition-colors"
                  dir="ltr"
                >
                  <span>info@freezzle.ir</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="shrink-0 opacity-60"
                    aria-hidden
                  >
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <path d="M22 6l-10 7L2 6" />
                  </svg>
                </a>
              </li>
            </ul>

            <div className="pt-5 border-t border-white/10">
              <FooterLinkList items={links.company} />
            </div>

            {/* شبکه‌های اجتماعی */}
            <div className="flex items-center gap-2 mt-6">
              {socials.map((s) => (
                <a
                  key={s.type}
                  href={s.href}
                  aria-label={s.label}
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
                >
                  <SocialIcon type={s.type} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* نوار پایین */}
      <div className="border-t border-white/10">
        <div className="max-w-[1180px] mx-auto px-6 py-5 max-sm:px-5 max-sm:py-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 text-[12px] max-sm:text-[11.5px] text-[#b9c0c4]/60">
          <p className="text-center sm:text-right leading-6 max-w-[560px]">
            آگهی‌ها و آمار صرفاً جهت نمایش هستند. فری‌زل واسطه میان خریدار و فروشنده است و
            مسئولیت صحت آگهی‌ها بر عهده ثبت‌کننده آن می‌باشد.
          </p>
          <p className="shrink-0 whitespace-nowrap">© {year} فری‌زل. تمامی حقوق محفوظ است.</p>
        </div>
      </div>
    </footer>
  );
}
