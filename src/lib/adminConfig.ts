// src/lib/adminConfig.ts
// لایهٔ دادهٔ کامل پنل مدیریت فری‌زل — نسخهٔ حرفه‌ای
//
// قانون طلایی:
// «تا وقتی کلیدی در localStorage ذخیره نشده، سایت باید دقیقاً همان چیزی باشد که بود.»

export const AUDIT_KEY = "freezzle_admin_audit";
export const DATA_VERSION_KEY = "freezzle_data_version";
export const DATA_VERSION = 1;

// ---------------------------------------------------------------------------
// انواع تب
// ---------------------------------------------------------------------------
export type TabId =
  | "dashboard"
  | "listings"
  | "dealers"
  | "users"
  | "chats"
  | "stories"
  | "reports"
  | "banners"
  | "taxonomy"
  | "exchange"
  | "orders"
  | "content"
  | "compare"
  | "rules"
  | "legal"
  | "notifications"
  | "otp"
  | "stats"
  | "audit"
  | "seo"
  | "settings";

export interface TabDef {
  id: TabId;
  label: string;
  description: string;
  keys: string[];
}

export const TAB_LIST: TabDef[] = [
  {
    id: "dashboard",
    label: "داشبورد",
    description: "آمار کلی، KPI و وضعیت اتصال بخش‌ها به سایت.",
    keys: ["freezzle_site_stats"],
  },
  {
    id: "listings",
    label: "آگهی‌ها",
    description: "تأیید، رد، ویژه، VIP، ویرایش و حذف آگهی‌ها از همهٔ scopeها.",
    keys: ["freezzle_my_listings", "freezzle_static_listings"],
  },
  {
    id: "dealers",
    label: "نمایشگاه‌ها",
    description: "تأیید، تعلیق، رد و مدیریت کارمندان نمایشگاه‌ها.",
    keys: ["freezzle_dealers"],
  },
  {
    id: "users",
    label: "کاربران و مسدودی",
    description: "لیست شماره‌ها از آگهی و چت + مسدود / رفع مسدودی.",
    keys: ["freezzle_banned_users"],
  },
  {
    id: "chats",
    label: "چت‌ها",
    description: "نظارت بر پیام‌ها و مخفی‌کردن گفتگوها.",
    keys: ["freezzle_conversations"],
  },
  {
    id: "stories",
    label: "استوری",
    description: "فعال / غیرفعال و حذف استوری نمایشگاه‌ها.",
    keys: ["freezzle_stories"],
  },
  {
    id: "reports",
    label: "گزارش‌ها",
    description: "open / resolved / dismissed + مسدود کردن هدف.",
    keys: ["freezzle_reports"],
  },
  {
    id: "banners",
    label: "بنر تبلیغاتی",
    description: "بنرهای بین آگهی‌ها (listing_list) و صفحه مقایسه (compare).",
    keys: ["freezzle_ad_banners"],
  },
  {
    id: "taxonomy",
    label: "کاتالوگ خودرو و موقعیت",
    description:
      "دسته‌ها، انواع، برندها، مدل‌ها، بدنه‌ها، ویژگی‌های فنی، استان‌ها، شهرها و مناطق آزاد از بک‌اند.",
    keys: [
      "freezzle_brand_catalog",
      "freezzle_brand_models",
      "freezzle_free_zones",
      "freezzle_body_types",
      "freezzle_gulf_countries",
    ],
  },
  {
    id: "exchange",
    label: "نرخ ارز",
    description: "نرخ AED و USD به تومان.",
    keys: ["freezzle_exchange_rates_v2"],
  },
  {
    id: "orders",
    label: "سفارش امارات",
    description: "موجودی دبی، درخواست خودرو، قیمت‌ها و مسیر واردات.",
    keys: [
      "freezzle_uae_orders",
      "freezzle_dubai_inventory",
      "freezzle_uae_price_list",
      "freezzle_uae_import_guide",
      "freezzle_order_page",
    ],
  },
  {
    id: "content",
    label: "محتوای سایت",
    description: "هیرو، فوتر، تماس، مقایسه پیشنهادی و راهنمای قیمت.",
    keys: [
      "freezzle_hero_content",
      "freezzle_footer_content",
      "freezzle_site_contact",
      "freezzle_featured_comparisons",
      "freezzle_price_guide",
    ],
  },
  {
    id: "compare",
    label: "مقایسه خودرو",
    description: "جفت‌های مقایسه، عکس و مشخصات فنی.",
    keys: ["freezzle_compare_pairs"],
  },
  {
    id: "rules",
    label: "قوانین آگهی + مشخصات",
    description: "TTL، سقف آگهی/عکس، اجباری‌ها و مشخصات فنی سبک.",
    keys: ["freezzle_listing_rules", "freezzle_car_specs"],
  },
  {
    id: "legal",
    label: "متون قانونی",
    description: "حریم خصوصی و شرایط استفاده.",
    keys: ["freezzle_legal_content"],
  },
  {
    id: "notifications",
    label: "اعلان‌ها",
    description: "اعلان‌های پنل برای کاربران یا ادمین.",
    keys: ["freezzle_notifications"],
  },
  {
    id: "otp",
    label: "OTP / احراز",
    description: "طول OTP، انقضا، تلاش، cooldown و ثبت نمایشگاه.",
    keys: ["freezzle_auth_settings"],
  },
  {
    id: "stats",
    label: "علاقه و بازدید",
    description: "علاقه‌مندی‌ها و شمارنده بازدید آگهی‌ها.",
    keys: ["freezzle_favorites", "freezzle_listing_visits"],
  },
  {
    id: "audit",
    label: "لاگ ادمین",
    description: "تاریخچه اقدامات مهم ادمین.",
    keys: ["freezzle_admin_audit"],
  },
  {
    id: "seo",
    label: "سئو",
    description: "title، description، keywords، ogImage، robots، canonical.",
    keys: ["freezzle_seo_settings"],
  },
  {
    id: "settings",
    label: "تنظیمات / بک‌اند",
    description: "API، مرتب‌سازی پیش‌فرض و KPI دستی. ورود مدیر از حساب سرور است.",
    keys: [
      "freezzle_backend_config",
      "freezzle_sort_defaults",
      "freezzle_site_stats",
    ],
  },
];

// ---------------------------------------------------------------------------
// انواع داده
// ---------------------------------------------------------------------------
/** شناسه منطقه — هم‌تراز با فیلتر شهر در سایت */
export type BannerZone =
  | "All"
  | "qeshm"
  | "kish"
  | "aras"
  | "arvand"
  | "maku"
  | "anzali"
  | "chabahar"
  | "mazandaran"
  | "incheborun"
  | "bushehr"
  | "qasreshirin"
  | "other";

/** فقط جایگاه‌هایی که واقعاً در سایت رندر می‌شوند */
export type BannerPlacement = "listing_list" | "compare";

export type BannerType = "image" | "video" | "text";

export interface Banner {
  id: string;
  title: string;
  /** زیرعنوان اختیاری برای بنر متنی */
  subtitle?: string;
  /** متن دکمه CTA */
  cta?: string;
  image: string;
  link: string;
  placement: BannerPlacement;
  /** منطقه هدف — All = همه مناطق */
  zone: BannerZone;
  type: BannerType;
  active: boolean;
  order: number;
  startAt?: string;
  endAt?: string;
  clicks: number;
  /** تعداد نمایش (impression) — حداقل ۵۰٪ در viewport */
  impressions: number;
  alt?: string;
  createdAt?: string;
  /** بنر سیستمی پیش‌فرض (قابل‌ویرایش از پنل نیست) */
  isSystem?: boolean;
}

/**
 * بنرهای سیستمی — فقط وقتی هیچ بنر ادمینی نباشد، هر صفحه یکی:
 * صفحه ۱ → مقایسه خودرو  (/compare)
 * صفحه ۲ → سفارش از امارات (/order)
 * صفحه ۳ → نمایشگاه‌داران (/dealers)
 * سپس تکرار — با کلیک همان صفحه باز می‌شود
 */
export const SYSTEM_FALLBACK_BANNERS: Banner[] = [
  {
    id: "sys-fallback-0",
    title: "مقایسه دو خودرو",
    subtitle: "مشخصات را کنار هم ببین و مطمئن انتخاب کن",
    cta: "شروع مقایسه",
    image: "",
    link: "/compare",
    placement: "listing_list",
    zone: "All",
    type: "text",
    active: true,
    order: 0,
    clicks: 0,
    impressions: 0,
    isSystem: true,
  },
  {
    id: "sys-fallback-1",
    title: "سفارش خودرو از امارات",
    subtitle: "تحویل در مناطق آزاد با گارانتی و مشخصات خلیجی",
    cta: "شروع سفارش",
    image: "",
    link: "/order",
    placement: "listing_list",
    zone: "All",
    type: "text",
    active: true,
    order: 1,
    clicks: 0,
    impressions: 0,
    isSystem: true,
  },
  {
    id: "sys-fallback-2",
    title: "نمایشگاه‌داران مناطق آزاد",
    subtitle:
      "نمایشگاه‌های تأییدشده را ببین و مستقیم وارد صفحه هر نمایشگاه شو",
    cta: "مشاهده نمایشگاه‌ها",
    image: "",
    link: "/dealers",
    placement: "listing_list",
    zone: "All",
    type: "text",
    active: true,
    order: 2,
    clicks: 0,
    impressions: 0,
    isSystem: true,
  },
];

export const BANNER_ZONES: { value: BannerZone; label: string }[] = [
  { value: "All", label: "همه مناطق" },
  { value: "qeshm", label: "قشم" },
  { value: "kish", label: "کیش" },
  { value: "aras", label: "ارس" },
  { value: "arvand", label: "اروند" },
  { value: "maku", label: "ماکو" },
  { value: "anzali", label: "انزلی" },
  { value: "chabahar", label: "چابهار" },
  { value: "mazandaran", label: "مازندران" },
  { value: "incheborun", label: "اینچه‌برون" },
  { value: "bushehr", label: "بوشهر" },
  { value: "qasreshirin", label: "قصر شیرین" },
  { value: "other", label: "سایر شهرها" },
];

export interface Dealer {
  id: string;
  name: string;
  managerName?: string;
  phone: string;
  zone?: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  nationalId?: string;
  employees?: { phone: string; role: "manager" | "employee"; name?: string }[];
  createdAt?: string;
}

export interface AuthSettings {
  otpLength: number;
  otpExpireSeconds: number;
  maxOtpAttempts: number;
  resendCooldownSeconds: number;
  allowDealerRegister: boolean;
  requireNationalId: boolean;
}

export interface ListingRules {
  ttlDays: number;
  maxListingsUser: number;
  maxListingsDealer: number;
  maxImages: number;
  requirePhone: boolean;
  requireImages: boolean;
  autoExpire: boolean;
}

export interface Report {
  id: string;
  listingId?: string;
  targetPhone?: string;
  reporterPhone?: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
  resolvedAt?: string;
  adminNote?: string;
}

export interface Story {
  id: string;
  dealerId: string;
  dealerName?: string;
  image: string;
  caption?: string;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
}

export interface UaeOrder {
  id: string;
  userPhone: string;
  brand?: string;
  model?: string;
  year?: string;
  budget?: number;
  notes?: string;
  status: "new" | "searching" | "found" | "cancelled";
  createdAt: string;
  updatedAt?: string;
  adminNote?: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: "info" | "warning" | "success" | "error";
  read: boolean;
  createdAt: string;
  target?: "all" | "admin" | string;
}

export interface AuditLog {
  id: string;
  at: string;
  action: string;
  detail: string;
  admin: string;
}

export interface SeoSettings {
  title: string;
  description: string;
  keywords: string[];
  ogImage?: string;
  robots?: string;
  canonical?: string;
}

export interface HeroContent {
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink?: string;
  backgroundImage?: string;
}

export interface FooterContent {
  about: string;
  copyright: string;
  links: { label: string; href: string }[];
}

export interface SiteContact {
  whatsapp?: string;
  phone?: string;
  email?: string;
  instagram?: string;
  telegram?: string;
  address?: string;
}

export interface ExchangeRates {
  aed: number;
  usd: number;
}

export interface BackendConfig {
  apiBaseUrl: string;
  enabled: boolean;
  notes: string;
}

export interface SiteStats {
  visits: number;
  revenue: number;
  growth: number;
  bounce: number;
}

export interface BrandItem {
  id: string;
  name: string;
}

// ---------------------------------------------------------------------------
// مدیر: هویت از نشست سرور می‌آید (SessionProvider) — این ماژول رمز ندارد.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// خواندن / نوشتن JSON
// ---------------------------------------------------------------------------
export function readAdminJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeAdminJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function hasOverride(key: string): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(key) !== null;
}

export function getOverride<T>(key: string): T | null {
  return readAdminJson<T>(key);
}

export function setOverride<T>(key: string, value: T): void {
  writeAdminJson(key, value);
}

export function removeOverride(key: string): void {
  localStorage.removeItem(key);
}

export function countArrayOverride(key: string): number {
  const val = getOverride<unknown[]>(key);
  return Array.isArray(val) ? val.length : 0;
}

// ---------------------------------------------------------------------------
// اسکن همهٔ آگهی‌ها از همهٔ scopeها
// ---------------------------------------------------------------------------
export function getAllMyListings(): any[] {
  if (typeof window === "undefined") return [];
  const result: any[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith("freezzle_my_listings")) {
      try {
        const data = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(data)) {
          data.forEach((item: any) => {
            result.push({ ...item, _storageKey: key });
          });
        }
      } catch {
        /* ignore */
      }
    }
  }
  const statics = readAdminJson<any[]>("freezzle_static_listings");
  if (Array.isArray(statics)) {
    statics.forEach((item) =>
      result.push({
        ...item,
        _storageKey: "freezzle_static_listings",
        _static: true,
      })
    );
  }
  return result;
}

export function updateListingInStorage(listing: any): void {
  const key = listing._storageKey || "freezzle_my_listings";
  const list = readAdminJson<any[]>(key) || [];
  const idx = list.findIndex((l) => l.id === listing.id);
  const clean = { ...listing };
  delete clean._storageKey;
  delete clean._static;
  if (idx >= 0) list[idx] = clean;
  else list.push(clean);
  writeAdminJson(key, list);
}

export function deleteListingFromStorage(listing: any): void {
  const key = listing._storageKey || "freezzle_my_listings";
  const list = (readAdminJson<any[]>(key) || []).filter(
    (l) => l.id !== listing.id
  );
  writeAdminJson(key, list);
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------
export function logAdminAction(action: string, detail: string): void {
  if (typeof window === "undefined") return;
  const logs = readAdminJson<AuditLog[]>(AUDIT_KEY) || [];
  logs.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    action,
    detail,
    admin: "admin",
  });
  writeAdminJson(AUDIT_KEY, logs.slice(0, 500));
}

// ---------------------------------------------------------------------------
// توابع کمکی دامنه
// ---------------------------------------------------------------------------
export function isPhoneBanned(phone: string): boolean {
  const banned = readAdminJson<string[]>("freezzle_banned_users") || [];
  const normalized = phone.replace(/\s/g, "");
  return banned.some((p) => p.replace(/\s/g, "") === normalized);
}

export function banPhone(phone: string): void {
  const banned = readAdminJson<string[]>("freezzle_banned_users") || [];
  const normalized = phone.replace(/\s/g, "");
  if (!banned.includes(normalized)) {
    banned.push(normalized);
    writeAdminJson("freezzle_banned_users", banned);
    logAdminAction("ban_user", `مسدودسازی شماره ${normalized}`);
  }
}

export function unbanPhone(phone: string): void {
  const banned = readAdminJson<string[]>("freezzle_banned_users") || [];
  const normalized = phone.replace(/\s/g, "");
  writeAdminJson(
    "freezzle_banned_users",
    banned.filter((p) => p.replace(/\s/g, "") !== normalized)
  );
  logAdminAction("unban_user", `رفع مسدودی شماره ${normalized}`);
}

export function getAuthSettings(): AuthSettings {
  return (
    readAdminJson<AuthSettings>("freezzle_auth_settings") || {
      otpLength: 4,
      otpExpireSeconds: 120,
      maxOtpAttempts: 5,
      resendCooldownSeconds: 60,
      allowDealerRegister: true,
      requireNationalId: false,
    }
  );
}

export function getListingRules(): ListingRules {
  return (
    readAdminJson<ListingRules>("freezzle_listing_rules") || {
      ttlDays: 30,
      maxListingsUser: 5,
      maxListingsDealer: 50,
      maxImages: 12,
      requirePhone: true,
      requireImages: true,
      autoExpire: true,
    }
  );
}

export function getExchangeRates(): ExchangeRates {
  return (
    readAdminJson<ExchangeRates>("freezzle_exchange_rates_v2") || {
      aed: 0,
      usd: 0,
    }
  );
}

function isBannerLive(b: Banner): boolean {
  if (!b.active) return false;
  const now = Date.now();
  if (b.startAt && new Date(b.startAt).getTime() > now) return false;
  if (b.endAt && new Date(b.endAt).getTime() < now) return false;
  return true;
}

function normalizeBanner(b: Banner): Banner {
  const rawType = b.type || "image";
  const type: BannerType =
    rawType === "video" || rawType === "text" || rawType === "image"
      ? rawType
      : "text";
  const placement: BannerPlacement =
    b.placement === "compare" ? "compare" : "listing_list";
  return {
    ...b,
    type,
    placement,
    zone: (b.zone || "All") as BannerZone,
    clicks: typeof b.clicks === "number" ? b.clicks : 0,
    impressions: typeof b.impressions === "number" ? b.impressions : 0,
    order: typeof b.order === "number" ? b.order : 0,
  };
}

/**
 * بنرهای فعال برای یک جایگاه و منطقه (تطبیق دقیق zone).
 * zone: شناسه شهر فیلتر (مثلاً qeshm) یا "All".
 *
 * ترکیب محلی + کشوری و چرخش صفحه در ListingsGrid.pickBannersForSlots انجام می‌شود:
 * — فیلتر All → فقط بنرهای zone=All
 * — فیلتر منطقه → تا ۲ بنر همان منطقه + ۱ بنر All (چرخش بنر و جایگاه با شماره صفحه)
 */
export function getActiveBanners(
  placement?: string,
  zone?: string
): Banner[] {
  const all = readAdminJson<Banner[]>("freezzle_ad_banners") || [];
  const zoneKey = (zone && zone !== "" ? zone : "All") as BannerZone;
  return all
    .map(normalizeBanner)
    .filter((b) => !b.isSystem)
    .filter((b) => isBannerLive(b))
    .filter((b) => !placement || b.placement === placement)
    .filter((b) => b.zone === zoneKey)
    .sort((a, b) => a.order - b.order);
}

/** افزایش شمارنده کلیک بنر در localStorage (بنر سیستمی نادیده گرفته می‌شود) */
export function recordBannerClick(bannerId: string): void {
  if (!bannerId || bannerId.startsWith("sys-")) return;
  const all = readAdminJson<Banner[]>("freezzle_ad_banners") || [];
  const next = all.map((b) =>
    b.id === bannerId ? { ...b, clicks: (b.clicks || 0) + 1 } : b
  );
  writeAdminJson("freezzle_ad_banners", next);
}

const IMPRESSION_SESSION_KEY = "freezzle_banner_impressions_session";

function readSessionSeen(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(IMPRESSION_SESSION_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeSessionSeen(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      IMPRESSION_SESSION_KEY,
      JSON.stringify([...ids])
    );
  } catch {
    /* ignore quota */
  }
}

/**
 * ثبت یک impression برای بنر.
 * در هر تب مرورگر حداکثر یک‌بار per banner id شمارش می‌شود
 * (تا اسکرول تکراری آمار را باد نکند).
 */
export function recordBannerImpression(bannerId: string): void {
  if (!bannerId || bannerId.startsWith("sys-")) return;
  const seen = readSessionSeen();
  if (seen.has(bannerId)) return;
  seen.add(bannerId);
  writeSessionSeen(seen);

  const all = readAdminJson<Banner[]>("freezzle_ad_banners") || [];
  const next = all.map((b) =>
    b.id === bannerId
      ? { ...b, impressions: (b.impressions || 0) + 1 }
      : b
  );
  writeAdminJson("freezzle_ad_banners", next);
}

/** مدت اعتبار استوری مثل اینستاگرام — ۲۴ ساعت */
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

/** تاریخ انقضا را از createdAt حساب می‌کند (۲۴ ساعت بعد) */
export function storyExpiresAt(createdAt: string | Date = new Date()): string {
  const t = typeof createdAt === "string" ? new Date(createdAt).getTime() : createdAt.getTime();
  return new Date(t + STORY_TTL_MS).toISOString();
}

/**
 * استوری‌های منقضی‌شده را از localStorage حذف می‌کند و لیست فعال را برمی‌گرداند.
 * استوری بدون expiresAt با createdAt + ۲۴h سنجیده می‌شود.
 */
export function purgeExpiredStories(): Story[] {
  const all = readAdminJson<Story[]>("freezzle_stories") || [];
  const now = Date.now();
  const kept: Story[] = [];
  let removed = 0;
  for (const s of all) {
    const exp = s.expiresAt
      ? new Date(s.expiresAt).getTime()
      : s.createdAt
        ? new Date(s.createdAt).getTime() + STORY_TTL_MS
        : Infinity;
    if (exp > now) {
      // اگر expiresAt نبود، پرش می‌کنیم تا بعداً هم درست فیلتر شود
      if (!s.expiresAt && s.createdAt) {
        kept.push({ ...s, expiresAt: new Date(exp).toISOString() });
      } else {
        kept.push(s);
      }
    } else {
      removed++;
    }
  }
  if (removed > 0 || kept.length !== all.length) {
    writeAdminJson("freezzle_stories", kept);
  }
  return kept;
}

export function getActiveStories(): Story[] {
  const all = purgeExpiredStories();
  const now = Date.now();
  return all.filter((s) => {
    if (!s.active) return false;
    const exp = s.expiresAt
      ? new Date(s.expiresAt).getTime()
      : s.createdAt
        ? new Date(s.createdAt).getTime() + STORY_TTL_MS
        : Infinity;
    return exp > now;
  });
}

/** جفت‌های فعال مقایسه برای صفحه اصلی /compare */
export function getActiveComparePairs(): any[] {
  const all = readAdminJson<any[]>("freezzle_compare_pairs") || [];
  return all
    .filter((p) => p && p.active !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function isValidIranPhone(phone: string): boolean {
  return /^09\d{9}$/.test(phone.replace(/\s/g, ""));
}

/** تبدیل ارقام فارسی/عربی به انگلیسی */
export function toEnglishDigits(s: string): string {
  return String(s)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

export function faNum(n: number | string): string {
  const num = Number(toEnglishDigits(String(n)));
  if (!Number.isFinite(num)) return String(n);
  return num.toLocaleString("fa-IR");
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("fa-IR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function uid(): string {
  return crypto.randomUUID();
}
