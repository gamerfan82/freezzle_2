"use client";

import { useState, useEffect, useRef, useCallback, Suspense, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import AuthModal, {
  getStoredPhone,
  clearAuth,
  type DealerData,
} from "@/components/AuthModal";
import { useSession } from "@/components/SessionProvider";

const TOPBAR_TEXT =
  "جامع‌ترین پلتفرم تخصصی خرید و فروش خودروهای پلاک مناطق آزاد ایران";

/* ---------------------------------------------
   لینک‌های منوی موبایل
--------------------------------------------- */
const FREE_ZONES = [
  { href: "/#search-section", label: "همه مناطق" },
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
];

const MOBILE_NAV = [
  {
    id: "free-zones",
    href: "/#search-section",
    label: "خودروهای مناطق آزاد",
    desc: "قشم، کیش، ارس و ...",
    icon: "car",
    expandable: true,
  },
  {
    id: "uae",
    href: "/order?view=browse",
    label: "خودروهای امارات",
    desc: "موجودی لحظه‌ای",
    icon: "globe",
  },
  {
    id: "order",
    href: "/order",
    label: "سفارش از امارات",
    desc: "ثبت درخواست خرید",
    icon: "plane",
  },
  {
    id: "budget",
    href: "/order?view=home#budget-section",
    label: "انتخاب بر اساس بودجه",
    desc: "متناسب با بودجه شما",
    icon: "wallet",
  },
  {
    id: "dealers",
    href: "/dealers",
    label: "نمایشگاه‌ها",
    desc: "نمایشگاه‌های تأییدشده",
    icon: "store",
  },
  {
    id: "compare",
    href: "/compare",
    label: "مقایسه خودرو",
    desc: "کنار هم ببین و انتخاب کن",
    icon: "compare",
  },
  {
    id: "about",
    href: "/about",
    label: "درباره ما",
    desc: "آشنایی با فری‌زل",
    icon: "info",
  },
  {
    id: "terms",
    href: "/terms",
    label: "قوانین و مقررات",
    desc: "شرایط استفاده از سایت",
    icon: "file",
  },
];

/* ---------------------------------------------
   آیکون‌ها
--------------------------------------------- */
function IconUser({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function IconSearch({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="M21 21l-4.35-4.35" />
    </svg>
  );
}

function IconClose({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function IconChevron({ open }: { open: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={`opacity-50 transition-transform ${open ? "rotate-180" : ""}`}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function IconLogout() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

function IconStore({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function IconMenu({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function NavIcon({ type, size = 20 }: { type: string; size?: number }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (type) {
    case "car":
      return (
        <svg {...props}>
          <path d="M5 17h14M5 17a2 2 0 01-2-2V9.5L7 5h10l4 4.5V15a2 2 0 01-2 2M7 17v2M17 17v2" />
          <circle cx="7.5" cy="14" r="1.5" />
          <circle cx="16.5" cy="14" r="1.5" />
        </svg>
      );
    case "globe":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...props}>
          <path d="M3 7h18v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
          <path d="M3 7l2.5-3.5h13L21 7M16 13h2" />
        </svg>
      );
    case "store":
      return (
        <svg {...props}>
          <path d="M3 9l1.5-5h15L21 9M3 9v10a1 1 0 001 1h16a1 1 0 001-1V9M9 20V12h6v8" />
        </svg>
      );
    case "compare":
      return (
        <svg {...props}>
          <path d="M9 5H5v14h4M15 5h4v14h-4M9 12h6" />
        </svg>
      );
    case "plane":
      return (
        <svg {...props}>
          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    case "info":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      );
    case "file":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
        </svg>
      );
    default:
      return null;
  }
}

/* ---------------------------------------------
   منوی کاربر / نمایشگاه‌دار
--------------------------------------------- */
function UserMenu({
  name,
  isDealer,
  onLogout,
  compact = false,
}: {
  name: string;
  isDealer?: boolean;
  onLogout: () => void;
  /** روی موبایل فقط آواتار دایره‌ای — بدون برهم‌ریختن هدر */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const initial = name.charAt(0);
  const buttonLabel = isDealer ? "نمایشگاه" : "حساب من";

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={buttonLabel}
        className={
          compact
            ? "w-10 h-10 flex items-center justify-center rounded-full transition-opacity hover:opacity-90"
            : "flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-[var(--line)] bg-white hover:bg-[var(--paper)] transition-colors"
        }
      >
        <div
          className={`rounded-full text-white flex items-center justify-center font-bold shrink-0 ${
            compact ? "w-9 h-9 text-sm" : "w-8 h-8 text-sm"
          } ${isDealer ? "bg-[var(--brass)]" : "bg-[var(--green)]"}`}
        >
          {initial}
        </div>
        {!compact && (
          <>
            <span className="text-sm font-semibold text-[var(--text)] hidden sm:inline">
              {buttonLabel}
            </span>
            <IconChevron open={open} />
          </>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div
            role="menu"
            dir="rtl"
            className={`absolute top-[calc(100%+8px)] min-w-[200px] max-w-[260px] bg-white border border-[var(--line)] rounded-xl shadow-xl py-1.5 z-[70] ${
              compact ? "left-0" : "left-0"
            }`}
          >
            {isDealer && (
              <div className="px-4 py-2 border-b border-[var(--line)]">
                <p className="text-[11px] text-[var(--muted)]">نمایشگاه‌دار</p>
                <p className="text-sm font-semibold text-[var(--text)] truncate" title={name}>
                  {name}
                </p>
              </div>
            )}
            <Link
              href={isDealer ? "/panel/dealer" : "/panel"}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--paper)]"
            >
              {isDealer ? <IconStore size={16} /> : <IconUser size={16} />}
              {isDealer ? "پنل نمایشگاه" : "پنل من"}
            </Link>
            <button
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[var(--red-text)] hover:bg-[var(--red-pale)]"
            >
              <IconLogout />
              خروج از حساب
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------
   باکس جستجو
--------------------------------------------- */
function SearchBox({
  query,
  onChange,
  onSubmit,
  onClear,
  autoFocus,
}: {
  query: string;
  onChange: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  onClear: () => void;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <form
      onSubmit={onSubmit}
      role="search"
      className="flex-1 flex items-center bg-[var(--paper)] border border-[var(--line)] rounded-full px-3.5 sm:px-4 py-2.5 gap-2 max-w-none sm:max-w-[420px] focus-within:border-[var(--green)] focus-within:ring-2 focus-within:ring-[var(--green)]/15 transition-all"
    >
      <button type="submit" className="opacity-50 hover:opacity-80 shrink-0 transition-opacity" aria-label="جستجو">
        <IconSearch size={16} />
      </button>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="جستجوی خودرو، برند یا مدل..."
        className="border-none bg-transparent outline-none text-sm w-full text-[var(--text)] placeholder:text-[var(--muted)]"
      />
      {query && (
        <button
          type="button"
          onClick={() => {
            onClear();
            inputRef.current?.focus();
          }}
          className="opacity-40 hover:opacity-70 shrink-0 transition-opacity"
          aria-label="پاک کردن"
        >
          <IconClose size={14} />
        </button>
      )}
    </form>
  );
}

/* ---------------------------------------------
   منوی موبایل — طراحی جدید
--------------------------------------------- */
function MobileNavDrawer({
  open,
  onClose,
  onSellClick,
  isLoggedIn,
  displayName,
  isDealer,
  onLoginClick,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  onSellClick: () => void;
  isLoggedIn: boolean;
  displayName: string;
  isDealer: boolean;
  onLoginClick: () => void;
  onLogout: () => void;
}) {
  const [zonesOpen, setZonesOpen] = useState(false);

  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  // ریست زیرمنوی شهرها وقتی منو بسته شد
  useEffect(() => {
    if (!open) setZonesOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-[80] bg-[var(--ink)]/60 backdrop-blur-[2px] transition-opacity duration-300 sm:hidden ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel — از پایین به بالا */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی اصلی"
        className={`fixed inset-x-0 bottom-0 z-[90] sm:hidden flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ maxHeight: "92dvh" }}
      >
        <div className="bg-[var(--card)] rounded-t-[22px] shadow-[0_-8px_40px_rgba(0,0,0,0.18)] flex flex-col overflow-hidden" style={{ maxHeight: "92dvh" }}>
          {/* Handle + close */}
          <div className="flex items-center justify-between px-5 pt-3 pb-2 shrink-0">
            <div className="w-10" />
            <div className="w-10 h-1 rounded-full bg-[var(--line)]" />
            <button
              onClick={onClose}
              className="w-10 h-10 -me-2 flex items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
              aria-label="بستن"
            >
              <IconClose size={18} />
            </button>
          </div>

          {/* Brand row */}
          <div className="px-5 pb-4 flex items-center justify-between shrink-0">
            <div>
              <p className="font-extrabold text-[22px] tracking-tight text-[var(--text)] leading-none">
                فری‌زل<span className="text-[var(--brass)]">.</span>
              </p>
              <p className="text-[11px] text-[var(--muted)] mt-1">بازار تخصصی خودروهای مناطق آزاد</p>
            </div>
            {isLoggedIn ? (
              <Link
                href={isDealer ? "/panel/dealer" : "/panel"}
                onClick={onClose}
                className="flex items-center gap-2 ps-2 pe-3 py-1.5 rounded-full bg-[var(--paper)] border border-[var(--line)]"
              >
                <div
                  className={`w-7 h-7 rounded-full text-white flex items-center justify-center text-xs font-bold ${
                    isDealer ? "bg-[var(--brass)]" : "bg-[var(--green)]"
                  }`}
                >
                  {displayName.charAt(0)}
                </div>
                <span className="text-[13px] font-semibold text-[var(--text)] max-w-[90px] truncate">
                  {displayName}
                </span>
              </Link>
            ) : (
              <button
                onClick={() => {
                  onClose();
                  onLoginClick();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--green)] text-white text-[13px] font-bold"
              >
                <IconUser size={15} />
                ورود
              </button>
            )}
          </div>

          {/* Nav items */}
          <nav className="flex-1 overflow-y-auto px-3 pb-3">
            <ul className="space-y-1">
              {MOBILE_NAV.map((item) => {
                const isExpandable = !!item.expandable;

                if (isExpandable) {
                  return (
                    <li key={item.id} className="rounded-2xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setZonesOpen((v) => !v)}
                        className={`w-full flex items-center gap-3.5 px-3 py-3 transition-colors group text-right ${
                          zonesOpen
                            ? "bg-[var(--paper)]"
                            : "hover:bg-[var(--paper)] active:bg-[var(--line)]/40"
                        }`}
                        aria-expanded={zonesOpen}
                      >
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            zonesOpen
                              ? "bg-[var(--green)] text-white"
                              : "bg-[var(--green-pale)] text-[var(--green)] group-hover:bg-[var(--green)] group-hover:text-white"
                          }`}
                        >
                          <NavIcon type={item.icon} size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold text-[var(--text)] leading-tight">
                            {item.label}
                          </p>
                          <p className="text-[12px] text-[var(--muted)] mt-0.5 leading-tight">
                            {item.desc}
                          </p>
                        </div>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          className={`text-[var(--muted)] opacity-50 shrink-0 transition-transform duration-200 ${
                            zonesOpen ? "-rotate-90" : "rotate-180"
                          }`}
                        >
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </button>

                      {/* لیست شهرها — کپسولی مثل طراحی اصلی */}
                      <div
                        className={`overflow-hidden transition-all duration-250 ease-out ${
                          zonesOpen ? "max-h-[520px] opacity-100" : "max-h-0 opacity-0"
                        }`}
                      >
                        <ul className="bg-[var(--paper)]/60 px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
                          {FREE_ZONES.map((zone) => {
                            const isAll = zone.label === "همه مناطق";
                            const isOther = zone.label === "سایر مناطق";
                            return (
                              <li
                                key={zone.href + zone.label}
                                className={isOther ? "col-span-2" : undefined}
                              >
                                <Link
                                  href={zone.href}
                                  onClick={onClose}
                                  className={`block px-3 py-2.5 rounded-full text-[13px] font-medium text-center transition-colors border ${
                                    isAll
                                      ? "bg-[var(--green-pale)] border-[var(--green)] text-[var(--green)]"
                                      : "bg-white border-[var(--line)] text-[var(--text)] hover:border-[var(--green)] hover:bg-[var(--green-pale)]/40 active:bg-[var(--green-pale)]"
                                  }`}
                                >
                                  {zone.label}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      className="flex items-center gap-3.5 px-3 py-3 rounded-2xl hover:bg-[var(--paper)] active:bg-[var(--line)]/40 transition-colors group"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[var(--green-pale)] text-[var(--green)] flex items-center justify-center shrink-0 group-hover:bg-[var(--green)] group-hover:text-white transition-colors">
                        <NavIcon type={item.icon} size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-[var(--text)] leading-tight">
                          {item.label}
                        </p>
                        <p className="text-[12px] text-[var(--muted)] mt-0.5 leading-tight">
                          {item.desc}
                        </p>
                      </div>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[var(--muted)] opacity-40 shrink-0 rotate-180">
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Bottom CTA */}
          <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[var(--line)] bg-[var(--card)] shrink-0 space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSellClick();
              }}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-[var(--red-text)] text-white text-[15px] font-bold hover:opacity-95 active:scale-[0.98] transition-all"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              ثبت آگهی فروش
            </button>

            {isLoggedIn && (
              <button
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="w-full py-2.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--red-text)] transition-colors"
              >
                خروج از حساب
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------
   Header اصلی
--------------------------------------------- */
function HeaderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [showAuth, setShowAuth] = useState(false);
  const [dealer, setDealer] = useState<DealerData | null>(null);
  const { status, user, logout } = useSession();
  const [authMode, setAuthMode] = useState<"login" | "sell">("login");
  const [query, setQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    // هویت کاربر عادی از SessionProvider می‌آید؛ این شنونده فقط وضعیت
    // نمایشگاه را همگام نگه می‌دارد (ورود نمایشگاه همچنان localStorage است).
    const syncAuth = () => {
      // P4-10.4.2-E - a legacy dealer record is not a login: no dealer UI here.
      setDealer(null);
    };
    syncAuth();
    window.addEventListener("storage", syncAuth);
    window.addEventListener("freezzle-auth", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("freezzle-auth", syncAuth);
    };
  }, []);

  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  const handleLogout = useCallback(() => {
    // خروج واقعی از بک‌اند (کوکی HttpOnly) + پاک‌سازی هویت محلی موبایل/نمایشگاه.
    void logout();
    clearAuth();
    setDealer(null);
  }, [logout]);

  const handleSellClick = useCallback(() => {
    if (user) {
      router.push("/panel/new");
      return;
    }
    const phone = getStoredPhone();
    if (phone) {
      router.push("/panel/new");
      return;
    }
    setAuthMode("sell");
    setShowAuth(true);
  }, [router, user]);

  const handleLoginClick = useCallback(() => {
    setAuthMode("login");
    setShowAuth(true);
  }, []);

  /** داخل صفحه /order (موبایل و دسکتاپ): جستجو همان‌جا فیلتر شود */
  const isOrderMobile = () => !!pathname && pathname.startsWith("/order");

  const handleSearch = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const q = query.trim();
      // داخل صفحه سفارش: جستجو همان‌جا (لیست خودروهای موجود) انجام شود
      if (isOrderMobile()) {
        const params = new URLSearchParams(searchParams.toString());
        params.set("view", "browse");
        if (q) params.set("q", q);
        else params.delete("q");
        router.push(`/order?${params.toString()}`);
        setMobileSearchOpen(false);
        return;
      }
      router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
      setMobileSearchOpen(false);
    },
    [query, router, searchParams, pathname]
  );

  const handleClearSearch = useCallback(() => {
    setQuery("");
    if (isOrderMobile()) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("q");
      router.push(`/order?${params.toString()}`);
      return;
    }
    router.push("/");
  }, [router, searchParams, pathname]);

  const isDealer = !!dealer;
  const isLoggedIn = !!(
    user ||
    (dealer && (dealer.status === "approved" || dealer.status === "pending"))
  );
  const displayName =
    dealer?.exhibitionName || user?.name || user?.email || "کاربر";
  // تا پایان بازیابی نشست، وضعیت ورود را قطعی نشان نده.
  const authPending = status === "initializing" && !isDealer;

  return (
    <>
      {/* Topbar — فقط دسکتاپ */}
      <div className="hidden sm:flex bg-[var(--ink)] text-white text-[12px] px-6 py-1.5 justify-center tracking-wide">
        <span className="opacity-70">{TOPBAR_TEXT}</span>
      </div>

      <header className="sticky top-0 z-50 bg-[var(--card)]/95 backdrop-blur-md border-b border-[var(--line)]">
        {/* ===== موبایل ===== */}
        {/* [کاربر] [سرچ] — .فری‌زل وسط — [سه خط] راست؛ لاگین = فقط آواتار ثابت */}
        <div
          dir="ltr"
          className="sm:hidden relative flex items-center justify-between px-3 h-14"
        >
          {/* چپ: کاربر + سرچ — بدون دایره دور آیکون‌ها */}
          <div className="flex items-center gap-0.5 z-10 w-[88px]">
            {authPending ? (
              <span
                className="block w-10 h-10 sm:w-24 rounded-lg bg-[var(--line)]/60 animate-pulse"
                aria-label="در حال بررسی نشست"
              />
            ) : isLoggedIn ? (
              <UserMenu
                name={displayName}
                isDealer={isDealer}
                onLogout={handleLogout}
                compact
              />
            ) : (
              <button
                onClick={handleLoginClick}
                className="w-10 h-10 flex items-center justify-center text-[var(--text)] hover:opacity-60 transition-opacity"
                aria-label="ورود"
              >
                <IconUser size={22} />
              </button>
            )}

            <button
              onClick={() => setMobileSearchOpen((v) => !v)}
              className={`w-10 h-10 flex items-center justify-center transition-colors ${
                mobileSearchOpen
                  ? "text-[var(--green)]"
                  : "text-[var(--text)] hover:opacity-60"
              }`}
              aria-label="جستجو"
              aria-expanded={mobileSearchOpen}
            >
              <IconSearch size={22} />
            </button>
          </div>

          {/* وسط: نقطه + فری‌زل (جابه‌جا شده) */}
          <Link
            href="/"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-extrabold text-[19px] tracking-tight flex items-baseline gap-0.5"
          >
            <span className="text-[var(--brass)]">.</span>
            فری‌زل
          </Link>

          {/* راست: سه خط — بدون دایره */}
          <div className="flex justify-end z-10 w-[88px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="w-10 h-10 flex items-center justify-center text-[var(--text)] hover:opacity-60 transition-opacity"
              aria-label="منو"
              aria-expanded={mobileMenuOpen}
            >
              <IconMenu size={22} />
            </button>
          </div>
        </div>

        {/* سرچ موبایل */}
        <div
          className={`sm:hidden overflow-hidden transition-all duration-250 ease-out ${
            mobileSearchOpen ? "max-h-16 opacity-100" : "max-h-0 opacity-0"
          }`}
        >
          <div className="px-3 pb-3">
            <SearchBox
              query={query}
              onChange={setQuery}
              onSubmit={handleSearch}
              onClear={handleClearSearch}
              autoFocus={mobileSearchOpen}
            />
          </div>
        </div>

        {/* ===== دسکتاپ ===== */}
        <div className="hidden sm:flex max-w-[1180px] mx-auto items-center gap-7 px-6 py-3.5">
          <Link
            href="/"
            className="font-extrabold text-[26px] tracking-tight flex items-baseline gap-0.5 shrink-0"
          >
            فری‌زل
            <span className="text-[var(--brass)]">.</span>
          </Link>

          <div className="flex-1">
            <SearchBox
              query={query}
              onChange={setQuery}
              onSubmit={handleSearch}
              onClear={handleClearSearch}
            />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {authPending ? (
              <span
                className="block w-10 h-10 sm:w-24 rounded-lg bg-[var(--line)]/60 animate-pulse"
                aria-label="در حال بررسی نشست"
              />
            ) : isLoggedIn ? (
              <UserMenu
                name={displayName}
                isDealer={isDealer}
                onLogout={handleLogout}
              />
            ) : (
              <button
                onClick={handleLoginClick}
                className="bg-white text-[var(--text)] border border-[var(--line)] px-4 py-2.5 rounded-lg font-semibold text-sm hover:bg-[var(--paper)] transition-colors whitespace-nowrap flex items-center gap-2"
              >
                <IconUser />
                ورود
              </button>
            )}

            <button
              onClick={handleSellClick}
              className="bg-[var(--red-text)] text-white border border-transparent px-5 py-2.5 rounded-lg font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              فروش خودرو
            </button>
          </div>
        </div>
      </header>

      {/* منوی موبایل جدید */}
      <MobileNavDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onSellClick={handleSellClick}
        isLoggedIn={isLoggedIn}
        displayName={displayName}
        isDealer={isDealer}
        onLoginClick={handleLoginClick}
        onLogout={handleLogout}
      />

      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
        onSuccess={() => {
          // نشست توسط SessionProvider به‌روزرسانی شده است.
          setDealer(null);
        }}
        onDealerSuccess={(d) => {
          setDealer(d);
        }}
        variant={authMode === "sell" ? "sell" : "default"}
        redirectTo={authMode === "sell" ? "/panel/new" : "/panel"}
      />
    </>
  );
}

export default function Header() {
  return (
    <Suspense
      fallback={
        // موبایل: تا آماده شدن هدر اصلی، قاب هدر با همان ارتفاع و لوگو دیده شود (دسکتاپ مثل قبل خالی)
        <header className="sm:hidden sticky top-0 z-50 bg-[var(--card)]/95 backdrop-blur-md border-b border-[var(--line)]">
          <div dir="ltr" className="relative flex items-center justify-between px-3 h-14">
            <div className="flex items-center gap-0.5 z-10 w-[88px]">
              <span className="w-10 h-10 flex items-center justify-center">
                <span className="w-9 h-9 rounded-full bg-[var(--line)]/70" />
              </span>
              <span className="w-10 h-10 flex items-center justify-center text-[var(--text)]">
                <IconSearch size={22} />
              </span>
            </div>
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-extrabold text-[19px] tracking-tight flex items-baseline gap-0.5">
              <span className="text-[var(--brass)]">.</span>
              فری‌زل
            </span>
            <div className="flex justify-end z-10 w-[88px]">
              <span className="w-10 h-10 flex items-center justify-center text-[var(--text)]">
                <IconMenu size={22} />
              </span>
            </div>
          </div>
        </header>
      }
    >
      <HeaderContent />
    </Suspense>
  );
}
