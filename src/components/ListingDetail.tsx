"use client";

import { useMemo, useState, useRef, useCallback, useEffect, useLayoutEffect } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { clearListScrollPosition } from "@/components/ListingCard";

/** اسکرول صفحه جزئیات — وقتی از آگهی مشابه برمی‌گردی همان‌جا باشی */
const DETAIL_SCROLL_KEY = "freezzle_detail_scroll";

function saveDetailScroll(listingId: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      DETAIL_SCROLL_KEY,
      JSON.stringify({ id: String(listingId), y: window.scrollY })
    );
  } catch {
    /* ignore */
  }
}

function restoreDetailScroll(listingId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(DETAIL_SCROLL_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw) as { id?: string; y?: number };
    if (!data || String(data.id) !== String(listingId)) return false;
    if (typeof data.y !== "number") return false;
    sessionStorage.removeItem(DETAIL_SCROLL_KEY);
    const y = Math.max(0, data.y);

    // اسکرول فوری بدون مخفی‌کردن صفحه (opacity باعث لگ می‌شد)
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.scrollBehavior;
    const prevBody = body.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    body.style.scrollBehavior = "auto";

    const apply = () => {
      window.scrollTo({ top: y, left: 0, behavior: "instant" as ScrollBehavior });
      window.scrollTo(0, y);
    };
    apply();
    requestAnimationFrame(() => {
      apply();
      html.style.scrollBehavior = prevHtml;
      body.style.scrollBehavior = prevBody;
    });
    return true;
  } catch {
    return false;
  }
}
import type { Listing } from "@/lib/listings";
import { listings } from "@/lib/listings";
import { getAutoFillFromDb } from "@/lib/carSpecs";
import { bodyTypeLabel } from "@/lib/bodyTypes";
import {
  mergeWithStaticListings,
  getActiveListingsForDealer,
} from "@/lib/myListingsPublic";
import {
  isFavorite,
  toggleFavorite,
  recordView,
  subscribeStore,
} from "@/lib/panelStore";

import { loginWithPhone, getStoredPhone, getStoredDealer } from "@/components/AuthModal";
import ChatModal, { isChatEnabled } from "@/components/ChatModal";
import { resolveCardTarget } from "@/lib/cardTarget";
import { listingContactActions } from "@/lib/listingActions";
import {
  descriptionParagraphs,
  formatMileageLabel,
  legacyCarFavoritePriceFields,
  type LegacyCarDetail,
} from "@/lib/legacyCarDetailModel";


const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const AUTH_KEY = "freezzle_user_phone";

const toEnglishDigits = (str: string) =>
  str.replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString());

const onlyNumbers = (str: string) => toEnglishDigits(str).replace(/\D/g, "");

const isValidIranianMobile = (phone: string) =>
  /^09\d{9}$/.test(onlyNumbers(phone));

/** شماره واقعی فروشنده — فقط از آگهی یا پنل (شماره ساختگی نداریم) — دقیقاً مثل ListingCard */
function resolveSellerPhone(listing: Listing): string {
  const anyListing = listing as Listing & {
    phone?: string;
    mobile?: string;
    sellerPhone?: string;
    sellerMobile?: string;
    contactPhone?: string;
  };
  const candidates = [
    anyListing.phone,
    anyListing.mobile,
    anyListing.sellerPhone,
    anyListing.sellerMobile,
    anyListing.contactPhone,
  ];
  for (const c of candidates) {
    if (c && isValidIranianMobile(String(c))) {
      return onlyNumbers(String(c));
    }
  }

  // اگر آگهی کاربر باشد و فیلد phone روی آبجکت نبود، از localStorage بخوان (مثل mergeWithStaticListings)
  try {
    if (typeof window !== "undefined" && String(listing.id).startsWith("my-")) {
      const raw = localStorage.getItem("freezzle_my_listings");
      if (raw) {
        const list = JSON.parse(raw) as Array<{
          id: string;
          phone?: string;
          mobile?: string;
          sellerPhone?: string;
          contactPhone?: string;
        }>;
        if (Array.isArray(list)) {
          const found = list.find((l) => l.id === listing.id);
          if (found) {
            const fromStored = [
              found.phone,
              found.mobile,
              found.sellerPhone,
              found.contactPhone,
            ];
            for (const c of fromStored) {
              if (c && isValidIranianMobile(String(c))) {
                return onlyNumbers(String(c));
              }
            }
          }
        }
      }
    }
  } catch {
    /* ignore */
  }

  try {
    const dealer = getStoredDealer();
    if (dealer?.mobile && isValidIranianMobile(dealer.mobile)) {
      return onlyNumbers(dealer.mobile);
    }
  } catch {
    /* ignore */
  }

  return "";
}

const PHOTO_GRADIENTS = [
  "linear-gradient(160deg, #2B313B 0%, #14171C 75%)",
  "linear-gradient(160deg, #1B3A32 0%, #0E4034 75%)",
  "linear-gradient(160deg, #3A3228 0%, #1B1814 75%)",
  "linear-gradient(160deg, #2A3340 0%, #151A22 75%)",
  "linear-gradient(160deg, #3B2B2B 0%, #1C1414 75%)",
  "linear-gradient(160deg, #243040 0%, #121820 75%)",
];

function CarSilhouette({ variant = 0 }: { variant?: number }) {
  const v = Number.isFinite(variant) ? variant : 0;
  const opacity = 0.85 + (v % 3) * 0.05;
  return (
    <svg
      viewBox="0 0 200 100"
      className="w-[55%] max-w-[280px] transition-opacity duration-300"
      style={{ opacity }}
      fill="none"
      stroke="#C08A3E"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {v % 3 === 0 && (
        <>
          <path d="M20 68h160" />
          <path d="M30 68V48l20-22h70l30 18 20 4v20" />
          <path d="M50 46h60l18 14H55z" />
          <circle cx="55" cy="70" r="12" />
          <circle cx="55" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
          <circle cx="145" cy="70" r="12" />
          <circle cx="145" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
        </>
      )}
      {v % 3 === 1 && (
        <>
          <path d="M18 68h164" />
          <path d="M28 68V45l18-18h80l28 14 18 4v23" />
          <path d="M48 45h70l20 12H52z" />
          <circle cx="52" cy="70" r="12" />
          <circle cx="52" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
          <circle cx="148" cy="70" r="12" />
          <circle cx="148" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
        </>
      )}
      {v % 3 === 2 && (
        <>
          <path d="M22 68h156" />
          <path d="M32 68V50l22-20h60l32 16 16 4v18" />
          <path d="M52 48h55l16 12H56z" />
          <circle cx="58" cy="70" r="12" />
          <circle cx="58" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
          <circle cx="142" cy="70" r="12" />
          <circle cx="142" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
        </>
      )}
    </svg>
  );
}

function buildDetails(listing: Listing) {
  const seed = Number(String(listing.id).replace(/\D/g, "")) || 1;
  const colors = ["مشکی", "سفید", "نقره‌ای", "خاکستری", "آبی تیره", "سفید مرواریدی"];
  const interiors = ["مشکی چرم", "بژ چرم", "طوسی پارچه", "قهوه‌ای چرم"];
  const wheelSizes = ["۱۷ اینچ", "۱۸ اینچ", "۱۹ اینچ", "۲۰ اینچ", "۲۱ اینچ"];

  // مشخصات واقعی از دیتابیس (بر اساس برند / مدل / سال)
  const db = getAutoFillFromDb(listing.brand, listing.model, undefined, listing.year) || {};

  const engine = db.engine || (listing.brandId === "tesla" || listing.brandId === "byd" ? "برقی" : "—");
  const engineShort = engine.replace(/\s*توربو.*$/, "").replace(/\s*V\d.*$/, "").trim() || engine;
  const cylinders = db.cylinders || (db.fuel === "برقی" || engine === "برقی" ? "—" : "—");
  const fuel = db.fuel || (listing.brandId === "tesla" || listing.brandId === "byd" ? "برقی" : "بنزین");
  const transmission = db.gear || "اتوماتیک";
  const drive =
    db.drive ||
    (listing.bodyType === "suv" || listing.bodyType === "crossover" ? "چهارچرخ‌محرک" : "جلو");
  const doors = db.doors || (listing.bodyType === "coupe" || listing.bodyType === "hatchback" ? "۲" : "۴");
  const seating = db.seating || (listing.bodyType === "suv" ? "۷" : "۵");
  const hp = db.hp ? `${db.hp} اسب بخار`.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : "—";
  const torque = db.torque
    ? `${db.torque} نیوتن‌متر`.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
    : "—";
  const trim = (db as { trim?: string }).trim || (db.trims && db.trims[0]) || listing.model;

  const featurePool = [
    "دوربین ۳۶۰ درجه",
    "سانروف پانوراما",
    "صندلی چرم حافظه‌دار",
    "سیستم صوتی پریمیوم",
    "کروز کنترل تطبیقی",
    "هشدار نقطه کور",
    "شارژ بی‌سیم",
    "هدآپ دیسپلی",
    "سنسور پارک جلو و عقب",
    "کلید هوشمند و استارت دکمه‌ای",
    "سیستم ناوبری",
    "پشتیبانی Android Auto / CarPlay",
    "ترمز اضطراری خودکار",
    "نورپردازی داخلی",
    "آینه تاشو برقی",
    "سیستم تهویه اتوماتیک",
    "صندلی برقی راننده",
    "کنترل پایداری",
    "ایربگ جلو و جانبی",
    "سنسور باران",
  ];

  // امکانات فقط همان‌هایی که کاربر انتخاب کرده؛ مصنوعی فقط برای آگهی استاتیک
  const features =
    listing.features && listing.features.length > 0
      ? listing.features
      : listing.id.startsWith("my-")
        ? []
        : db.features && db.features.length > 0
          ? db.features
          : featurePool
              .slice(seed % 4, (seed % 4) + 8 + (listing.premium ? 4 : 0))
              .concat(
                listing.premium
                  ? ["گارانتی تمدیدشده", "سرویس‌های دوره‌ای انجام‌شده"]
                  : []
              );

  // استخراج وضعیت بدنه از متن توضیحات (آگهی‌های قدیمی‌تر)
  const bodyFromDesc = (() => {
    const raw = listing.description || "";
    const m = raw.match(/وضعیت بدنه:\s*([^\n]+)/);
    return m ? m[1].trim() : "";
  })();

  // فقط متن واقعی کاربر — بدون متن پیش‌فرض و خطوط سیستمی
  const desc: string[] = listing.description?.trim()
    ? listing.description
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .filter(
          (s) =>
            !s.startsWith("عنوان:") &&
            !s.startsWith("وضعیت بدنه:") &&
            !s.startsWith("قیمت:")
        )
    : [];

  // وضعیت بدنه از فیلد جدا یا از داخل توضیحات؛ مصنوعی فقط برای آگهی استاتیک
  const bodyCondition =
    listing.bodyCondition?.trim() ||
    bodyFromDesc ||
    (listing.id.startsWith("my-")
      ? ""
      : listing.premium
        ? "سالم و بدون رنگ"
        : [
            "سالم و بدون رنگ",
            "صافکاری بدون رنگ",
            "یک لکه رنگ",
            "خط و خش جزئی",
            "دو لکه رنگ",
          ][seed % 5]);

  const isUserListing = listing.id.startsWith("my-");

  // رنگ: مقدار ثبت‌شده اولویت دارد؛ مصنوعی فقط برای آگهی استاتیک بدون رنگ
  const realColor = (listing.color || "").trim();
  const color =
    realColor || (isUserListing ? "—" : colors[seed % colors.length]);

  /**
   * مشخصات فنی (سوخت، موتور، گیربکس، رانش، سیلندر، قدرت، گشتاور، درب، سرنشین):
   * ۱) مقدار ذخیره‌شده روی آگهی = همان چیزی که کاربر در فرم دیده یا دستی عوض کرده
   * ۲) اگر خالی بود → پرشدن خودکار از دیتابیس بر اساس برند/مدل/سال (مثل فرم ثبت)
   */
  const realEngine = (listing.engine || "").trim();
  const realFuel = (listing.fuel || "").trim();
  const realTransmission = (listing.transmission || "").trim();
  const realDrive = (listing.drive || "").trim();
  const realCylinders =
    listing.cylinders != null ? String(listing.cylinders).trim() : "";
  const realHp = listing.hp != null ? String(listing.hp).trim() : "";
  const realTorque =
    listing.torque != null ? String(listing.torque).trim() : "";
  const realDoors = listing.doors != null ? String(listing.doors).trim() : "";
  const realSeating =
    listing.seating != null ? String(listing.seating).trim() : "";
  const realTrim = (listing.trim || "").trim();

  const finalEngine = realEngine || engine;
  const finalEngineShort =
    finalEngine.replace(/\s*توربو.*$/, "").replace(/\s*V\d.*$/, "").trim() ||
    finalEngine;
  const finalFuel = realFuel || fuel;
  const finalTransmission = realTransmission || transmission;
  const finalDrive = realDrive || drive;
  const finalCylinders = realCylinders || String(cylinders);

  const formatHp = (v: string) => {
    if (!v) return "";
    if (/اسب|hp/i.test(v)) {
      return v.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    }
    const n = v.replace(/[^\d]/g, "");
    if (!n) return v;
    return `${n} اسب بخار`.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  };
  const formatTorque = (v: string) => {
    if (!v) return "";
    if (/نیوتن|nm/i.test(v)) {
      return v.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    }
    const n = v.replace(/[^\d]/g, "");
    if (!n) return v;
    return `${n} نیوتن‌متر`.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  };

  const finalHp = realHp ? formatHp(realHp) : hp;
  const finalTorque = realTorque ? formatTorque(realTorque) : torque;
  const finalDoors = realDoors || String(doors);
  const finalSeating = realSeating || String(seating);
  // تریم: مقدار ثبت‌شده؛ اگر خالی → تریم دیتابیس یا مدل (مثل فرم)
  const finalTrim = realTrim || trim || listing.model;

  return {
    trim: finalTrim,
    color,
    interior: interiors[seed % interiors.length],
    engine: finalEngine,
    engineShort: finalEngineShort,
    cylinders: String(finalCylinders).replace(
      /\d/g,
      (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]
    ),
    hp: finalHp,
    torque: finalTorque,
    transmission: finalTransmission,
    drive: finalDrive,
    vehicleType: bodyTypeLabel(listing.bodyType),
    doors: String(finalDoors).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]),
    seating: String(finalSeating).replace(
      /\d/g,
      (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]
    ),
    fuel: finalFuel,
    wheel: wheelSizes[seed % wheelSizes.length],
    features,
    desc,
    photoCount:
      listing.images && listing.images.length > 0
        ? listing.images.length
        : listing.premium
          ? 8
          : 4 + (seed % 4),
    images: listing.images && listing.images.length > 0 ? listing.images : null,
    bodyCondition,
    regional: listing.regional || "",
  };
}

/**
 * API mode of the legacy page (P4-VEHICLE-VIEW-02).
 *
 * Only backend-provided data is returned. Nothing is read from `carSpecs.ts`
 * and no colour, interior, wheel, body-condition, feature or photo-count value
 * is generated, so an absent field stays absent and the UI hides or blanks it.
 */
function buildApiDetails(api: LegacyCarDetail | undefined) {
  return {
    trim: "",
    color: api?.color ?? "",
    interior: "",
    engine: "",
    engineShort: "",
    cylinders: "",
    hp: "",
    torque: "",
    transmission: api?.transmissionLabel ?? "",
    drive: "",
    vehicleType: api?.bodyTypeName ?? "",
    doors: "",
    seating: "",
    fuel: api?.fuelLabel ?? "",
    wheel: "",
    features: [] as string[],
    desc: api ? descriptionParagraphs(api.description) : [],
    photoCount: api?.media.length ?? 0,
    images: api && api.media.length > 0 ? api.media : null,
    bodyCondition: "",
    regional: "",
  };
}

type ListingDetailProps = {
  listing: Listing;
  /** Backend detail of an API listing; local rows never pass one. */
  api?: LegacyCarDetail;
  /** Overrides the back target resolved from `?from=` (favorites origins). */
  backHref?: string;
  backLabel?: string;
};


function resolveDealerInfo(username?: string): {
  name?: string;
  address?: string;
  avatar?: string | null;
  freeZone?: string;
  province?: string;
  city?: string;
  locationLabel?: string;
  slug?: string;
  publicPath?: string;
} {
  if (!username || typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("freezzle_dealers_db");
    if (!raw) return {};
    const list = JSON.parse(raw) as {
      username?: string;
      slug?: string;
      exhibitionNameLatin?: string;
      exhibitionName?: string;
      address?: string;
      avatar?: string | null;
      freeZone?: string;
      province?: string;
      city?: string;
    }[];
    if (!Array.isArray(list)) return {};
    const u = username.toLowerCase();
    const found = list.find(
      (d) => String(d.username || "").toLowerCase() === u
    );
    if (!found) return {};
    const slug =
      (found.slug || found.exhibitionNameLatin || found.username || "")
        .toString()
        .trim()
        .toLowerCase()
        .replace(/[\u0600-\u06FF]/g, "")
        .replace(/[^a-z0-9\s-_]/g, "")
        .replace(/[\s_]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || undefined;
    const city = found.city?.trim() || "";
    const province = found.province?.trim() || "";
    const locationLabel =
      city && province
        ? `${city}، ${province}`
        : city ||
          province ||
          (found.freeZone?.trim()
            ? `منطقه آزاد ${found.freeZone.trim()}`
            : undefined);
    return {
      name: found.exhibitionName?.trim() || undefined,
      address: found.address?.trim() || undefined,
      avatar: found.avatar || null,
      freeZone: found.freeZone?.trim() || undefined,
      province: province || undefined,
      city: city || undefined,
      locationLabel,
      slug,
      publicPath: slug ? `/dealer/${encodeURIComponent(slug)}` : undefined,
    };
  } catch {
    return {};
  }
}

function shortAddress(addr: string, max = 32): string {
  const t = addr.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  const base = sp > 12 ? cut.slice(0, sp) : cut;
  return base + "…";
}

function DealerBelowActions({
  dealerUsername,
  dealerName,
}: {
  dealerUsername?: string;
  dealerName?: string;
}) {
  const info = resolveDealerInfo(dealerUsername);
  const name = info.name || dealerName || "نمایشگاه";
  const addrRaw =
    info.address || info.locationLabel || "";
  const addr = addrRaw ? shortAddress(addrRaw) : "";
  const href =
    info.publicPath ||
    (dealerUsername
      ? `/dealer/${encodeURIComponent(dealerUsername)}`
      : undefined);
  const initial = name.charAt(0) || "ن";

  const body = (
    <div className="flex items-center gap-3.5 w-full">
      <div className="relative shrink-0">
        <div className="w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] rounded-full overflow-hidden bg-gradient-to-br from-[var(--ink)] to-[#2B313B] flex items-center justify-center shadow-md ring-2 ring-[var(--green)]/25">
          {info.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={info.avatar}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-white text-[20px] font-black tracking-tight">
              {initial}
            </span>
          )}
        </div>
        <span className="absolute -bottom-0.5 -start-0.5 w-[18px] h-[18px] rounded-full bg-white flex items-center justify-center shadow-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="10" fill="#1a73e8" />
            <path
              d="M7.5 12.5l3 3 6-6.5"
              stroke="#fff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <div className="flex-1 min-w-0 text-start">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[15px] sm:text-[16px] font-extrabold text-[var(--text)] truncate">
            {name}
          </span>
          <span className="inline-flex items-center text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-[var(--green-pale)] text-[var(--green-text)] border border-[var(--green)]/20">
            نمایشگاه
          </span>
        </div>
        {addr ? (
          <p className="mt-1 text-[12.5px] text-[var(--muted)] truncate leading-6">
            {addr}
          </p>
        ) : (
          <p className="mt-1 text-[12.5px] text-[var(--muted)] leading-6">
            نمایشگاه تأییدشده در فری‌زل
          </p>
        )}
      </div>

      <div className="shrink-0 flex items-center gap-1 text-[var(--muted)]">
        <span className="hidden sm:inline text-[12px] font-semibold text-[var(--green-text)]">
          مشاهده
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden
        >
          <path
            d="M15 6l-6 6 6 6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );

  return (
    <section className="py-6 border-b border-[var(--line)]">
      <h2 className="text-[13px] font-bold text-[var(--muted)] mb-3 tracking-wide">
        فروشنده
      </h2>
      {href ? (
        <Link
          href={href}
          scroll={true}
          onClick={() => clearListScrollPosition()}
          className="block w-full rounded-2xl border border-[var(--line)] bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-[var(--green)]/35 hover:shadow-[0_4px_16px_rgba(14,64,52,0.08)] transition-all"
        >
          {body}
        </Link>
      ) : (
        <div className="block w-full rounded-2xl border border-[var(--line)] bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          {body}
        </div>
      )}
    </section>
  );
}


function SimilarCard({
  item,
  fromDealer,
  currentListingId,
}: {
  item: Listing;
  fromDealer?: string | null;
  /** آگهی فعلی — اسکرول همین صفحه قبل از رفتن به مشابه ذخیره می‌شود */
  currentListingId?: string;
}) {
  const itemSeed = Number(String(item.id).replace(/\D/g, "")) || 1;
  const itemBg = PHOTO_GRADIENTS[itemSeed % PHOTO_GRADIENTS.length];
  const imgs =
    item.images && item.images.length > 0 ? item.images : null;
  const [photo, setPhoto] = useState(0);
  const [saved, setSaved] = useState(false);
  /** Source-aware: an API similar row opens `/car/<slug>`, never a UUID. */
  const target = resolveCardTarget(item, fromDealer ?? undefined);

  useEffect(() => {
    setSaved(isFavorite(item.id));
    return subscribeStore(() => setSaved(isFavorite(item.id)));
  }, [item.id]);

  const count = imgs ? imgs.length : 1;

  const onSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = toggleFavorite({
      id: item.id,
      title: `${item.brand} ${item.model}`,
      brand: item.brand,
      model: item.model,
      year: item.year,
      price: item.price,
      km: item.km,
      cityLabel: item.cityLabel,
      bodyType: item.bodyType,
      premium: item.premium,
      images: imgs ? imgs.slice(0, 3) : undefined,
    });
    setSaved(next);
  };

  const go = (e: React.MouseEvent, dir: 1 | -1) => {
    e.preventDefault();
    e.stopPropagation();
    if (!imgs || imgs.length < 2) return;
    setPhoto((i) => (i + dir + imgs.length) % imgs.length);
  };

  if (!target.href) return null;

  return (
    <Link
      href={target.href}
      scroll={true}
      onClick={() => {
        if (currentListingId) saveDetailScroll(currentListingId);
      }}
      className="snap-start shrink-0 w-[280px] md:w-[300px] bg-white border border-[var(--line)] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_10px_28px_rgba(20,23,28,0.1)] hover:border-[var(--green)]/25 hover:-translate-y-0.5 transition-all duration-200 group/card"
    >
      <div
        className="aspect-[4/3] relative overflow-hidden bg-[#e8e9e6]"
        style={imgs ? undefined : { background: itemBg }}
      >
        {imgs ? (
          <img
            src={imgs[photo % imgs.length]}
            alt={`${item.brand} ${item.model}`}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <CarSilhouette variant={itemSeed} />
          </div>
        )}

        {/* بج */}
        {item.isDealer ? (
          <span className="absolute top-2.5 end-2.5 z-10 text-[10px] font-bold bg-[#6B4EFF] text-white px-2 py-0.5 rounded-md shadow-sm">
            نمایشگاه
          </span>
        ) : item.vip ? (
          <span className="absolute top-2.5 end-2.5 z-10 text-[10px] font-bold bg-[#5b9bb8] text-white px-2 py-0.5 rounded-md shadow-sm">
            VIP
          </span>
        ) : item.premium ? (
          <span className="absolute top-2.5 end-2.5 z-10 text-[10px] font-bold bg-[var(--brass)] text-white px-2 py-0.5 rounded-md shadow-sm">
            ویژه
          </span>
        ) : null}

        {/* ذخیره */}
        <button
          type="button"
          onClick={onSave}
          className={`absolute top-2.5 start-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
            saved
              ? "bg-[var(--brass)] text-white"
              : "bg-black/45 text-white hover:bg-black/60"
          }`}
          aria-label="ذخیره"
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
        </button>

        {/* ورق عکس */}
        {imgs && imgs.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => go(e, -1)}
              className="absolute start-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/40 text-white flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity"
              aria-label="قبلی"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => go(e, 1)}
              className="absolute end-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/40 text-white flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity"
              aria-label="بعدی"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
            <div className="absolute bottom-2 inset-x-0 z-10 flex justify-center gap-1">
              {imgs.slice(0, 5).map((_, i) => (
                <span
                  key={i}
                  className={`w-1.5 h-1.5 rounded-full ${
                    i === photo % Math.min(imgs.length, 5)
                      ? "bg-white"
                      : "bg-white/40"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="p-3.5 space-y-2">
        {/* قیمت اول — بدون خط جداکننده */}
        <div>
          {item.priceCurrency === "negotiable" || item.price <= 0 ? (
            <span className="text-[17px] font-extrabold tracking-tight text-[var(--text)]">
              توافقی
            </span>
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-[17px] font-extrabold tracking-tight text-[var(--text)]">
                {toFa(item.price.toLocaleString("en-US"))}
              </span>
              <span className="text-[12px] font-medium text-[var(--muted)]">
                تومان
              </span>
            </div>
          )}
        </div>

        <div className="text-[14px] font-bold text-[var(--text)] truncate leading-snug">
          {item.brand}{" "}
          <span className="text-[var(--muted)] font-semibold">·</span>{" "}
          {item.model}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            {toFa(item.year)}
          </span>
          <span className="inline-flex items-center gap-1">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
              <path d="M4 15a8 8 0 1 1 16 0" />
              <path d="M12 15l3-4" />
            </svg>
            {item.km <= 0
              ? "صفر کیلومتر"
              : `${toFa(item.km.toLocaleString("en-US"))} کیلومتر`}
          </span>
        </div>
        {item.cityLabel ? (
          <div className="inline-flex items-center gap-1 text-[12px] text-[var(--muted)] truncate max-w-full">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
              <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <span className="truncate">{item.cityLabel}</span>
          </div>
        ) : null}
      </div>
    </Link>
  );
}

export default function ListingDetail({
  listing,
  api,
  backHref: backHrefProp,
  backLabel: backLabelProp,
}: ListingDetailProps) {
  /** API rows are backend data: no fabricated fallback may run below. */
  const apiMode = listing.source === "api";
  const searchParams = useSearchParams();
  const router = useRouter();
  const fromParam = searchParams.get("from")?.trim() || "";
  /** پنل کاربر عادی */
  const fromUserPanel = fromParam === "panel";
  /** پنل نمایشگاه — بازگشت به لیست آگهی‌های نمایشگاه */
  const fromDealerPanel = fromParam === "dealer-panel";
  /** تب مقصد بازگشت به پنل نمایشگاه (مثلاً از چت → پیام‌ها) */
  const dealerBackTab =
    searchParams.get("backTab")?.trim() === "messages" ? "messages" : "listings";
  /** شناسه گفتگوی چت — برای برگشت به همان گفتگو (فقط وقتی از پیام‌ها آمده) */
  const dealerBackConv = searchParams.get("backConv")?.trim() || "";
  const dealerBackUrl =
    `/panel/dealer?tab=${dealerBackTab}` +
    (dealerBackTab === "messages" && dealerBackConv
      ? `&conv=${encodeURIComponent(dealerBackConv)}`
      : "");
  const fromPanel = fromUserPanel || fromDealerPanel;
  /** اگر از صفحه اختصاصی نمایشگاه آمده باشد → مشابه فقط از همان نمایشگاه */
  const fromDealer = searchParams.get("dealer")?.trim() || null;
  const localBackHref = fromDealerPanel
    ? dealerBackUrl
    : fromUserPanel
      ? "/panel?tab=listings"
      : fromDealer
        ? `/dealer/${encodeURIComponent(fromDealer)}`
        : "/";
  const localBackLabel = fromPanel
    ? "بازگشت به پنل"
    : fromDealer
      ? "بازگشت به نمایشگاه"
      : "بازگشت";
  /** An API visit resolves its back target from the allowlisted `?from=`. */
  const backHref = backHrefProp ?? localBackHref;
  const backLabel = backLabelProp ?? localBackLabel;
  const handleBack = useCallback(() => {
    if (fromDealerPanel) {
      router.push(dealerBackUrl);
      return;
    }
    if (fromUserPanel) {
      router.push("/panel?tab=listings");
      return;
    }
    // اسکن QR یا ورود از صفحه نمایشگاه → همیشه بازگشت به صفحه شخصی نمایشگاه
    if (fromDealer) {
      router.push(`/dealer/${encodeURIComponent(fromDealer)}`, {
        scroll: false,
      });
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/", { scroll: false });
    }
  }, [fromDealerPanel, dealerBackUrl, fromUserPanel, fromDealer, router]);

  // بازگشت از آگهی مشابه → همان جای اسکرول؛ وگرنه از بالای صفحه بدون لگ
  useLayoutEffect(() => {
    if (restoreDetailScroll(listing.id)) return;
    if (typeof window === "undefined") return;
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [listing.id]);

  const details = useMemo(
    () => (apiMode ? buildApiDetails(api) : buildDetails(listing)),
    [api, apiMode, listing],
  );

  /** Contact/chat need a real seller; an API listing has neither. */
  const sellerActions = listingContactActions(listing);


  const [photoIndex, setPhotoIndex] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);

  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState("highlights");
  const [descExpanded, setDescExpanded] = useState(false);
  const [featuresExpanded, setFeaturesExpanded] = useState(false);
  const [specsExpanded, setSpecsExpanded] = useState(false);
  const [showRatePopover, setShowRatePopover] = useState(false);
  const ratePopoverRef = useRef<HTMLDivElement>(null);
  const similarTrackRef = useRef<HTMLDivElement>(null);

  /* سوایپ گالری — فقط لمسی (موبایل)؛ روی دسکتاپ اثری ندارد */
  const swipeX = useRef<number | null>(null);
  const swipeMoved = useRef(false);
  const onSwipeStart = (e: React.TouchEvent) => {
    swipeX.current = e.touches[0].clientX;
    swipeMoved.current = false;
  };
  const onSwipeEnd = (e: React.TouchEvent) => {
    const n = details.photoCount;
    if (swipeX.current == null || n < 2) return;
    const dx = e.changedTouches[0].clientX - swipeX.current;
    swipeX.current = null;
    if (Math.abs(dx) < 40) return;
    swipeMoved.current = true;
    // RTL: کشیدن به راست = عکس بعدی
    setPhotoIndex((i) => (dx > 0 ? (i + 1) % n : (i - 1 + n) % n));
  };

  /* کروسل موبایل — اسکرول‌اسنپ لمسی؛ عکس کناری هنگام کشیدن دیده می‌شود */
  const carRef = useRef<HTMLDivElement>(null);
  const carScrolling = useRef(false);
  const carTimer = useRef<number | undefined>(undefined);
  const carIdx = (el: HTMLDivElement) => {
    const base = el.getBoundingClientRect().left;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < el.children.length; i++) {
      const d = Math.abs((el.children[i] as HTMLElement).getBoundingClientRect().left - base);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  const carGo = (i: number, smooth: boolean) => {
    const el = carRef.current;
    const c = el?.children[i] as HTMLElement | undefined;
    if (!el || !c) return;
    const delta = c.getBoundingClientRect().left - el.getBoundingClientRect().left;
    el.scrollTo({ left: el.scrollLeft + delta, behavior: smooth ? "smooth" : "auto" });
  };
  const onCarScroll = () => {
    const el = carRef.current;
    if (!el) return;
    carScrolling.current = true;
    window.clearTimeout(carTimer.current);
    carTimer.current = window.setTimeout(() => {
      carScrolling.current = false;
    }, 180);
    const i = carIdx(el);
    setPhotoIndex((p) => (p === i ? p : i));
  };
  // با عوض شدن آگهی (مثلاً رفتن به آگهی مشابه) از عکس اول شروع شود
  useEffect(() => {
    setPhotoIndex(0);
    carRef.current?.scrollTo({ left: 0 });
  }, [listing.id]);
  // وقتی عکس از جای دیگر (لایت‌باکس) عوض شد، کروسل هم‌گام شود
  useEffect(() => {
    const el = carRef.current;
    if (!el || el.clientWidth === 0 || carScrolling.current) return;
    if (carIdx(el) !== photoIndex) carGo(photoIndex, false);
  }, [photoIndex, galleryOpen]);

  /* لایت‌باکس موبایل — کروسل لمسی نرم + نوار بندانگشتی (فقط موبایل) */
  const lbRef = useRef<HTMLDivElement>(null);
  const lbThumbsRef = useRef<HTMLDivElement>(null);
  const lbGo = (i: number, smooth: boolean) => {
    const el = lbRef.current;
    const c = el?.children[i] as HTMLElement | undefined;
    if (!el || !c) return;
    const delta = c.getBoundingClientRect().left - el.getBoundingClientRect().left;
    el.scrollTo({ left: el.scrollLeft + delta, behavior: smooth ? "smooth" : "auto" });
  };
  const onLbScroll = () => {
    const el = lbRef.current;
    if (!el || el.clientWidth === 0) return;
    const i = carIdx(el);
    setPhotoIndex((p) => (p === i ? p : i));
  };
  // با باز شدن لایت‌باکس، کروسل روی عکس فعلی قرار بگیرد
  useLayoutEffect(() => {
    if (!galleryOpen) return;
    const el = lbRef.current;
    if (!el || el.clientWidth === 0) return;
    lbGo(photoIndex, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [galleryOpen]);
  // بندانگشتی فعال همیشه وسط نوار و کامل دیده شود
  useEffect(() => {
    if (!galleryOpen) return;
    const strip = lbThumbsRef.current;
    const t = document.getElementById(`lb-thumb-${photoIndex}`);
    if (!strip || !t || strip.clientWidth === 0) return;
    const delta =
      t.getBoundingClientRect().left + t.offsetWidth / 2 -
      (strip.getBoundingClientRect().left + strip.clientWidth / 2);
    strip.scrollTo({ left: strip.scrollLeft + delta, behavior: "smooth" });
  }, [photoIndex, galleryOpen]);

  /* ورود / تماس / چت — دقیقاً مثل ListingCard */
  const [userPhone, setUserPhone] = useState<string | null>(null);
  const [authModal, setAuthModal] = useState<"contact" | "chat" | "save" | null>(null);
  const [authStep, setAuthStep] = useState<"phone" | "otp">("phone");
  const [showContact, setShowContact] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [authPhone, setAuthPhone] = useState("");
  const [authError, setAuthError] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(0);
  const [otpError, setOtpError] = useState("");
  const [chatDisabledNotice, setChatDisabledNotice] = useState(false);
  const chatOn = useMemo(() => !apiMode && isChatEnabled(listing), [apiMode, listing]);

  useEffect(() => {
    const sync = () => setSaved(isFavorite(listing.id));
    sync();
    return subscribeStore(sync);
  }, [listing.id]);

  useEffect(() => {
    const loadPhone = () => {
      try {
        // کاربر شخصی
        const savedPhone = getStoredPhone() || localStorage.getItem(AUTH_KEY);
        if (savedPhone && isValidIranianMobile(savedPhone)) {
          setUserPhone(savedPhone);
          return;
        }
        // نمایشگاه‌دار لاگین‌شده — موبایل نمایشگاه را به‌عنوان userPhone بپذیر
        const dealer = getStoredDealer();
        if (dealer && dealer.mobile && isValidIranianMobile(dealer.mobile)) {
          setUserPhone(onlyNumbers(dealer.mobile));
          return;
        }
        setUserPhone(null);
        setShowContact(false);
        setShowChat(false);
        setAuthModal(null);
      } catch {
        /* ignore */
      }
    };
    loadPhone();

    const onAuthChange = () => loadPhone();
    window.addEventListener("storage", onAuthChange);
    window.addEventListener("freezzle-auth", onAuthChange);

    // A backend listing's views live on the server; the browser counter is
    // local-only and is never recorded or shown as this listing's view count.
    if (!apiMode) recordView(listing.id);

    return () => {
      window.removeEventListener("storage", onAuthChange);
      window.removeEventListener("freezzle-auth", onAuthChange);
    };
  }, [listing.id]);

  // تایمر کد تأیید
  useEffect(() => {
    if (authStep !== "otp" || otpTimer <= 0) return;
    const id = setInterval(() => {
      setOtpTimer((t) => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [authStep, otpTimer]);

  // بستن پاپ‌اور نرخ ارز با کلیک بیرون
  useEffect(() => {
    if (!showRatePopover) return;
    const onDoc = (e: MouseEvent) => {
      if (ratePopoverRef.current && !ratePopoverRef.current.contains(e.target as Node)) {
        setShowRatePopover(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [showRatePopover]);

  // The public API publishes no seller phone, so no local or viewer number is
  // ever substituted for it.
  const sellerPhone = useMemo(
    () => (apiMode ? "" : resolveSellerPhone(listing)),
    [apiMode, listing],
  );


  const handleAuthPhoneChange = useCallback(
    (value: string) => {
      const cleaned = onlyNumbers(value).slice(0, 11);
      setAuthPhone(cleaned);
      if (authError) setAuthError("");
    },
    [authError]
  );

  const handleRequestOtp = useCallback(() => {
    if (!isValidIranianMobile(authPhone)) {
      setAuthError("لطفاً یک شماره موبایل معتبر وارد کنید");
      return;
    }
    setAuthError("");
    setOtpDigits(["", "", "", ""]);
    setOtpError("");
    setAuthStep("otp");
    setOtpTimer(59);
  }, [authPhone]);


  const doToggleSave = useCallback(() => {
    const next = toggleFavorite({
      id: listing.id,
      title: listing.title,
      brand: listing.brand,
      model: listing.model,
      year: listing.year,
      price: listing.price,
      km: listing.km,
      cityLabel: listing.cityLabel,
      bodyType: listing.bodyType,
      premium: listing.premium,
      images: listing.images?.slice(0, 3),
      publicSlug: listing.publicSlug,
      source: listing.source,
      kmKnown: listing.kmKnown,
      // The numeric price is a sentinel for API rows; carry the exact label so
      // the favourites row can never print "۰ تومان" for a real or unknown price.
      ...legacyCarFavoritePriceFields(listing),
    });
    setSaved(next);
  }, [listing]);

  const handleToggleSave = useCallback(() => {
    if (!userPhone) {
      setAuthPhone("");
      setAuthError("");
      setAuthStep("phone");
      setOtpDigits(["", "", "", ""]);
      setOtpError("");
      setAuthModal("save");
      return;
    }
    doToggleSave();
  }, [userPhone, doToggleSave]);

  const [shareCopied, setShareCopied] = useState(false);

  const handleShare = useCallback(async () => {
    const title =
      listing.title?.trim() ||
      `${listing.brand} ${listing.model} مدل ${toFa(listing.year)}`;
    const text = `${title} — فری‌زل`;
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title, text, url });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2000);
      }
    } catch {
      /* user cancelled or share failed */
    }
  }, [listing]);

  const handleOtpSubmit = useCallback(() => {
    const code = otpDigits.join("");
    if (code.length !== 4 || !/^\d{4}$/.test(code)) {
      setOtpError("کد تأیید ۴ رقمی را کامل وارد کنید");
      return;
    }
    // اگر شماره متعلق به نمایشگاه تأییدشده باشد → session نمایشگاه
    loginWithPhone(authPhone);
    setUserPhone(authPhone);
    const intent = authModal;
    setAuthModal(null);
    setAuthStep("phone");
    setAuthPhone("");
    setOtpDigits(["", "", "", ""]);
    setOtpError("");
    setOtpTimer(0);
    if (intent === "contact") setShowContact(true);
    if (intent === "chat") setShowChat(true);
    if (intent === "save") doToggleSave();
  }, [otpDigits, authPhone, authModal, doToggleSave]);

  const handleOtpDigitChange = useCallback((index: number, value: string) => {
    const digit = onlyNumbers(value).slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    setOtpError("");
    if (digit && index < 3) {
      const nextInput = document.getElementById(`otp-input-detail-${index + 1}`);
      nextInput?.focus();
    }
  }, []);

  const handleOtpKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
        const prevInput = document.getElementById(`otp-input-detail-${index - 1}`);
        prevInput?.focus();
      }
    },
    [otpDigits]
  );

  const openContact = useCallback(() => {
    if (userPhone) {
      setShowContact(true);
    } else {
      setAuthPhone("");
      setAuthError("");
      setAuthStep("phone");
      setOtpDigits(["", "", "", ""]);
      setOtpError("");
      setAuthModal("contact");
    }
  }, [userPhone]);

  const openChat = useCallback(() => {
    if (!chatOn) {
      setChatDisabledNotice(true);
      window.setTimeout(() => setChatDisabledNotice(false), 2800);
      return;
    }
    if (userPhone) {
      setShowChat(true);
    } else {
      setAuthPhone("");
      setAuthError("");
      setAuthStep("phone");
      setOtpDigits(["", "", "", ""]);
      setOtpError("");
      setAuthModal("chat");
    }
  }, [userPhone, chatOn]);

  const closeAuthModal = useCallback(() => {
    setAuthModal(null);
    setAuthStep("phone");
    setAuthPhone("");
    setAuthError("");
    setOtpDigits(["", "", "", ""]);
    setOtpError("");
    setOtpTimer(0);
  }, []);

  const similar = useMemo(() => {
    // No safe recommendation source exists here yet: the local catalogue is
    // empty and scanning the public feed is out of this phase's scope, so an
    // API listing shows a truthful empty state instead of local rows.
    if (listing.source === "api") return [];

    const basePrice = listing.price || 0;
    const byClosestPrice = (a: Listing, b: Listing) =>
      Math.abs((a.price || 0) - basePrice) - Math.abs((b.price || 0) - basePrice);

    // ورود از صفحه اختصاصی نمایشگاه → همان منطق اولویت، فقط داخل آگهی‌های همان نمایشگاه
    if (fromDealer) {
      const dealerList = getActiveListingsForDealer(fromDealer).filter(
        (l) => l.id !== listing.id
      );
      const sameBrandModel = dealerList
        .filter((l) => l.brandId === listing.brandId && l.model === listing.model)
        .sort(byClosestPrice);
      const sameBrandOther = dealerList
        .filter((l) => l.brandId === listing.brandId && l.model !== listing.model)
        .sort(byClosestPrice);
      const others = dealerList
        .filter((l) => l.brandId !== listing.brandId)
        .sort(byClosestPrice);
      return [...sameBrandModel, ...sameBrandOther, ...others].slice(0, 8);
    }

    const all = mergeWithStaticListings(listings);
    // فقط آگهی‌های همان شهر/منطقه آزاد (پلاک قشم با انزلی قاطی نشود)
    const sameCity = all.filter(
      (l) =>
        l.id !== listing.id &&
        (l.city === listing.city ||
          (listing.cityLabel && l.cityLabel === listing.cityLabel))
    );

    // اولویت ۱: همان برند + همان مدل (مرتب بر اساس نزدیک‌ترین قیمت)
    const sameBrandModel = sameCity
      .filter((l) => l.brandId === listing.brandId && l.model === listing.model)
      .sort(byClosestPrice);

    // اولویت ۲: همان برند، مدل دیگر
    const sameBrandOther = sameCity
      .filter((l) => l.brandId === listing.brandId && l.model !== listing.model)
      .sort(byClosestPrice);

    // اولویت ۳: بقیه ماشین‌های همان منطقه — نزدیک‌ترین قیمت
    const others = sameCity
      .filter((l) => l.brandId !== listing.brandId)
      .sort(byClosestPrice);

    // ترکیب با اولویت: برند+مدل → برند → بقیه همان منطقه (بر اساس قیمت نزدیک)
    return [...sameBrandModel, ...sameBrandOther, ...others].slice(0, 8);
  }, [listing, fromDealer]);

  const tabs = [
    { key: "highlights", label: "مشخصات کلی", target: "sec-highlights" },
    { key: "description", label: "توضیحات", target: "sec-description" },
    // The API returns no feature list, so an API listing has no features tab
    // instead of an empty one.
    ...(apiMode ? [] : [{ key: "features", label: "امکانات", target: "sec-features" }]),
    { key: "specs", label: "مشخصات فنی", target: "sec-specs" },
    { key: "similar", label: "آگهی‌های مشابه", target: "sec-similar" },
  ];

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // فاصله برای هدر ثابت صفحه تا عنوان بخش (h2) زیر هدر نرود
    const headerOffset = 88;
    const y = el.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  };

  const bg = PHOTO_GRADIENTS[photoIndex % PHOTO_GRADIENTS.length];

  /* چیدمان دوستونه شبیه عکس مرجع — بدون صادرات / سرویس / تاریخ */
  const localSpecsLeft: [string, string][] = [
    ["برند", listing.brand],
    ["تریم", details.trim],
    ["نوع سوخت", details.fuel],
    ["حجم موتور", details.engineShort],
    ["نوع خودرو", details.vehicleType],
    ["ظرفیت سرنشین", details.seating],
    ["تعداد سیلندر", details.cylinders],
  ];
  const localSpecsRight: [string, string][] = [
    ["مدل", listing.model],
    ["رنگ بدنه", details.color],
    ["گیربکس", details.transmission],
    ["قدرت موتور", details.hp],
    ["سیستم رانش", details.drive],
    ["تعداد درب", details.doors],
    ["گشتاور", details.torque],
  ];

  /**
   * API mode lists only what the backend returned: a field the API does not
   * have is omitted, never filled from the local specification database.
   */
  const apiSpecs: [string, string][] = api
    ? ([
        ["برند", api.makeName ?? ""],
        ["مدل", api.modelName ?? ""],
        ["سال ساخت", toFa(listing.year)],
        ["نوع خودرو", api.bodyTypeName ?? ""],
        ["گیربکس", api.transmissionLabel ?? ""],
        ["نوع سوخت", api.fuelLabel ?? ""],
        ["رنگ بدنه", api.color ?? ""],
        ["کارکرد", formatMileageLabel(api.mileageKm)],
        ["وضعیت خودرو", api.conditionLabel ?? ""],
      ] as [string, string][]).filter(([, value]) => value.trim() !== "")
    : [];

  const specsLeft: [string, string][] = apiMode
    ? apiSpecs.slice(0, Math.ceil(apiSpecs.length / 2))
    : localSpecsLeft;
  const specsRight: [string, string][] = apiMode
    ? apiSpecs.slice(Math.ceil(apiSpecs.length / 2))
    : localSpecsRight;
  const mergedSpecs: [string, string][] = apiMode
    ? apiSpecs
    : localSpecsLeft.flatMap((left, index) => [left, localSpecsRight[index]]);

  const visibleDesc = descExpanded ? details.desc : details.desc.slice(0, 2);
  const visibleFeatures = featuresExpanded ? details.features : details.features.slice(0, 6);

  const scrollSimilar = (dir: 1 | -1) => {
    const el = similarTrackRef.current;
    if (!el) return;
    const amount = Math.min(320, el.clientWidth * 0.75) * dir;
    el.scrollBy({ left: -amount, behavior: "smooth" });
  };

  return (
    <div
      className={`max-w-[1180px] mx-auto px-6 pt-2 pb-16 max-sm:px-3 max-sm:pt-0 max-sm:overflow-x-clip ${
        sellerActions.contact || sellerActions.chat ? "max-sm:pb-28" : "max-sm:pb-16"
      }`}
    >
      {/* موبایل: هدر سایت در صفحه جزئیات مخفی است */}
      <style>{`@media (max-width: 639px){ header{display:none !important} }`}</style>
      {/* موبایل: نوار بالای چسبان — بازگشت (راست)، لوگو (وسط)، ذخیره و اشتراک (چپ) */}
      <div className="sm:hidden sticky top-0 z-40 -mx-3 h-[52px] px-3 bg-white border-b border-[var(--line)] grid grid-cols-3 items-center">
        <button
          type="button"
          onClick={handleBack}
          aria-label={backLabel}
          className="justify-self-start w-10 h-10 flex items-center justify-center text-[var(--text)] active:opacity-60"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
        <Link
          href="/"
          dir="ltr"
          className="justify-self-center font-extrabold text-[19px] tracking-tight flex items-baseline gap-0.5"
        >
          <span className="text-[var(--brass)]">.</span>
          فری‌زل
        </Link>
        <div dir="ltr" className="justify-self-end flex items-center">
          <button
            type="button"
            onClick={handleToggleSave}
            aria-label={saved ? "ذخیره شد" : "ذخیره"}
            className={`w-10 h-10 flex items-center justify-center active:opacity-60 ${saved ? "text-[var(--brass)]" : "text-[var(--text)]"}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label={shareCopied ? "کپی شد" : "اشتراک‌گذاری"}
            className="w-10 h-10 flex items-center justify-center text-[var(--text)] active:opacity-60"
          >
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
            </svg>
          </button>
        </div>
      </div>

      {/* Breadcrumb + بازگشت (سمت چپ فیزیکی) */}
      <div className="flex items-center justify-between gap-3 mb-1 max-sm:hidden">
        <div className="flex items-center gap-1.5 text-[13px] text-[var(--muted)] flex-wrap leading-relaxed min-w-0 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:text-[12px] max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
          <Link href="/" className="text-[var(--green)] font-medium hover:underline">
            خودروهای مناطق آزاد
          </Link>
          <span className="opacity-40">›</span>
          <span className="text-[var(--green)] font-medium">{listing.cityLabel}</span>
          <span className="opacity-40">›</span>
          <span className="text-[var(--green)] font-medium">{listing.brand}</span>
          <span className="opacity-40">›</span>
          <span className="text-[var(--muted)]">{listing.model}</span>
        </div>
        <button
          type="button"
          onClick={handleBack}
          className="shrink-0 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          aria-label={backLabel}
        >
          {backLabel}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </div>

      {/* عنوان */}
      <div className="pb-1.5 max-sm:hidden">
        <h1 className="text-[18px] md:text-[22px] font-bold text-[var(--text)] leading-[1.55]">
          {listing.title?.trim() || `${listing.brand} ${listing.model} مدل ${toFa(listing.year)}`}
          {listing.isDealer ? (
            <span className="ms-2 inline-flex items-center gap-1 align-middle text-[11px] font-semibold bg-[#6B4EFF] text-white px-2.5 py-1 rounded-md shadow-sm">
              نمایشگاه
            </span>
          ) : listing.vip ? (
            <span className="ms-2 inline-block align-middle text-[11px] font-semibold bg-[#5b9bb8]/25 text-[#3d7a94] px-2.5 py-1 rounded-md border border-[#5b9bb8]/30">
              VIP
            </span>
          ) : listing.premium ? (
            <span className="ms-2 inline-block align-middle text-[11px] font-semibold bg-[var(--brass)]/35 text-[var(--brass)] px-2.5 py-1 rounded-md border border-[var(--brass)]/25">
              ویژه
            </span>
          ) : null}
        </h1>
        <p className="mt-0.5 text-[14px] text-[var(--muted)] leading-relaxed">
          {listing.brand} · {listing.model}
          {details.trim && details.trim !== listing.model
            ? ` · ${details.trim}`
            : null}
        </p>
      </div>

      {/* ========== گالری حرفه‌ای ========== */}
      <div id="gallery" className="mb-5 max-sm:relative max-sm:mb-0">
        {/* موبایل: کروسل لمسی */}
        <div className="sm:hidden relative -mx-3 bg-white">
          <div
            ref={carRef}
            onScroll={onCarScroll}
            onClick={() => details.images && details.images.length > 0 && setGalleryOpen(true)}
            className="relative flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {Array.from({ length: details.photoCount }).map((_, i) => (
              <div
                key={i}
                className="relative shrink-0 w-full aspect-[3/2] snap-center snap-always overflow-hidden bg-[#e8e9e6]"
                style={details.images ? undefined : { background: PHOTO_GRADIENTS[i % PHOTO_GRADIENTS.length] }}
              >
                {details.images && details.images[i] ? (
                  <img
                    src={details.images[i]}
                    alt={`${listing.brand} ${listing.model}`}
                    className="absolute inset-0 w-full h-full object-cover object-center select-none"
                    draggable={false}
                    loading={i < 2 ? "eager" : "lazy"}
                    decoding="async"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <CarSilhouette variant={i} />
                  </div>
                )}
              </div>
            ))}
          </div>

          {details.photoCount === 0 && (
            <div
              data-testid="legacy-car-no-media"
              className="relative flex aspect-[3/2] items-center justify-center bg-[#e8e9e6] px-6 text-center text-[13px] text-[var(--muted)]"
            >
              تصویری برای این آگهی ثبت نشده است.
            </div>
          )}

          {details.photoCount > 1 && (
            <>
              {/* نقطه‌های صفحه‌بندی — کپسول وسط پایین */}
              <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1">
                {(() => {
                  const n = details.photoCount;
                  const win = Math.min(5, n);
                  const cur = Math.min(photoIndex, n - 1);
                  const st = Math.max(0, Math.min(n - win, cur - 2));
                  return Array.from({ length: win }).map((_, k) => {
                    const idx = st + k;
                    return (
                      <span
                        key={idx}
                        className={`rounded-full transition-all duration-200 shadow-[0_0_3px_rgba(0,0,0,0.45)] ${
                          idx === cur ? "w-1.5 h-1.5 bg-white" : "w-1 h-1 bg-white/60"
                        }`}
                      />
                    );
                  });
                })()}
              </div>
              {/* شمارنده */}
              <div className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center bg-black/45 text-white text-[10px] font-medium leading-none px-1.5 py-[3px] rounded">
                {toFa(Math.min(photoIndex, details.photoCount - 1) + 1)} / {toFa(details.photoCount)}
              </div>
            </>
          )}
        </div>

        <div className="relative w-full rounded-2xl overflow-hidden select-none group border border-[var(--line)] shadow-[0_2px_12px_rgba(0,0,0,0.04)] bg-[#12151a] max-sm:bg-[#e8e9e6] max-sm:-mx-3 max-sm:w-[calc(100%+1.5rem)] max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none max-sm:hidden">
          <div
            className="relative w-full cursor-zoom-in max-sm:!aspect-[3/2]"
            style={{ aspectRatio: "3 / 2", maxHeight: "min(72vh, 680px)" }}
            onTouchStart={onSwipeStart}
            onTouchEnd={onSwipeEnd}
            onClick={() => {
              if (swipeMoved.current) {
                swipeMoved.current = false;
                return;
              }
              if (details.images && details.images.length > 0) setGalleryOpen(true);
            }}
          >
            {details.images && details.images.length > 0 ? (
              <>
                <img
                  src={details.images[photoIndex % details.images.length]}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover scale-150 blur-2xl opacity-50 max-sm:hidden"
                  aria-hidden
                  draggable={false}
                />
                <img
                  src={details.images[photoIndex % details.images.length]}
                  alt={`${listing.brand} ${listing.model}`}
                  className="absolute inset-0 w-full h-full object-contain object-center transition-opacity duration-300 max-sm:object-cover"
                  draggable={false}
                  loading="eager"
                  decoding="async"
                />
              </>
            ) : apiMode ? (
              <div
                data-testid="legacy-car-no-media"
                className="absolute inset-0 flex items-center justify-center bg-[#e8e9e6] px-6 text-center text-[13.5px] text-[var(--muted)]"
              >
                تصویری برای این آگهی ثبت نشده است.
              </div>
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ background: bg }}
              >
                <CarSilhouette variant={photoIndex} />
              </div>
            )}

            {/* ناحیه کلیک قبلی / بعدی */}
            {details.photoCount > 1 && (
              <div className="absolute inset-0 z-10 flex pointer-events-none max-sm:hidden">
                <button
                  type="button"
                  className="flex-1 h-full pointer-events-auto cursor-pointer bg-transparent border-0"
                  aria-label="عکس قبلی"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIndex((i) => (i - 1 + details.photoCount) % details.photoCount);
                  }}
                />
                <button
                  type="button"
                  className="flex-1 h-full pointer-events-auto cursor-pointer bg-transparent border-0"
                  aria-label="عکس بعدی"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIndex((i) => (i + 1) % details.photoCount);
                  }}
                />
              </div>
            )}

            {/* فلش‌ها */}
            {details.photoCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIndex((i) => (i - 1 + details.photoCount) % details.photoCount);
                  }}
                  className="absolute start-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 max-sm:hidden rounded-full bg-black/40 backdrop-blur-md text-white flex items-center justify-center opacity-70 md:opacity-0 md:group-hover:opacity-100 transition-all hover:bg-black/60 hover:scale-105"
                  aria-label="عکس قبلی"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIndex((i) => (i + 1) % details.photoCount);
                  }}
                  className="absolute end-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 max-sm:hidden rounded-full bg-black/40 backdrop-blur-md text-white flex items-center justify-center opacity-70 md:opacity-0 md:group-hover:opacity-100 transition-all hover:bg-black/60 hover:scale-105"
                  aria-label="عکس بعدی"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </>
            )}

            {/* شمارنده */}
            {details.photoCount > 0 && (
              <div className="absolute bottom-3 start-3 z-20 pointer-events-none max-sm:top-auto max-sm:bottom-3">
                <span className="inline-flex items-center gap-1.5 bg-black/55 backdrop-blur-md text-white text-[12px] font-semibold px-3 py-1.5 rounded-full">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  {toFa(photoIndex + 1)} / {toFa(details.photoCount)}
                </span>
              </div>
            )}

            {/* ذخیره + اشتراک‌گذاری — گوشه عکس */}
            <div className="absolute top-3 end-3 z-20 flex items-center gap-2 max-sm:hidden">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleShare();
                }}
                className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/70 transition-colors"
                aria-label={shareCopied ? "کپی شد" : "اشتراک‌گذاری"}
                title={shareCopied ? "کپی شد" : "اشتراک‌گذاری"}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                </svg>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleSave();
                }}
                className={`w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                  saved
                    ? "bg-[var(--brass)] text-white"
                    : "bg-black/55 text-white hover:bg-black/70"
                }`}
                aria-label={saved ? "ذخیره شد" : "ذخیره"}
                title={saved ? "ذخیره شد" : "ذخیره"}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill={saved ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
                </svg>
              </button>
            </div>

            {/* تمام‌صفحه */}
            {details.images && details.images.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setGalleryOpen(true);
                }}
                className="absolute bottom-3 end-3 z-20 inline-flex items-center gap-1.5 bg-black/55 backdrop-blur-md text-white text-[12px] font-semibold px-3 py-1.5 rounded-full hover:bg-black/70 transition-colors max-sm:hidden"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                بزرگ‌نمایی
              </button>
            )}
          </div>
        </div>

        {/* بندانگشتی‌ها */}
        {details.photoCount > 1 && (
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1 scrollbar-hide max-sm:hidden">
            {Array.from({ length: details.photoCount }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPhotoIndex(i)}
                className={`shrink-0 w-[72px] h-[52px] sm:w-[84px] sm:h-[60px] md:w-[96px] md:h-[68px] rounded-xl overflow-hidden border-2 transition-all ${
                  i === photoIndex
                    ? "border-[var(--green)] ring-2 ring-[var(--green)]/20 opacity-100 scale-[1.02]"
                    : "border-transparent opacity-70 hover:opacity-100 hover:border-[var(--line)]"
                }`}
              >
                {details.images && details.images[i] ? (
                  <img
                    src={details.images[i]}
                    alt=""
                    className="w-full h-full object-cover object-center"
                    loading="lazy"
                    draggable={false}
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{ background: PHOTO_GRADIENTS[i % PHOTO_GRADIENTS.length] }}
                  >
                    <CarSilhouette variant={i} />
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* لایت‌باکس تمام‌صفحه */}
      {galleryOpen && details.images && details.images.length > 0 && (
        <div
          className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-sm flex flex-col max-sm:hidden"
          onClick={() => setGalleryOpen(false)}
        >
          <div className="relative flex items-center justify-center px-4 sm:px-6 py-3 text-white shrink-0 min-h-[52px]">
            <span className="text-[14px] font-semibold absolute left-4 sm:left-6 top-1/2 -translate-y-1/2">
              {toFa(photoIndex + 1)} / {toFa(details.photoCount)}
            </span>
            <button
              type="button"
              onClick={() => setGalleryOpen(false)}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-2xl leading-none absolute right-4 sm:right-6 top-1/2 -translate-y-1/2"
              aria-label="بستن"
            >
              ×
            </button>
          </div>
          <div
            className="flex-1 relative flex items-center justify-center px-2 sm:px-8 min-h-0"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={onSwipeStart}
            onTouchEnd={(e) => {
              onSwipeEnd(e);
              swipeMoved.current = false;
            }}
          >
            {details.photoCount > 1 && (
              <button
                type="button"
                onClick={() =>
                  setPhotoIndex((i) => (i - 1 + details.photoCount) % details.photoCount)
                }
                className="absolute start-2 sm:start-4 z-10 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                aria-label="قبلی"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            <img
              src={details.images[photoIndex % details.images.length]}
              alt={`${listing.brand} ${listing.model}`}
              className="max-w-full max-h-[calc(100vh-140px)] object-contain rounded-lg"
              draggable={false}
            />
            {details.photoCount > 1 && (
              <button
                type="button"
                onClick={() => setPhotoIndex((i) => (i + 1) % details.photoCount)}
                className="absolute end-2 sm:end-4 z-10 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                aria-label="بعدی"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
          {details.photoCount > 1 && (
            <div
              className="flex gap-2 justify-center px-4 py-3 overflow-x-auto shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {details.images.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPhotoIndex(i)}
                  className={`shrink-0 w-14 h-10 rounded-lg overflow-hidden border-2 ${
                    i === photoIndex ? "border-white" : "border-transparent opacity-50 hover:opacity-80"
                  }`}
                >
                  <img src={src} alt="" className="w-full h-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* لایت‌باکس تمام‌صفحه — فقط موبایل (کروسل لمسی نرم، بدون فلش) */}
      {galleryOpen && details.images && details.images.length > 0 && (
        <div className="sm:hidden fixed inset-0 z-[100] bg-black flex flex-col">
          <div
            className="relative flex items-center justify-center px-4 shrink-0 min-h-[52px] text-white"
            style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            <span className="text-[14px] font-semibold absolute left-4 top-1/2 -translate-y-1/2">
              {toFa(Math.min(photoIndex, details.images.length - 1) + 1)} / {toFa(details.images.length)}
            </span>
            <button
              type="button"
              onClick={() => setGalleryOpen(false)}
              className="w-10 h-10 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center text-2xl leading-none absolute right-4 top-1/2 -translate-y-1/2"
              aria-label="بستن"
            >
              ×
            </button>
          </div>

          <div
            ref={lbRef}
            onScroll={onLbScroll}
            className="flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {details.images.map((src, i) => (
              <div
                key={i}
                className="shrink-0 w-full h-full snap-center snap-always flex items-center justify-center"
              >
                <img
                  src={src}
                  alt={`${listing.brand} ${listing.model}`}
                  className="max-w-full max-h-full object-contain select-none"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            ))}
          </div>

          {details.images.length > 1 && (
            <div
              ref={lbThumbsRef}
              className="shrink-0 overflow-x-auto px-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
            >
              <div className="flex gap-2 w-max mx-auto">
                {details.images.map((src, i) => (
                  <button
                    key={i}
                    id={`lb-thumb-${i}`}
                    type="button"
                    onClick={() => lbGo(i, true)}
                    className={`shrink-0 w-16 h-11 rounded-lg overflow-hidden border-2 transition-opacity duration-200 ${
                      i === photoIndex ? "border-white opacity-100" : "border-transparent opacity-50"
                    }`}
                  >
                    <img src={src} alt="" className="w-full h-full object-cover" draggable={false} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* عنوان — فقط موبایل (دسکتاپ اصلاً رندر نمی‌شود) */}
      <div className="sm:hidden pt-3.5 -mb-2.5">
        <h1 className="text-[17px] font-bold text-[var(--text)] leading-[1.7]">
          {listing.title?.trim() ||
            `${listing.brand} ${listing.model} مدل ${toFa(listing.year)}`}
          {listing.isDealer ? (
            <span className="ms-2 inline-block align-middle text-[10.5px] font-semibold bg-[#6B4EFF] text-white px-2 py-0.5 rounded-md">
              نمایشگاه
            </span>
          ) : listing.vip ? (
            <span className="ms-2 inline-block align-middle text-[10.5px] font-semibold bg-[#5b9bb8]/25 text-[#3d7a94] px-2 py-0.5 rounded-md border border-[#5b9bb8]/30">
              VIP
            </span>
          ) : listing.premium ? (
            <span className="ms-2 inline-block align-middle text-[10.5px] font-semibold bg-[var(--brass)]/35 text-[var(--brass)] px-2 py-0.5 rounded-md border border-[var(--brass)]/25">
              ویژه
            </span>
          ) : null}
        </h1>
        <p className="mt-0.5 text-[13px] text-[var(--muted)] leading-relaxed truncate">
          {listing.brand} · {listing.model}
          {details.trim && details.trim !== listing.model
            ? ` · ${details.trim}`
            : null}
        </p>
      </div>

      {/* قیمت + اکشن‌ها */}
      <div className="flex flex-row items-center justify-between gap-4 py-5 border-b border-[var(--line)] mb-1 max-sm:py-4">
        <div className="flex flex-col items-start gap-1">
          {apiMode ? (
            api?.price.label ? (
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-[var(--text)]">
                  {toFa(api.price.label)}
                </span>
                <span className="text-[14px] text-[var(--muted)] font-medium">
                  {api.price.currencyLabel}
                </span>
              </div>
            ) : (
              <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-[var(--text)]">
                {api?.price.negotiable ? "توافقی" : "—"}
              </span>
            )
          ) : listing.priceCurrency === "negotiable" || listing.price <= 0 ? (
            <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-[var(--text)]">
              توافقی
            </span>
          ) : (
            <>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-[var(--text)]">
                  {toFa(listing.price.toLocaleString("en-US"))}
                </span>
                <span className="text-[14px] text-[var(--muted)] font-medium">تومان</span>
              </div>

              {/* اگر دلار یا درهم بوده → عدد اصلی + آیکون آبی + Popover */}
              {(listing.priceCurrency === "usd" || listing.priceCurrency === "aed") &&
                listing.priceOriginal != null &&
                listing.priceOriginal > 0 && (
                  <div className="relative flex items-center gap-1.5" ref={ratePopoverRef}>
                    <span className="text-[13.5px] text-[var(--muted)] font-medium">
                      ({toFa(listing.priceOriginal.toLocaleString("en-US"))}{" "}
                      {listing.priceCurrency === "usd" ? "دلار" : "درهم"})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRatePopover((v) => !v)}
                      className="inline-flex items-center justify-center w-[15px] h-[15px] rounded-full bg-[#3B9BFF] hover:bg-[#2B8AEF] transition-colors shrink-0"
                      aria-label="نرخ ارز"
                    >
                      <svg width="8" height="10" viewBox="0 0 10 14" fill="none">
                        <circle cx="5" cy="2.2" r="1.5" fill="white" />
                        <rect x="3.5" y="5.2" width="3" height="7.5" rx="1.5" fill="white" />
                      </svg>
                    </button>

                    {showRatePopover && (
                      <div className="absolute top-full start-0 mt-2 z-50 min-w-[200px] rounded-xl border border-[var(--line)] bg-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] p-3.5 text-[13px]">
                        <div className="font-bold text-[var(--text)] mb-2.5">نرخ ارز روز</div>
                        <div className="space-y-1.5 text-[var(--text)]">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[var(--muted)]">دلار</span>
                            <span className="font-semibold tabular-nums">
                              {toFa((192000).toLocaleString("en-US"))} تومان
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[var(--muted)]">درهم</span>
                            <span className="font-semibold tabular-nums">
                              {toFa((53000).toLocaleString("en-US"))} تومان
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </>
          )}
        </div>

        {sellerActions.contact || sellerActions.chat ? (
        <div className="flex flex-wrap gap-2.5 shrink-0 max-sm:hidden">
          <button
            type="button"
            onClick={openContact}
            className="flex items-center gap-2 px-5 py-3 rounded-[9px] text-[13.5px] font-bold bg-[var(--green-pale)] text-[var(--green-text)] shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:bg-[var(--green)] hover:text-white transition-all duration-200"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
            </svg>
            {listing.isDealer ? "تماس با نمایشگاه" : "تماس با فروشنده"}
          </button>
          <button
            type="button"
            onClick={openChat}
            title={chatOn ? "گفتگو با فروشنده" : "فروشنده چت را غیرفعال کرده است"}
            className={`flex items-center gap-2 px-5 py-3 rounded-[9px] text-[13.5px] font-bold shadow-sm transition-all duration-200 ${
              chatOn
                ? "bg-[var(--red-pale)] text-[var(--red-text)] hover:shadow-md hover:-translate-y-0.5 hover:bg-[var(--red-text)] hover:text-white"
                : "bg-[var(--line)] text-[var(--muted)] cursor-not-allowed opacity-80"
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
            چت
          </button>
        </div>
        ) : null}
      </div>

      {/* تب‌ها */}
      <div className="flex gap-6 md:gap-8 overflow-x-auto border-b border-[var(--line)] pt-4 scrollbar-hide">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              scrollTo(tab.target);
            }}
            className={`shrink-0 pb-3 text-[14px] font-semibold border-b-2 transition-colors ${
              activeTab === tab.key
                ? "border-[var(--green)] text-[var(--green)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* مشخصات کلی — ترتیب: موقعیت، سال، کیلومتر، وضعیت بدنه، رنگ بدنه، سفارش */}
      <section id="sec-highlights" className="py-7 border-b border-[var(--line)] scroll-mt-24 max-sm:py-5">
        <h2 className="text-[19px] font-bold text-[var(--text)] mb-4.5 max-sm:text-[17px] max-sm:mb-3">مشخصات کلی</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 max-sm:gap-2 max-sm:auto-rows-fr">
          {[
            {
              label: "موقعیت مکانی",
              value: (() => {
                if (apiMode) {
                  const parts = [api?.cityName, api?.freeZoneName].filter(Boolean);
                  return parts.length > 0 ? parts.join(" · ") : "—";
                }
                const city = listing.cityLabel || "—";
                const addr = listing.address?.trim() || "";
                const plateName =
                  listing.plateNo?.trim() || "";
                const main =
                  addr && city !== "—"
                    ? `${city} · ${addr}`
                    : addr || city;
                if (listing.plateType === "none") {
                  return (
                    <>
                      {main}
                      <span className="block text-[12px] font-medium text-[var(--muted)] mt-0.5 max-sm:text-[11.5px]">
                        (بدون پلاک)
                      </span>
                    </>
                  );
                }
                if (!plateName || plateName === city) {
                  return main;
                }
                const plateLabel =
                  listing.plateType === "temporary"
                    ? `پلاک موقت ${plateName}`
                    : `پلاک ${plateName}`;
                return (
                  <>
                    {main}
                    <span className="block text-[12px] font-medium text-[var(--muted)] mt-0.5 max-sm:text-[11.5px]">
                      ({plateLabel})
                    </span>
                  </>
                );
              })(),
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                  <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
              ),
            },
            {
              label: "سال ساخت",
              value: toFa(listing.year),
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </svg>
              ),
            },
            {
              label: "کارکرد",
              value: listing.kmKnown === false
                ? "نامشخص"
                : listing.km <= 0
                  ? "صفر کیلومتر"
                  : `${toFa(listing.km.toLocaleString("en-US"))} کیلومتر`,
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                  <path d="M4 15a8 8 0 1 1 16 0" />
                  <path d="M12 15l3-4" />
                </svg>
              ),
            },
            {
              // Vehicle condition (NEW/USED) is not body condition.
              label: apiMode ? "وضعیت خودرو" : "وضعیت بدنه",
              value: apiMode ? api?.conditionLabel || "—" : details.bodyCondition || "—",
              icon: (
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 80 100"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="text-[var(--text)] opacity-55"
                >
                  <path d="M28 8h24c3.5 0 7 2 9 6l3 6H16l3-6c2-4 5.5-6 9-6z" />
                  <path d="M19 20h42v12H19z" />
                  <path d="M26 20v12M54 20v12M40 20v12" opacity="0.28" />
                  <rect x="24" y="32" width="32" height="26" rx="1.5" />
                  <path d="M26 58h28l4 7H22l4-7z" />
                  <path d="M19 65h42v11H19z" />
                  <path d="M15 76h50c2.5 0 5 1.2 6 3.5v4.5H9v-4.5c1-2.3 3.5-3.5 6-3.5z" />
                  <path d="M22 20h36" opacity="0.45" />
                  <path d="M22 65h36" opacity="0.45" />
                  <path d="M19 22H6c-2.2 0-4.5 1.8-4.5 4.5v13c0 2.7 2.3 4.5 4.5 4.5h13" />
                  <path d="M19 48H6c-2.2 0-4.5 1.8-4.5 4.5v13c0 2.7 2.3 4.5 4.5 4.5h13" />
                  <path d="M61 22h13c2.2 0 4.5 1.8 4.5 4.5v13c0 2.7-2.3 4.5-4.5 4.5H61" />
                  <path d="M61 48h13c2.2 0 4.5 1.8 4.5 4.5v13c0 2.7-2.3 4.5-4.5 4.5H61" />
                  <circle cx="7" cy="32" r="4" />
                  <circle cx="7" cy="58" r="4" />
                  <circle cx="73" cy="32" r="4" />
                  <circle cx="73" cy="58" r="4" />
                  <circle cx="7" cy="32" r="1.4" opacity="0.35" />
                  <circle cx="7" cy="58" r="1.4" opacity="0.35" />
                  <circle cx="73" cy="32" r="1.4" opacity="0.35" />
                  <circle cx="73" cy="58" r="1.4" opacity="0.35" />
                </svg>
              ),
            },
            {
              label: "رنگ بدنه",
              value: details.color || "—",
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--text)] opacity-45">
                  <path d="M18.37 2.63a2.12 2.12 0 013 3L9.53 17.47l-4.24 1.41 1.41-4.24L18.37 2.63z" />
                  <path d="M16 5l3 3" />
                  <path d="M5.29 18.71c-.5.5-1.9.9-2.29.5s0-1.79.5-2.29" />
                </svg>
              ),
            },
            {
              label: "سفارش",
              value: (() => {
                const r = (details.regional || "").trim();
                if (!r) {
                  return listing.id.startsWith("my-") ? "—" : "سفارش خلیج";
                }
                if (r.includes("خلیج") || r.includes("GCC")) return "سفارش خلیج";
                if (r.includes("آمریک")) return "سفارش آمریکایی";
                if (r.includes("اروپا")) return "سفارش اروپایی";
                if (r.includes("ژاپن")) return "سفارش ژاپنی";
                if (r.includes("کره")) return "سفارش کره‌ای";
                if (r.includes("چین")) return "سفارش چینی";
                return r;
              })(),
              icon: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20" />
                </svg>
              ),
            },
          ]
            .filter((h) => !(apiMode && h.label === "سفارش"))
            .map((h) => (
            <div
              key={h.label}
              className="rounded-2xl px-3.5 py-4 text-center flex flex-col items-center gap-2 border border-[var(--line)] bg-white max-sm:justify-center max-sm:gap-1.5 max-sm:rounded-xl max-sm:px-2 max-sm:py-3 max-sm:min-h-[88px] max-sm:min-w-0"
            >
              <span className="contents max-sm:flex max-sm:items-center max-sm:justify-center max-sm:[&>svg]:w-[22px] max-sm:[&>svg]:h-[22px]">
                {h.icon}
              </span>
              <div className="contents max-sm:block max-sm:w-full max-sm:min-w-0 max-sm:text-center">
                <div className="text-[12px] text-[var(--muted)] font-medium max-sm:text-[11.5px] max-sm:leading-tight max-sm:truncate">{h.label}</div>
                <div className="text-[14px] font-bold text-[var(--text)] max-sm:text-[13px] max-sm:leading-snug max-sm:mt-0.5 max-sm:truncate">
                  {h.value}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* کارت نمایشگاه — بعد از مشخصات کلی، قبل از توضیحات */}
      {listing.isDealer ? (
        <DealerBelowActions
          dealerUsername={listing.dealerUsername}
          dealerName={listing.dealerName}
        />
      ) : null}

      {/* فروشنده — فقط نام عمومی بک‌اند؛ بدون شماره، نشان یا ادعای تأیید */}
      {apiMode && api?.sellerName ? (
        <section data-testid="legacy-car-seller" className="py-6 border-b border-[var(--line)]">
          <h2 className="text-[13px] font-bold text-[var(--muted)] mb-3 tracking-wide">
            فروشنده
          </h2>
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-white px-4 py-3.5">
            <div className="w-[44px] h-[44px] shrink-0 rounded-full bg-gradient-to-br from-[var(--ink)] to-[#2B313B] flex items-center justify-center">
              <span className="text-white text-[18px] font-black">
                {api.sellerName.charAt(0)}
              </span>
            </div>
            <span className="text-[15px] font-extrabold text-[var(--text)] truncate">
              {api.sellerName}
            </span>
          </div>
        </section>
      ) : null}

      {/* توضیحات فروشنده — فقط اگر کاربر چیزی نوشته باشد */}
      <section id="sec-description" className="py-7 border-b border-[var(--line)] scroll-mt-24">
        <h2 className="text-[19px] font-bold text-[var(--text)] mb-4">توضیحات فروشنده</h2>
        {details.desc.length === 0 ? (
          <p className="text-[14px] text-[var(--muted)]">توضیحاتی ثبت نشده است.</p>
        ) : (
          <>
            <div className="space-y-3">
              {visibleDesc.map((p, i) => (
                <p key={i} className="text-[14px] leading-[1.85] text-[var(--text)]/90">
                  {p}
                </p>
              ))}
            </div>
            {details.desc.length > 2 && (
              <button
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-3 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                {descExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
              </button>
            )}
          </>
        )}
      </section>

      {/* امکانات — فقط برای آگهی‌هایی که لیست امکانات دارند (API ندارد) */}
      {apiMode ? null : (
        <section id="sec-features" className="py-7 border-b border-[var(--line)] scroll-mt-24">
          <h2 className="text-[19px] font-bold text-[var(--text)] mb-4">امکانات</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {visibleFeatures.map((f) => (
              <li key={f} className="flex items-center gap-2.5 text-[13.5px] text-[var(--text)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] shrink-0" />
                {f}
              </li>
            ))}
          </ul>
          {details.features.length > 6 && (
            <button
              onClick={() => setFeaturesExpanded((v) => !v)}
              className="mt-4 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              {featuresExpanded ? "نمایش کمتر" : `نمایش بیشتر (${toFa(details.features.length - 6)} مورد دیگر)`}
            </button>
          )}
        </section>
      )}

      {/* مشخصات فنی — چیدمان دوستونه شبیه عکس، بدون صادرات / سرویس / تاریخ */}
      <section id="sec-specs" className="py-7 border-b border-[var(--line)] scroll-mt-24">
        <h2 className="text-[19px] font-bold text-[var(--text)] mb-1">مشخصات فنی</h2>
        {/* موبایل: یک ستون با نمایش بیشتر / کمتر */}
        {(() => {
          const merged = mergedSpecs;
          const shown = specsExpanded ? merged : merged.slice(0, 6);
          return (
            <div className="sm:hidden">
              <div className="divide-y divide-[var(--line)]">
                {shown.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-3 text-[13.5px]">
                    <span className="text-[var(--muted)] font-medium">{k}</span>
                    <span className="font-semibold text-[var(--text)] text-end">{v}</span>
                  </div>
                ))}
              </div>
              {merged.length > 6 && (
                <button
                  type="button"
                  onClick={() => setSpecsExpanded((v) => !v)}
                  className="mt-3 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  {specsExpanded ? "نمایش کمتر" : `نمایش بیشتر (${toFa(merged.length - 6)} مورد دیگر)`}
                </button>
              )}
            </div>
          );
        })()}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 max-sm:hidden">
          {/* ستون راست (در RTL اول) */}
          <div className="divide-y divide-[var(--line)]">
            {specsLeft.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-3.5 text-[14px]">
                <span className="text-[var(--muted)] font-medium">{k}</span>
                <span className="font-semibold text-[var(--text)] text-end">{v}</span>
              </div>
            ))}
          </div>
          {/* ستون چپ */}
          <div className="divide-y divide-[var(--line)] max-md:border-t max-md:border-[var(--line)]">
            {specsRight.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-3.5 text-[14px]">
                <span className="text-[var(--muted)] font-medium">{k}</span>
                <span className="font-semibold text-[var(--text)] text-end">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* آگهی‌های مشابه — کارت‌های افقی با فلش چپ/راست روی کارت‌ها */}
      <section id="sec-similar" className="py-7 scroll-mt-24">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-[19px] font-bold text-[var(--text)]">آگهی‌های مشابه</h2>
        </div>

        {similar.length === 0 ? (
          <div className="py-10 text-center text-[14px] text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-2xl">
            {listing.source === "api"
              ? "آگهی مشابهی برای این آگهی پیدا نشد"
              : fromDealer
                ? "آگهی دیگری از این نمایشگاه پیدا نشد"
                : "آگهی مشابهی در این منطقه پیدا نشد"}
          </div>
        ) : (
          <div className="relative">
            {/* فلش‌ها فقط وقتی بیش از یک آگهی باشد */}
            {similar.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollSimilar(1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-[0_4px_14px_rgba(20,23,28,0.12)] text-[var(--text)] text-xl leading-none flex items-center justify-center hover:border-[var(--muted)] hover:shadow-md transition-all max-sm:hidden"
                  aria-label="قبلی"
                >
                  ›
                </button>
                <button
                  type="button"
                  onClick={() => scrollSimilar(-1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-[0_4px_14px_rgba(20,23,28,0.12)] text-[var(--text)] text-xl leading-none flex items-center justify-center hover:border-[var(--muted)] hover:shadow-md transition-all max-sm:hidden"
                  aria-label="بعدی"
                >
                  ‹
                </button>
              </>
            )}

            <div
              ref={similarTrackRef}
              className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory"
              style={{ scrollbarWidth: "none" }}
            >
              {similar.map((item) => (
                <SimilarCard
                  key={item.id}
                  item={item}
                  fromDealer={fromDealer}
                  currentListingId={listing.id}
                />
              ))}
            </div>
          </div>
        )}
      </section>


      {/* نوار اکشن چسبان پایین — فقط موبایل و فقط وقتی اکشنی وجود دارد */}
      {sellerActions.contact || sellerActions.chat ? (
      <div
        className="sm:hidden fixed inset-x-0 bottom-0 z-[70] bg-white/95 backdrop-blur border-t border-[var(--line)] px-3 pt-2.5 flex items-center gap-2.5"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
      >
        <button
          type="button"
          onClick={openContact}
          className="flex-1 min-w-0 flex items-center justify-center gap-2 h-12 rounded-xl text-[14px] font-bold bg-[var(--green)] text-white active:opacity-90"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
          </svg>
          <span className="truncate">{listing.isDealer ? "تماس با نمایشگاه" : "تماس با فروشنده"}</span>
        </button>
        <button
          type="button"
          onClick={openChat}
          className={`shrink-0 w-[96px] flex items-center justify-center gap-1.5 h-12 rounded-xl text-[14px] font-bold ${
            chatOn
              ? "bg-[var(--red-pale)] text-[var(--red-text)] active:opacity-90"
              : "bg-[var(--line)] text-[var(--muted)] opacity-80"
          }`}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
          </svg>
          چت
        </button>
      </div>
      ) : null}

      {/* مودال ورود برای چت — تم برنجی با دو مرحله (شماره + کد تأیید) */}
      {authModal === "chat" && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4"
          onClick={closeAuthModal}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {authStep === "phone" ? (
              <>
                <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative">
                  <h2 className="text-xl font-bold">شروع گفتگو</h2>
                  <p className="text-sm opacity-90 mt-1">
                    شماره موبایل خود را وارد کنید تا گفتگو شروع شود
                  </p>
                  <button
                    type="button"
                    onClick={closeAuthModal}
                    className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-6 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-[var(--text)] mb-2 text-right">
                      شماره موبایل
                    </label>
                    <input
                      type="tel"
                      value={authPhone}
                      onChange={(e) => handleAuthPhoneChange(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleRequestOtp()}
                      placeholder="09123456789"
                      maxLength={11}
                      autoFocus
                      className={`w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition-colors text-left ${
                        authError
                          ? "border-[var(--red-text)]"
                          : "border-gray-300 focus:border-[var(--brass)]"
                      }`}
                      dir="ltr"
                    />
                    {authError && (
                      <p className="text-[var(--red-text)] text-xs mt-2 text-right">
                        {authError}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={!isValidIranianMobile(authPhone)}
                    className={`w-full font-bold py-3.5 rounded-full transition-colors text-[15px] ${
                      isValidIranianMobile(authPhone)
                        ? "bg-[var(--brass)] hover:opacity-90 text-white"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                  >
                    دریافت کد تأیید
                  </button>
                  <p className="text-[12px] text-[var(--muted)] leading-6 text-center">
                    با ورود،{" "}
                    <Link href="/terms" className="text-[var(--brass)] font-medium hover:underline">
                      شرایط استفاده
                    </Link>{" "}
                    و{" "}
                    <Link href="/privacy" className="text-[var(--brass)] font-medium hover:underline">
                      حریم خصوصی
                    </Link>{" "}
                    را می‌پذیرم.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative">
                  <h2 className="text-xl font-bold">کد تأیید</h2>
                  <p className="text-sm opacity-90 mt-1">
                    کد ارسال‌شده به {toFa(authPhone)} را وارد کنید
                  </p>
                  <button
                    type="button"
                    onClick={closeAuthModal}
                    className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-6 space-y-5">
                  <div className="flex justify-center gap-3" style={{ direction: "ltr" }}>
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        id={`otp-input-detail-${i}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        dir="ltr"
                        className={`w-12 h-12 text-center text-lg font-bold border-2 rounded-lg outline-none transition-colors ${
                          digit
                            ? "border-[var(--brass)]"
                            : "border-gray-300 focus:border-[var(--brass)]"
                        }`}
                        autoFocus={i === 0}
                      />
                    ))}
                  </div>
                  {otpError && (
                    <p className="text-[var(--red-text)] text-xs text-center">{otpError}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleOtpSubmit}
                    disabled={otpDigits.join("").length !== 4}
                    className={`w-full font-bold py-3.5 rounded-full transition-colors text-[15px] ${
                      otpDigits.join("").length === 4
                        ? "bg-[var(--brass)] hover:opacity-90 text-white"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                  >
                    شروع گفتگو
                  </button>
                  <div className="flex items-center justify-between text-[13px] text-[var(--muted)] px-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthStep("phone");
                        setOtpDigits(["", "", "", ""]);
                        setOtpError("");
                        setOtpTimer(0);
                      }}
                      className="hover:text-[var(--text)] transition-colors"
                    >
                      تغییر شماره
                    </button>
                    <button
                      type="button"
                      disabled={otpTimer > 0}
                      onClick={() => {
                        if (otpTimer === 0) {
                          setOtpTimer(59);
                          setOtpDigits(["", "", "", ""]);
                          setOtpError("");
                        }
                      }}
                      className={`transition-colors ${
                        otpTimer > 0 ? "text-gray-400 cursor-not-allowed" : "hover:text-[var(--text)]"
                      }`}
                    >
                      {otpTimer > 0 ? `ارسال مجدد (${toFa(otpTimer)})` : "ارسال مجدد"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* مودال شماره تماس — تم برنجی (مرحله شماره + کد تأیید) */}
      {(authModal === "contact" || authModal === "save") && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4"
          onClick={closeAuthModal}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {authStep === "phone" ? (
              <>
                <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative">
                  <h2 className="text-xl font-bold">
                    {authModal === "save" ? "ذخیره آگهی" : "نمایش شماره تماس"}
                  </h2>
                  <p className="text-sm opacity-90 mt-1">
                    {authModal === "save"
                      ? "برای ذخیره در علاقه‌مندی‌ها، شماره موبایل خود را وارد کنید"
                      : "برای نمایش شماره فروشنده، شماره موبایل خود را وارد کنید"}
                  </p>
                  <button
                    type="button"
                    onClick={closeAuthModal}
                    className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-6 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-[var(--text)] mb-2 text-right">
                      شماره موبایل
                    </label>
                    <input
                      type="tel"
                      value={authPhone}
                      onChange={(e) => handleAuthPhoneChange(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleRequestOtp()}
                      placeholder="09123456789"
                      maxLength={11}
                      autoFocus
                      className={`w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition-colors text-left ${
                        authError
                          ? "border-[var(--red-text)]"
                          : "border-gray-300 focus:border-[var(--brass)]"
                      }`}
                      dir="ltr"
                    />
                    {authError && (
                      <p className="text-[var(--red-text)] text-xs mt-2 text-right">
                        {authError}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={!isValidIranianMobile(authPhone)}
                    className={`w-full font-bold py-3.5 rounded-full transition-colors text-[15px] ${
                      isValidIranianMobile(authPhone)
                        ? "bg-[var(--brass)] hover:opacity-90 text-white"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                  >
                    دریافت کد تأیید
                  </button>
                  <p className="text-[12px] text-[var(--muted)] leading-6 text-center">
                    با ورود،{" "}
                    <Link href="/terms" className="text-[var(--brass)] font-medium hover:underline">
                      شرایط استفاده
                    </Link>{" "}
                    و{" "}
                    <Link href="/privacy" className="text-[var(--brass)] font-medium hover:underline">
                      حریم خصوصی
                    </Link>{" "}
                    را می‌پذیرم.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative">
                  <h2 className="text-xl font-bold">کد تأیید</h2>
                  <p className="text-sm opacity-90 mt-1">
                    کد ارسال‌شده به {toFa(authPhone)} را وارد کنید
                  </p>
                  <button
                    type="button"
                    onClick={closeAuthModal}
                    className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-6 space-y-5">
                  <div className="flex justify-center gap-3" style={{ direction: "ltr" }}>
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        id={`otp-input-detail-${i}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        dir="ltr"
                        className={`w-12 h-12 text-center text-lg font-bold border-2 rounded-lg outline-none transition-colors ${
                          digit
                            ? "border-[var(--brass)]"
                            : "border-gray-300 focus:border-[var(--brass)]"
                        }`}
                        autoFocus={i === 0}
                      />
                    ))}
                  </div>
                  {otpError && (
                    <p className="text-[var(--red-text)] text-xs text-center">{otpError}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleOtpSubmit}
                    disabled={otpDigits.join("").length !== 4}
                    className={`w-full font-bold py-3.5 rounded-full transition-colors text-[15px] ${
                      otpDigits.join("").length === 4
                        ? "bg-[var(--brass)] hover:opacity-90 text-white"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                  >
                    {authModal === "save" ? "ذخیره آگهی" : "نمایش شماره تماس"}
                  </button>
                  <div className="flex items-center justify-between text-[13px] text-[var(--muted)] px-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthStep("phone");
                        setOtpDigits(["", "", "", ""]);
                        setOtpError("");
                        setOtpTimer(0);
                      }}
                      className="hover:text-[var(--text)] transition-colors"
                    >
                      تغییر شماره
                    </button>
                    <button
                      type="button"
                      disabled={otpTimer > 0}
                      onClick={() => {
                        if (otpTimer === 0) {
                          setOtpTimer(59);
                          setOtpDigits(["", "", "", ""]);
                          setOtpError("");
                        }
                      }}
                      className={`transition-colors ${
                        otpTimer > 0 ? "text-gray-400 cursor-not-allowed" : "hover:text-[var(--text)]"
                      }`}
                    >
                      {otpTimer > 0 ? `ارسال مجدد (${toFa(otpTimer)})` : "ارسال مجدد"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* مودال نمایش شماره تماس فروشنده */}
      {showContact && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowContact(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative">
              <h2 className="text-xl font-bold">شماره تماس فروشنده</h2>
              <p className="text-sm opacity-90 mt-1">
                {listing.brand} {listing.model}
              </p>
              <button
                type="button"
                onClick={() => setShowContact(false)}
                className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
              >
                ×
              </button>
            </div>
            <div className="p-6 space-y-4 text-center">
              {sellerPhone ? (
                <>
                  <a
                    href={`tel:${sellerPhone}`}
                    className="block text-[28px] font-bold tracking-wide text-[var(--text)]"
                    dir="ltr"
                  >
                    {toFa(sellerPhone)}
                  </a>
                  <p className="text-[13.5px] text-[var(--muted)] leading-7 px-1">
                    ذکر نام{" "}
                    <span className="font-bold text-[var(--green-text)]">فری‌زل</span>{" "}
                    هنگام تماس، به فروشنده نشان می‌دهد که تماس شما معتبر و مرتبط با آگهی اوست.
                  </p>
                  <a
                    href={`tel:${sellerPhone}`}
                    className="inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-[var(--brass)] text-white font-bold text-[14px] hover:opacity-90"
                  >
                    تماس بگیرید
                  </a>
                </>
              ) : (
                <p className="text-[14px] text-[var(--muted)] leading-7">
                  شماره تماسی برای این آگهی ثبت نشده است.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {apiMode ? null : (
        <ChatModal
          open={showChat}
          onClose={() => setShowChat(false)}
          listing={listing}
        />
      )}

      {chatDisabledNotice && (
        <div
          className="fixed bottom-6 max-sm:bottom-24 left-1/2 -translate-x-1/2 z-[90] px-4 py-3 rounded-xl bg-[var(--ink)] text-white text-[13.5px] font-semibold shadow-lg max-w-[90vw] text-center max-sm:w-max"
          role="status"
        >
          فروشنده چت را غیرفعال کرده است
        </div>
      )}
    </div>
  );
}
