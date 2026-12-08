"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import type { Listing } from "@/lib/listings";
import { canShareListing, resolveCardTarget } from "@/lib/cardTarget";
import { listingContactActions } from "@/lib/listingActions";
import {
  isFavorite,
  toggleFavorite,
  subscribeStore,
} from "@/lib/panelStore";

import { loginWithPhone, getStoredPhone, getStoredDealer } from "@/components/AuthModal";
import ChatModal, { isChatEnabled } from "@/components/ChatModal";


const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const AUTH_KEY = "freezzle_user_phone";

const toEnglishDigits = (str: string) =>
  str.replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString());

const onlyNumbers = (str: string) => toEnglishDigits(str).replace(/\D/g, "");

const isValidIranianMobile = (phone: string) =>
  /^09\d{9}$/.test(onlyNumbers(phone));

/** شماره واقعی فروشنده — فقط از آگهی یا پنل (شماره ساختگی نداریم) */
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

function relativeTimeFa(iso?: string, seed?: string | number): string {
  let date: Date;
  if (iso) {
    date = new Date(iso);
  } else {
    const n = Number(String(seed ?? "0").replace(/\D/g, "")) || 0;
    const minsAgo = [8, 25, 45, 70, 180, 400, 900, 1500, 2880, 6000, 12000][n % 11];
    date = new Date(Date.now() - minsAgo * 60 * 1000);
  }
  const diffMs = Date.now() - date.getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "لحظاتی پیش";
  if (mins < 60) return mins < 5 ? "دقایقی پیش" : `${toFa(mins)} دقیقه پیش`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? "۱ ساعت پیش" : `${toFa(hours)} ساعت پیش`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "دیروز";
  if (days < 7) return `${toFa(days)} روز پیش`;
  if (days < 30) return `${toFa(Math.floor(days / 7))} هفته پیش`;
  return `${toFa(Math.floor(days / 30))} ماه پیش`;
}

type ListingCardProps = {
  listing: Listing;
  /** اگر از صفحه اختصاصی نمایشگاه آمده باشد، لینک با ?dealer= نگه داشته می‌شود */
  fromDealer?: string;
  /** شماره صفحه pagination در لیست اصلی — برای بازگرداندن بعد از بازگشت */
  listPage?: number;
};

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
      className="w-[70%] max-w-[200px] transition-opacity duration-300"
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

const SCROLL_KEY = "freezzle_list_scroll";

/** پاک کردن موقعیت اسکرول ذخیره‌شده — وقتی عمداً از بالای صفحه نمایشگاه باز می‌شود */
export function clearListScrollPosition() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(SCROLL_KEY);
  } catch {
    /* ignore */
  }
}

/** ذخیره موقعیت اسکرول + id آگهی + صفحه pagination قبل از رفتن به جزئیات */
export function saveListScrollPosition(
  listingId?: string,
  listPage?: number
) {
  if (typeof window === "undefined") return;
  try {
    // فاصله کارت از بالای ویوپورت — تا بعد از بازگشت همان‌جا دیده شود
    let topInView: number | null = null;
    if (listingId) {
      const safe = String(listingId).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const el = document.querySelector(
        `[data-listing-id="${safe}"]`
      ) as HTMLElement | null;
      if (el) topInView = el.getBoundingClientRect().top;
    }
    sessionStorage.setItem(
      SCROLL_KEY,
      JSON.stringify({
        path: window.location.pathname,
        listingId: listingId || null,
        page: listPage || null,
        y: window.scrollY,
        topInView,
        t: Date.now(),
      })
    );
  } catch {
    /* ignore */
  }
}

/**
 * بازگرداندن نرم به همان آگهی / همان اسکرول — یک‌بار، بدون پرش‌های متعدد
 * در صفحه اصلی و صفحه نمایشگاه بعد از ready صدا زده شود.
 */
export function restoreListScrollPosition() {
  if (typeof window === "undefined") return;
  try {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    const raw = sessionStorage.getItem(SCROLL_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as {
      path?: string;
      listingId?: string | null;
      y?: number;
      topInView?: number | null;
      t?: number;
    };
    if (
      !data.path ||
      data.path !== window.location.pathname ||
      (data.t && Date.now() - data.t > 15 * 60 * 1000)
    ) {
      return;
    }

    const apply = () => {
      if (data.listingId && typeof data.topInView === "number") {
        const id = String(data.listingId);
        const el = document.querySelector(
          `[data-listing-id="${id.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`
        ) as HTMLElement | null;
        if (el) {
          const delta = el.getBoundingClientRect().top - data.topInView;
          window.scrollTo(0, Math.max(0, window.scrollY + delta));
          return true;
        }
      }
      if (typeof data.y === "number") {
        window.scrollTo(0, Math.max(0, data.y));
        return true;
      }
      return false;
    };

    const html = document.documentElement;
    html.style.scrollBehavior = "auto";
    html.style.opacity = "0";

    const finish = () => {
      html.style.opacity = "";
      sessionStorage.removeItem(SCROLL_KEY);
    };

    requestAnimationFrame(() => {
      if (apply()) {
        requestAnimationFrame(() => {
          apply();
          finish();
        });
      } else {
        setTimeout(() => {
          apply();
          finish();
        }, 80);
      }
    });
  } catch {
    /* ignore */
  }
}


/**
 * Card shell for one listing.
 *
 * Navigation comes from `resolveCardTarget`: local rows link to `/car/<id>`,
 * public API rows to `/car/<slug>`. A row with no page at all renders as a
 * plain container (no `href`, no pointer cursor, no focus target).
 */
function CardShell({
  enabled,
  href,
  listingId,
  listPage,
  children,
}: {
  enabled: boolean;
  href: string;
  listingId: string;
  listPage?: number;
  children: React.ReactNode;
}) {
  const className =
    "bg-[var(--card)] border border-[var(--line)] rounded-[14px] overflow-hidden flex flex-row items-stretch no-underline max-sm:flex-col";

  if (!enabled) {
    return (
      <div data-listing-id={listingId} className={`${className} cursor-default`}>
        {children}
      </div>
    );
  }

  return (
    <Link
      href={href}
      data-listing-id={listingId}
      onPointerDown={() => saveListScrollPosition(listingId, listPage)}
      onClick={() => saveListScrollPosition(listingId, listPage)}
      className={`${className} cursor-pointer`}
    >
      {children}
    </Link>
  );
}

export default function ListingCard({
  listing,
  fromDealer,
  listPage,
}: ListingCardProps) {
  /** Source-aware: a public API card opens its slug page, never a local id. */
  const target = resolveCardTarget(listing, fromDealer);
  const detailDisabled = target.kind === "plain";
  const shareEnabled = canShareListing(listing);
  const isPublicApiListing = listing.source === "api";
  /**
   * The public API supplies no seller contact or conversation backend, so an
   * API card renders neither action. Local listings keep both.
   */
  const cardActions = listingContactActions(listing);
  const carHref = target.href ?? "#";
  const realImages =
    listing.images && listing.images.length > 0 ? listing.images : null;
  const idSeed =
    Number(String(listing.id).replace(/\D/g, "")) || 1;
  const photoCount = realImages
    ? realImages.length
    : isPublicApiListing
      ? 0
      : listing.premium
        ? 8
        : 4 + (idSeed % 5);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [saved, setSaved] = useState(false);

  /* سوایپ عکس — فقط موبایل */
  const touchStartX = useRef<number | null>(null);
  const swipedRef = useRef(false);
  const isMobileView = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 639px)").matches;

  const onPhotoTouchStart = (e: React.TouchEvent) => {
    // با عکس واقعی، کروسل لمسی نرم کار را انجام می‌دهد
    if (!isMobileView() || realImages) return;
    touchStartX.current = e.touches[0].clientX;
    swipedRef.current = false;
  };

  const onPhotoTouchEnd = (e: React.TouchEvent) => {
    if (!isMobileView() || touchStartX.current == null || photoCount < 2) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 40) return;
    swipedRef.current = true;
    // RTL: عکس بعدی سمت چپ است؛ برای دیدنش باید عکس را به راست بکشی (dx > 0)
    setPhotoIndex((i) =>
      dx > 0 ? (i + 1) % photoCount : (i - 1 + photoCount) % photoCount
    );
  };

  const onPhotoClickCapture = (e: React.MouseEvent) => {
    if (swipedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      swipedRef.current = false;
    }
  };

  /* کروسل موبایل — اسکرول‌اسنپ لمسی نرم، مثل صفحه جزئیات (فقط موبایل) */
  const carRef = useRef<HTMLDivElement>(null);
  const carIdx = (el: HTMLDivElement) => {
    const base = el.getBoundingClientRect().left;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < el.children.length; i++) {
      const d = Math.abs(
        (el.children[i] as HTMLElement).getBoundingClientRect().left - base
      );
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
    if (!el || !c || el.clientWidth === 0) return;
    const delta =
      c.getBoundingClientRect().left - el.getBoundingClientRect().left;
    el.scrollTo({
      left: el.scrollLeft + delta,
      behavior: smooth ? "smooth" : "auto",
    });
  };
  const onCarScroll = () => {
    const el = carRef.current;
    if (!el || el.clientWidth === 0) return;
    const i = carIdx(el);
    setPhotoIndex((p) => (p === i ? p : i));
  };

  /* تماس / چت / ورود */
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

  const sellerPhone = useMemo(() => resolveSellerPhone(listing), [listing]);
  const chatOn = useMemo(() => isChatEnabled(listing), [listing]);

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
        // نمایشگاه‌دار لاگین‌شده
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

    return () => {
      window.removeEventListener("storage", onAuthChange);
      window.removeEventListener("freezzle-auth", onAuthChange);
    };
  }, [listing.id]);

  // تایمر کد تأیید فقط برای مودال شماره تماس
  useEffect(() => {
    if (authStep !== "otp" || otpTimer <= 0) return;
    const id = setInterval(() => {
      setOtpTimer((t) => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [authStep, otpTimer]);

  const doToggleSave = useCallback(() => {
    const next = toggleFavorite({
      id: listing.id,
      brand: listing.brand,
      model: listing.model,
      year: listing.year,
      price: listing.price,
      km: listing.km,
      cityLabel: listing.cityLabel,
      bodyType: listing.bodyType,
      premium: listing.premium,
      verified: listing.verified,
      images: listing.images?.slice(0, 3),
      priceLabel: listing.priceLabel,
      priceCurrencyLabel: listing.priceCurrencyLabel,
      publicSlug: listing.publicSlug,
      source: listing.source,
      kmKnown: listing.kmKnown,
    });
    setSaved(next);
  }, [listing]);

  const handleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // اگر لاگین نیست → مودال ورود، بعد از OTP ذخیره شود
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
  };

  const goNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const n = (photoIndex + 1) % photoCount;
    setPhotoIndex(n);
    // حرکت نرم برای قدم بعدی؛ پرش از آخر به اول فوری (بدون اسکرول طولانی)
    carGo(n, Math.abs(n - photoIndex) === 1);
  };

  const goPrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const n = (photoIndex - 1 + photoCount) % photoCount;
    setPhotoIndex(n);
    carGo(n, Math.abs(n - photoIndex) === 1);
  };

  const goTo = (e: React.MouseEvent, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoIndex(idx);
    carGo(idx, true);
  };

  const handleAuthPhoneChange = useCallback(
    (value: string) => {
      const cleaned = onlyNumbers(value).slice(0, 11);
      setAuthPhone(cleaned);
      if (authError) setAuthError("");
    },
    [authError]
  );

  // ارسال کد تأیید (مشترک برای چت و شماره تماس)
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

  // تأیید کد OTP — اگر شماره نمایشگاه باشد session نمایشگاه، وگرنه شخصی
  const handleOtpSubmit = useCallback(() => {
    const code = otpDigits.join("");
    if (code.length !== 4 || !/^\d{4}$/.test(code)) {
      setOtpError("کد تأیید ۴ رقمی را کامل وارد کنید");
      return;
    }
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
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  }, []);

  const handleOtpKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
        const prevInput = document.getElementById(`otp-input-${index - 1}`);
        prevInput?.focus();
      }
    },
    [otpDigits]
  );

  const openContact = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cardActions.contact) return;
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
  };

  const openChat = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cardActions.chat) return;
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
  };

  const closeAuthModal = () => {
    setAuthModal(null);
    setAuthStep("phone");
    setAuthPhone("");
    setAuthError("");
    setOtpDigits(["", "", "", ""]);
    setOtpError("");
    setOtpTimer(0);
  };

  // عنوان آگهی که کاربر در ثبت نوشته؛ اگر نبود متن پیش‌فرض
  // (برای آگهی سرور، متن ساختگی ساخته نمی‌شود)
  const subtitle =
    listing.title?.trim() ||
    (isPublicApiListing
      ? ""
      : listing.premium
        ? `${listing.brand} ${listing.model} مدل ${toFa(listing.year)}، مشخصات خلیجی، کارکرد کم`
        : `${listing.brand} ${listing.model} مدل ${toFa(listing.year)}، آماده تحویل`);

  const timeIso =
    (listing as Listing & { postedAt?: string; createdAt?: string }).postedAt ||
    (listing as Listing & { postedAt?: string; createdAt?: string }).createdAt;
  const showTime = !!timeIso || !isPublicApiListing;
  const showLocation = !!listing.cityLabel || !!listing.address?.trim();

  const bg = PHOTO_GRADIENTS[photoIndex % PHOTO_GRADIENTS.length];
  const maxDots = Math.min(photoCount, 6);

  return (
    <>
      <CardShell
        enabled={!detailDisabled}
        href={carHref}
        listingId={listing.id}
        listPage={listPage}
      >
        <div
          className={`w-[280px] sm:w-[320px] md:w-[360px] lg:w-[380px] shrink-0 relative self-stretch min-h-[220px] sm:min-h-[240px] select-none group overflow-hidden bg-[#e8e9e6] max-sm:w-full max-sm:min-h-0 max-sm:aspect-[16/11] ${
            realImages ? "" : "max-sm:touch-pan-y"
          }`}
          style={realImages ? undefined : { background: bg }}
          onTouchStart={onPhotoTouchStart}
          onTouchEnd={onPhotoTouchEnd}
          onClickCapture={onPhotoClickCapture}
        >
          <div className="absolute top-3 start-3 z-10 flex flex-row items-center gap-1.5">
            {/* Share is only offered when the card has a real public URL. */}
            {shareEnabled && (
            <button
              className="w-7 h-7 max-sm:w-8 max-sm:h-8 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const url =
                  typeof window !== "undefined"
                    ? `${window.location.origin}/car/${listing.id}`
                    : "";
                const title = [
                  listing.brand,
                  listing.model,
                  listing.trim?.trim() && listing.trim.trim() !== listing.model
                    ? listing.trim.trim()
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                if (typeof navigator !== "undefined" && navigator.share) {
                  navigator.share({ title, url }).catch(() => {});
                } else if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard.writeText(url).catch(() => {});
                }
              }}
              aria-label="اشتراک‌گذاری"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
            </button>
            )}
            <button
              className={`w-7 h-7 max-sm:w-8 max-sm:h-8 rounded-full flex items-center justify-center hover:bg-black/70 ${
                saved ? "bg-[var(--brass)] text-white" : "bg-black/50 text-white"
              }`}
              onClick={handleSave}
              aria-label="ذخیره"
              title={saved ? "حذف از علاقه‌مندی" : "ذخیره"}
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
          </div>

          {listing.isDealer ? (
            <div className="absolute top-3 end-3 z-10 inline-flex items-center gap-1 bg-[#6B4EFF] text-white text-[10.5px] font-bold px-2.5 py-1 rounded-md tracking-wide shadow-md">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M3 21h18" />
                <path d="M5 21V7l7-4 7 4v14" />
                <path d="M9 21v-6h6v6" />
              </svg>
              نمایشگاه
            </div>
          ) : listing.vip ? (
            <div className="absolute top-3 end-3 z-10 bg-[#5b9bb8] text-white text-[10.5px] font-bold px-2.5 py-1 rounded-md tracking-wide">
              VIP
            </div>
          ) : listing.premium ? (
            <div className="absolute top-3 end-3 z-10 bg-[var(--brass)] text-white text-[10.5px] font-bold px-2.5 py-1 rounded-md">
              ویژه
            </div>
          ) : null}


          {photoCount > 1 && (
            <>
              <button
                onClick={goPrev}
                className="absolute start-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/60 max-sm:hidden"
                aria-label="عکس قبلی"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
              <button
                onClick={goNext}
                className="absolute end-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/60 max-sm:hidden"
                aria-label="عکس بعدی"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
            </>
          )}

          {photoCount > 1 && (
            <div className="absolute inset-0 z-[1] flex max-sm:hidden">
              <div className="flex-1 h-full" onClick={goPrev} />
              <div className="flex-1 h-full" onClick={goNext} />
            </div>
          )}

          {realImages ? (
            <>
              {/* کروسل نرم — موبایل (کشیدن لمسی) و دسکتاپ (فلش / کلیک / نقطه‌ها) */}
              <div
                ref={carRef}
                onScroll={onCarScroll}
                className="absolute inset-0 z-[2] flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:pointer-events-none"
              >
                {realImages.map((src, i) => (
                  <div
                    key={i}
                    className="relative shrink-0 w-full h-full snap-center snap-always overflow-hidden"
                  >
                    <img
                      src={src}
                      alt={`${listing.brand} ${listing.model}`}
                      className="absolute inset-0 w-full h-full object-cover object-center select-none"
                      draggable={false}
                      loading={i < 2 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="relative z-[2] pointer-events-none h-full flex items-center justify-center">
              <CarSilhouette variant={photoIndex} />
            </div>
          )}

          {photoCount > 0 && (
            <div className="absolute bottom-3 start-3 z-10 bg-black/65 text-white text-[11px] font-medium px-2 py-1 rounded-md flex items-center gap-1">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              {toFa(photoCount)}
            </div>
          )}

          {photoCount > 1 && (
            <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1">
              {Array.from({ length: maxDots }).map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => goTo(e, i)}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    i === photoIndex % maxDots ? "bg-white" : "bg-white/40"
                  }`}
                  aria-label={`عکس ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 px-5 py-[18px] flex flex-col justify-center gap-[9px] max-sm:px-3.5 max-sm:py-3 max-sm:gap-2">
          <div className="flex items-baseline gap-[7px]">
            {listing.priceLabel ? (
              <>
                <span className="text-[23px] font-bold tracking-tight text-[var(--text)] leading-none max-sm:text-[20px]">
                  {toFa(listing.priceLabel)}
                </span>
                {listing.priceCurrencyLabel ? (
                  <span className="text-[13px] text-[var(--muted)] font-medium">
                    {listing.priceCurrencyLabel}
                  </span>
                ) : null}
              </>
            ) : listing.priceUnavailable ? (
              <span className="text-[23px] font-bold tracking-tight text-[var(--text)] leading-none max-sm:text-[20px]">
                —
              </span>
            ) : listing.priceCurrency === "negotiable" || listing.price <= 0 ? (
              <span className="text-[23px] font-bold tracking-tight text-[var(--text)] leading-none max-sm:text-[20px]">
                توافقی
              </span>
            ) : (
              <>
                <span className="text-[23px] font-bold tracking-tight text-[var(--text)] leading-none max-sm:text-[20px]">
                  {toFa(listing.price.toLocaleString("en-US"))}
                </span>
                <span className="text-[13px] text-[var(--muted)] font-medium">تومان</span>
              </>
            )}
          </div>

          {(listing.brand || listing.model) && (
            <div className="text-[14.5px] font-semibold text-[var(--text)] flex items-center gap-2 flex-wrap leading-snug max-sm:text-[14px] max-sm:gap-1.5">
              {listing.brand ? <span>{listing.brand}</span> : null}
              {listing.brand && listing.model ? (
                <span className="w-[3px] h-[3px] rounded-full bg-[var(--muted)] shrink-0" />
              ) : null}
              {listing.model ? <span>{listing.model}</span> : null}
              {listing.model &&
                listing.trim?.trim() &&
                listing.trim.trim() !== listing.model && (
                  <>
                    <span className="w-[3px] h-[3px] rounded-full bg-[var(--muted)] shrink-0" />
                    <span className="text-[var(--muted)] font-medium">
                      {listing.trim.trim()}
                    </span>
                  </>
                )}
            </div>
          )}

          {subtitle ? (
            <p className="text-[14px] text-[var(--muted)] font-normal truncate leading-snug whitespace-nowrap">
              {subtitle}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] font-medium text-[var(--text)] max-sm:flex-wrap max-sm:gap-x-3.5 max-sm:whitespace-nowrap">
            <span className="flex items-center gap-1.5">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
              {toFa(listing.year)}
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                <path d="M4 15a8 8 0 1 1 16 0" />
                <path d="M12 15l3-4" />
              </svg>
              {listing.kmKnown === false
                ? "کارکرد نامشخص"
                : listing.km <= 0
                  ? "صفر کیلومتر"
                  : `${toFa(listing.km.toLocaleString("en-US"))} کیلومتر`}
            </span>
            {(listing.regional || !isPublicApiListing) && (
              <span className="flex items-center gap-1.5">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20" />
                </svg>
                {listing.regional?.includes("خلیج") || listing.regional === "خلیجی (GCC)" || !listing.regional ? (
                  <>
                    <span className="max-sm:hidden">سفارش خلیج</span>
                    <span className="sm:hidden">خلیجی</span>
                  </>
                ) : (
                  <>
                    <span className="max-sm:hidden">{listing.regional}</span>
                    <span className="sm:hidden">
                      {String(listing.regional).replace(/\s*[(（].*?[)）]\s*/g, "").trim() ||
                        listing.regional}
                    </span>
                  </>
                )}
              </span>
            )}
          </div>

          {showTime && (
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text)]">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {relativeTimeFa(timeIso, listing.id)}
            </div>
          )}

          {showLocation && (
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text)] flex-wrap">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span>{listing.cityLabel}</span>
              {listing.address?.trim() ? (
                <>
                  <span className="w-[3px] h-[3px] rounded-full bg-[var(--muted)] shrink-0" />
                  <span>{listing.address.trim()}</span>
                </>
              ) : null}
            </div>
          )}

          {/* دکمه‌ها — font-semibold ثابت تا عرض عوض نشود */}
          {(cardActions.contact || cardActions.chat) && (
          <div className="flex items-center gap-2.5 mt-1 flex-wrap max-sm:gap-2 max-sm:mt-1.5">
            {cardActions.contact && (
            <button
              type="button"
              className="flex items-center justify-center gap-1.5 min-w-[148px] px-[18px] py-2.5 rounded-[9px] text-[13px] font-semibold bg-[var(--green-pale)] text-[var(--green-text)] hover:bg-[var(--green)] hover:text-white transition-colors max-sm:flex-1 max-sm:min-w-0 max-sm:px-3 max-sm:py-3"
              onClick={openContact}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
              </svg>
              نمایش شماره تماس
            </button>
            )}
            {cardActions.chat && (
            <button
              type="button"
              className={`flex items-center justify-center gap-1.5 min-w-[72px] px-[18px] py-2.5 rounded-[9px] text-[13px] font-semibold transition-colors max-sm:min-w-[64px] max-sm:px-3 max-sm:py-3 ${
                chatOn
                  ? "bg-[var(--red-pale)] text-[var(--red-text)] hover:bg-[var(--red-text)] hover:text-white"
                  : "bg-[var(--line)] text-[var(--muted)] cursor-not-allowed opacity-80"
              }`}
              onClick={openChat}
              title={chatOn ? "گفتگو با فروشنده" : "فروشنده چت را غیرفعال کرده است"}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
              چت
            </button>
            )}
          </div>
          )}
        </div>
      </CardShell>

      {/* مودال ورود برای چت — تم طلایی/برنجی با دو مرحله (شماره + کد تأیید) */}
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
                    <Link
                      href="/terms"
                      className="text-[var(--brass)] font-medium hover:underline"
                    >
                      شرایط استفاده
                    </Link>{" "}
                    و{" "}
                    <Link
                      href="/privacy"
                      className="text-[var(--brass)] font-medium hover:underline"
                    >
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
                        id={`otp-input-${i}`}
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
                    <p className="text-[var(--red-text)] text-xs text-center">
                      {otpError}
                    </p>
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
                        otpTimer > 0
                          ? "text-gray-400 cursor-not-allowed"
                          : "hover:text-[var(--text)]"
                      }`}
                    >
                      {otpTimer > 0
                        ? `ارسال مجدد (${toFa(otpTimer)})`
                        : "ارسال مجدد"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* مودال شماره تماس — تم برنجی مثل چت (مرحله شماره + کد تأیید) */}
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
                    <Link
                      href="/terms"
                      className="text-[var(--brass)] font-medium hover:underline"
                    >
                      شرایط استفاده
                    </Link>{" "}
                    و{" "}
                    <Link
                      href="/privacy"
                      className="text-[var(--brass)] font-medium hover:underline"
                    >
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
                        id={`otp-input-${i}`}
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
                    <p className="text-[var(--red-text)] text-xs text-center">
                      {otpError}
                    </p>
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
                        otpTimer > 0
                          ? "text-gray-400 cursor-not-allowed"
                          : "hover:text-[var(--text)]"
                      }`}
                    >
                      {otpTimer > 0
                        ? `ارسال مجدد (${toFa(otpTimer)})`
                        : "ارسال مجدد"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* مودال نمایش شماره تماس فروشنده — تم تیره هماهنگ */}
      {cardActions.contact && showContact && (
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
                {listing.trim?.trim() && listing.trim.trim() !== listing.model
                  ? ` ${listing.trim.trim()}`
                  : ""}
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

      <ChatModal
        open={cardActions.chat && showChat}
        onClose={() => setShowChat(false)}
        listing={listing}
      />

      {chatDisabledNotice && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] px-4 py-3 rounded-xl bg-[var(--ink)] text-white text-[13.5px] font-semibold shadow-lg max-w-[90vw] text-center max-sm:w-max"
          role="status"
        >
          فروشنده چت را غیرفعال کرده است
        </div>
      )}
    </>
  );
}
