"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import type { Banner } from "@/lib/adminConfig";
import {
  recordBannerClick,
  recordBannerImpression,
  SYSTEM_FALLBACK_BANNERS,
} from "@/lib/adminConfig";

type AdBannerProps = {
  title?: string;
  subtitle?: string;
  cta?: string;
  href?: string;
  variant?: 0 | 1 | 2;
  /** بنر تعریف‌شده از پنل ادمین یا سیستمی */
  banner?: Banner;
  /** تصویر مستقیم (اگر banner نباشد) */
  image?: string;
  onClick?: () => void;
};

/** استایل‌ها هم‌تراز با بنرهای سیستمی: ۰ مقایسه · ۱ سفارش · ۲ فروش */
const STYLE_VARIANTS = [
  {
    gradient: "from-[#EEF2FF] to-[#F3F4F1]",
    accent: "#4F46E5",
  },
  {
    gradient: "from-[#E8F5EC] to-[#F3F4F1]",
    accent: "var(--green)",
  },
  {
    gradient: "from-[#FFF5EB] to-[#F3F4F1]",
    accent: "var(--brass)",
  },
];

/** آدرس معتبر تصویر/ویدیو — placeholder و خالی رد می‌شود */
function isValidMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const u = url.trim();
  if (!u) return false;
  if (u === "https://..." || u === "http://..." || u.endsWith("://..."))
    return false;
  if (u.startsWith("http://") || u.startsWith("https://")) return true;
  if (u.startsWith("/") || u.startsWith("data:") || u.startsWith("blob:"))
    return true;
  return false;
}

function isInternalPath(link: string): boolean {
  return link.startsWith("/") && !link.startsWith("//");
}

function ArrowBadge({
  className = "",
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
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

/** آیکون کوچک کنار بنر متنی بر اساس نوع */
function BannerIcon({
  kind,
  color,
}: {
  kind: "compare" | "order" | "sell" | "default";
  color: string;
}) {
  if (kind === "compare") {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5">
        <rect x="3" y="4" width="7" height="16" rx="1.5" />
        <rect x="14" y="4" width="7" height="16" rx="1.5" />
      </svg>
    );
  }
  if (kind === "order") {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5">
        <path d="M12 3l1.5 4.5H18l-3.5 2.8 1.3 4.7L12 12.8 8.2 15l1.3-4.7L6 7.5h4.5L12 3z" />
        <path d="M4 19h16" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "sell") {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5">
        <path d="M3 17h18M5 17l2-7h10l2 7M8 10V7a1 1 0 011-1h6a1 1 0 011 1v3" />
        <circle cx="7.5" cy="17" r="1.5" />
        <circle cx="16.5" cy="17" r="1.5" />
      </svg>
    );
  }
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5">
      <path d="M3 17h18M5 17l2-7h10l2 7M8 10V7a1 1 0 011-1h6a1 1 0 011 1v3" />
      <circle cx="7.5" cy="17" r="1.5" />
      <circle cx="16.5" cy="17" r="1.5" />
    </svg>
  );
}

function resolveContent(
  banner: Banner | undefined,
  title?: string,
  subtitle?: string,
  cta?: string,
  href?: string,
  variant = 0
) {
  const styleIdx =
    banner && typeof banner.order === "number"
      ? Math.abs(banner.order) % 3
      : variant % 3;
  const style = STYLE_VARIANTS[styleIdx];
  const fallback =
    SYSTEM_FALLBACK_BANNERS[styleIdx] || SYSTEM_FALLBACK_BANNERS[0];

  const t = (banner?.title || title || "").trim() || fallback.title;
  const s =
    (banner?.subtitle || subtitle || "").trim() ||
    (banner?.title && !banner.isSystem ? "" : fallback.subtitle || "");
  const c =
    (banner?.cta || cta || "").trim() ||
    (banner?.title && !banner.isSystem ? "مشاهده" : fallback.cta || "");
  const link =
    (banner?.link || href || "").trim() || fallback.link || "#";

  let iconKind: "compare" | "order" | "sell" | "default" = "default";
  if (banner?.isSystem || (!banner && !title)) {
    if (styleIdx === 0 || link.includes("compare")) iconKind = "compare";
    else if (styleIdx === 1 || link.includes("order")) iconKind = "order";
    else if (
      styleIdx === 2 ||
      link.includes("dealers") ||
      link.includes("panel")
    )
      iconKind = "sell";
  } else if (link.includes("compare")) iconKind = "compare";
  else if (link.includes("order")) iconKind = "order";
  else if (
    link.includes("dealers") ||
    link.includes("panel") ||
    link.includes("sell")
  )
    iconKind = "sell";

  return { styleIdx, style, t, s, c, link, iconKind };
}

export default function AdBanner({
  title,
  subtitle,
  cta,
  href = "#",
  variant = 0,
  banner,
  image,
  onClick,
}: AdBannerProps) {
  const [mediaFailed, setMediaFailed] = useState(false);
  const rootRef = useRef<HTMLAnchorElement | null>(null);
  const impressedRef = useRef(false);

  const { styleIdx, style, t, s, c, link, iconKind } = resolveContent(
    banner,
    title,
    subtitle,
    cta,
    href,
    variant
  );

  const rawImg = (banner?.image || image || "").trim();
  const hasValidMedia = isValidMediaUrl(rawImg) && !mediaFailed;

  const wantsMedia =
    !banner ||
    banner.type === "image" ||
    banner.type === "video" ||
    !!rawImg;

  const showFullMedia =
    hasValidMedia &&
    wantsMedia &&
    banner &&
    (banner.type === "image" || banner.type === "video");

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !banner?.id || banner.isSystem || impressedRef.current) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            if (impressedRef.current) return;
            impressedRef.current = true;
            try {
              recordBannerImpression(banner.id);
            } catch {
              /* ignore */
            }
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: [0.5] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [banner?.id, banner?.isSystem]);

  function handleClick(e: React.MouseEvent) {
    if (banner?.id && !banner.isSystem) {
      try {
        recordBannerClick(banner.id);
      } catch {
        /* ignore */
      }
    }
    onClick?.();
    if (!link || link === "#") {
      e.preventDefault();
    }
  }

  const external = link.startsWith("http");
  const internal = isInternalPath(link);

  const sharedClassMedia =
    "block overflow-hidden rounded-[14px] border border-[var(--line)] hover:shadow-md transition-shadow max-sm:transition-transform max-sm:active:scale-[0.99] bg-[var(--card)]";
  const sharedClassText = `flex items-center gap-5 md:gap-8 rounded-[14px] border border-[var(--line)] bg-gradient-to-l ${style.gradient} overflow-hidden px-5 py-4 md:px-7 md:py-5 hover:shadow-md transition-shadow max-sm:transition-transform max-sm:active:scale-[0.99] max-sm:gap-3 max-sm:px-3.5 max-sm:py-3`;

  const mediaInner =
    showFullMedia && banner ? (
      banner.type === "video" ? (
        <video
          src={rawImg}
          className="w-full max-h-[160px] md:max-h-[200px] max-sm:max-h-[130px] object-cover"
          muted
          playsInline
          autoPlay
          loop
          preload="metadata"
          onError={() => setMediaFailed(true)}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={rawImg}
          alt={banner.alt || banner.title || t}
          className="w-full max-h-[160px] md:max-h-[200px] max-sm:max-h-[130px] object-cover min-h-[80px]"
          onError={() => setMediaFailed(true)}
        />
      )
    ) : null;

  const textInner = (
    <>
      <div
        className="w-[100px] h-[72px] md:w-[140px] md:h-[90px] max-sm:w-[76px] max-sm:h-[60px] shrink-0 rounded-xl flex items-center justify-center overflow-hidden"
        style={{
          background: hasValidMedia
            ? undefined
            : `linear-gradient(135deg, ${style.accent}22, ${style.accent}44)`,
        }}
      >
        {hasValidMedia ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={rawImg}
            alt={banner?.alt || t}
            className="w-full h-full object-cover"
            onError={() => setMediaFailed(true)}
          />
        ) : (
          <BannerIcon kind={iconKind} color={style.accent} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="text-[15px] md:text-[17px] max-sm:text-[14px] max-sm:line-clamp-2 font-bold text-[var(--text)] leading-snug">
          {t}
        </h3>
        {s ? (
          <p className="mt-1 text-[13px] max-sm:text-[12px] max-sm:line-clamp-2 text-[var(--muted)] leading-relaxed">
            {s}
          </p>
        ) : null}
      </div>
      {c ? (
        <span
          className="shrink-0 hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-[13.5px] font-semibold"
          style={{ background: style.accent }}
        >
          <span>{c}</span>
          <ArrowBadge className="shrink-0 opacity-95" color="#fff" />
        </span>
      ) : null}
      {c ? (
        <span
          className="shrink-0 sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-full"
          style={{ background: style.accent }}
          aria-hidden
        >
          <ArrowBadge className="shrink-0" color="#fff" />
        </span>
      ) : null}
    </>
  );

  /* بنر تصویری / ویدیویی تمام‌عرض */
  if (showFullMedia && banner) {
    if (internal) {
      return (
        <Link
          ref={rootRef}
          href={link}
          onClick={handleClick}
          className={sharedClassMedia}
          data-banner-id={banner.id}
        >
          {mediaInner}
        </Link>
      );
    }
    return (
      <a
        ref={rootRef}
        href={link}
        onClick={handleClick}
        className={sharedClassMedia}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        data-banner-id={banner.id}
      >
        {mediaInner}
      </a>
    );
  }

  /* بنر متنی */
  if (internal) {
    return (
      <Link
        ref={rootRef}
        href={link}
        onClick={handleClick}
        className={sharedClassText}
        data-banner-id={banner?.id}
      >
        {textInner}
      </Link>
    );
  }

  return (
    <a
      ref={rootRef}
      href={link}
      onClick={handleClick}
      className={sharedClassText}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      data-banner-id={banner?.id}
    >
      {textInner}
    </a>
  );
}
