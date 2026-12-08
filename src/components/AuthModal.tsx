"use client";

import { useState, useCallback, useEffect, useRef, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createTrialSubscription,
  isSubscriptionActive,
  type DealerSubscription,
} from "@/lib/dealerPlans";
import { useSession } from "@/components/SessionProvider";
import {
  describeAuthError,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  type AuthUser,
} from "@/lib/api/auth";

const AUTH_KEY = "freezzle_user_phone";
const DEALER_AUTH_KEY = "freezzle_dealer";
/** رجیستری پایدار نمایشگاه‌داران — با خروج پاک نمی‌شود */
const DEALERS_DB_KEY = "freezzle_dealers_db";

const toEnglishDigits = (str: string) =>
  str.replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString());

const onlyNumbers = (str: string) => toEnglishDigits(str).replace(/\D/g, "");

const isValidIranianMobile = (phone: string) =>
  /^09\d{9}$/.test(onlyNumbers(phone));

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

/** کارمند نمایشگاه — حداکثر ۲ نفر؛ با OTP موبایل وارد همان پنل می‌شوند */
export type DealerEmployee = {
  phone: string;
  name: string;
};

type DealerDataEarly = {
  username: string;
  password: string;
  exhibitionName: string;
  /** نام لاتین نمایشگاه (برای پوستر و صفحه عمومی) */
  exhibitionNameLatin?: string;
  /** اسلاگ URL صفحه عمومی — /dealer/[slug] */
  slug?: string;
  managerName: string;
  mobile: string;
  /**
   * سازگاری با داده قدیم — قبلاً منطقه آزاد ثبت می‌شد.
   * در مدل جدید province + city مبناست؛ freeZone فقط برای مهاجرت نگه داشته می‌شود.
   */
  freeZone?: string;
  /** استان محل نمایشگاه */
  province?: string;
  /** شهر محل نمایشگاه */
  city?: string;
  businessLicense: string;
  email: string;
  address: string;
  nationalId: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  /** حداکثر ۲ کارمند — فقط مدیر می‌تواند ویرایش کند */
  employees?: DealerEmployee[];
  /** توضیحات صفحه عمومی نمایشگاه */
  about?: string | null;
  /** عکس پروفایل صفحه عمومی */
  avatar?: string | null;
  /** کاور صفحه عمومی */
  cover?: string | null;
  /** شماره تماس عمومی صفحه نمایشگاه (تک‌شماره — سازگاری با داده قدیم) */
  publicContactPhone?: string;
  /** شماره‌های تماس عمومی صفحه نمایشگاه (چندتایی با تیک) */
  publicContactPhones?: string[];
  /** اشتراک نمایشگاه (trial / پلن ماهانه) */
  subscription?: DealerSubscription | null;
};
function readDealersDb(): DealerDataEarly[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DEALERS_DB_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as DealerDataEarly[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeDealersDb(list: DealerDataEarly[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DEALERS_DB_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** ذخیره/به‌روزرسانی نمایشگاه در رجیستری پایدار (بر اساس موبایل) */
function upsertDealerInDb(dealer: DealerDataEarly) {
  const list = readDealersDb();
  const mobile = onlyNumbers(dealer.mobile);
  const idx = list.findIndex((d) => onlyNumbers(d.mobile) === mobile);
  if (idx >= 0) list[idx] = { ...dealer, mobile };
  else list.push({ ...dealer, mobile });
  writeDealersDb(list);
}

/**
 * آیا این شماره قبلاً مدیر یا کارمند نمایشگاه دیگری است؟
 * (یک شماره فقط می‌تواند به یک نمایشگاه متصل باشد)
 */
export function getEmployeePhoneConflict(
  phone: string,
  excludeManagerMobile: string
): {
  exhibitionName: string;
  mobile: string;
  as: "manager" | "employee";
} | null {
  const p = onlyNumbers(phone);
  const exclude = onlyNumbers(excludeManagerMobile);
  if (!p) return null;
  const list = readDealersDb();
  for (const d of list) {
    const dm = onlyNumbers(d.mobile);
    if (dm === exclude) continue; // خود همین نمایشگاه
    if (dm === p) {
      return {
        exhibitionName: d.exhibitionName || d.username || "نامشخص",
        mobile: dm,
        as: "manager",
      };
    }
    if ((d.employees || []).some((e) => onlyNumbers(e.phone) === p)) {
      return {
        exhibitionName: d.exhibitionName || d.username || "نامشخص",
        mobile: dm,
        as: "employee",
      };
    }
  }
  return null;
}

/** به‌روزرسانی لیست کارمندان نمایشگاه در رجیستری (حداکثر ۲ نفر)
 *  شماره نباید مدیر یا کارمند هیچ نمایشگاه دیگری باشد.
 */
export function updateDealerEmployeesInDb(
  managerMobile: string,
  employees: DealerEmployee[]
): DealerDataEarly | null {
  const list = readDealersDb();
  const m = onlyNumbers(managerMobile);
  const idx = list.findIndex((d) => onlyNumbers(d.mobile) === m);
  if (idx < 0) return null;

  const cleaned: DealerEmployee[] = [];
  const seen = new Set<string>();
  for (const e of employees) {
    const p = onlyNumbers(e.phone);
    if (!isValidIranianMobile(p)) continue;
    if (p === m) continue; // موبایل مدیر را دوباره کارمند نکن
    if (seen.has(p)) continue;
    // یک شماره فقط متعلق به یک نمایشگاه است
    if (getEmployeePhoneConflict(p, m)) continue;
    seen.add(p);
    cleaned.push({
      phone: p,
      name: (e.name || "").trim().slice(0, 40),
    });
    if (cleaned.length >= 2) break;
  }

  list[idx] = { ...list[idx], employees: cleaned };
  writeDealersDb(list);
  return list[idx];
}


function IconChevronLeft() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

type AuthMode = "user" | "dealer-login" | "dealer-register" | "dealer-forgot";

export type DealerData = {
  username: string;
  password: string;
  exhibitionName: string;
  /** نام لاتین نمایشگاه (برای پوستر و صفحه عمومی) */
  exhibitionNameLatin?: string;
  /** اسلاگ URL صفحه عمومی — /dealer/[slug] */
  slug?: string;
  managerName: string;
  mobile: string;
  /** سازگاری با داده قدیم */
  freeZone?: string;
  /** استان محل نمایشگاه */
  province?: string;
  /** شهر محل نمایشگاه */
  city?: string;
  businessLicense: string;
  email: string;
  address: string;
  nationalId: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  /** حداکثر ۲ کارمند */
  employees?: DealerEmployee[];
  /** شماره‌ای که الان وارد شده (مدیر یا کارمند) — فقط در session */
  sessionPhone?: string;
  /** نقش ورود فعلی — فقط در session */
  sessionRole?: "manager" | "employee";
  /** توضیحات صفحه عمومی نمایشگاه */
  about?: string | null;
  /** عکس پروفایل صفحه عمومی */
  avatar?: string | null;
  /** کاور صفحه عمومی */
  cover?: string | null;
  /** شماره تماس عمومی صفحه نمایشگاه (تک‌شماره — سازگاری با داده قدیم) */
  publicContactPhone?: string;
  /** شماره‌های تماس عمومی صفحه نمایشگاه (چندتایی با تیک) */
  publicContactPhones?: string[];
  /** اشتراک نمایشگاه */
  subscription?: DealerSubscription | null;
};

type AuthModalProps = {
  open: boolean;
  onClose: () => void;
  /**
   * کاربر عادی با ایمیل/رمز وارد شد — نتیجه هویت بک‌اند است (شناسه/ایمیل)،
   * نه شماره تماس. هرگز آن را در فیلد یا متغیر شماره استفاده نکنید.
   */
  onSuccess?: (user: AuthUser) => void;
  onDealerSuccess?: (dealer: DealerData) => void;
  redirectTo?: string;
  /**
   * اگر true باشد بعد از تأیید OTP هیچ redirectی انجام نمی‌شود
   * (مثلاً وقتی از صفحه سفارش فقط برای دیدن «سفارش‌های من» کد می‌گیرد)
   */
  preventRedirect?: boolean;
  variant?: "default" | "sell";
  initialMode?: AuthMode;
  /**
   * @deprecated فقط برای مسیرهای قدیمی مبتنی بر موبایل. ورود ایمیل/رمز فیلد
   * شماره ندارد، بنابراین این prop اثر رفتاری ندارد و فقط برای سازگاری نوع
   * باقی مانده است.
   */
  initialPhone?: string;
  /** @deprecated — ببینید initialPhone */
  lockPhone?: boolean;
};

/** استان‌های پوشش‌داده‌شده برای ثبت و فیلتر نمایشگاه */
export const DEALER_PROVINCES = [
  "هرمزگان",
  "گیلان",
  "خوزستان",
  "آذربایجان شرقی",
  "آذربایجان غربی",
  "مازندران",
  "سیستان و بلوچستان",
  "گلستان",
  "بوشهر",
  "کرمانشاه",
  "سایر استان‌ها",
] as const;

/**
 * شهرهای هر استان — همان لیست فیلتر آگهی‌ها (ZONE_CITIES)
 * بدون «همه شهرها»؛ برای فرم ثبت‌نام نمایشگاه
 */
export const DEALER_PROVINCE_CITIES: Record<string, string[]> = {
  // قشم + کیش (هرمزگان)
  هرمزگان: [
    "قشم",
    "کیش",
    "بندرعباس",
    "میناب",
    "بندرلنگه",
    "رودان",
    "حاجی‌آباد",
    "پارسیان",
    "بندرخمیر",
    "سیریک",
    "جاسک",
    "بستک",
    "درگهان",
    "کنگ",
    "سایر",
  ],
  // انزلی (گیلان)
  گیلان: [
    "بندرانزلی",
    "رشت",
    "لاهیجان",
    "لنگرود",
    "رودسر",
    "آستانه اشرفیه",
    "فومن",
    "صومعه‌سرا",
    "تالش",
    "آستارا",
    "سیاهکل",
    "خمام",
    "ماسال",
    "رودبار",
    "سایر",
  ],
  // اروند (خوزستان)
  خوزستان: [
    "آبادان",
    "خرمشهر",
    "اهواز",
    "ماهشهر",
    "بندر امام",
    "شادگان",
    "سوسنگرد",
    "سایر",
  ],
  // ارس (آذربایجان شرقی)
  "آذربایجان شرقی": [
    "جلفا",
    "هادیشهر",
    "تبریز",
    "مرند",
    "اهر",
    "شبستر",
    "آذرشهر",
    "بستان‌آباد",
    "اسکو",
    "سهند",
    "کلیبر",
    "ورزقان",
    "سایر",
  ],
  // ماکو (آذربایجان غربی)
  "آذربایجان غربی": [
    "ماکو",
    "بازرگان",
    "شوط",
    "پلدشت",
    "چالدران",
    "سایر",
  ],
  // مازندران
  مازندران: [
    "ساری",
    "آمل",
    "بابل",
    "قائم‌شهر",
    "بابلسر",
    "نوشهر",
    "چالوس",
    "محمودآباد",
    "فریدونکنار",
    "تنکابن",
    "سایر",
  ],
  // چابهار
  "سیستان و بلوچستان": ["چابهار", "کنارک", "سایر"],
  // اینچه‌برون
  گلستان: ["اینچه‌برون", "گنبدکاووس", "سایر"],
  // بوشهر
  بوشهر: ["بوشهر", "سایر"],
  // قصر شیرین
  کرمانشاه: ["قصر شیرین", "سایر"],
  "سایر استان‌ها": ["سایر"],
};

/**
 * شهرهای داخل خود منطقه آزاد — فقط این‌ها اجازه ثبت «بدون پلاک» دارند
 * (ماشین بدون پلاک از منطقه آزاد خارج نمی‌شود)
 */
export const FREE_ZONE_CORE_CITIES = [
  "قشم",
  "درگهان",
  "کیش",
  "جلفا",
  "آبادان",
  "خرمشهر",
  "ماکو",
  "بازرگان",
  "بندرانزلی",
  "چابهار",
  "کنارک",
  "اینچه‌برون",
  "بوشهر",
  "قصر شیرین",
] as const;

/** نگاشت freeZone قدیمی → استان/شهر برای سازگاری با داده ذخیره‌شده */
const FREE_ZONE_TO_LOCATION: Record<string, { province: string; city: string }> = {
  کیش: { province: "هرمزگان", city: "کیش" },
  قشم: { province: "هرمزگان", city: "قشم" },
  ارس: { province: "آذربایجان شرقی", city: "جلفا" },
  اروند: { province: "خوزستان", city: "آبادان" },
  ماکو: { province: "آذربایجان غربی", city: "ماکو" },
  انزلی: { province: "گیلان", city: "بندرانزلی" },
  چابهار: { province: "سیستان و بلوچستان", city: "چابهار" },
  مازندران: { province: "مازندران", city: "ساری" },
  اینچه‌برون: { province: "گلستان", city: "اینچه‌برون" },
  بوشهر: { province: "بوشهر", city: "بوشهر" },
  "قصر شیرین": { province: "کرمانشاه", city: "قصر شیرین" },
};

/** نرمال‌سازی نام شهر برای مقایسه */
function normCityName(t: string): string {
  return String(t || "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, "")
    .replace(/\s+/g, "")
    .trim();
}

/** آیا شهر داخل خود منطقه آزاد است؟ (مجاز برای بدون پلاک) */
export function isFreeZoneCoreCity(city?: string | null): boolean {
  const n = normCityName(city || "");
  if (!n) return false;
  return FREE_ZONE_CORE_CITIES.some((c) => normCityName(c) === n);
}

/**
 * استخراج استان/شهر نمایشگاه با پشتیبانی از داده قدیم (freeZone)
 */
export function resolveDealerLocation(d: {
  province?: string | null;
  city?: string | null;
  freeZone?: string | null;
}): { province: string; city: string } {
  const province = String(d.province || "").trim();
  const city = String(d.city || "").trim();
  if (province && city) return { province, city };
  if (province && !city) return { province, city: "" };
  const fz = String(d.freeZone || "").trim();
  if (fz && FREE_ZONE_TO_LOCATION[fz]) return FREE_ZONE_TO_LOCATION[fz];
  if (fz) return { province: "سایر استان‌ها", city: fz };
  return { province: "", city: "" };
}

/** برچسب کوتاه مکان نمایشگاه برای UI */
export function formatDealerLocation(d: {
  province?: string | null;
  city?: string | null;
  freeZone?: string | null;
}): string {
  const { province, city } = resolveDealerLocation(d);
  if (city && province) return `${city}، ${province}`;
  if (city) return city;
  if (province) return province;
  return "";
}

export default function AuthModal({
  open,
  onClose,
  onSuccess,
  onDealerSuccess,
  redirectTo = "/panel",
  preventRedirect = false,
  variant = "default",
  initialMode = "user",
  // `initialPhone` / `lockPhone` are kept in the props type for existing
  // callers but no longer drive regular-user authentication (email/password).
}: AuthModalProps) {
  const router = useRouter();
  const { login, register } = useSession();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // ورود/ثبت‌نام کاربر عادی با ایمیل و رمز عبور (بک‌اند NestJS)
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    name?: string;
    confirm?: string;
  }>({});

  const isSell = variant === "sell";

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setMode(initialMode);
      setAuthTab("login");
      setEmail("");
      setPassword("");
      setName("");
      setConfirmPassword("");
      setShowUserPassword(false);
      setFieldErrors({});
      setError("");
      setLoading(false);
    } else {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  const switchAuthTab = useCallback((tab: "login" | "register") => {
    setAuthTab(tab);
    setError("");
    setFieldErrors({});
  }, []);

  /**
   * ورود/ثبت‌نام واقعی: موفقیت فقط وقتی اعلام می‌شود که بک‌اند پاسخ داده باشد.
   * (مسیر OTP ساختگی برای کاربر عادی حذف شده است.)
   */
  const handleUserAuth = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      if (loading) return;

      setError("");
      setFieldErrors({});

      const mail = email.trim();
      if (!mail) {
        setFieldErrors({ email: "ایمیل را وارد کنید" });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        setFieldErrors({ email: "ایمیل معتبر نیست" });
        return;
      }
      if (!password) {
        setFieldErrors({ password: "رمز عبور را وارد کنید" });
        return;
      }

      if (authTab === "register") {
        if (password.length < MIN_PASSWORD_LENGTH) {
          setFieldErrors({
            password: `رمز عبور باید حداقل ${toFa(MIN_PASSWORD_LENGTH)} کاراکتر باشد`,
          });
          return;
        }
        if (password.length > MAX_PASSWORD_LENGTH) {
          setFieldErrors({
            password: `رمز عبور نباید بیشتر از ${toFa(MAX_PASSWORD_LENGTH)} کاراکتر باشد`,
          });
          return;
        }
        if (password.toLowerCase() === mail.toLowerCase()) {
          setFieldErrors({ password: "رمز عبور نباید با ایمیل یکسان باشد" });
          return;
        }
        if (password !== confirmPassword) {
          setFieldErrors({ confirm: "تکرار رمز عبور یکسان نیست" });
          return;
        }
      }

      setLoading(true);
      try {
        const authenticated =
          authTab === "login"
            ? await login(mail, password)
            : await register(mail, password, name.trim() || undefined);

        // نشست نمایشگاه مستقل است و با ورود کاربر عادی حذف یا تغییر نمی‌کند.
        try {
          window.dispatchEvent(
            new CustomEvent("freezzle-auth", {
              detail: { phone: null, role: "personal" },
            })
          );
        } catch {
          /* ignore */
        }

        onSuccess?.(authenticated);
        onClose();
        if (!preventRedirect) router.push(redirectTo);
      } catch (err) {
        const described = describeAuthError(err);
        if (described.field) {
          setFieldErrors({ [described.field]: described.message });
        } else {
          setError(described.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [
      authTab,
      confirmPassword,
      email,
      loading,
      login,
      name,
      onClose,
      onSuccess,
      password,
      preventRedirect,
      redirectTo,
      register,
      router,
    ]
  );
  if (!open) return null;

  const headerBg = isSell ? "bg-[var(--brass)]" : "bg-[var(--ink)]";
  const focusBorder = isSell
    ? "border-[var(--line)] focus:border-[var(--brass)]"
    : "border-[var(--line)] focus:border-[var(--green)]";
  const errorBorder = "border-[var(--red-text)]";
  const activeOtpBorder = isSell
    ? "border-[var(--brass)] bg-[var(--brass-pale)]"
    : "border-[var(--green)] bg-[var(--green-pale)]";
  const btnActive = isSell
    ? "bg-[var(--brass)] hover:opacity-90 text-white"
    : "bg-[var(--green)] hover:bg-[var(--green-light)] text-white";
  const linkColor = isSell ? "text-[var(--brass)]" : "text-[var(--green)]";
  const accentText = isSell ? "text-[var(--brass)]" : "text-[var(--green)]";

  const isDealerMode =
    mode === "dealer-login" || mode === "dealer-register" || mode === "dealer-forgot";

  const getTitle = () => {
    if (isDealerMode) return "ورود نمایشگاه‌داران";
    if (authTab === "register") return "ساخت حساب";
    return isSell ? "فروش خودرو" : "ورود به حساب";
  };

  const getSubtitle = () => {
    if (isDealerMode) return "این بخش فعلاً در دسترس نیست";
    return isSell
      ? "برای ثبت آگهی با ایمیل و رمز عبور وارد شوید"
      : "با ایمیل و رمز عبور وارد حساب خود شوید";
  };

  return (
    <div
      className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      onClick={onClose}
    >
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[3px]" />

      <div className="relative z-10 min-h-full flex items-center justify-center p-3 sm:p-4 py-4 sm:py-10">
        <div
          className={`relative bg-white rounded-3xl w-full shadow-2xl border border-black/5 ${
            "max-w-md"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
        {/* هدر — موبایل بهبود یافته، دسکتاپ دقیقاً مثل قبل */}
        <div className={`${headerBg} text-white px-5 sm:px-6 py-5 text-center relative rounded-t-3xl`}>
          <h2 className="text-lg sm:text-xl font-bold leading-tight sm:leading-normal px-8 sm:px-0">
            {getTitle()}
          </h2>
          <p className="text-[13px] sm:text-sm mt-1.5 sm:mt-1 opacity-90 leading-snug sm:leading-normal px-6 sm:px-0">
            {/* موبایل: متن کوتاه‌تر و تمیز | دسکتاپ: متن کامل قبلی */}
            <span className="sm:hidden">{getSubtitle()}</span>
            <span className="hidden sm:inline">{getSubtitle()}</span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="absolute left-auto right-3 sm:right-4 top-3.5 sm:top-4 z-10 w-9 h-9 sm:w-auto sm:h-auto flex items-center justify-center text-2xl opacity-70 hover:opacity-100 leading-none sm:rounded-none rounded-full"
            aria-label="بستن"
          >
            ×
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* ========== ورود/ثبت‌نام کاربر عادی (ایمیل و رمز عبور) ========== */}
          {mode === "user" && (
            <form onSubmit={handleUserAuth} className="space-y-4" noValidate>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--paper)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => switchAuthTab("login")}
                  className={`py-2 rounded-full text-[13px] font-bold transition-colors ${
                    authTab === "login" ? btnActive : "text-[var(--muted)]"
                  }`}
                >
                  ورود
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthTab("register")}
                  className={`py-2 rounded-full text-[13px] font-bold transition-colors ${
                    authTab === "register" ? btnActive : "text-[var(--muted)]"
                  }`}
                >
                  ثبت‌نام
                </button>
              </div>

              {authTab === "register" && (
                <div>
                  <label className="block text-sm font-medium text-[var(--text)] mb-2">
                    نام و نام خانوادگی{" "}
                    <span className="text-[var(--muted)] font-normal">(اختیاری)</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    autoComplete="name"
                    className={`w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition-colors ${
                      fieldErrors.name ? errorBorder : focusBorder
                    }`}
                  />
                  {fieldErrors.name && (
                    <p className="text-[var(--red-text)] text-xs mt-2">{fieldErrors.name}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-[var(--text)] mb-2">
                  ایمیل
                </label>
                <input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  placeholder="you@example.com"
                  maxLength={254}
                  autoComplete="email"
                  dir="ltr"
                  className={`w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition-colors text-left ${
                    fieldErrors.email ? errorBorder : focusBorder
                  }`}
                />
                {fieldErrors.email && (
                  <p className="text-[var(--red-text)] text-xs mt-2">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text)] mb-2">
                  رمز عبور
                </label>
                <div className="relative">
                  <input
                    type={showUserPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password)
                        setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete={authTab === "login" ? "current-password" : "new-password"}
                    dir="ltr"
                    className={`w-full border rounded-xl px-4 py-3.5 pl-16 text-sm outline-none transition-colors text-left ${
                      fieldErrors.password ? errorBorder : focusBorder
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowUserPassword((v) => !v)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--text)]"
                    aria-label={showUserPassword ? "پنهان کردن رمز" : "نمایش رمز"}
                  >
                    {showUserPassword ? "پنهان" : "نمایش"}
                  </button>
                </div>
                {authTab === "register" && (
                  <p className="text-[11px] text-[var(--muted)] mt-2 leading-5">
                    حداقل {toFa(MIN_PASSWORD_LENGTH)} کاراکتر؛ نباید با ایمیل یکسان باشد.
                  </p>
                )}
                {fieldErrors.password && (
                  <p className="text-[var(--red-text)] text-xs mt-2">{fieldErrors.password}</p>
                )}
              </div>

              {authTab === "register" && (
                <div>
                  <label className="block text-sm font-medium text-[var(--text)] mb-2">
                    تکرار رمز عبور
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirm)
                        setFieldErrors((p) => ({ ...p, confirm: undefined }));
                    }}
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    dir="ltr"
                    className={`w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition-colors text-left ${
                      fieldErrors.confirm ? errorBorder : focusBorder
                    }`}
                  />
                  {fieldErrors.confirm && (
                    <p className="text-[var(--red-text)] text-xs mt-2">{fieldErrors.confirm}</p>
                  )}
                </div>
              )}

              {error && (
                <p className="text-[var(--red-text)] text-xs text-center leading-5">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full font-bold py-3 sm:py-3.5 rounded-full transition-colors text-[14px] sm:text-[15px] ${
                  loading ? "bg-[var(--line)] text-[var(--muted)] cursor-not-allowed" : btnActive
                }`}
              >
                {loading
                  ? "در حال ارتباط با سرور..."
                  : authTab === "login"
                    ? "ورود به حساب"
                    : "ساخت حساب"}
              </button>

              <p className="text-[11px] sm:text-[12px] text-[var(--muted)] leading-5 sm:leading-6 text-center mt-1">
                با ادامه،{" "}
                <Link
                  href="/terms"
                  className={`${linkColor} font-medium hover:underline`}
                >
                  شرایط استفاده
                </Link>{" "}
                و{" "}
                <Link
                  href="/privacy"
                  className={`${linkColor} font-medium hover:underline`}
                >
                  حریم خصوصی
                </Link>{" "}
                را می‌پذیرم.
              </p>

            </form>
          )}

          {/* ========== نمایشگاه‌داران — این مسیر بسته شده است ========== */}
          {isDealerMode && (
            <div className="text-center space-y-5 py-2" data-testid="dealer-flow-unavailable">
              <div className="w-16 h-16 mx-auto rounded-full bg-white border border-[var(--line)] flex items-center justify-center text-[var(--muted)]">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
                </svg>
              </div>

              <div>
                <p className="font-bold text-[var(--text)] text-lg">
                  ورود و ثبت‌نام نمایشگاه در دسترس نیست
                </p>
                <p className="text-sm text-[var(--muted)] mt-3 leading-7 px-2">
                  حساب نمایشگاه هنوز به سامانه جدید منتقل نشده است و این بخش موقتاً
                  غیرفعال شده است. از این مسیر هیچ حسابی ساخته، بازیابی یا وارد نمی‌شود.
                  <br />
                  برای خرید و فروش خودرو از حساب کاربری خود (ایمیل و رمز عبور) استفاده کنید.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMode("user");
                  setAuthTab("login");
                  setError("");
                }}
                className={`w-full font-bold py-3.5 rounded-full transition-colors text-[15px] ${btnActive}`}
              >
                ورود با حساب کاربری
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-[var(--line)] text-sm font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--text)] transition-colors"
              >
                بستن
              </button>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

/* ---------- توابع کمکی ---------- */

export function getStoredPhone(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const p = localStorage.getItem(AUTH_KEY);
    if (p && isValidIranianMobile(p)) return p;

    // اگر با پنل نمایشگاه وارد شده، از sessionPhone استفاده کن
    // (قبلاً AUTH_KEY پاک می‌شد و «سفارش‌های من» دوباره OTP می‌خواست)
    const raw = localStorage.getItem(DEALER_AUTH_KEY);
    if (raw) {
      const dealer = JSON.parse(raw) as { sessionPhone?: string; phone?: string };
      const candidate = onlyNumbers(dealer?.sessionPhone || dealer?.phone || "");
      if (candidate) {
        const normalized =
          candidate.length === 10 && candidate.startsWith("9")
            ? `0${candidate}`
            : candidate;
        if (isValidIranianMobile(normalized)) return normalized;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredDealer(): DealerData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DEALER_AUTH_KEY);
    if (!raw) return null;
    const dealer = JSON.parse(raw) as DealerData;
    if (!dealer?.username) return null;
    // P4-10.4.2-E — read-only: a legacy dealer record is returned exactly as
    // stored. It is not an identity and reading it must not rewrite it.
    return dealer;
  } catch {
    return null;
  }
}

/**
 * اگر نمایشگاه تأییدشده اشتراک نداشته باشد، ماه اول رایگان (trial) می‌گیرد.
 * اشتراک منقضی را به expired علامت می‌زند.
 */
export function ensureDealerSubscription(dealer: DealerData): DealerData {
  if (dealer.status !== "approved") return dealer;

  let sub = dealer.subscription;
  if (!sub) {
    // trial از زمان اولین ورود بعد از تأیید شروع می‌شود (نه تاریخ ثبت‌نام)
    sub = createTrialSubscription(new Date());
    const next = { ...dealer, subscription: sub };
    persistDealerSubscription(next);
    return next;
  }

  if (
    (sub.status === "trial" || sub.status === "active") &&
    !isSubscriptionActive(sub)
  ) {
    sub = { ...sub, status: "expired" };
    const next = { ...dealer, subscription: sub };
    persistDealerSubscription(next);
    return next;
  }
  return dealer;
}

function persistDealerSubscription(dealer: DealerData) {
  try {
    localStorage.setItem(DEALER_AUTH_KEY, JSON.stringify(dealer));
  } catch {
    /* ignore */
  }
  try {
    upsertDealerInDb(dealer as DealerDataEarly);
  } catch {
    /* ignore */
  }
}

/** به‌روزرسانی اشتراک نمایشگاه در session + DB */
export function updateDealerSubscription(
  subscription: DealerSubscription
): DealerData | null {
  const dealer = getStoredDealer();
  if (!dealer) return null;
  const next = { ...dealer, subscription };
  persistDealerSubscription(next);
  try {
    window.dispatchEvent(new Event("freezzle-store"));
    window.dispatchEvent(
      new CustomEvent("freezzle-auth", {
        detail: { role: "dealer", subscription },
      })
    );
  } catch {
    /* ignore */
  }
  return next;
}

/**
 * ورود با شماره موبایل (از صفحه آگهی / چت / تماس)
 * اگر شماره متعلق به نمایشگاه تأییدشده (مدیر یا کارمند) باشد → session نمایشگاه
 * وگرنه → session کاربر شخصی
 * @returns "dealer" | "personal"
 */
/**
 * P4-10.4.2-E — a phone number is not a dealer identity.
 *
 * The legacy contact/chat gate still remembers the phone the visitor typed,
 * but it neither reads the dealer registry nor creates a dealer session: a
 * number that belongs to a local dealer record cannot open the dealer panel.
 */
export function loginWithPhone(phone: string): "dealer" | "personal" {
  const cleaned = onlyNumbers(phone);
  try {
    localStorage.setItem(AUTH_KEY, cleaned);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(
      new CustomEvent("freezzle-auth", {
        detail: { phone: cleaned, role: "personal" },
      })
    );
  } catch {
    /* ignore */
  }
  return "personal";
}

export function clearAuth() {
  try {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(DEALER_AUTH_KEY);
    // رجیستری نمایشگاه‌داران (DEALERS_DB_KEY) پاک نمی‌شود
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(
      new CustomEvent("freezzle-auth", { detail: { phone: null, role: null } })
    );
  } catch {
    /* ignore */
  }
}

export function clearDealerAuth() {
  try {
    localStorage.removeItem(DEALER_AUTH_KEY);
  } catch {
    /* ignore */
  }
}

export function displayNameFromPhone(_phone: string): string {
  return "کاربر";
}

export { AUTH_KEY, DEALER_AUTH_KEY, DEALERS_DB_KEY, isValidIranianMobile };
export type { AuthMode };