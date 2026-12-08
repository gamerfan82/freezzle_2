"use client";

import { RefreshBtn } from "../ui";

import { useEffect, useState, useMemo, useRef, type ReactNode } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  formatDate,
  faNum,
  toEnglishDigits,
  getExchangeRates,
} from "@/lib/adminConfig";
import {
  getAllGulfListings,
  setGulfListingStatus,
  getAllDemands,
  setDemandResponseStatus,
  getApprovedResponsesForOrder,
  createDemandFromOrder,
  getAllGulfSellersAdmin,
  setGulfSellerStatus,
  closeDemandByOrderId,
  adminCreateSeller,
  issueSellerActivation,
  isActivationValid,
  gulfActivationLink,
  getSellerById,
  deleteListing,
  LISTING_MSG_EVENT,
  getListingMessages,
  appendAdminListingMessage,
  countUnreadForAdmin,
  markReadByAdmin,
  type GulfListing,
  type GulfDemand,
  type GulfSeller,
  type BuyerVisibleGulfResponse,
} from "@/lib/gulfStore";
import {
  TabHeader,
  Btn,
  Input,
  Select,
  Badge,
  EmptyState,
  Modal,
  TextArea,
  Card,
  Checkbox,
} from "../ui";
import GulfListingWizard from "@/components/GulfListingWizard";
import { pushBackEntry, registerBackHandler } from "../adminBack";
import {
  Plus,
  Trash2,
  Pencil,
  Car,
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  Phone,
  User,
  MapPin,
  Wallet,
  Calendar,
  Check,
  Search as SearchIcon,
  X,
  Upload,
  Image as ImageIcon,
  Printer,
  ArrowRight,
} from "lucide-react";

const INVENTORY_KEY = "freezzle_dubai_inventory";
const ORDERS_KEY = "freezzle_uae_orders";
const PRICE_LIST_KEY = "freezzle_uae_price_list";

/** خودرو موجود / قابل سفارش — فیلدها هم‌تراز آگهی فروشنده گلف */
export interface DubaiCar {
  id: string;
  title: string;
  brand: string;
  model: string;
  year: string;
  priceAed: number;
  priceIrt?: number;
  image: string;
  images?: string[];
  mileage?: number;
  color?: string;
  body?: string;
  bodyCondition?: string;
  /** تریم / نسخه */
  trim?: string;
  /** مشخصات منطقه‌ای (GCC / آمریکا / …) */
  regional?: string;
  fuel?: string;
  transmission?: string;
  drive?: string;
  engineVolume?: string;
  cylinders?: string;
  enginePower?: string;
  city?: string;
  country?: string;
  technical?: string;
  badge?: string;
  notes?: string;
  description?: string;
  features?: string[];
  specs?: Record<string, string>;
  available: boolean;
  order: number;
  createdAt: string;
  originCountry?: string;
  optionPackage?: "normal" | "semi_full" | "full";
}

/** درخواست سفارش خودرو از کاربر */
export interface UaeRequest {
  id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  phone?: string;
  contact?: string;
  userPhone?: string;
  contactPref?: string;
  region?: string;
  zone?: string;
  city?: string;
  budget?: number | string;
  brand?: string;
  model?: string;
  trim?: string;
  year?: string;
  yearFrom?: string;
  yearTo?: string;
  km?: string;
  color?: string;
  body?: string;
  regional?: string;
  fuel?: string;
  sourceCountry?: string;
  urgency?: string;
  notes?: string;
  description?: string;
  status: "new" | "searching" | "found" | "rejected" | "done" | string;
  adminNote?: string;
  rejectedReason?: string;
  buyerAcceptedOfferId?: string;
  buyerAcceptedOfferAt?: string;
  rejectedOfferIds?: string[];
  importCostEstimate?: string;
  importCostDetails?: string;
  importCostUpdatedAt?: string;
  createdAt: string;
  updatedAt?: string;
  carId?: string;
  carTitle?: string;
  title?: string;
  /** نوع سفارش از صفحه /order */
  orderType?: "existing" | "custom" | "budget" | string;
  /** فقط برای آگهی موجود فروشنده گلف */
  targetSellerId?: string;
  sourceListingId?: string;
  /** آگهی حذف شده و سفارش خودکار «فروش رفته» شده */
  listingDeleted?: boolean;
  isDealerOrder?: boolean;
  dealerUsername?: string;
  dealerExhibitionName?: string;
}

/** کارت بازه قیمت صفحه /order */
export interface PriceRangeItem {
  id: string;
  title: string;
  brand: string;
  model: string;
  year?: string;
  bodyType?: string;
  subtitle?: string;
  image?: string;
  images?: string[];
  priceAedMin: number;
  priceAedMax: number;
  priceIrtMin?: number;
  priceIrtMax?: number;
  budgetTier: "under_4" | "4_10" | "10_25" | "over_25" | string;
  note?: string;
  active: boolean;
  order: number;
  isExample?: boolean;
}

/** فروشندهٔ مجازی برای آگهی‌هایی که خود ادمین ثبت می‌کند */
const ADMIN_SELLER_ID = "admin_freezzle";
const ADMIN_SELLER = {
  id: ADMIN_SELLER_ID,
  name: "ادمین فری‌زل",
  whatsapp: "",
  phone: "",
  city: "",
  country: "",
  status: "approved",
  createdAt: "2026-01-01T00:00:00.000Z",
} as unknown as GulfSeller;

type View =
  | "hub"
  | "budget-hub"
  | "budget-listings"
  | "inventory"
  | "requests"
  | "prices"
  | "gulf-listings"
  | "gulf-responses"
  | "gulf-sellers"
  | "by-car-hub"
  | "seller-listings";
type RequestFilter = "all" | "new" | "searching" | "found" | "rejected";

const STATUS_LABEL: Record<string, string> = {
  new: "جدید",
  pending: "جدید",
  searching: "در حال جستجو",
  in_progress: "در حال جستجو",
  found: "یافت شد",
  done: "یافت شد",
  rejected: "حذف / رد شده",
  cancelled: "حذف / رد شده",
};

const STATUS_COLOR: Record<
  string,
  "orange" | "blue" | "green" | "red" | "gray"
> = {
  new: "orange",
  pending: "orange",
  searching: "blue",
  in_progress: "blue",
  found: "green",
  done: "green",
  rejected: "red",
  cancelled: "red",
};

const FEATURE_PRESETS: Record<"normal" | "semi_full" | "full", string[]> = {
  normal: ["کولر", "پاور ویندو", "قفل مرکزی", "ایربگ راننده"],
  semi_full: [
    "کولر",
    "پاور ویندو",
    "قفل مرکزی",
    "ایربگ راننده و سرنشین",
    "سنسور عقب",
    "دوربین عقب",
    "کروز کنترل",
    "مانیتور",
    "رینگ آلومینیومی",
  ],
  full: [
    "کولر اتومات",
    "پاور ویندو",
    "قفل مرکزی",
    "ایربگ کامل",
    "سنسور جلو و عقب",
    "دوربین ۳۶۰",
    "کروز کنترل هوشمند",
    "مانیتور لمسی",
    "رینگ آلومینیومی",
    "سقف پانوراما",
    "صندلی برقی",
    "گرمکن صندلی",
    "نورپردازی داخلی",
    "سیستم صوتی پیشرفته",
    "رادار نقطه کور",
    "کمک پارک",
  ],
};

const ALL_FEATURES = Array.from(
  new Set([
    ...FEATURE_PRESETS.normal,
    ...FEATURE_PRESETS.semi_full,
    ...FEATURE_PRESETS.full,
    "سانروف",
    "هدآپ دیسپلی",
    "شارژر وایرلس",
    "در صندوق برقی",
    "آینه‌های تاشو برقی",
    "دی‌لایت",
    "مه شکن",
  ])
);

const BODY_TYPE_OPTIONS = [
  "شاسی‌بلند (SUV)",
  "سدان",
  "کوپه",
  "کراس‌اوور",
  "وانت",
  "هاچ‌بک",
  "ون",
  "سایر",
];

const COLOR_OPTIONS = [
  "مشکی",
  "سفید",
  "نقره‌ای",
  "خاکستری",
  "آبی",
  "قرمز",
  "سفید صدفی",
  "آبی تیره",
  "قهوه‌ای",
  "بژ",
  "سبز",
  "نارنجی",
  "زرد",
  "طلایی",
];

const REGIONAL_OPTIONS = [
  "خلیجی (GCC)",
  "آمریکایی",
  "اروپایی",
  "ژاپنی",
  "کره‌ای",
  "چینی",
];

const FUEL_OPTIONS = ["بنزین", "دیزل", "هیبرید", "پلاگین هیبرید", "برقی", "گازسوز"];
const TRANSMISSION_OPTIONS = ["اتوماتیک", "دستی", "CVT", "DCT / دوکلاچه"];
const DRIVE_OPTIONS = [
  "دیفرانسیل جلو",
  "دیفرانسیل عقب",
  "چهارچرخ محرک (4WD)",
  "AWD",
];

const BODY_OPTIONS = [
  "سالم و بدون رنگ",
  "صافکاری بدون رنگ",
  "یک لکه رنگ",
  "دو لکه رنگ",
  "چند لکه رنگ",
  "یک درب رنگ",
  "دو درب رنگ",
  "درب تعویضی",
  "کاپوت رنگ",
  "کاپوت تعویضی",
  "دوررنگ",
  "کامل رنگ",
  "تصادفی",
  "خط و خش جزئی",
];

const ORIGIN_OPTIONS = [
  "امارات",
  "قطر",
  "عمان",
  "کویت",
  "بحرین",
  "عربستان",
  "عراق",
  "آذربایجان",
  "ارمنستان",
  "گرجستان",
  "آلمان",
  "ژاپن",
  "کره جنوبی",
  "آمریکا",
  "سایر",
];

const SPEC_FIELDS = [
  { key: "engine", label: "حجم موتور" },
  { key: "power", label: "قدرت (اسب)" },
  { key: "torque", label: "گشتاور" },
  { key: "transmission", label: "گیربکس" },
  { key: "fuel", label: "نوع سوخت" },
  { key: "drive", label: "سیستم رانش" },
  { key: "cylinders", label: "تعداد سیلندر" },
  { key: "seats", label: "ظرفیت سرنشین" },
  { key: "doors", label: "تعداد درب" },
  { key: "color", label: "رنگ بدنه" },
];

const BUDGET_TIERS: { value: string; label: string }[] = [
  { value: "under_4", label: "تا ۴ میلیارد" },
  { value: "4_10", label: "۴ تا ۱۰ میلیارد" },
  { value: "10_25", label: "۱۰ تا ۲۵ میلیارد" },
  { value: "over_25", label: "۲۵ میلیارد به بالا" },
];

const BODY_TYPES_PRICE = [
  "سدان",
  "شاسی‌بلند",
  "کراس‌اوور",
  "اسپرت",
  "ون",
  "پیکاپ",
  "سایر",
];

const emptyCar = (): Partial<DubaiCar> => ({
  title: "",
  brand: "",
  model: "",
  year: "",
  priceAed: 0,
  priceIrt: 0,
  image: "",
  images: [],
  mileage: 0,
  color: "",
  body: "سدان",
  bodyCondition: "سالم و بدون رنگ",
  trim: "",
  regional: "خلیجی (GCC)",
  fuel: "بنزین",
  transmission: "اتوماتیک",
  drive: "",
  engineVolume: "",
  cylinders: "",
  enginePower: "",
  city: "",
  country: "امارات",
  technical: "",
  badge: "سفارش خلیج",
  notes: "",
  description: "",
  features: [],
  specs: {},
  available: true,
  order: 0,
  originCountry: "امارات",
  optionPackage: "normal",
});

function emptyPrice(): Partial<PriceRangeItem> {
  return {
    title: "",
    brand: "",
    model: "",
    year: "",
    bodyType: "سدان",
    subtitle: "",
    image: "",
    images: [],
    priceAedMin: 0,
    priceAedMax: 0,
    budgetTier: "under_4",
    note: "",
    active: true,
    isExample: false,
  };
}

function digitsOnly(v: string): number {
  const n = Number(toEnglishDigits(v).replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function aedToIrt(aed: number): number {
  const { aed: rate } = getExchangeRates();
  if (!rate || rate <= 0) return 0;
  return Math.round(aed * rate);
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** عکس را کوچک و فشرده می‌کند تا localStorage پر نشود */
function compressImageFile(file: File, maxW = 800, quality = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) return reject(new Error("size"));
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load"));
    };
    img.src = url;
  });
}

const PRICE_MAX_IMAGES = 4;

function tierFromAedMin(aedMin: number): string {
  const t = aedToIrt(aedMin);
  if (t < 4_000_000_000) return "under_4";
  if (t < 10_000_000_000) return "4_10";
  if (t < 25_000_000_000) return "10_25";
  return "over_25";
}

function fullName(o: UaeRequest): string {
  if (o.firstName || o.lastName) {
    return [o.firstName, o.lastName].filter(Boolean).join(" ");
  }
  return o.name || "—";
}

function phoneOf(o: UaeRequest): string {
  return o.phone || o.contact || o.userPhone || "—";
}

function regionOf(o: UaeRequest): string {
  return o.region || o.zone || o.city || "—";
}

function normalizeStatus(s?: string): string {
  if (!s || s === "pending") return "new";
  if (s === "in_progress") return "searching";
  if (s === "done") return "found";
  if (s === "cancelled") return "rejected";
  return s;
}

function whatsappHref(phone: string): string | null {
  const raw = phone.replace(/\D/g, "");
  if (!raw || raw.length < 10) return null;
  let n = raw;
  if (n.startsWith("0")) n = "98" + n.slice(1);
  else if (!n.startsWith("98")) n = "98" + n;
  return `https://wa.me/${n}`;
}

function requestTypeLabel(o: UaeRequest): string {
  // اولویت با orderType ذخیره‌شده از مسیر کارت صفحه سفارش
  if (o.orderType === "existing") return "خودروهای موجود در امارات";
  if (o.orderType === "budget") return "انتخاب بر اساس بودجه";
  if (o.orderType === "custom") return "سفارش اختصاصی";
  // سازگاری با سفارش‌های قدیمی بدون orderType
  if (o.carId || o.carTitle) return "خودروهای موجود در امارات";
  if (o.brand || o.model) return "سفارش اختصاصی";
  return "عمومی";
}

function orderCategory(o: UaeRequest): "by-car" | "budget" | "brand-model" {
  // تفکیک قطعی بر اساس مسیر کارت — ادمین دقیقاً می‌فهمد از کدام بخش آمده
  if (o.orderType === "existing") return "by-car";
  if (o.orderType === "budget") return "budget";
  if (o.orderType === "custom") return "brand-model";
  // سازگاری با داده قدیمی
  if (o.carId || o.carTitle) return "by-car";
  return "brand-model";
}

const URGENCY_LABEL: Record<string, string> = {
  asap: "سریع‌ترین زمان",
  "1m": "حداکثر ۱ ماه",
  "3m": "حداکثر ۳ ماه",
  none: "عجله‌ای ندارم",
  "1w": "حداکثر ۱ هفته",
};

const CONTACT_PREF_LABEL: Record<string, string> = {
  any: "فرقی نمی‌کند",
  call: "تماس تلفنی",
  sms: "پیامک",
  whatsapp: "واتساپ",
};

function formatBudget(v?: number | string): string {
  if (v == null || v === "") return "—";
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.]/g, ""));
  if (Number.isFinite(n) && n > 0) return `${faNum(n)} تومان`;
  const s = String(v).trim();
  return s || "—";
}

/** تاریخ و ساعت کامل برای ادمین */
function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return formatDate(iso);
    const date = d.toLocaleDateString("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const time = d.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${date} · ساعت ${time}`;
  } catch {
    return formatDate(iso);
  }
}

/** تاریخ + ساعت دقیق (با ثانیه) */
function formatDateTimeExact(iso?: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return formatDate(iso);
    const date = d.toLocaleDateString("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const time = d.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    return `${date} · ساعت ${time}`;
  } catch {
    return formatDate(iso);
  }
}

function sellerLabel(sellerId?: string, sellers?: GulfSeller[]): string {
  if (!sellerId) return "—";
  const fromList = sellers?.find((s) => s.id === sellerId);
  const s = fromList || getSellerById(sellerId);
  if (!s) return `شناسه: ${sellerId}`;
  return s.name || s.whatsapp || sellerId;
}

function formatYearRange(o: UaeRequest): string {
  if (o.year) return faNum(o.year);
  if (o.yearFrom || o.yearTo) {
    const a = o.yearFrom ? faNum(o.yearFrom) : "…";
    const b = o.yearTo ? faNum(o.yearTo) : "…";
    return `${a} – ${b}`;
  }
  return "—";
}

function detailField(
  label: string,
  value: ReactNode,
  opts?: { mono?: boolean; full?: boolean }
) {
  const empty =
    value == null ||
    value === "" ||
    value === "—" ||
    (typeof value === "string" && !value.trim());
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50 p-3 ${
        opts?.full ? "sm:col-span-2 lg:col-span-3" : ""
      }`}
    >
      <p className="text-[11px] text-slate-500">{label}</p>
      <p
        className={`mt-1.5 break-words text-sm font-medium text-slate-800 ${
          opts?.mono ? "font-mono tabular-nums" : ""
        } ${empty ? "text-slate-400" : ""}`}
      >
        {empty ? "—" : value}
      </p>
    </div>
  );
}

function carGroupKey(o: UaeRequest): string {
  if (o.carId) return `id:${o.carId}`;
  const title = (o.carTitle || o.title || [o.brand, o.model, o.year].filter(Boolean).join(" ")).trim();
  return title ? `t:${title}` : `x:${o.id}`;
}

function carGroupTitle(o: UaeRequest): string {
  return (
    o.carTitle ||
    o.title ||
    [o.brand, o.model, o.year].filter(Boolean).join(" ") ||
    "خودرو بدون عنوان"
  );
}

/** مشخصات آگهی متصل به درخواست (موجودی ادمین یا آگهی گلف) */
type LinkedListing = {
  id: string;
  title: string;
  brand: string;
  model: string;
  year: string;
  priceAed?: number;
  priceIrt?: number;
  image?: string;
  images?: string[];
  mileage?: number;
  color?: string;
  body?: string;
  bodyCondition?: string;
  trim?: string;
  regional?: string;
  fuel?: string;
  transmission?: string;
  drive?: string;
  engineVolume?: string;
  cylinders?: string;
  enginePower?: string;
  city?: string;
  country?: string;
  originCountry?: string;
  technical?: string;
  description?: string;
  features?: string[];
  available?: boolean;
  optionPackage?: string;
  source: "inventory" | "gulf";
};

function resolveLinkedListing(
  o: UaeRequest,
  inventory: DubaiCar[],
  gulfListings: GulfListing[]
): LinkedListing | null {
  const id = o.carId || o.sourceListingId;
  if (!id && !o.carTitle) return null;

  if (id) {
    const inv = inventory.find((c) => c.id === id);
    if (inv) {
      return {
        id: inv.id,
        title: inv.title || `${inv.brand} ${inv.model}`.trim(),
        brand: inv.brand,
        model: inv.model,
        year: String(inv.year || ""),
        priceAed: inv.priceAed,
        priceIrt: inv.priceIrt,
        image: inv.image,
        images: inv.images?.length ? inv.images : inv.image ? [inv.image] : [],
        mileage: inv.mileage,
        color: inv.color,
        body: inv.body,
        bodyCondition: inv.bodyCondition,
        trim: inv.trim,
        regional: inv.regional,
        fuel: inv.fuel,
        transmission: inv.transmission,
        drive: inv.drive,
        engineVolume: inv.engineVolume,
        cylinders: inv.cylinders,
        enginePower: inv.enginePower,
        city: inv.city,
        country: inv.country,
        originCountry: inv.originCountry,
        technical: inv.technical,
        description: inv.description || inv.notes,
        features: inv.features,
        available: inv.available,
        optionPackage: inv.optionPackage,
        source: "inventory",
      };
    }
    const gl = gulfListings.find((l) => l.id === id);
    if (gl) {
      return {
        id: gl.id,
        title: `${gl.brand} ${gl.model}`.trim(),
        brand: gl.brand,
        model: gl.model,
        year: String(gl.year || ""),
        priceAed: gl.priceAed,
        images: Array.isArray(gl.images) ? gl.images.filter(Boolean) : [],
        image: Array.isArray(gl.images) ? gl.images[0] : undefined,
        mileage: gl.km,
        color: gl.color,
        body: gl.body,
        bodyCondition: gl.bodyCondition,
        trim: gl.trim,
        regional: gl.regional,
        fuel: gl.fuel,
        transmission: gl.transmission,
        drive: gl.drive,
        engineVolume: gl.engineVolume,
        cylinders: gl.cylinders,
        enginePower: gl.enginePower,
        city: gl.city,
        country: gl.country,
        technical: gl.technical,
        description: gl.description,
        features: gl.features,
        available: gl.status === "approved",
        source: "gulf",
      };
    }
  }

  // اگر آگهی پیدا نشد، از فیلدهای ذخیره‌شده روی درخواست بساز
  if (o.orderType === "existing" || o.carId || o.carTitle) {
    return {
      id: o.carId || o.id,
      title: o.carTitle || o.title || [o.brand, o.model].filter(Boolean).join(" ") || "آگهی",
      brand: o.brand || "",
      model: o.model || "",
      year: o.year || o.yearFrom || "",
      mileage: o.km ? Number(String(o.km).replace(/[^\d]/g, "")) || undefined : undefined,
      color: o.color,
      body: o.body,
      regional: o.regional,
      fuel: o.fuel,
      country: o.sourceCountry,
      originCountry: o.sourceCountry,
      source: "inventory",
    };
  }
  return null;
}

/** گفتگوی ادمین ↔ فروشنده روی یک آگهی (فقط از توابع gulfStore استفاده می‌کند) */
function ListingChatPanel({
  listingId,
  sellerId,
}: {
  listingId: string;
  sellerId: string;
}) {
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = () => setTick((n) => n + 1);
    window.addEventListener(LISTING_MSG_EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(LISTING_MSG_EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);

  const msgs = useMemo(
    () => getListingMessages(listingId, sellerId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listingId, sellerId, tick]
  );

  useEffect(() => {
    markReadByAdmin(listingId, sellerId);
    const el = listRef.current;
    if (el) requestAnimationFrame(() => (el.scrollTop = el.scrollHeight));
  }, [msgs.length, listingId, sellerId]);

  const send = () => {
    if (!draft.trim()) return;
    if (!appendAdminListingMessage(listingId, sellerId, draft)) {
      setErr("پیام ذخیره نشد؛ حافظهٔ مرورگر پر است.");
      return;
    }
    setDraft("");
    setErr("");
  };

  return (
    <div className="space-y-2 text-right">
      <div
        ref={listRef}
        className="max-h-72 min-h-[140px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3"
      >
        {msgs.length === 0 ? (
          <p className="py-8 text-center text-[12.5px] text-slate-400">
            هنوز پیامی رد و بدل نشده
          </p>
        ) : (
          msgs.map((m) => {
            const fromSeller = m.from === "seller";
            return (
              <div
                key={m.id}
                className={`flex ${fromSeller ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-6 ${
                    fromSeller
                      ? "border border-slate-200 bg-white text-slate-900"
                      : "bg-slate-900 text-white"
                  }`}
                >
                  <p
                    className={`mb-0.5 text-[10px] font-bold ${
                      fromSeller ? "text-amber-700" : "text-amber-300"
                    }`}
                  >
                    {fromSeller ? "فروشنده" : m.from === "system" ? "سیستم" : "ادمین"}
                  </p>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  <p
                    className={`mt-1 text-[10px] ${
                      fromSeller ? "text-slate-400" : "text-white/60"
                    }`}
                  >
                    {formatDateTime(m.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
      <TextArea
        label=""
        value={draft}
        onChange={setDraft}
        rows={2}
        placeholder="پیام جدید…"
      />
      {err && <p className="text-[12px] text-rose-600">{err}</p>}
      <Btn size="sm" onClick={send}>
        ارسال
      </Btn>
    </div>
  );
}

/** یک فیلد فقط‌خواندنی شبیه فیلدهای فرم خریدار */
function FormField({
  label,
  value,
  mono,
  full,
}: {
  label: string;
  value?: ReactNode;
  mono?: boolean;
  full?: boolean;
}) {
  const empty =
    value == null || value === "" || (typeof value === "string" && !value.trim());
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="mb-1.5 block text-[12.5px] font-bold text-slate-800">
        {label}
      </label>
      <div
        className={`min-h-[46px] whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[14px] font-semibold leading-6 ${
          empty ? "text-slate-400" : "text-slate-900"
        } ${mono ? "font-mono tabular-nums" : ""}`}
        dir={mono ? "ltr" : undefined}
      >
        {empty ? "ثبت نشده" : value}
      </div>
    </div>
  );
}

function FormSection({
  step,
  title,
  children,
}: {
  step: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <header className="flex items-center gap-2.5 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[12px] font-bold text-white">
          {step}
        </span>
        <h4 className="text-[14.5px] font-extrabold text-slate-900">{title}</h4>
      </header>
      <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** جزئیات سفارش اختصاصی — به ترتیب و شکل فرم خریدار */
/** وضعیت پیشنهادهای فروشنده نزد خریدار: تأییدشده / ردشده / بدون تصمیم */
function BuyerOffersSummary({ order }: { order: UaeRequest }) {
  let offers: BuyerVisibleGulfResponse[] = [];
  try {
    offers = getApprovedResponsesForOrder(order.id).filter((r) => r.action === "found" && r.foundCar);
  } catch {
    offers = [];
  }
  if (offers.length === 0) return null;
  const rejectedIds = order.rejectedOfferIds || [];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[13px] font-bold text-slate-800">تصمیم خریدار درباره پیشنهادها</p>
      <div className="mt-3 space-y-2">
        {offers.map((r, i) => {
          const car = r.foundCar!;
          const accepted = order.buyerAcceptedOfferId === r.id;
          const rejected = !accepted && rejectedIds.includes(r.id);
          const label = accepted ? "تأیید شد" : rejected ? "رد شد" : "بدون تصمیم";
          const cls = accepted
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : rejected
              ? "bg-rose-50 text-rose-700 border-rose-200"
              : "bg-slate-100 text-slate-500 border-slate-200";
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[12.5px]">
              <span className="font-semibold text-slate-800">
                پیشنهاد {faNum(i + 1)} · {car.brand} {car.model} · {faNum(car.year)} · {faNum(car.priceAed)} درهم
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${cls}`}>{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CustomOrderDetail({
  o,
  onApprove,
  onReject,
  onDelete,
  onClose,
  onFound,
  onCostQuote,
}: {
  o: UaeRequest;
  onApprove: () => void;
  onReject: () => void;
  onDelete: () => void;
  onClose: () => void;
  onFound: () => void;
  onCostQuote: () => void;
}) {
  const st = normalizeStatus(o.status);
  const yearText =
    o.yearFrom || o.yearTo
      ? o.yearFrom && o.yearTo && o.yearFrom !== o.yearTo
        ? `${faNum(o.yearFrom)} تا ${faNum(o.yearTo)}`
        : faNum(o.yearFrom || o.yearTo || "")
      : "";
  return (
    <div className="space-y-4 text-right" dir="rtl">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <Badge color={STATUS_COLOR[st] || "gray"}>{STATUS_LABEL[st] || st}</Badge>
        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
          سفارش اختصاصی
        </span>
        <span className="font-mono text-[11px] text-slate-500">{o.id}</span>
        <span className="me-auto text-[11.5px] text-slate-500">
          {formatDateTimeExact(o.createdAt)}
        </span>
      </div>

      <FormSection step="۱" title="مشخصات خودرو">
        <FormField label="برند" value={o.brand} />
        <FormField label="مدل" value={o.model} />
        <FormField label="تریم" value={o.trim} />
        <FormField label="نوع بدنه" value={o.body} />
        <FormField label="مشخصات منطقه‌ای" value={o.regional} />
        <FormField label="نوع سوخت" value={o.fuel} />
        <FormField label="سال ساخت" value={yearText} mono />
        <FormField label="رنگ ترجیحی" value={o.color} />
        <FormField
          label="حداکثر کارکرد (کیلومتر)"
          value={(() => {
            const n = digitsOnly(String(o.km ?? ""));
            return n > 0 ? faNum(n.toLocaleString("en-US")) : "";
          })()}
          mono
        />
      </FormSection>

      <FormSection step="۲" title="بودجه و منطقه آزاد">
        <FormField label="بودجه تقریبی" value={formatBudget(o.budget)} />
        <FormField label="منطقه آزاد" value={regionOf(o)} />
        <FormField label="توضیحات و امکانات مورد نظر" value={o.notes || o.description} full />
      </FormSection>

      <FormSection step="۳" title="اطلاعات تماس">
        <FormField label="نام و نام خانوادگی" value={fullName(o)} />
        <FormField label="موبایل" value={phoneOf(o)} mono />
      </FormSection>

      {o.rejectedReason && (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-[13px] leading-6 text-rose-700">
          دلیل رد: {o.rejectedReason}
        </div>
      )}

      <BuyerOffersSummary order={o} />

      {o.buyerAcceptedOfferId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-[13px] font-bold text-amber-800">
            خریدار پیشنهاد خودرو را تأیید کرده است.
          </p>
          <p className="mt-1 text-[12px] leading-5 text-amber-700">
            هزینه‌های ترخیص، گمرک، حمل و پلاک را محاسبه و برای خریدار ثبت کنید.
          </p>
          {o.importCostEstimate && (
            <p className="mt-2 text-[13px] text-slate-800">
              برآورد فعلی: {o.importCostEstimate}
            </p>
          )}
          <div className="mt-3">
            <Btn onClick={onCostQuote}>
              <Wallet size={14} />{" "}
              {o.importCostEstimate ? "ویرایش برآورد هزینه" : "ثبت و ارسال هزینه‌های نهایی"}
            </Btn>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
        {st === "new" && (
          <Btn variant="success" onClick={onApprove}>
            <Check size={14} /> تأیید و انتشار
          </Btn>
        )}
        {st === "searching" && (
          <Btn variant="outline" onClick={onFound}>
            <Check size={14} /> یافت شد
          </Btn>
        )}
        {st !== "rejected" && (
          <Btn variant="danger" onClick={onReject}>
            <X size={14} /> رد درخواست
          </Btn>
        )}
        <Btn variant="outline" onClick={onDelete}>
          <Trash2 size={14} /> حذف
        </Btn>
        <div className="flex-1" />
        <Btn variant="ghost" onClick={onClose}>
          بستن
        </Btn>
      </div>
    </div>
  );
}

export default function OrdersTab() {
  const [view, setView] = useState<View>("hub");
  const [inventory, setInventory] = useState<DubaiCar[]>([]);
  const [orders, setOrders] = useState<UaeRequest[]>([]);
  const [gulfListings, setGulfListings] = useState<GulfListing[]>([]);
  const [gulfDemands, setGulfDemands] = useState<GulfDemand[]>([]);
  const [gulfSellers, setGulfSellers] = useState<GulfSeller[]>([]);
  const [q, setQ] = useState("");
  const [reqFilter, setReqFilter] = useState<RequestFilter>("new");
  const [reqQ, setReqQ] = useState("");
  /** دسته‌بندی حرفه‌ای درخواست‌ها */
  const [reqCategory, setReqCategory] = useState<"by-car" | "budget" | "brand-model" | "all">("by-car");
  /** کلید گروه آگهی برای نمایش لیست متقاضیان */
  const [carGroupOpen, setCarGroupOpen] = useState<string | null>(null);
  /** پیش‌نمایش کامل آگهی در بخش by-car */
  const [listingPreview, setListingPreview] = useState<{
    linked: LinkedListing;
    seller: GulfSeller | null;
    groupKey: string;
  } | null>(null);
  /** پیام گروهی به فروشنده از لیست آگهی‌ها */
  const [groupSellerMsg, setGroupSellerMsg] = useState<{
    listingId: string;
    sellerId: string;
    title: string;
  } | null>(null);
  /** برای به‌روزرسانی شمارندهٔ پیام‌های خوانده‌نشده */
  const [msgTick, setMsgTick] = useState(0);
  /** آمار هاب: کدام کارت آمار باز است */
  const [hubStat, setHubStat] = useState<
    null | "sellers" | "listings" | "buyers" | "requests"
  >(null);
  /** توضیح باز شده در لیست متقاضیان */
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  /** ویرایش آگهی فروشنده گلف */
  const [editGulfListing, setEditGulfListing] = useState<GulfListing | null>(
    null
  );
  /** تأیید حذف آگهی منتشرشده */
  const [deleteConfirm, setDeleteConfirm] = useState<GulfListing | null>(null);
  /** ساخت فروشنده گلف توسط ادمین + لینک فعال‌سازی */
  const [sellerModal, setSellerModal] = useState(false);
  const [sellerForm, setSellerForm] = useState({
    name: "",
    whatsapp: "",
    phone: "",
    country: "امارات",
    city: "",
  });
  const [sellerErr, setSellerErr] = useState("");
  const [linkModal, setLinkModal] = useState<GulfSeller | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  /** ثبت آگهی جدید توسط ادمین (مسیر بودجه) */
  const [adminAdding, setAdminAdding] = useState(false);
  const [pricesFrom, setPricesFrom] = useState<View>("hub");
  const pushedRef = useRef(0);
  const fromPopRef = useRef(false);
  const goBackRef = useRef<() => boolean>(() => false);
  const [previewImgIdx, setPreviewImgIdx] = useState(0);
  const [previewFeatExpanded, setPreviewFeatExpanded] = useState(false);
  const [previewDescExpanded, setPreviewDescExpanded] = useState(false);

  /* موجودی — مودال خودرو */
  const [carModal, setCarModal] = useState(false);
  const [carForm, setCarForm] = useState<Partial<DubaiCar>>(emptyCar());
  const [carEditId, setCarEditId] = useState<string | null>(null);
  const [gallery, setGallery] = useState<string[]>([]);
  const [primaryIdx, setPrimaryIdx] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  /* درخواست‌ها */
  const [orderDetail, setOrderDetail] = useState<UaeRequest | null>(null);
  const [rejectModal, setRejectModal] = useState<UaeRequest | null>(null);
  const [rejectReason, setRejectReason] = useState(
    "متأسفانه در حال حاضر امکان تأمین این خودرو وجود ندارد."
  );
  const [costQuoteModal, setCostQuoteModal] = useState<UaeRequest | null>(null);
  const [costQuoteEstimate, setCostQuoteEstimate] = useState("");
  const [costQuoteDetails, setCostQuoteDetails] = useState("");

  /* بازه قیمت */
  const [priceList, setPriceList] = useState<PriceRangeItem[]>([]);
  const [priceModal, setPriceModal] = useState(false);
  const [priceEditId, setPriceEditId] = useState<string | null>(null);
  const [priceForm, setPriceForm] = useState<Partial<PriceRangeItem>>(emptyPrice());
  const [priceQ, setPriceQ] = useState("");
  const [priceTierFilter, setPriceTierFilter] = useState<string>("all");
  const [priceGallery, setPriceGallery] = useState<string[]>([]);
  const [pricePrimaryIdx, setPricePrimaryIdx] = useState(0);
  const [priceUploading, setPriceUploading] = useState(false);
  const [priceUrlInput, setPriceUrlInput] = useState("");
  const [priceErr, setPriceErr] = useState("");
  const priceFileRef = useRef<HTMLInputElement>(null);

  function reload() {
    const inv = readAdminJson<DubaiCar[]>(INVENTORY_KEY) || [];
    setInventory(
      inv
        .map((c: any) => ({
          ...c,
          priceAed: c.priceAed ?? c.price ?? 0,
          order: c.order ?? 0,
          features: Array.isArray(c.features) ? c.features : [],
          images: Array.isArray(c.images) ? c.images : [],
          badge: c.badge || "سفارش خلیج",
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    );

    const raw = readAdminJson<UaeRequest[]>(ORDERS_KEY) || [];
    setOrders(
      [...raw].sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      )
    );

    setGulfListings(getAllGulfListings().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setGulfDemands(getAllDemands());
    setGulfSellers(getAllGulfSellersAdmin());

    const pl = readAdminJson<PriceRangeItem[]>(PRICE_LIST_KEY) || [];
    setPriceList(
      [...pl]
        .map((p, i) => ({
          ...p,
          order: p.order ?? i,
          active: p.active !== false,
          budgetTier: p.budgetTier || "under_4",
          title: p.title || `${p.brand || ""} ${p.model || ""}`.trim(),
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    );
  }

  useEffect(() => {
    reload();
    const onStore = () => reload();
    const onStorage = (event: StorageEvent) => {
      if (!event.key || [INVENTORY_KEY, ORDERS_KEY, PRICE_LIST_KEY, "freezzle_gulf_seller_listings", "freezzle_gulf_demands", "freezzle_gulf_sellers"].includes(event.key)) reload();
    };
    window.addEventListener("freezzle-gulf-store", onStore);
    window.addEventListener("freezzle-orders-store", onStore);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("freezzle-gulf-store", onStore);
      window.removeEventListener("freezzle-orders-store", onStore);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const on = () => setMsgTick((n) => n + 1);
    window.addEventListener(LISTING_MSG_EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(LISTING_MSG_EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);

  useEffect(() => {
    if (!listingPreview) return;
    setPreviewImgIdx(0);
    setPreviewFeatExpanded(false);
    setPreviewDescExpanded(false);
  }, [listingPreview?.linked?.id]);

  useEffect(() => {
    if (carGroupOpen) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [carGroupOpen]);

  /** درخواست روی آگهی‌ای که دیگر وجود ندارد (حذف‌شده توسط ادمین/فروشنده) */
  function isOrphanOrder(o: UaeRequest): boolean {
    if (orderCategory(o) !== "by-car") return false;
    const id = o.sourceListingId || o.carId;
    if (!id) return false;
    // آگهی‌های کاتالوگ ثابت (بدون فروشنده) را نگه دار
    if (!o.sourceListingId && !o.targetSellerId) return false;
    return (
      !inventory.some((c) => c.id === id) &&
      !gulfListings.some((l) => l.id === id)
    );
  }

  const filteredInv = useMemo(() => {
    if (!q) return inventory;
    const s = q.toLowerCase();
    return inventory.filter(
      (c) =>
        c.title?.toLowerCase().includes(s) ||
        c.brand?.toLowerCase().includes(s) ||
        c.model?.toLowerCase().includes(s) ||
        c.badge?.toLowerCase().includes(s) ||
        c.originCountry?.toLowerCase().includes(s)
    );
  }, [inventory, q]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const st = normalizeStatus(o.status);
      if (reqFilter === "new" && st !== "new") return false;
      if (reqFilter === "searching" && st !== "searching") return false;
      if (reqFilter === "found" && st !== "found") return false;
      if (reqFilter === "rejected" && st !== "rejected") return false;
      const cat = orderCategory(o);
      if (cat === "by-car" && isOrphanOrder(o)) return false;
      if (reqCategory === "by-car" && cat !== "by-car") return false;
      if (reqCategory === "budget" && cat !== "budget") return false;
      if (reqCategory === "brand-model" && cat !== "brand-model") return false;
      if (!reqQ) return true;
      const s = reqQ.toLowerCase();
      return (
        fullName(o).toLowerCase().includes(s) ||
        phoneOf(o).includes(s) ||
        regionOf(o).toLowerCase().includes(s) ||
        (o.brand || "").toLowerCase().includes(s) ||
        (o.model || "").toLowerCase().includes(s) ||
        (o.carTitle || "").toLowerCase().includes(s) ||
        (o.title || "").toLowerCase().includes(s) ||
        String(o.budget || "").includes(s)
      );
    });
  }, [orders, reqFilter, reqQ, reqCategory, inventory, gulfListings]);

  /** گروه‌بندی درخواست‌های مربوط به یک آگهی / خودرو */
  const ordersByCar = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; carId?: string; items: UaeRequest[]; newCount: number }
    >();
    filteredOrders.forEach((o) => {
      if (orderCategory(o) !== "by-car") return;
      const key = carGroupKey(o);
      const cur = map.get(key) || {
        key,
        title: carGroupTitle(o),
        carId: o.carId,
        items: [] as UaeRequest[],
        newCount: 0,
      };
      cur.items.push(o);
      if (normalizeStatus(o.status) === "new") cur.newCount++;
      if (!cur.carId && o.carId) cur.carId = o.carId;
      if (carGroupTitle(o).length > cur.title.length) cur.title = carGroupTitle(o);
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
  }, [filteredOrders]);

  /** کارت‌های آگهی: شامل آگهی‌های در انتظار انتشار + آگهی‌های دارای درخواست */
  const byCarListingCards = useMemo(() => {
    type Card = {
      key: string;
      listingId: string;
      groupKey?: string;
      title: string;
      year?: string;
      km?: number;
      color?: string;
      body?: string;
      regional?: string;
      country?: string;
      priceAed?: number;
      priceIrt?: number;
      thumb?: string;
      images?: string[];
      description?: string;
      technical?: string;
      brand?: string;
      model?: string;
      sellerId?: string;
      owner: GulfSeller | null;
      listingStatus: "pending" | "approved" | "rejected" | "sold" | "inventory";
      createdAt?: string;
      items: UaeRequest[];
      newCount: number;
      gulfListing?: GulfListing;
      linked?: LinkedListing | null;
    };
    const map = new Map<string, Card>();

    gulfListings.forEach((gl) => {
      const owner =
        getSellerById(gl.sellerId) ||
        gulfSellers.find((s) => s.id === gl.sellerId) ||
        null;
      map.set(gl.id, {
        key: gl.id,
        listingId: gl.id,
        title: `${gl.brand} ${gl.model}`.trim(),
        year: String(gl.year || ""),
        km: gl.km,
        color: gl.color,
        body: gl.body,
        regional: gl.regional,
        country: gl.country,
        priceAed: gl.priceAed,
        thumb: gl.images?.[0],
        images: gl.images,
        description: gl.description,
        technical: gl.technical,
        brand: gl.brand,
        model: gl.model,
        sellerId: gl.sellerId,
        owner,
        listingStatus: (gl.status as Card["listingStatus"]) || "pending",
        createdAt: gl.createdAt,
        items: [],
        newCount: 0,
        gulfListing: gl,
      });
    });

    ordersByCar.forEach((g) => {
      const sample = g.items[0];
      const listingId =
        g.carId || sample?.sourceListingId || sample?.carId || g.key;
      const linked = sample
        ? resolveLinkedListing(sample, inventory, gulfListings)
        : null;
      const existing = map.get(listingId);
      if (existing) {
        existing.items = g.items;
        existing.newCount = g.newCount;
        existing.groupKey = g.key;
        if (linked) existing.linked = linked;
      } else {
        const sellerId = sample?.targetSellerId || "";
        const owner = sellerId
          ? getSellerById(sellerId) ||
            gulfSellers.find((s) => s.id === sellerId) ||
            null
          : null;
        map.set(listingId, {
          key: g.key,
          listingId,
          groupKey: g.key,
          title: linked?.title || g.title,
          year: linked?.year,
          km: linked?.mileage,
          color: linked?.color,
          body: linked?.body,
          regional: linked?.regional,
          country: linked?.country || linked?.originCountry,
          priceAed: linked?.priceAed,
          priceIrt: linked?.priceIrt,
          thumb: linked?.image || linked?.images?.[0],
          images: linked?.images,
          description: linked?.description,
          technical: linked?.technical,
          brand: linked?.brand,
          model: linked?.model,
          sellerId,
          owner,
          listingStatus: "inventory",
          items: g.items,
          newCount: g.newCount,
          linked,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      const rank = (s: Card["listingStatus"]) =>
        s === "pending" ? 0 : s === "approved" || s === "inventory" ? 1 : 2;
      const dr = rank(a.listingStatus) - rank(b.listingStatus);
      if (dr !== 0) return dr;
      return b.items.length - a.items.length;
    });
  }, [gulfListings, gulfSellers, ordersByCar, inventory]);

  const reqCounts = useMemo(() => {
    const visibleOrders = orders.filter((o) => !isOrphanOrder(o));
    const c = {
      all: visibleOrders.length,
      new: 0,
      searching: 0,
      found: 0,
      rejected: 0,
      byCar: 0,
      budget: 0,
      brandModel: 0,
      newByCar: 0,
      newBudget: 0,
      newBrandModel: 0,
    };
    visibleOrders.forEach((o) => {
      const st = normalizeStatus(o.status);
      if (st === "new") c.new++;
      else if (st === "searching") c.searching++;
      else if (st === "found") c.found++;
      else if (st === "rejected") c.rejected++;
      const cat = orderCategory(o);
      if (cat === "by-car") {
        c.byCar++;
        if (st === "new") c.newByCar++;
      } else if (cat === "budget") {
        c.budget++;
        if (st === "new") c.newBudget++;
      } else {
        c.brandModel++;
        if (st === "new") c.newBrandModel++;
      }
    });
    return c;
  }, [orders, inventory, gulfListings]);

  /** شمارندهٔ فیلترها — فقط برای همان مسیر (و همان آگهی اگر بازشده) */
  const viewCounts = useMemo(() => {
    const c = { all: 0, new: 0, searching: 0, found: 0, rejected: 0 };
    orders.forEach((o) => {
      if (isOrphanOrder(o)) return;
      const cat = orderCategory(o);
      if (reqCategory !== "all" && cat !== reqCategory) return;
      if (reqCategory === "by-car" && carGroupOpen && carGroupKey(o) !== carGroupOpen)
        return;
      c.all++;
      const st = normalizeStatus(o.status);
      if (st === "new" || st === "searching" || st === "found" || st === "rejected") {
        c[st]++;
      }
    });
    return c;
  }, [orders, reqCategory, carGroupOpen, inventory, gulfListings]);

  const filteredPrices = useMemo(() => {
    return priceList.filter((p) => {
      if (priceTierFilter !== "all" && p.budgetTier !== priceTierFilter)
        return false;
      if (!priceQ) return true;
      const s = priceQ.toLowerCase();
      return (
        p.title?.toLowerCase().includes(s) ||
        p.brand.toLowerCase().includes(s) ||
        p.model.toLowerCase().includes(s) ||
        (p.bodyType || "").toLowerCase().includes(s)
      );
    });
  }, [priceList, priceQ, priceTierFilter]);

  function saveInventory(next: DubaiCar[]) {
    const sorted = next
      .map((c, i) => ({ ...c, order: i }))
      .sort((a, b) => a.order - b.order);
    writeAdminJson(INVENTORY_KEY, sorted);
    setInventory(sorted);
    logAdminAction("dubai_inventory", `ذخیره ${sorted.length} خودرو`);
  }

  function saveOrders(next: UaeRequest[]) {
    writeAdminJson(ORDERS_KEY, next);
    setOrders(next);
    window.dispatchEvent(new Event("freezzle-orders-store"));
  }

  function moderateGulfListing(listing: GulfListing, status: "approved" | "rejected") {
    let reason: string | undefined;
    if (status === "rejected") {
      reason = window.prompt("دلیل رد آگهی را بنویسید تا در اعلان فروشنده ثبت شود:")?.trim();
      if (!reason) return;
    }
    if (!setGulfListingStatus(listing.id, status, { reason })) return;
    logAdminAction(status === "approved" ? "gulf_listing_approve" : "gulf_listing_reject", `${listing.id} — ${listing.brand} ${listing.model}`);
    reload();
  }

  function moderateGulfResponse(demandId: string, responseId: string, status: "approved" | "rejected") {
    let note: string | undefined;
    if (status === "rejected") note = window.prompt("دلیل عدم تأیید پاسخ فروشنده (اختیاری):")?.trim() || undefined;
    if (!setDemandResponseStatus(demandId, responseId, status, note)) return;
    logAdminAction(status === "approved" ? "gulf_response_approve" : "gulf_response_reject", `${demandId} — ${responseId}`);
    reload();
  }

  const SELLER_ERRORS: Record<string, string> = {
    INVALID_WHATSAPP: "شماره واتساپ معتبر نیست",
    NAME_REQUIRED: "نام را وارد کنید",
    COUNTRY_REQUIRED: "کشور را انتخاب کنید",
    ALREADY_REGISTERED: "این شماره واتساپ قبلاً ثبت شده است",
  };

  function createGulfSeller() {
    setSellerErr("");
    const res = adminCreateSeller(sellerForm);
    if (!res.ok) {
      setSellerErr(SELLER_ERRORS[res.error] || res.error);
      return;
    }
    logAdminAction(
      "gulf_seller_create",
      `${res.seller.id} — ${res.seller.name} — ${res.seller.whatsapp}`
    );
    setSellerModal(false);
    setSellerForm({ name: "", whatsapp: "", phone: "", country: "امارات", city: "" });
    reload();
    setLinkCopied(false);
    setLinkModal(res.seller);
  }

  /** لینک جدید (و در صورت فراموشی، پاک‌کردن رمز قبلی) */
  function regenerateSellerLink(seller: GulfSeller, resetPassword: boolean) {
    const msg = resetPassword
      ? "رمز فعلی این فروشنده پاک می‌شود و باید با لینک جدید رمز بسازد. ادامه می‌دهید؟"
      : "لینک قبلی باطل و لینک جدید ساخته می‌شود. ادامه می‌دهید؟";
    if (!confirm(msg)) return;
    const updated = issueSellerActivation(seller.id, resetPassword);
    if (!updated) return;
    logAdminAction(
      resetPassword ? "gulf_seller_reset_password" : "gulf_seller_new_link",
      `${seller.id} — ${seller.name}`
    );
    reload();
    setLinkCopied(false);
    setLinkModal(updated);
  }

  function activationWaHref(seller: GulfSeller): string {
    const link = seller.activationToken ? gulfActivationLink(seller.activationToken) : "";
    const text = `سلام ${seller.name}،\nحساب شما در پنل فروشندگان فری‌زل ساخته شد.\nبا لینک زیر وارد شوید و رمز عبور خودتان را بسازید (لینک فقط یک‌بار و تا ۷ روز معتبر است):\n${link}`;
    const num = (seller.whatsapp || "").replace(/\D/g, "");
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  function moderateGulfSeller(seller: GulfSeller, status: "approved" | "rejected") {
    let reason: string | undefined;
    if (status === "rejected") {
      reason = window.prompt("دلیل رد فروشنده (اختیاری):")?.trim() || undefined;
    }
    if (!setGulfSellerStatus(seller.id, status, { reason })) return;
    logAdminAction(
      status === "approved" ? "gulf_seller_approve" : "gulf_seller_reject",
      `${seller.id} — ${seller.name} — ${seller.whatsapp}`
    );
    reload();
  }

  /** حذف قطعی آگهی + ثبت اعلان «حذف توسط ادمین» برای فروشنده */
  function confirmDeleteListing() {
    const listing = deleteConfirm;
    if (!listing) return;
    try {
      deleteListing(listing.id, listing.sellerId);
      // اطمینان: اگر هنوز در حافظه مانده بود، مستقیم پاک شود
      try {
        const LKEY = "freezzle_gulf_seller_listings";
        const raw = localStorage.getItem(LKEY);
        const arr = raw ? JSON.parse(raw) : null;
        if (Array.isArray(arr) && arr.some((x: any) => x?.id === listing.id)) {
          localStorage.setItem(
            LKEY,
            JSON.stringify(arr.filter((x: any) => x?.id !== listing.id))
          );
        }
      } catch {
        /* ignore */
      }
      // اعلان برای پنل فروشنده (آگهی ادمین اعلان ندارد)
      if (listing.sellerId !== ADMIN_SELLER_ID) try {
        const NKEY = "freezzle_gulf_admin_deleted_listings";
        const raw = localStorage.getItem(NKEY);
        const list = raw ? JSON.parse(raw) : [];
        const arr = Array.isArray(list) ? list : [];
        arr.push({
          id: `ad_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          listingId: listing.id,
          sellerId: listing.sellerId,
          title: `${listing.brand} ${listing.model}`.trim(),
          createdAt: new Date().toISOString(),
          dismissed: false,
        });
        localStorage.setItem(NKEY, JSON.stringify(arr.slice(-200)));
      } catch {
        /* ignore */
      }
      // سفارش‌های خریداران روی این آگهی → «فروش رفته» + اعلان برای خریدار
      try {
        const msg =
          "متأسفانه این خودرو به فروش رسیده است. می‌توانید از سایر آگهی‌های موجود یا ثبت سفارش اختصاصی استفاده کنید.";
        const now = new Date().toISOString();
        const affected = orders.filter(
          (o) =>
            (o.sourceListingId === listing.id || o.carId === listing.id) &&
            ["new", "searching"].includes(normalizeStatus(o.status))
        );
        if (affected.length > 0) {
          const ids = new Set(affected.map((o) => o.id));
          saveOrders(
            orders.map((o) =>
              ids.has(o.id)
                ? {
                    ...o,
                    status: "rejected",
                    rejectedReason: msg,
                    adminNote: msg,
                    listingDeleted: true,
                    updatedAt: now,
                  }
                : o
            )
          );
          const notifs = readAdminJson<any[]>("freezzle_notifications") || [];
          affected.forEach((o) => {
            const phone = phoneOf(o);
            if (!phone || phone === "—") return;
            notifs.unshift({
              id: uid(),
              title: "نتیجه درخواست خودرو",
              body: msg,
              type: "warning",
              read: false,
              createdAt: now,
              target: phone.replace(/\s/g, ""),
            });
          });
          writeAdminJson("freezzle_notifications", notifs.slice(0, 200));
        }
      } catch {
        /* ignore */
      }
      logAdminAction(
        "gulf_listing_delete",
        `${listing.id} — ${listing.brand} ${listing.model}`
      );
      window.dispatchEvent(new Event("freezzle-gulf-store"));
      window.dispatchEvent(new Event("freezzle-gulf-admin-deleted"));
      setDeleteConfirm(null);
      reload();
    } catch {
      alert("حذف آگهی انجام نشد.");
    }
  }

  /** چاپ لیست درخواست‌های یک آگهی — قدیمی‌ترین درخواست = شمارهٔ ۱ */
  function printGroupRequests(groupKey: string) {
    const items = orders
      .filter(
        (o) =>
          orderCategory(o) === "by-car" &&
          !isOrphanOrder(o) &&
          carGroupKey(o) === groupKey
      )
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    if (items.length === 0) {
      alert("درخواستی برای چاپ وجود ندارد.");
      return;
    }
    const sample = items[0];
    const linked = resolveLinkedListing(sample, inventory, gulfListings);
    const listingId = sample.sourceListingId || sample.carId || "";
    const gl = listingId ? gulfListings.find((l) => l.id === listingId) : undefined;
    const sellerId = sample.targetSellerId || gl?.sellerId || "";
    const owner = sellerId
      ? getSellerById(sellerId) || gulfSellers.find((x) => x.id === sellerId) || null
      : null;

    const esc = (v: unknown) =>
      String(v ?? "").replace(/[&<>"']/g, (ch) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string)
      );

    const carTitle =
      `${linked?.brand || ""} ${linked?.model || ""}${
        linked?.trim ? ` ${linked.trim}` : ""
      }`.trim() ||
      linked?.title ||
      carGroupTitle(sample);
    const carLines = [
      ["خودرو", carTitle],
      ["سال ساخت", linked?.year ? faNum(linked.year) : ""],
      [
        "کارکرد",
        linked?.mileage == null
          ? ""
          : linked.mileage === 0
            ? "صفر کیلومتر"
            : `${faNum(linked.mileage)} کیلومتر`,
      ],
      ["رنگ", linked?.color || ""],
      ["بدنه", linked?.bodyCondition || linked?.body || ""],
      ["مشخصات منطقه‌ای", linked?.regional || ""],
      [
        "کشور / شهر",
        [linked?.country || linked?.originCountry, linked?.city]
          .filter(Boolean)
          .join(" · "),
      ],
      [
        "قیمت",
        linked?.priceAed ? `${faNum(linked.priceAed)} درهم` : "",
      ],
      ["کد آگهی", listingId],
    ].filter(([, v]) => v);

    const sellerLines = [
      ["نام فروشنده", owner?.name || "نامشخص"],
      ["واتساپ", owner?.whatsapp || ""],
      ["موبایل ایران", owner?.phone || ""],
      [
        "محل",
        [owner?.city, owner?.country].filter(Boolean).join("، "),
      ],
    ].filter(([, v]) => v);

    const box = (title: string, lines: string[][]) =>
      `<div class="box"><h3>${esc(title)}</h3>${lines
        .map(
          ([k, v]) =>
            `<div class="row"><span>${esc(k)}</span><b>${
              k === "واتساپ" || k === "موبایل ایران" || k === "کد آگهی"
                ? `<bdi dir="ltr">${esc(v)}</bdi>`
                : esc(v)
            }</b></div>`
        )
        .join("")}</div>`;

    const rows = items
      .map(
        (o, i) => `<tr>
          <td class="c">${faNum(i + 1)}</td>
          <td>${esc(fullName(o))}</td>
          <td class="c"><bdi dir="ltr">${esc(phoneOf(o))}</bdi></td>
          <td class="c">${esc(regionOf(o))}</td>
          <td class="c">${esc(formatDateTimeExact(o.createdAt))}</td>
        </tr>`
      )
      .join("");

    const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8" />
<title>درخواست‌های ${esc(carTitle)}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Vazirmatn,Tahoma,"Segoe UI",sans-serif;margin:0;padding:24px;color:#111;font-size:13px}
  h1{font-size:18px;margin:0 0 4px}
  .sub{color:#666;font-size:12px;margin-bottom:16px}
  .info{display:flex;gap:12px;margin-bottom:18px}
  .box{flex:1;border:1px solid #ccc;border-radius:10px;padding:10px 12px}
  .box h3{margin:0 0 8px;font-size:13px;border-bottom:1px solid #eee;padding-bottom:6px}
  .row{display:flex;justify-content:space-between;gap:10px;padding:2px 0;font-size:12.5px}
  .row span{color:#666}
  table{width:100%;border-collapse:collapse}
  th,td{border:1px solid #bbb;padding:8px 10px;text-align:right;font-size:12.5px}
  th{background:#f2f2f2}
  td.c,th.c{text-align:center}
  tr{page-break-inside:avoid}
  @media print{body{padding:0}}
</style></head><body>
<h1>لیست درخواست‌های خریداران</h1>
<div class="sub">تعداد: ${faNum(items.length)} درخواست · مرتب‌شده از قدیمی‌ترین به جدیدترین · چاپ: ${esc(
      formatDateTimeExact(new Date().toISOString())
    )}</div>
<div class="info">${box("اطلاعات خودرو", carLines as string[][])}${box(
      "اطلاعات فروشنده",
      sellerLines as string[][]
    )}</div>
<table>
  <thead><tr>
    <th class="c" style="width:48px">ردیف</th>
    <th>نام و نام خانوادگی</th>
    <th class="c">شماره تماس</th>
    <th class="c">منطقه آزاد مقصد</th>
    <th class="c">تاریخ و ساعت درخواست</th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
</body></html>`;

    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) {
      alert("پنجرهٔ چاپ مسدود شد. اجازهٔ پاپ‌آپ را برای این سایت فعال کنید.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  }

  /** بعد از ثبت/ویرایش آگهی توسط ادمین: بدون نیاز به تأیید منتشر شود */
  function finishAdminWizard() {
    try {
      getAllGulfListings()
        .filter((l) => l.sellerId === ADMIN_SELLER_ID && l.status === "pending")
        .forEach((l) => setGulfListingStatus(l.id, "approved", {}));
    } catch {
      /* ignore */
    }
    setAdminAdding(false);
    setEditGulfListing(null);
    reload();
  }

  function openCostQuote(order: UaeRequest) {
    setCostQuoteModal(order);
    setCostQuoteEstimate(order.importCostEstimate || "");
    setCostQuoteDetails(order.importCostDetails || "");
  }

  function saveCostQuote() {
    if (!costQuoteModal || !costQuoteEstimate.trim()) return;
    const now = new Date().toISOString();
    const next = orders.map((order) => order.id === costQuoteModal.id
      ? { ...order, importCostEstimate: costQuoteEstimate.trim(), importCostDetails: costQuoteDetails.trim() || undefined, importCostUpdatedAt: now }
      : order
    );
    saveOrders(next);
    const saved = next.find((order) => order.id === costQuoteModal.id) || costQuoteModal;
    const phone = phoneOf(saved);
    if (phone && phone !== "—") {
      const notifications = readAdminJson<any[]>("freezzle_notifications") || [];
      notifications.unshift({
        id: uid(),
        title: "برآورد هزینه‌های سفارش خودرو آماده شد",
        body: `کد سفارش ${saved.id}: ${costQuoteEstimate.trim()}`,
        type: "order",
        read: false,
        createdAt: now,
        target: phone.replace(/\s/g, ""),
      });
      writeAdminJson("freezzle_notifications", notifications.slice(0, 200));
    }
    logAdminAction("uae_cost_quote", `${saved.id} — اعلام هزینه پس از تأیید خریدار`);
    setCostQuoteModal(null);
    setOrderDetail(saved);
  }

  function savePriceList(next: PriceRangeItem[]): boolean {
    const sorted = next
      .map((p, i) => ({ ...p, order: i }))
      .sort((a, b) => a.order - b.order);
    try {
      writeAdminJson(PRICE_LIST_KEY, sorted);
    } catch {
      return false;
    }
    setPriceList(sorted);
    logAdminAction("uae_price_list", `ذخیره ${sorted.length} بازه قیمت`);
    return true;
  }

  /* ── موجودی ── */
  function openNewCar() {
    setCarEditId(null);
    setCarForm({
      ...emptyCar(),
      order: inventory.length,
      badge: "سفارش خلیج",
    });
    setGallery([]);
    setPrimaryIdx(0);
    setUploadError("");
    setUrlInput("");
    setCarModal(true);
  }

  function openEditCar(c: DubaiCar) {
    setCarEditId(c.id);
    setCarForm({
      ...emptyCar(),
      ...c,
      badge: c.badge || "سفارش خلیج",
      color: c.color || c.specs?.color || "",
      fuel: c.fuel || c.specs?.fuel || "",
      transmission: c.transmission || c.specs?.transmission || "",
      drive: c.drive || c.specs?.drive || "",
      engineVolume: c.engineVolume || c.specs?.engine || "",
      cylinders: c.cylinders || c.specs?.cylinders || "",
      enginePower: c.enginePower || c.specs?.power || "",
      country: c.country || c.originCountry || "امارات",
      body: c.body || "سدان",
      bodyCondition: c.bodyCondition || "سالم و بدون رنگ",
      regional: c.regional || "خلیجی (GCC)",
    });
    const imgs =
      c.images && c.images.length > 0 ? c.images : c.image ? [c.image] : [];
    setGallery(imgs);
    const idx = imgs.findIndex((u) => u === c.image);
    setPrimaryIdx(idx >= 0 ? idx : 0);
    setUploadError("");
    setUrlInput("");
    setCarModal(true);
  }

  async function handleFiles(files: FileList | File[]) {
    setUploadError("");
    const list = Array.from(files);
    const next: string[] = [...gallery];
    setUploading(true);
    try {
      for (const file of list) {
        if (!file.type.startsWith("image/")) {
          setUploadError("فقط تصویر مجاز است");
          continue;
        }
        if (file.size > 4 * 1024 * 1024) {
          setUploadError("حداکثر حجم هر عکس ۴ مگابایت");
          continue;
        }
        next.push(await readFileAsDataURL(file));
      }
      setGallery(next);
      if (primaryIdx >= next.length) setPrimaryIdx(0);
    } finally {
      setUploading(false);
    }
  }

  function removeGalleryImage(i: number) {
    const next = gallery.filter((_, idx) => idx !== i);
    setGallery(next);
    if (primaryIdx === i) setPrimaryIdx(0);
    else if (primaryIdx > i) setPrimaryIdx(primaryIdx - 1);
  }

  function addUrlImage() {
    const v = urlInput.trim();
    if (!v) return;
    setGallery((g) => [...g, v]);
    setUrlInput("");
  }

  function setOptionPackage(pkg: "normal" | "semi_full" | "full") {
    setCarForm((f) => ({
      ...f,
      optionPackage: pkg,
      features: [...FEATURE_PRESETS[pkg]],
    }));
  }

  function toggleFeature(name: string) {
    const cur = carForm.features || [];
    const next = cur.includes(name)
      ? cur.filter((x) => x !== name)
      : [...cur, name];
    setCarForm({ ...carForm, features: next });
  }

  function onPriceAedChange(raw: string) {
    const aed = digitsOnly(raw);
    setCarForm({
      ...carForm,
      priceAed: aed,
      priceIrt: aedToIrt(aed) || undefined,
    });
  }

  function saveCar() {
    if (!carForm.brand?.trim() || !carForm.model?.trim()) {
      alert("برند و مدل الزامی است");
      return;
    }
    if (gallery.length === 0) {
      alert("حداقل یک عکس اضافه کنید");
      return;
    }
    const primary = gallery[primaryIdx] || gallery[0] || "";
    const title =
      carForm.title?.trim() || `${carForm.brand} ${carForm.model}`.trim();
    const priceAed = Number(carForm.priceAed) || 0;
    const priceIrt =
      aedToIrt(priceAed) || Number(carForm.priceIrt) || undefined;

    if (carEditId) {
      saveInventory(
        inventory.map((c) =>
          c.id === carEditId
            ? ({
                ...c,
                ...carForm,
                title,
                id: carEditId,
                image: primary,
                images: gallery,
                priceAed,
                priceIrt,
                mileage: Number(carForm.mileage) || 0,
                badge: "سفارش خلیج",
                features: carForm.features || [],
                specs: carForm.specs || {},
                color: carForm.color || carForm.specs?.color,
                body: carForm.body,
                bodyCondition: carForm.bodyCondition,
                trim: carForm.trim,
                regional: carForm.regional,
                fuel: carForm.fuel || carForm.specs?.fuel,
                transmission: carForm.transmission || carForm.specs?.transmission,
                drive: carForm.drive || carForm.specs?.drive,
                engineVolume: carForm.engineVolume || carForm.specs?.engine,
                cylinders: carForm.cylinders || carForm.specs?.cylinders,
                enginePower: carForm.enginePower || carForm.specs?.power,
                city: carForm.city,
                country: carForm.country || carForm.originCountry,
                technical: carForm.technical,
                originCountry: carForm.country || carForm.originCountry,
                optionPackage: carForm.optionPackage,
              } as DubaiCar)
            : c
        )
      );
    } else {
      const row: DubaiCar = {
        id: uid(),
        title,
        brand: carForm.brand || "",
        model: carForm.model || "",
        year: carForm.year || "",
        priceAed,
        priceIrt,
        image: primary,
        images: gallery,
        mileage: Number(carForm.mileage) || 0,
        color: carForm.color || carForm.specs?.color,
        body: carForm.body || "سدان",
        bodyCondition: carForm.bodyCondition || "سالم و بدون رنگ",
        trim: carForm.trim,
        regional: carForm.regional,
        fuel: carForm.fuel || carForm.specs?.fuel,
        transmission: carForm.transmission || carForm.specs?.transmission,
        drive: carForm.drive || carForm.specs?.drive,
        engineVolume: carForm.engineVolume || carForm.specs?.engine,
        cylinders: carForm.cylinders || carForm.specs?.cylinders,
        enginePower: carForm.enginePower || carForm.specs?.power,
        city: carForm.city,
        country: carForm.country || carForm.originCountry || "امارات",
        technical: carForm.technical,
        badge: "سفارش خلیج",
        notes: carForm.notes,
        description: carForm.description,
        features: carForm.features || [],
        specs: {
          ...(carForm.specs || {}),
          color: carForm.color || carForm.specs?.color || "",
          fuel: carForm.fuel || carForm.specs?.fuel || "",
          transmission: carForm.transmission || carForm.specs?.transmission || "",
          drive: carForm.drive || carForm.specs?.drive || "",
          engine: carForm.engineVolume || carForm.specs?.engine || "",
          cylinders: carForm.cylinders || carForm.specs?.cylinders || "",
          power: carForm.enginePower || carForm.specs?.power || "",
        },
        available: carForm.available ?? true,
        order: inventory.length,
        createdAt: new Date().toISOString(),
        originCountry: carForm.country || carForm.originCountry || "امارات",
        optionPackage: carForm.optionPackage,
      };
      saveInventory([row, ...inventory]);
    }
    setCarModal(false);
  }

  function removeCar(id: string) {
    if (!confirm("این خودرو از موجودی حذف شود؟")) return;
    saveInventory(inventory.filter((c) => c.id !== id));
  }

  function toggleCar(id: string) {
    saveInventory(
      inventory.map((c) =>
        c.id === id ? { ...c, available: !c.available } : c
      )
    );
  }

  /* ── درخواست‌ها ── */
  function setRequestStatus(
    o: UaeRequest,
    status: string,
    extra?: Partial<UaeRequest>
  ) {
    const next = orders.map((x) =>
      x.id === o.id
        ? {
            ...x,
            status,
            updatedAt: new Date().toISOString(),
            ...extra,
          }
        : x
    );
    saveOrders(next);
    logAdminAction("uae_order_status", `${o.id} → ${status}`);
    if (orderDetail?.id === o.id) {
      setOrderDetail({
        ...o,
        status,
        ...extra,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  /** پیام ادمین/سیستم به فروشندهٔ آگهی (ذخیره از طریق gulfStore) */
  function pushListingChatToSeller(
    listingId: string,
    sellerId: string,
    text: string,
    from: "admin" | "system" = "admin"
  ) {
    appendAdminListingMessage(listingId, sellerId, text, from);
  }

  function approveAndSendToSellers(o: UaeRequest) {
    try {
      const extraNotes = [
        o.notes || o.description,
        o.carTitle ? `مرتبط با خودرو: ${o.carTitle}` : "",
        o.carId ? `کد خودرو: ${o.carId}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const yearRaw = o.year || o.yearFrom;
      const yearNum = yearRaw
        ? Number(String(yearRaw).replace(/\D/g, "")) || undefined
        : undefined;
      createDemandFromOrder({
        orderId: o.id,
        title: o.title || o.carTitle || [o.brand, o.model].filter(Boolean).join(" "),
        brand: o.brand,
        model: o.model,
        year: yearNum,
        yearFrom: o.yearFrom,
        yearTo: o.yearTo,
        budget: o.budget != null ? String(o.budget) : undefined,
        color: o.color,
        body: o.body,
        trim: o.trim,
        regional: o.regional,
        fuel: o.fuel,
        sourceCountry: o.sourceCountry,
        deliveryZone: o.zone || o.region || o.city,
        notes: extraNotes || undefined,
        maxKm: o.km,
        urgency: o.urgency,
        orderType: o.orderType,
        carId: o.carId,
        targetSellerId: o.targetSellerId,
        sourceListingId: o.sourceListingId || o.carId,
      });
    } catch {
      /* اگر store در دسترس نباشد، فقط وضعیت را عوض می‌کنیم */
    }
    // پیام به فروشندهٔ آگهی: درخواست تأییدشده داری
    const listingId = o.sourceListingId || o.carId;
    if (o.targetSellerId && listingId) {
      const buyer = fullName(o);
      pushListingChatToSeller(
        listingId,
        o.targetSellerId,
        `درخواست خرید تأیید شد.\nخریدار: ${buyer}\nکد سفارش: ${o.id}\nلطفاً برای هماهنگی با فری‌زل پاسخ دهید.`,
        "system"
      );
    }
    setRequestStatus(o, "searching");
    const targeted = Boolean(o.targetSellerId || o.sourceListingId);
    logAdminAction(
      "uae_order_send_sellers",
      targeted
        ? `${o.id} — تأیید و ارسال فقط به فروشنده آگهی`
        : `${o.id} — تأیید و ارسال به همه فروشندگان`
    );
  }

  function markSearching(o: UaeRequest) {
    approveAndSendToSellers(o);
  }

  function markFound(o: UaeRequest) {
    setRequestStatus(o, "found");
    closeDemandByOrderId(o.id);
    setGulfDemands(getAllDemands());
  }

  function isExistingListingOrder(o: UaeRequest): boolean {
    return (
      o.orderType === "existing" ||
      Boolean(o.carId) ||
      Boolean(o.carTitle) ||
      Boolean(o.sourceListingId)
    );
  }

  function openReject(o: UaeRequest) {
    setRejectModal(o);
    // برای درخواست روی آگهی موجود: پیام فروش‌رفته؛ بقیه: پیام عمومی
    const existingDefault =
      "متأسفانه این خودرو به فروش رسیده است. می‌توانید از سایر آگهی‌های موجود یا ثبت سفارش اختصاصی استفاده کنید.";
    const genericDefault =
      "متأسفانه در حال حاضر امکان تأمین این خودرو وجود ندارد.";
    setRejectReason(
      o.rejectedReason ||
        (isExistingListingOrder(o) ? existingDefault : genericDefault)
    );
  }

  function confirmReject() {
    if (!rejectModal || !rejectReason.trim()) return;
    setRequestStatus(rejectModal, "rejected", {
      rejectedReason: rejectReason,
      adminNote: rejectReason,
    });
    closeDemandByOrderId(rejectModal.id);
    setGulfDemands(getAllDemands());
    const phone = phoneOf(rejectModal);
    if (phone && phone !== "—") {
      const list = readAdminJson<any[]>("freezzle_notifications") || [];
      list.unshift({
        id: uid(),
        title: "نتیجه درخواست خودرو",
        body: rejectReason,
        type: "warning",
        read: false,
        createdAt: new Date().toISOString(),
        target: phone.replace(/\s/g, ""),
      });
      writeAdminJson("freezzle_notifications", list.slice(0, 200));
    }
    setRejectModal(null);
    setOrderDetail(null);
  }

  function hardDelete(o: UaeRequest) {
    if (!confirm("این درخواست برای همیشه حذف شود؟")) return;
    saveOrders(orders.filter((x) => x.id !== o.id));
    closeDemandByOrderId(o.id);
    setGulfDemands(getAllDemands());
    logAdminAction("uae_order_delete", o.id);
    setOrderDetail(null);
  }

  /* ── بازه قیمت ── */
  function openNewPrice() {
    setPriceEditId(null);
    setPriceForm(emptyPrice());
    setPriceGallery([]);
    setPricePrimaryIdx(0);
    setPriceUrlInput("");
    setPriceErr("");
    setPriceModal(true);
  }

  function openEditPrice(p: PriceRangeItem) {
    setPriceEditId(p.id);
    setPriceForm({ ...p });
    const imgs =
      p.images && p.images.length ? p.images : p.image ? [p.image] : [];
    setPriceGallery(imgs);
    setPricePrimaryIdx(Math.max(0, imgs.findIndex((u) => u === p.image)));
    setPriceUrlInput("");
    setPriceErr("");
    setPriceModal(true);
  }

  async function handlePriceFiles(files: FileList | File[]) {
    setPriceErr("");
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const room = PRICE_MAX_IMAGES - priceGallery.length;
    if (room <= 0) {
      setPriceErr(`حداکثر ${faNum(PRICE_MAX_IMAGES)} عکس مجاز است`);
      return;
    }
    setPriceUploading(true);
    try {
      const out: string[] = [];
      for (const f of list.slice(0, room)) {
        try {
          out.push(await compressImageFile(f));
        } catch {
          /* skip */
        }
      }
      if (out.length) setPriceGallery((g) => [...g, ...out]);
    } finally {
      setPriceUploading(false);
    }
  }

  function savePrice() {
    setPriceErr("");
    if (!priceForm.brand?.trim() || !priceForm.model?.trim()) {
      setPriceErr("برند و مدل را وارد کنید");
      return;
    }
    const min = Number(priceForm.priceAedMin) || 0;
    const max = Number(priceForm.priceAedMax) || 0;
    if (min <= 0 || max <= 0) {
      setPriceErr("حداقل و حداکثر قیمت (درهم) را وارد کنید");
      return;
    }
    if (max < min) {
      setPriceErr("حداکثر نباید کمتر از حداقل باشد");
      return;
    }
    const brand = priceForm.brand.trim();
    const model = priceForm.model.trim();
    const row: PriceRangeItem = {
      id: priceEditId || uid(),
      title: `${brand} ${model}`,
      brand,
      model,
      year: priceForm.year?.trim() || undefined,
      bodyType: priceForm.bodyType || "سدان",
      subtitle: [priceForm.year?.trim(), "بسته به آپشن"].filter(Boolean).join(" · "),
      image: priceGallery[0] || "",
      images: priceGallery,
      priceAedMin: min,
      priceAedMax: max,
      priceIrtMin: aedToIrt(min) || undefined,
      priceIrtMax: aedToIrt(max) || undefined,
      budgetTier: tierFromAedMin(min),
      active: priceForm.active !== false,
      order: priceEditId
        ? priceList.find((x) => x.id === priceEditId)?.order ?? priceList.length
        : priceList.length,
    };
    const ok = priceEditId
      ? savePriceList(priceList.map((x) => (x.id === priceEditId ? row : x)))
      : savePriceList([row, ...priceList]);
    if (!ok) {
      setPriceErr(
        "حافظه مرورگر پر است. عکس‌ها را کمتر کنید یا آگهی/عکس‌های قدیمی را حذف کنید."
      );
      return;
    }
    setPriceModal(false);
  }

  function removePrice(id: string) {
    if (!confirm("این کارت قیمت حذف شود؟")) return;
    savePriceList(priceList.filter((x) => x.id !== id));
  }

  function togglePrice(id: string) {
    savePriceList(
      priceList.map((x) => (x.id === id ? { ...x, active: !x.active } : x))
    );
  }

  const availableCount = inventory.filter((c) => c.available).length;
  /** آگهی‌های فروشندگان که منتظر تأیید و انتشار هستند */
  const sellerOnlyListings = gulfListings.filter(
    (l) => l.sellerId !== ADMIN_SELLER_ID
  );
  const adminListings = gulfListings.filter(
    (l) => l.sellerId === ADMIN_SELLER_ID
  );
  const pendingListingsCount = sellerOnlyListings.filter(
    (l) => l.status === "pending"
  ).length;
  const pendingGulfResponses = gulfDemands.flatMap((demand) =>
    demand.responses
      .filter((response) => (response.moderationStatus || "pending") === "pending")
      .map((response) => ({ demand, response }))
  );

  /** آمار کلی هاب */
  const hubStats = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startYesterday = new Date(startToday);
    startYesterday.setDate(startYesterday.getDate() - 1);
    const startWeek = new Date(startToday);
    startWeek.setDate(startWeek.getDate() - 6);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

    const inRange = (iso: string | undefined, from: Date, to: Date) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      if (Number.isNaN(t)) return false;
      return t >= from.getTime() && t <= to.getTime();
    };

    const uniqueBuyers = new Set(
      orders
        .map((o) => (phoneOf(o) || "").replace(/\s/g, ""))
        .filter((p) => p && p !== "—")
    );

    const approvedListings = gulfListings.filter((l) => l.status === "approved");
    const totalListings = gulfListings.length + inventory.length;

    const orderDates = orders.map((o) => o.createdAt);
    const sellerDates = gulfSellers.map((s) => s.createdAt || (s as any).registeredAt);
    const listingDates = [
      ...gulfListings.map((l) => l.createdAt),
      ...inventory.map((c) => c.createdAt),
    ];

    const countDates = (dates: (string | undefined)[], from: Date, to: Date) =>
      dates.filter((d) => inRange(d, from, to)).length;

    const last7: { label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(startToday);
      day.setDate(day.getDate() - i);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const label = new Intl.DateTimeFormat("fa-IR", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(day);
      last7.push({
        label,
        count: countDates(orderDates, day, new Date(next.getTime() - 1)),
      });
    }

    return {
      sellers: gulfSellers.length,
      listings: totalListings,
      listingsApproved: approvedListings.length + availableCount,
      buyers: uniqueBuyers.size,
      requests: orders.filter((o) => !isOrphanOrder(o)).length,
      requestsToday: countDates(orderDates, startToday, now),
      requestsYesterday: countDates(
        orderDates,
        startYesterday,
        new Date(startToday.getTime() - 1)
      ),
      requestsWeek: countDates(orderDates, startWeek, now),
      requestsMonth: countDates(orderDates, startMonth, now),
      requestsPrevMonth: countDates(orderDates, startPrevMonth, endPrevMonth),
      sellersToday: countDates(sellerDates, startToday, now),
      sellersYesterday: countDates(
        sellerDates,
        startYesterday,
        new Date(startToday.getTime() - 1)
      ),
      sellersMonth: countDates(sellerDates, startMonth, now),
      listingsToday: countDates(listingDates, startToday, now),
      listingsYesterday: countDates(
        listingDates,
        startYesterday,
        new Date(startToday.getTime() - 1)
      ),
      listingsMonth: countDates(listingDates, startMonth, now),
      buyersToday: (() => {
        const set = new Set<string>();
        orders.forEach((o) => {
          if (!inRange(o.createdAt, startToday, now)) return;
          const p = (phoneOf(o) || "").replace(/\s/g, "");
          if (p && p !== "—") set.add(p);
        });
        return set.size;
      })(),
      buyersYesterday: (() => {
        const set = new Set<string>();
        orders.forEach((o) => {
          if (
            !inRange(
              o.createdAt,
              startYesterday,
              new Date(startToday.getTime() - 1)
            )
          )
            return;
          const p = (phoneOf(o) || "").replace(/\s/g, "");
          if (p && p !== "—") set.add(p);
        });
        return set.size;
      })(),
      buyersMonth: (() => {
        const set = new Set<string>();
        orders.forEach((o) => {
          if (!inRange(o.createdAt, startMonth, now)) return;
          const p = (phoneOf(o) || "").replace(/\s/g, "");
          if (p && p !== "—") set.add(p);
        });
        return set.size;
      })(),
      last7,
    };
  }, [orders, gulfSellers, gulfListings, inventory, availableCount]);

  const packageLabel = (p?: string) =>
    p === "full"
      ? "فول‌آپشن"
      : p === "semi_full"
        ? "نیمه‌فول"
        : p === "normal"
          ? "عادی"
          : "";

  const tierLabel = (t: string) =>
    BUDGET_TIERS.find((x) => x.value === t)?.label || t;

  const navKey = `${view}|${carGroupOpen || ""}|${adminAdding}|${editGulfListing?.id || ""}`;

  /** یک مرحله بازگشت؛ اگر چیزی برای برگشتن نبود false */
  function goBack(): boolean {
    if (view === "hub") return false;
    if (view === "budget-listings") {
      if (adminAdding || editGulfListing) {
        setAdminAdding(false);
        setEditGulfListing(null);
      } else setView("budget-hub");
      return true;
    }
    if (view === "budget-hub") { setView("hub"); return true; }
    if (view === "prices") { setView(pricesFrom); return true; }
    if (view === "requests" && reqCategory === "budget") { setView("budget-hub"); return true; }
    if (view === "requests" && reqCategory === "by-car") {
      if (carGroupOpen) setCarGroupOpen(null);
      else setView("by-car-hub");
      return true;
    }
    if (view === "seller-listings") {
      if (editGulfListing) setEditGulfListing(null);
      else setView("by-car-hub");
      return true;
    }
    setView("hub");
    setCarGroupOpen(null);
    setHubStat(null);
    return true;
  }
  goBackRef.current = goBack;

  // دکمه Back گوشی/مرورگر
  useEffect(
    () =>
      registerBackHandler(() => {
        const handled = goBackRef.current();
        if (handled) {
          pushedRef.current = Math.max(0, pushedRef.current - 1);
          fromPopRef.current = true;
        }
        return handled;
      }),
    []
  );
  const prevNavKey = useRef(navKey);
  useEffect(() => {
    if (prevNavKey.current === navKey) return;
    prevNavKey.current = navKey;
    if (fromPopRef.current) {
      fromPopRef.current = false;
      return;
    }
    if (view !== "hub") {
      pushedRef.current++;
      pushBackEntry();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey]);

  const openPath = (cat: "by-car" | "budget" | "brand-model") => {
    if (cat === "budget") {
      setView("budget-hub");
      setReqCategory("budget");
      setCarGroupOpen(null);
      setEditGulfListing(null);
      setAdminAdding(false);
      return;
    }
    if (cat === "by-car") {
      setView("by-car-hub");
      setCarGroupOpen(null);
      return;
    }
    setView("requests");
    setReqCategory(cat);
    setReqFilter("new");
    setReqQ("");
    setCarGroupOpen(null);
  };

  const pathTitle =
    view === "by-car-hub"
      ? "خودروهای موجود در امارات"
      : view === "seller-listings"
        ? "آگهی‌های فروشندگان"
        : reqCategory === "by-car"
          ? "درخواست‌های خریداران روی آگهی"
          : reqCategory === "budget"
            ? "انتخاب بر اساس بودجه"
            : reqCategory === "brand-model"
              ? "سفارش اختصاصی"
              : "همه درخواست‌ها";

  return (
    <div>
      <TabHeader
        title="سفارش امارات"
        description={
          view === "hub"
            ? "آمار کلی و سه مسیر سفارش امارات"
            : view === "budget-hub"
              ? "درخواست خریداران یا ثبت آگهی توسط ادمین"
              : view === "budget-listings"
                ? "ثبت، ویرایش، مشاهده و حذف آگهی‌های ادمین"
                : view === "by-car-hub"
              ? "درخواست خریداران یا آگهی‌های فروشندگان"
              : view === "seller-listings"
                ? "تأیید انتشار، رد یا حذف آگهی فروشنده"
                : view === "requests"
                  ? pathTitle
                  : view === "inventory"
                    ? "مدیریت موجودی کاتالوگ امارات"
                    : view === "prices"
                      ? "راهنمای قیمت و بازه‌ها"
                      : "مدیریت گلف"
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {view !== "hub" && (
              <Btn
                variant="outline"
                onClick={() =>
                  pushedRef.current > 0 ? window.history.back() : goBack()
                }
              >
                <ArrowRight size={14} /> بازگشت
              </Btn>
            )}
            {view === "hub" && (
              <>
                <Btn variant="outline" onClick={() => setView("gulf-responses")}>
                  <Eye size={14} /> پیشنهاد فروشندگان
                  {pendingGulfResponses.length > 0 && (
                    <span className="mr-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {faNum(pendingGulfResponses.length)}
                    </span>
                  )}
                </Btn>
                <Btn variant="outline" onClick={() => setView("gulf-sellers")}>
                  <User size={14} /> فروشندگان گلف
                </Btn>
              </>
            )}
            <RefreshBtn onRefresh={reload} />
            {view === "inventory" && (
              <Btn onClick={openNewCar}>
                <Plus size={14} /> افزودن خودرو
              </Btn>
            )}
            {view === "prices" && (
              <Btn onClick={openNewPrice}>
                <Plus size={14} /> افزودن بازه
              </Btn>
            )}
            {((view === "requests" && reqCategory === "budget") ||
              view === "budget-hub") && (
              <Btn
                variant="outline"
                onClick={() => {
                  setPricesFrom(view);
                  setView("prices");
                }}
              >
                <Wallet size={14} /> بازه قیمت
              </Btn>
            )}
          </div>
        }
      />

      {/* ═══════ هاب: آمار + سه مسیر ═══════ */}
      {view === "hub" && (
        <div className="space-y-6">
          {/* آمار کلی */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                {
                  id: "sellers" as const,
                  label: "تعداد فروشندگان",
                  value: hubStats.sellers,
                  hint: "فروشندگان پنل گلف",
                },
                {
                  id: "listings" as const,
                  label: "تعداد آگهی‌ها",
                  value: hubStats.listings,
                  hint: `فعال/موجود: ${faNum(hubStats.listingsApproved)}`,
                },
                {
                  id: "buyers" as const,
                  label: "تعداد خریداران",
                  value: hubStats.buyers,
                  hint: "شماره‌های یکتا با درخواست",
                },
                {
                  id: "requests" as const,
                  label: "تعداد درخواست‌ها",
                  value: hubStats.requests,
                  hint: reqCounts.new > 0 ? `${faNum(reqCounts.new)} جدید` : "همه مسیرها",
                },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setHubStat(hubStat === s.id ? null : s.id)}
                className={`rounded-2xl border p-4 text-right shadow-sm transition-all ${
                  hubStat === s.id
                    ? "border-amber-400 bg-amber-50 ring-1 ring-amber-200"
                    : "border-slate-200 bg-white hover:border-amber-300"
                }`}
              >
                <p className="text-[12px] font-medium text-slate-500">{s.label}</p>
                <p className="mt-2 font-mono text-3xl font-bold text-slate-900">
                  {faNum(s.value)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">{s.hint}</p>
              </button>
            ))}
          </div>

          {/* جزئیات آمار + نمودار */}
          {hubStat && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[14px] font-extrabold text-slate-900">
                  {hubStat === "sellers"
                    ? "آمار فروشندگان"
                    : hubStat === "listings"
                      ? "آمار آگهی‌ها"
                      : hubStat === "buyers"
                        ? "آمار خریداران"
                        : "آمار درخواست‌ها"}
                </p>
                <button
                  type="button"
                  onClick={() => setHubStat(null)}
                  className="text-[12px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  بستن
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {hubStat === "requests" && (
                  <>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">امروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-slate-900">
                        {faNum(hubStats.requestsToday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">دیروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-slate-900">
                        {faNum(hubStats.requestsYesterday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">۷ روز اخیر</p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-slate-900">
                        {faNum(hubStats.requestsWeek)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">این ماه</p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-slate-900">
                        {faNum(hubStats.requestsMonth)}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        ماه قبل: {faNum(hubStats.requestsPrevMonth)}
                      </p>
                    </div>
                  </>
                )}
                {hubStat === "sellers" && (
                  <>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">امروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.sellersToday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">دیروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.sellersYesterday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">این ماه</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.sellersMonth)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">کل</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.sellers)}
                      </p>
                    </div>
                  </>
                )}
                {hubStat === "listings" && (
                  <>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">امروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.listingsToday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">دیروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.listingsYesterday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">این ماه</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.listingsMonth)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">موجود/فعال</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.listingsApproved)}
                      </p>
                    </div>
                  </>
                )}
                {hubStat === "buyers" && (
                  <>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">امروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.buyersToday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">دیروز</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.buyersYesterday)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">این ماه</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.buyersMonth)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500">کل یکتا</p>
                      <p className="mt-0.5 font-mono text-xl font-bold">
                        {faNum(hubStats.buyers)}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* نمودار ۷ روزه درخواست‌ها */}
              {hubStat === "requests" && (
                <div className="mt-5">
                  <p className="mb-3 text-[12px] font-bold text-slate-600">
                    نمودار درخواست‌ها — ۷ روز اخیر
                  </p>
                  <div className="flex h-36 items-end gap-2">
                    {(() => {
                      const max = Math.max(
                        1,
                        ...hubStats.last7.map((d) => d.count)
                      );
                      return hubStats.last7.map((d) => (
                        <div
                          key={d.label}
                          className="flex min-w-0 flex-1 flex-col items-center gap-1"
                        >
                          <span className="font-mono text-[10px] font-bold text-slate-600">
                            {faNum(d.count)}
                          </span>
                          <div
                            className="w-full max-w-[36px] rounded-t-md bg-amber-400/90"
                            style={{
                              height: `${Math.max(6, (d.count / max) * 100)}%`,
                            }}
                            title={`${d.label}: ${d.count}`}
                          />
                          <span className="w-full truncate text-center text-[9px] text-slate-400">
                            {d.label}
                          </span>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {hubStat === "requests" && (
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400">موجودی</p>
                    <p className="font-mono text-sm font-bold text-slate-800">
                      {faNum(reqCounts.byCar)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">اختصاصی</p>
                    <p className="font-mono text-sm font-bold text-slate-800">
                      {faNum(reqCounts.brandModel)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">بودجه</p>
                    <p className="font-mono text-sm font-bold text-slate-800">
                      {faNum(reqCounts.budget)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* سه مسیر سفارش */}
          <div>
            <p className="mb-3 text-[13px] font-bold text-slate-600">
              سه مسیر صفحه سفارش
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => openPath("by-car")}
                className="rounded-2xl border border-slate-200 bg-white p-5 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12px] text-slate-500">از کارت لیست موجود</p>
                  <div className="flex flex-col items-end gap-1">
                    {pendingListingsCount > 0 && (
                      <span className="animate-pulse rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                        {faNum(pendingListingsCount)} آگهی جدید
                      </span>
                    )}
                    {reqCounts.newByCar > 0 && (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                        {faNum(reqCounts.newByCar)} درخواست جدید
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                  {faNum(reqCounts.byCar)}
                </p>
                <p className="mt-1 text-[14px] font-extrabold text-amber-700">
                  خودروهای موجود در امارات
                </p>
              </button>

              <button
                type="button"
                onClick={() => openPath("brand-model")}
                className="rounded-2xl border border-slate-200 bg-white p-5 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12px] text-slate-500">از کارت سفارش دلخواه</p>
                  {reqCounts.newBrandModel > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {faNum(reqCounts.newBrandModel)} جدید
                    </span>
                  )}
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                  {faNum(reqCounts.brandModel)}
                </p>
                <p className="mt-1 text-[14px] font-extrabold text-amber-700">
                  سفارش اختصاصی
                </p>
              </button>

              <button
                type="button"
                onClick={() => openPath("budget")}
                className="rounded-2xl border border-slate-200 bg-white p-5 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12px] text-slate-500">از کارت بر اساس بودجه</p>
                  {reqCounts.newBudget > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {faNum(reqCounts.newBudget)} جدید
                    </span>
                  )}
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                  {faNum(reqCounts.budget)}
                </p>
                <p className="mt-1 text-[14px] font-extrabold text-amber-700">
                  انتخاب بر اساس بودجه
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════ زیرمسیر خودروهای موجود ═══════ */}
      {view === "by-car-hub" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setReqCategory("by-car");
                setReqFilter("all");
                setReqQ("");
                setCarGroupOpen(null);
                setView("requests");
              }}
              className="rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] text-slate-500">خریداران</p>
                {reqCounts.newByCar > 0 && (
                  <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {faNum(reqCounts.newByCar)} درخواست جدید
                  </span>
                )}
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-slate-900">
                {faNum(reqCounts.byCar)}
              </p>
              <p className="mt-1 text-[16px] font-extrabold text-amber-700">
                درخواست‌های خریداران
              </p>
              <p className="mt-2 text-[12px] leading-5 text-slate-500">
                درخواست روی آگهی‌های منتشرشده — نام، تماس، منطقه، رد به‌دلیل فروش
              </p>
            </button>

            <button
              type="button"
              onClick={() => setView("seller-listings")}
              className="rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] text-slate-500">فروشندگان گلف</p>
                {pendingListingsCount > 0 && (
                  <span className="animate-pulse rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {faNum(pendingListingsCount)} آگهی جدید
                  </span>
                )}
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-slate-900">
                {faNum(sellerOnlyListings.length)}
              </p>
              <p className="mt-1 text-[16px] font-extrabold text-amber-700">
                آگهی‌های فروشنده
              </p>
              <p
                className={`mt-2 text-[12px] leading-5 ${
                  pendingListingsCount > 0
                    ? "font-bold text-amber-700"
                    : "text-slate-500"
                }`}
              >
                {pendingListingsCount > 0
                  ? `${faNum(pendingListingsCount)} آگهی منتظر تأیید و انتشار است`
                  : "تأیید انتشار، رد آگهی، و حذف بعد از انتشار"}
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ═══════ زیرمسیر بر اساس بودجه ═══════ */}
      {view === "budget-hub" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setReqCategory("budget");
                setReqFilter("all");
                setReqQ("");
                setCarGroupOpen(null);
                setView("requests");
              }}
              className="rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] text-slate-500">خریداران</p>
                {reqCounts.newBudget > 0 && (
                  <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {faNum(reqCounts.newBudget)} درخواست جدید
                  </span>
                )}
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-slate-900">
                {faNum(reqCounts.budget)}
              </p>
              <p className="mt-1 text-[16px] font-extrabold text-amber-700">
                درخواست‌های خریداران
              </p>
              <p className="mt-2 text-[12px] leading-5 text-slate-500">
                کسانی که بر اساس بودجه سفارش ثبت کرده‌اند — نام، تماس، منطقه آزاد، بودجه و توضیحات
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditGulfListing(null);
                setAdminAdding(false);
                setView("budget-listings");
              }}
              className="rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-sm transition-all hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] text-slate-500">ثبت توسط ادمین</p>
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-slate-900">
                {faNum(adminListings.length)}
              </p>
              <p className="mt-1 text-[16px] font-extrabold text-amber-700">
                ثبت آگهی
              </p>
              <p className="mt-2 text-[12px] leading-5 text-slate-500">
                ثبت آگهی با همان فرم فروشندگان گلف — مشاهده، ویرایش و حذف
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ═══════ آگهی‌های ادمین (مسیر بودجه) — ثبت / ویرایش / مشاهده / حذف ═══════ */}
      {view === "budget-listings" && (adminAdding || editGulfListing) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-slate-900">
                {editGulfListing ? "ویرایش آگهی" : "ثبت آگهی جدید"}
              </h2>
              {editGulfListing && (
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {editGulfListing.brand} {editGulfListing.model}
                  {editGulfListing.year ? ` · ${editGulfListing.year}` : ""}
                </p>
              )}
            </div>
            <Btn
              size="sm"
              variant="outline"
              onClick={() => {
                setAdminAdding(false);
                setEditGulfListing(null);
              }}
            >
              انصراف
            </Btn>
          </div>
          <GulfListingWizard
            key={editGulfListing?.id || "admin-new"}
            seller={ADMIN_SELLER}
            lang="fa"
            editListing={editGulfListing || undefined}
            onDone={finishAdminWizard}
            onCancel={() => {
              setAdminAdding(false);
              setEditGulfListing(null);
            }}
          />
        </div>
      )}

      {view === "budget-listings" && !adminAdding && !editGulfListing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-slate-600">
              {faNum(adminListings.length)} آگهی
            </p>
            <Btn onClick={() => setAdminAdding(true)}>
              <Plus size={14} /> ثبت آگهی
            </Btn>
          </div>
          {adminListings.length === 0 ? (
            <EmptyState text="هنوز آگهی‌ای ثبت نکرده‌اید. «ثبت آگهی» را بزنید." />
          ) : (
            adminListings
              .map((listing) => {
                const owner =
                  getSellerById(listing.sellerId) ||
                  gulfSellers.find((s) => s.id === listing.sellerId) ||
                  (listing.sellerId === ADMIN_SELLER_ID ? ADMIN_SELLER : null);
                const thumb = listing.images?.[0];

                const statusMap: Record<string, { label: string; cls: string }> = {
                  pending: { label: "بررسی", cls: "bg-amber-600 text-white" },
                  approved: { label: "منتشرشده", cls: "bg-emerald-600 text-white" },
                  rejected: { label: "رد شده", cls: "bg-rose-600 text-white" },
                  sold: { label: "فروخته‌شده", cls: "bg-slate-500 text-white" },
                };
                const st = statusMap[listing.status] || {
                  label: listing.status,
                  cls: "bg-slate-500 text-white",
                };

                const title = `${listing.brand} ${listing.model}${
                  listing.trim ? ` ${listing.trim}` : ""
                }`.trim();

                return (
                  <div
                    key={listing.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:flex-row"
                  >
                    {/* تصویر (سمت راست در RTL) */}
                    <div className="relative h-44 w-full shrink-0 bg-slate-100 sm:h-auto sm:min-h-[150px] sm:w-52">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full min-h-[130px] items-center justify-center text-slate-300">
                          <Car size={28} />
                        </div>
                      )}
                      <span
                        className={`absolute right-2 top-2 rounded-lg px-2.5 py-1 text-[11px] font-bold ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    {/* محتوا */}
                    <div className="flex min-w-0 flex-1 flex-col p-3 text-right sm:p-4">
                      <p className="truncate text-[15px] font-extrabold text-slate-900">
                        {title}
                        {listing.year ? ` · ${faNum(listing.year)}` : ""}
                      </p>
                      {listing.bodyCondition && (
                        <p className="mt-0.5 text-[12.5px] text-slate-500">
                          {listing.bodyCondition}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                        {listing.year && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} /> {faNum(listing.year)}
                          </span>
                        )}
                        {listing.km != null && (
                          <span className="inline-flex items-center gap-1">
                            {listing.km === 0
                              ? "صفر کیلومتر"
                              : `${faNum(listing.km)} کیلومتر`}
                          </span>
                        )}
                        {listing.regional && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} /> {listing.regional}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-1 flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
                        {/* به‌جای قیمت: اطلاعات فروشنده */}
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">فروشنده</p>
                          <p className="truncate text-[15px] font-extrabold text-slate-900">
                            {owner?.name || "نامشخص"}
                          </p>
                          {listing.sellerId === ADMIN_SELLER_ID ? (
                            <p className="mt-0.5 text-[12px] text-slate-500">
                              ثبت‌شده توسط ادمین
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[12px] text-slate-500" dir="ltr">
                              {owner?.whatsapp || "—"}
                              {owner?.phone ? ` · ${owner.phone}` : ""}
                            </p>
                          )}
                        </div>

                        {/* دکمه‌ها */}
                        <div className="flex flex-wrap gap-2">
                          {listing.status === "pending" && (
                            <>
                              <Btn
                                size="sm"
                                variant="success"
                                onClick={() => moderateGulfListing(listing, "approved")}
                              >
                                <Check size={12} /> تأیید
                              </Btn>
                              <Btn
                                size="sm"
                                variant="danger"
                                onClick={() => moderateGulfListing(listing, "rejected")}
                              >
                                <X size={12} /> رد
                              </Btn>
                            </>
                          )}
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setListingPreview({
                                linked: {
                                  id: listing.id,
                                  title,
                                  brand: listing.brand,
                                  model: listing.model,
                                  year: String(listing.year || ""),
                                  priceAed: listing.priceAed,
                                  image: listing.images?.[0],
                                  images: listing.images,
                                  mileage: listing.km,
                                  color: listing.color,
                                  body: listing.body,
                                  bodyCondition: listing.bodyCondition,
                                  trim: listing.trim,
                                  regional: listing.regional,
                                  fuel: listing.fuel,
                                  transmission: listing.transmission,
                                  drive: listing.drive,
                                  engineVolume: listing.engineVolume,
                                  cylinders: listing.cylinders,
                                  enginePower: listing.enginePower,
                                  city: listing.city,
                                  country: listing.country,
                                  technical: listing.technical,
                                  description: listing.description,
                                  features: listing.features,
                                  source: "gulf",
                                },
                                seller: owner,
                                groupKey: listing.id,
                              })
                            }
                          >
                            <Eye size={12} /> مشاهده
                          </Btn>
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() => setEditGulfListing(listing)}
                          >
                            <Pencil size={12} /> ویرایش
                          </Btn>
                          {listing.status === "approved" && (
                            <Btn
                              size="sm"
                              variant="danger"
                              onClick={() => setDeleteConfirm(listing)}
                            >
                              <Trash2 size={12} /> حذف
                            </Btn>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* ═══════ آگهی‌های فروشنده — تأیید / رد / حذف / ویرایش ═══════ */}
      {view === "seller-listings" && editGulfListing && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-slate-900">
                ویرایش آگهی
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                {editGulfListing.brand} {editGulfListing.model}
                {editGulfListing.year ? ` · ${editGulfListing.year}` : ""}
              </p>
            </div>
            <Btn
              size="sm"
              variant="outline"
              onClick={() => setEditGulfListing(null)}
            >
              انصراف
            </Btn>
          </div>
          {(() => {
            const owner =
              getSellerById(editGulfListing.sellerId) ||
              gulfSellers.find((s) => s.id === editGulfListing.sellerId);
            if (!owner) {
              return (
                <EmptyState text="فروشنده این آگهی پیدا نشد؛ امکان ویرایش نیست." />
              );
            }
            return (
              <GulfListingWizard
                key={editGulfListing.id}
                seller={owner}
                lang="fa"
                editListing={editGulfListing}
                onDone={() => {
                  setEditGulfListing(null);
                  reload();
                }}
                onCancel={() => setEditGulfListing(null)}
              />
            );
          })()}
        </div>
      )}

      {view === "seller-listings" && !editGulfListing && (
        <div className="space-y-3">
          {sellerOnlyListings.length === 0 ? (
            <EmptyState text="هنوز آگهی‌ای از فروشندگان ثبت نشده." />
          ) : (
            [...sellerOnlyListings]
              .sort((a, b) => {
                const rank = (s: string) =>
                  s === "pending" ? 0 : s === "approved" ? 1 : 2;
                return rank(a.status) - rank(b.status);
              })
              .map((listing) => {
                const owner =
                  getSellerById(listing.sellerId) ||
                  gulfSellers.find((s) => s.id === listing.sellerId) ||
                  null;
                const thumb = listing.images?.[0];

                const statusMap: Record<string, { label: string; cls: string }> = {
                  pending: { label: "بررسی", cls: "bg-amber-600 text-white" },
                  approved: { label: "منتشرشده", cls: "bg-emerald-600 text-white" },
                  rejected: { label: "رد شده", cls: "bg-rose-600 text-white" },
                  sold: { label: "فروخته‌شده", cls: "bg-slate-500 text-white" },
                };
                const st = statusMap[listing.status] || {
                  label: listing.status,
                  cls: "bg-slate-500 text-white",
                };

                const title = `${listing.brand} ${listing.model}${
                  listing.trim ? ` ${listing.trim}` : ""
                }`.trim();

                return (
                  <div
                    key={listing.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:flex-row"
                  >
                    {/* تصویر (سمت راست در RTL) */}
                    <div className="relative h-44 w-full shrink-0 bg-slate-100 sm:h-auto sm:min-h-[150px] sm:w-52">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full min-h-[130px] items-center justify-center text-slate-300">
                          <Car size={28} />
                        </div>
                      )}
                      <span
                        className={`absolute right-2 top-2 rounded-lg px-2.5 py-1 text-[11px] font-bold ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    {/* محتوا */}
                    <div className="flex min-w-0 flex-1 flex-col p-3 text-right sm:p-4">
                      <p className="truncate text-[15px] font-extrabold text-slate-900">
                        {title}
                        {listing.year ? ` · ${faNum(listing.year)}` : ""}
                      </p>
                      {listing.bodyCondition && (
                        <p className="mt-0.5 text-[12.5px] text-slate-500">
                          {listing.bodyCondition}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                        {listing.year && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} /> {faNum(listing.year)}
                          </span>
                        )}
                        {listing.km != null && (
                          <span className="inline-flex items-center gap-1">
                            {listing.km === 0
                              ? "صفر کیلومتر"
                              : `${faNum(listing.km)} کیلومتر`}
                          </span>
                        )}
                        {listing.regional && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} /> {listing.regional}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-1 flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
                        {/* به‌جای قیمت: اطلاعات فروشنده */}
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">فروشنده</p>
                          <p className="truncate text-[15px] font-extrabold text-slate-900">
                            {owner?.name || "نامشخص"}
                          </p>
                          <p className="mt-0.5 text-[12px] text-slate-500" dir="ltr">
                            {owner?.whatsapp || "—"}
                            {owner?.phone ? ` · ${owner.phone}` : ""}
                          </p>
                        </div>

                        {/* دکمه‌ها */}
                        <div className="flex flex-wrap gap-2">
                          {listing.status === "pending" && (
                            <>
                              <Btn
                                size="sm"
                                variant="success"
                                onClick={() => moderateGulfListing(listing, "approved")}
                              >
                                <Check size={12} /> تأیید
                              </Btn>
                              <Btn
                                size="sm"
                                variant="danger"
                                onClick={() => moderateGulfListing(listing, "rejected")}
                              >
                                <X size={12} /> رد
                              </Btn>
                            </>
                          )}
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setListingPreview({
                                linked: {
                                  id: listing.id,
                                  title,
                                  brand: listing.brand,
                                  model: listing.model,
                                  year: String(listing.year || ""),
                                  priceAed: listing.priceAed,
                                  image: listing.images?.[0],
                                  images: listing.images,
                                  mileage: listing.km,
                                  color: listing.color,
                                  body: listing.body,
                                  bodyCondition: listing.bodyCondition,
                                  trim: listing.trim,
                                  regional: listing.regional,
                                  fuel: listing.fuel,
                                  transmission: listing.transmission,
                                  drive: listing.drive,
                                  engineVolume: listing.engineVolume,
                                  cylinders: listing.cylinders,
                                  enginePower: listing.enginePower,
                                  city: listing.city,
                                  country: listing.country,
                                  technical: listing.technical,
                                  description: listing.description,
                                  features: listing.features,
                                  source: "gulf",
                                },
                                seller: owner,
                                groupKey: listing.id,
                              })
                            }
                          >
                            <Eye size={12} /> مشاهده
                          </Btn>
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() => setEditGulfListing(listing)}
                          >
                            <Pencil size={12} /> ویرایش
                          </Btn>
                          {listing.status === "approved" && (
                            <Btn
                              size="sm"
                              variant="danger"
                              onClick={() => setDeleteConfirm(listing)}
                            >
                              <Trash2 size={12} /> حذف
                            </Btn>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* ═══════ موجودی ═══════ */}
      {view === "inventory" && (
        <div>
          <div className="relative mb-4 max-w-sm">
            <Search
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجو برند، مدل، برچسب، کشور..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
            />
          </div>

          {filteredInv.length === 0 ? (
            <EmptyState text="خودرویی نیست. «افزودن خودرو» را بزنید." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredInv.map((c) => (
                <Card
                  key={c.id}
                  className={`overflow-hidden p-0 ${
                    !c.available ? "opacity-55" : ""
                  }`}
                >
                  <div className="relative aspect-[16/10] bg-slate-50">
                    {c.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.image}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-300">
                        <Car size={40} />
                      </div>
                    )}
                    <div className="absolute left-2 top-2 flex flex-col gap-1">
                      <Badge color={c.available ? "green" : "gray"}>
                        {c.available ? "موجود" : "ناموجود"}
                      </Badge>
                      {c.optionPackage && (
                        <Badge color="blue">
                          {packageLabel(c.optionPackage)}
                        </Badge>
                      )}
                    </div>
                    <div className="absolute right-2 top-2">
                      <Badge color="gold">سفارش خلیج</Badge>
                    </div>
                  </div>
                  <div className="space-y-1 p-4">
                    <h3 className="text-sm font-bold text-slate-800">
                      {c.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {[
                        c.year,
                        c.mileage != null && c.mileage > 0
                          ? `${faNum(c.mileage)} کیلومتر`
                          : null,
                        c.bodyCondition,
                        c.originCountry,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="font-mono text-base font-bold text-amber-700">
                      {c.priceAed ? `${faNum(c.priceAed)} درهم` : "—"}
                    </p>
                    {c.priceIrt ? (
                      <p className="text-[11px] text-slate-500">
                        ({faNum(c.priceIrt)} تومان)
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-1 pt-2">
                      <Btn
                        size="sm"
                        variant="outline"
                        onClick={() => openEditCar(c)}
                      >
                        <Pencil size={12} /> ویرایش
                      </Btn>
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleCar(c.id)}
                      >
                        {c.available ? (
                          <EyeOff size={12} />
                        ) : (
                          <Eye size={12} />
                        )}
                      </Btn>
                      <Btn
                        size="sm"
                        variant="danger"
                        onClick={() => removeCar(c.id)}
                      >
                        <Trash2 size={12} />
                      </Btn>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════ درخواست‌ها (بعد از انتخاب یکی از سه کارت) ═══════ */}
      {view === "requests" && (
        <div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
            {(
              (reqCategory === "by-car"
                ? [
                    ["all", "همه"],
                    ["new", "جدید"],
                    ["rejected", "فروخته شد"],
                  ]
                : [
                    ["all", "همه وضعیت‌ها"],
                    ["new", "جدید"],
                    ["searching", "در حال جستجو"],
                    ["found", "یافت شد"],
                    ["rejected", "حذف‌شده"],
                  ]) as [RequestFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setReqFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  reqFilter === key
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-100 text-slate-500 hover:text-slate-900"
                }`}
              >
                {label}
                <span className="mr-1.5 font-mono opacity-70">
                  {faNum(viewCounts[key] || 0)}
                </span>
              </button>
            ))}
          </div>

          <div className="relative mb-5 max-w-md">
            <Search
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={reqQ}
              onChange={(e) => setReqQ(e.target.value)}
              placeholder={
                reqCategory === "by-car"
                  ? "جستجو نام، شماره تماس، منطقه آزاد..."
                  : "جستجو نام، شماره، منطقه، برند، عنوان آگهی..."
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
            />
          </div>

          {/* لیست گروه‌های درخواست خریدار روی آگهی */}
          {reqCategory === "by-car" && !carGroupOpen && (
            <div className="space-y-3">
              {ordersByCar.length === 0 ? (
                <EmptyState text="درخواستی روی آگهی‌ها ثبت نشده." />
              ) : (
                ordersByCar.map((g) => {
                  const sample = g.items[0];
                  const linked = sample
                    ? resolveLinkedListing(sample, inventory, gulfListings)
                    : null;
                  const listingId =
                    g.carId ||
                    sample?.sourceListingId ||
                    sample?.carId ||
                    "";
                  const gl = listingId
                    ? gulfListings.find((l) => l.id === listingId)
                    : undefined;
                  const sellerId =
                    sample?.targetSellerId || gl?.sellerId || "";
                  const owner = sellerId
                    ? getSellerById(sellerId) ||
                      gulfSellers.find((s) => s.id === sellerId) ||
                      null
                    : null;
                  const thumb =
                    linked?.image ||
                    linked?.images?.[0] ||
                    gl?.images?.[0] ||
                    "";
                  const title =
                    `${linked?.brand || ""} ${linked?.model || ""}${
                      linked?.trim ? ` ${linked.trim}` : ""
                    }`.trim() ||
                    linked?.title ||
                    g.title;
                  return (
                    <div
                      key={g.key}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:flex-row"
                    >
                      {/* تصویر (سمت راست در RTL) */}
                      <div className="relative h-44 w-full shrink-0 bg-slate-100 sm:h-auto sm:min-h-[150px] sm:w-52">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full min-h-[150px] items-center justify-center text-slate-300">
                            <Car size={28} />
                          </div>
                        )}
                      </div>

                      {/* محتوا */}
                      <div className="flex min-w-0 flex-1 flex-col p-3 text-right sm:p-4">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 truncate text-[15px] font-extrabold text-slate-900">
                            {title}
                            {linked?.year ? ` · ${faNum(linked.year)}` : ""}
                          </p>
                          {/* تعداد درخواست‌ها — سمت چپ */}
                          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                            <span className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white">
                              {faNum(g.items.length)} درخواست
                            </span>
                            {g.newCount > 0 && (
                              <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white">
                                {faNum(g.newCount)} جدید
                              </span>
                            )}
                          </div>
                        </div>
                        {linked?.bodyCondition && (
                          <p className="mt-0.5 text-[12.5px] text-slate-500">
                            {linked.bodyCondition}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                          {linked?.year && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar size={12} /> {faNum(linked.year)}
                            </span>
                          )}
                          {linked?.mileage != null && (
                            <span className="inline-flex items-center gap-1">
                              {linked.mileage === 0
                                ? "صفر کیلومتر"
                                : `${faNum(linked.mileage)} کیلومتر`}
                            </span>
                          )}
                          {(linked?.regional || linked?.country) && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={12} />{" "}
                              {linked?.regional ||
                                linked?.country ||
                                linked?.originCountry}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-1 flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
                          {/* فروشنده (سمت راست) */}
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-400">فروشنده</p>
                            <p className="truncate text-[15px] font-extrabold text-slate-900">
                              {owner?.name || "نامشخص"}
                            </p>
                            <p className="mt-0.5 text-[12px] text-slate-500" dir="ltr">
                              {owner?.whatsapp || "—"}
                              {owner?.phone ? ` · ${owner.phone}` : ""}
                            </p>
                          </div>

                          {/* گزینه‌ها (سمت چپ) */}
                          <div className="flex flex-wrap justify-end gap-2">
                            <Btn
                              size="sm"
                              onClick={() => {
                                setCarGroupOpen(g.key);
                                setExpandedNoteId(null);
                              }}
                            >
                              <User size={12} /> درخواست‌ها ({faNum(g.items.length)})
                            </Btn>
                            <Btn
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (!linked) return;
                                setListingPreview({
                                  linked,
                                  seller: owner,
                                  groupKey: g.key,
                                });
                              }}
                            >
                              <Eye size={12} /> مشاهده
                            </Btn>
                            {sellerId && listingId
                              ? (() => {
                                  void msgTick;
                                  const unread = countUnreadForAdmin(listingId, sellerId);
                                  return (
                                    <Btn
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        setGroupSellerMsg({
                                          listingId,
                                          sellerId,
                                          title: linked?.title || g.title,
                                        })
                                      }
                                    >
                                      پیام به فروشنده
                                      {unread > 0 && (
                                        <span className="mr-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                          {faNum(unread)} جدید
                                        </span>
                                      )}
                                    </Btn>
                                  );
                                })()
                              : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* لیست متقاضیان یک آگهی */}
          {reqCategory === "by-car" && carGroupOpen && (
            <div className="space-y-3">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-bold text-slate-600">
                  {faNum(
                    ordersByCar.find((g) => g.key === carGroupOpen)?.items
                      .length || 0
                  )}{" "}
                  درخواست
                </p>
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => printGroupRequests(carGroupOpen)}
                >
                  <Printer size={12} /> پرینت لیست
                </Btn>
              </div>
              {!ordersByCar.find((g) => g.key === carGroupOpen) && (
                <EmptyState text="درخواستی پیدا نشد." />
              )}
              {[
                ...(ordersByCar.find((g) => g.key === carGroupOpen)?.items ||
                  byCarListingCards.find(
                    (c) => c.key === carGroupOpen || c.groupKey === carGroupOpen
                  )?.items ||
                  []),
              ]
                .sort(
                  (a, b) =>
                    new Date(a.createdAt).getTime() -
                    new Date(b.createdAt).getTime()
                )
                .map((o, idx) => {
                const st = normalizeStatus(o.status);
                const text = (o.notes || o.description || "").trim();
                return (
                  <Card
                    key={o.id}
                    className="overflow-hidden border-slate-200 p-0 shadow-sm"
                  >
                    <div className="p-4 text-right">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-[12px] font-bold text-amber-700">
                            {faNum(idx + 1)}
                          </div>
                          <div>
                            <p className="text-[15px] font-extrabold text-slate-900">
                              {fullName(o)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTimeExact(o.createdAt)}
                            </p>
                          </div>
                        </div>
                        <Badge color={STATUS_COLOR[st] || "gray"}>
                          {STATUS_LABEL[st] || st}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">شماره تماس</p>
                          <p
                            className="mt-0.5 font-mono text-sm font-semibold text-slate-900"
                            dir="ltr"
                          >
                            {phoneOf(o)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">
                            منطقه آزاد مقصد
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-slate-900">
                            {regionOf(o)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[11px] text-slate-500">توضیحات</p>
                        <p
                          className={`mt-1 whitespace-pre-wrap text-sm leading-6 ${
                            text ? "text-slate-800" : "text-slate-400"
                          }`}
                        >
                          {text || "خریدار توضیحی ثبت نکرده است."}
                        </p>
                      </div>

                      {st === "rejected" && o.rejectedReason && (
                        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] leading-5 text-rose-700">
                          پیام ارسال‌شده به خریدار: {o.rejectedReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5">
                      {st !== "rejected" && (
                        <Btn size="sm" variant="danger" onClick={() => openReject(o)}>
                          <Car size={12} /> فروخته شد
                        </Btn>
                      )}
                      <Btn size="sm" variant="outline" onClick={() => hardDelete(o)}>
                        <Trash2 size={12} /> حذف درخواست
                      </Btn>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* سفارش اختصاصی: کارت ساده */}
          {reqCategory === "brand-model" &&
            (filteredOrders.length === 0 ? (
              <EmptyState
                text={
                  reqFilter === "new"
                    ? "درخواست جدیدی نیست."
                    : "درخواستی با این فیلتر یافت نشد."
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((o) => {
                  const st = normalizeStatus(o.status);
                  return (
                    <Card key={o.id} className="overflow-hidden border-slate-200 p-0 shadow-sm">
                      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1 text-right">
                          <div className="mb-3 flex flex-wrap items-center gap-2">
                            <p className="text-[15px] font-extrabold text-slate-900">
                              {fullName(o)}
                            </p>
                            <Badge color={STATUS_COLOR[st] || "gray"}>
                              {STATUS_LABEL[st] || st}
                            </Badge>
                            <span className="text-[11px] text-slate-500">
                              {formatDateTimeExact(o.createdAt)}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                              <p className="text-[11px] text-slate-500">شماره تماس</p>
                              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900" dir="ltr">
                                {phoneOf(o)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                              <p className="text-[11px] text-slate-500">منطقه آزاد</p>
                              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                                {regionOf(o)}
                              </p>
                            </div>
                          </div>
                          {o.buyerAcceptedOfferId && (
                            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-800">
                              خریدار پیشنهاد را تأیید کرده؛ هزینه نهایی را اعلام کنید.
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 sm:w-[170px] sm:flex-col sm:items-stretch [&>*]:flex-1 sm:[&>*]:flex-none">
                          {st === "new" && (
                            <Btn size="sm" variant="success" onClick={() => approveAndSendToSellers(o)}>
                              <Check size={12} /> تأیید و انتشار
                            </Btn>
                          )}
                          {st === "searching" && (
                            <Btn size="sm" variant="outline" onClick={() => markFound(o)}>
                              <Check size={12} /> یافت شد
                            </Btn>
                          )}
                          {o.buyerAcceptedOfferId && (
                            <Btn size="sm" onClick={() => openCostQuote(o)}>
                              <Wallet size={12} />{" "}
                              {o.importCostEstimate ? "ویرایش هزینه" : "ثبت هزینه نهایی"}
                            </Btn>
                          )}
                          {st !== "rejected" && (
                            <Btn size="sm" variant="danger" onClick={() => openReject(o)}>
                              <X size={12} /> رد درخواست
                            </Btn>
                          )}
                          <Btn size="sm" variant="outline" onClick={() => hardDelete(o)}>
                            <Trash2 size={12} /> حذف
                          </Btn>
                          <Btn size="sm" variant="ghost" onClick={() => setOrderDetail(o)}>
                            <Eye size={12} /> جزئیات
                          </Btn>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            ))}

          {/* لیست درخواست‌های بودجه */}
          {reqCategory === "budget" &&
            (filteredOrders.length === 0 ? (
              <EmptyState
                text={
                  reqFilter === "new"
                    ? "درخواست جدیدی نیست."
                    : "درخواستی با این فیلتر یافت نشد."
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((o) => {
                  const st = normalizeStatus(o.status);
                  const text = (o.notes || o.description || "").trim();
                  const carText =
                    [o.brand, o.model].filter(Boolean).join(" ") ||
                    o.carTitle ||
                    o.title ||
                    "";
                  const yr = formatYearRange(o);
                  return (
                    <Card
                      key={o.id}
                      className="overflow-hidden border-slate-200 p-0 shadow-sm"
                    >
                      <div className="p-4 text-right">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[15px] font-extrabold text-slate-900">
                              {fullName(o)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTimeExact(o.createdAt)}
                            </p>
                          </div>
                          <Badge color={STATUS_COLOR[st] || "gray"}>
                            {STATUS_LABEL[st] || st}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">شماره تماس</p>
                            <p
                              className="mt-0.5 font-mono text-sm font-semibold text-slate-900"
                              dir="ltr"
                            >
                              {phoneOf(o)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">
                              منطقه آزاد مقصد
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {regionOf(o)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">بودجه</p>
                            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                              {formatBudget(o.budget)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">خودرو درخواستی</p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {carText || "—"}
                              {yr !== "—" ? ` · ${yr}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">توضیحات</p>
                          <p
                            className={`mt-1 whitespace-pre-wrap text-sm leading-6 ${
                              text ? "text-slate-800" : "text-slate-400"
                            }`}
                          >
                            {text || "خریدار توضیحی ثبت نکرده است."}
                          </p>
                        </div>

                        {o.buyerAcceptedOfferId && (
                          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-800">
                            خریدار پیشنهاد را تأیید کرده؛ هزینه نهایی را اعلام کنید.
                          </p>
                        )}
                        {st === "rejected" && o.rejectedReason && (
                          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] leading-5 text-rose-700">
                            پیام ارسال‌شده به خریدار: {o.rejectedReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5">
                        {st === "new" && (
                          <Btn
                            size="sm"
                            variant="success"
                            onClick={() => approveAndSendToSellers(o)}
                          >
                            <Check size={12} /> تأیید و ارسال به فروشنده
                          </Btn>
                        )}
                        {st === "searching" && (
                          <Btn size="sm" variant="outline" onClick={() => markFound(o)}>
                            <Check size={12} /> یافت شد
                          </Btn>
                        )}
                        {st !== "rejected" && (
                          <Btn size="sm" variant="danger" onClick={() => openReject(o)}>
                            <X size={12} /> رد با دلیل
                          </Btn>
                        )}
                        <Btn size="sm" variant="outline" onClick={() => hardDelete(o)}>
                          <Trash2 size={12} /> حذف درخواست
                        </Btn>
                        <Btn size="sm" variant="ghost" onClick={() => setOrderDetail(o)}>
                          <Eye size={12} /> جزئیات
                        </Btn>
                      </div>
                    </Card>
                  );
                })}
              </div>
            ))}
        </div>
      )}

      {/* ═══════ بررسی آگهی‌های پنل گلف ═══════ */}
      {view === "gulf-listings" && (
        <div className="space-y-3">
          <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-500">آگهی فروشنده فقط بعد از تأیید ادمین در «سفارش از امارات» منتشر می‌شود. اطلاعات تماس فروشنده فقط برای ادمین است و به خریدار نشان داده نمی‌شود.</p>
          {gulfListings.length === 0 ? <EmptyState text="هنوز آگهی‌ای از پنل گلف ثبت نشده است." /> : gulfListings.map((listing) => {
            const owner = getSellerById(listing.sellerId) || gulfSellers.find((s) => s.id === listing.sellerId);
            return (
            <div key={listing.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-4 sm:flex-row">
                {listing.images?.[0] && <img src={listing.images[0]} alt={`${listing.brand} ${listing.model}`} className="h-36 w-full rounded-xl border border-slate-200 object-cover sm:w-48" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-800">{listing.brand} {listing.model} · {faNum(listing.year)}</h3><Badge color={listing.status === "approved" ? "green" : listing.status === "rejected" ? "red" : listing.status === "sold" ? "gray" : "orange"}>{listing.status === "approved" ? "منتشرشده" : listing.status === "rejected" ? "ردشده" : listing.status === "sold" ? "فروخته‌شده" : "در انتظار بررسی"}</Badge></div>
                  {/* مالک آگهی — ریز به ریز برای ادمین */}
                  <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-sm leading-6">
                    <p className="font-bold text-amber-700">
                      فروشنده: {owner?.name || "نامشخص"}
                    </p>
                    <p className="text-xs text-slate-600">
                      واتساپ: <span dir="ltr">{owner?.whatsapp || "—"}</span>
                      {owner?.phone ? (
                        <>
                          {" · "}موبایل ایران: <span dir="ltr">{owner.phone}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500">
                      {[owner?.city, owner?.country].filter(Boolean).join("، ") || "—"}
                      {" · کد فروشنده: "}
                      <span className="font-mono">{listing.sellerId}</span>
                    </p>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-slate-500">
                    قیمت{" "}
                    {listing.currency === "USD" && listing.priceUsd
                      ? `${faNum(listing.priceUsd)} دلار`
                      : `${faNum(listing.priceAed)} درهم`}
                    {" · "}
                    {listing.km === 0 ? "صفر کیلومتر" : `${faNum(listing.km)} کیلومتر`}
                    {" · "}
                    {listing.city}، {listing.country}
                    {listing.regional ? ` · ${listing.regional}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    ثبت: {formatDateTime(listing.createdAt)}
                    {listing.updatedAt ? ` · آخرین تغییر: ${formatDateTime(listing.updatedAt)}` : ""}
                    {" · کد آگهی: "}
                    <span className="font-mono">{listing.id}</span>
                  </p>
                  {listing.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{listing.description}</p>}
                  {listing.status === "pending" && <div className="mt-4 flex flex-wrap gap-2"><Btn variant="success" onClick={() => moderateGulfListing(listing, "approved")}><Check size={13} /> تأیید و انتشار</Btn><Btn variant="danger" onClick={() => moderateGulfListing(listing, "rejected")}><X size={13} /> رد آگهی</Btn></div>}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* ═══════ پاسخ فروشندگان نیازمند بررسی ═══════ */}
      {view === "gulf-responses" && (
        <div className="space-y-3">
          <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-500">پاسخ فروشنده تا زمان تأیید شما به خریدار نشان داده نمی‌شود. اطلاعات تماس فروشنده فقط در همین بخش مدیریتی نمایش داده می‌شود.</p>
          {pendingGulfResponses.length === 0 ? <EmptyState text="پاسخ در انتظار بررسی وجود ندارد." /> : pendingGulfResponses.map(({ demand, response }) => (
            <div key={response.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-800">درخواست: {demand.brand} {demand.model}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    کد سفارش: {demand.sourceOrderId || demand.id} · تحویل: {demand.deliveryZone || "—"}
                    {demand.visibility === "seller"
                      ? ` · فقط فروشنده: ${sellerLabel(demand.targetSellerId, gulfSellers)}`
                      : " · مخاطب: همه فروشندگان"}
                  </p>
                  <p className="mt-2 text-sm text-amber-700">
                    پاسخ‌دهنده: {response.sellerName} · واتساپ: <span dir="ltr">{response.sellerWhatsapp}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">زمان پاسخ: {formatDateTime(response.createdAt)}</p>
                </div>
                <Badge color="orange">در انتظار تأیید</Badge>
              </div>
              {response.action === "searching" ? <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">فروشنده اعلام کرده در حال جستجوی خودرو است. {response.message || ""}</p> : response.foundCar ? <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex flex-col gap-3 sm:flex-row">{response.foundCar.images?.[0] && <img src={response.foundCar.images[0]} alt={`${response.foundCar.brand} ${response.foundCar.model}`} className="h-32 w-full rounded-lg object-cover sm:w-44" />}<div className="text-sm leading-6 text-slate-600"><p className="font-bold text-slate-800">{response.foundCar.brand} {response.foundCar.model} · {faNum(response.foundCar.year)}</p><p>قیمت: <b className="text-amber-700">{faNum(response.foundCar.priceAed)} درهم</b> · کارکرد: {faNum(response.foundCar.km)} کیلومتر</p><p>مکان: {response.foundCar.city}، {response.foundCar.country}</p>{response.foundCar.description && <p>{response.foundCar.description}</p>}{response.message && <p>پیام فروشنده: {response.message}</p>}</div></div></div> : <p className="mt-3 text-sm text-slate-600">{response.message || "بدون توضیح تکمیلی"}</p>}
              <div className="mt-4 flex flex-wrap gap-2"><Btn variant="success" onClick={() => moderateGulfResponse(demand.id, response.id, "approved")}><Check size={13} /> تأیید و ارسال به خریدار</Btn><Btn variant="danger" onClick={() => moderateGulfResponse(demand.id, response.id, "rejected")}><X size={13} /> عدم تأیید</Btn></div>
            </div>
          ))}
        </div>
      )}

      {/* ═══════ فروشندگان گلف — تأیید حساب ═══════ */}
      {view === "gulf-sellers" && (
        <div className="space-y-3">
          <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-500">
            ثبت‌نام عمومی وجود ندارد. شما فروشنده را اینجا می‌سازید، لینک فعال‌سازی را از واتساپ خودتان برایش می‌فرستید و او با همان لینک رمز عبور خودش را می‌سازد. لینک یک‌بارمصرف و ۷ روزه است.
          </p>
          <div className="flex justify-end">
            <Btn onClick={() => { setSellerErr(""); setSellerModal(true); }}>
              <Plus size={14} /> افزودن فروشنده
            </Btn>
          </div>
          {gulfSellers.length === 0 ? (
            <EmptyState text="هنوز فروشنده‌ای ساخته نشده. «افزودن فروشنده» را بزنید." />
          ) : (
            gulfSellers.map((seller) => (
              <div key={seller.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-800">{seller.name}</h3>
                    <p className="mt-1 text-sm text-amber-700">
                      واتساپ: <span dir="ltr">{seller.whatsapp}</span>
                      {seller.phone ? (
                        <>
                          {" · "}موبایل ایران: <span dir="ltr">{seller.phone}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {[seller.city, seller.country].filter(Boolean).join("، ")}
                      {seller.inviteCode ? ` · کد دعوت: ${seller.inviteCode}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      ثبت‌نام: {formatDateTime(seller.createdAt)}
                      {seller.reviewedAt
                        ? ` · بررسی: ${formatDateTime(seller.reviewedAt)}`
                        : ""}
                      {" · کد: "}
                      <span className="font-mono">{seller.id}</span>
                    </p>
                    {seller.rejectedReason && (
                      <p className="mt-2 text-xs text-rose-600">دلیل رد: {seller.rejectedReason}</p>
                    )}
                  </div>
                  <Badge
                    color={
                      seller.status === "approved"
                        ? "green"
                        : seller.status === "rejected"
                          ? "red"
                          : "orange"
                    }
                  >
                    {seller.status === "approved"
                      ? "تأییدشده"
                      : seller.status === "rejected"
                        ? "ردشده"
                        : "در انتظار"}
                  </Badge>
                </div>
                {seller.status === "approved" && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                    <span
                      className={`text-xs font-medium ${
                        seller.passwordHash
                          ? "text-emerald-600"
                          : isActivationValid(seller)
                            ? "text-amber-700"
                            : "text-rose-600"
                      }`}
                    >
                      {seller.passwordHash
                        ? "رمز ساخته شده"
                        : isActivationValid(seller)
                          ? "منتظر فعال‌سازی توسط فروشنده"
                          : "لینک فعال‌سازی منقضی شده"}
                    </span>
                    <div className="flex-1" />
                    {!seller.passwordHash && isActivationValid(seller) && (
                      <Btn
                        variant="outline"
                        onClick={() => { setLinkCopied(false); setLinkModal(seller); }}
                      >
                        لینک فعال‌سازی
                      </Btn>
                    )}
                    <Btn
                      variant="ghost"
                      onClick={() => regenerateSellerLink(seller, !!seller.passwordHash)}
                    >
                      <RefreshCw size={13} />{" "}
                      {seller.passwordHash ? "ریست رمز (فراموشی)" : "لینک جدید"}
                    </Btn>
                  </div>
                )}
                {seller.status === "pending" && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Btn variant="success" onClick={() => moderateGulfSeller(seller, "approved")}>
                      <Check size={13} /> تأیید حساب
                    </Btn>
                    <Btn variant="danger" onClick={() => moderateGulfSeller(seller, "rejected")}>
                      <X size={13} /> رد
                    </Btn>
                  </div>
                )}
                {seller.status === "rejected" && (
                  <div className="mt-4">
                    <Btn variant="outline" onClick={() => moderateGulfSeller(seller, "approved")}>
                      <Check size={13} /> تأیید مجدد
                    </Btn>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ═══════ بازه قیمت ═══════ */}
      {view === "prices" && (
        <div>
          <div className="relative mb-4 max-w-sm">
            <Search
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={priceQ}
              onChange={(e) => setPriceQ(e.target.value)}
              placeholder="جستجو برند، مدل، عنوان..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
            />
          </div>

          {filteredPrices.length === 0 ? (
            <EmptyState text="کارتی نیست. «افزودن بازه» را بزنید." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredPrices.map((p) => (
                <Card
                  key={p.id}
                  className={`overflow-hidden p-0 ${
                    !p.active ? "opacity-55" : ""
                  }`}
                >
                  <div className="relative aspect-[16/10] bg-slate-100">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.image}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-300">
                        <Car size={36} />
                      </div>
                    )}
                    <div className="absolute right-2 top-2 flex flex-col gap-1">
                      {p.bodyType && (
                        <Badge color="gray">{p.bodyType}</Badge>
                      )}
                    </div>
                    {!p.active && (
                      <div className="absolute left-2 top-2">
                        <Badge color="red">خاموش</Badge>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1 p-4">
                    <h3 className="text-sm font-bold text-slate-800">
                      {p.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {p.subtitle ||
                        [p.year, p.brand, p.model]
                          .filter(Boolean)
                          .join(" · ")}
                    </p>
                    <p className="font-mono text-sm font-bold text-amber-700">
                      {p.priceIrtMin || p.priceIrtMax
                        ? `${faNum(p.priceIrtMin || aedToIrt(p.priceAedMin))} – ${faNum(p.priceIrtMax || aedToIrt(p.priceAedMax))} تومان`
                        : p.priceAedMin || p.priceAedMax
                          ? `${faNum(p.priceAedMin)} – ${faNum(p.priceAedMax)} درهم`
                          : "—"}
                    </p>
                    {(p.priceAedMin > 0 || p.priceAedMax > 0) && (
                      <p className="text-[10px] text-slate-500">
                        ({faNum(p.priceAedMin)} – {faNum(p.priceAedMax)} درهم)
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 pt-2">
                      <Btn
                        size="sm"
                        variant="outline"
                        onClick={() => openEditPrice(p)}
                      >
                        <Pencil size={12} /> ویرایش
                      </Btn>
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() => togglePrice(p.id)}
                      >
                        {p.active ? "غیرفعال" : "فعال"}
                      </Btn>
                      <Btn
                        size="sm"
                        variant="danger"
                        onClick={() => removePrice(p.id)}
                      >
                        <Trash2 size={12} />
                      </Btn>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════ مودال خودرو ═══════ */}
      <Modal
        open={carModal}
        onClose={() => setCarModal(false)}
        title={
          carEditId
            ? "ویرایش خودرو قابل سفارش"
            : "افزودن خودرو قابل سفارش (مشابه آگهی گلف)"
        }
        wide
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500">
              تصاویر — روی ★ بزنید تا تصویر اصلی شود
            </p>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length)
                  handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 hover:border-amber-400"
            >
              <div className="mb-2 flex gap-3 text-slate-500">
                <Upload size={24} />
                <ImageIcon size={24} />
              </div>
              <p className="text-sm text-slate-800">
                {uploading
                  ? "در حال بارگذاری..."
                  : "عکس‌ها را بکشید اینجا یا کلیک کنید"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                چند فایل · حداکثر ۴MB هر عکس
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {uploadError && (
              <p className="mt-2 text-xs text-rose-600">{uploadError}</p>
            )}
            {gallery.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {gallery.map((src, i) => (
                  <div
                    key={i}
                    className={`relative h-20 w-28 overflow-hidden rounded-xl border-2 ${
                      i === primaryIdx
                        ? "border-amber-500"
                        : "border-slate-200"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      title="تصویر اصلی"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrimaryIdx(i);
                      }}
                      className={`absolute right-1 top-1 rounded-full px-1.5 text-[10px] font-bold ${
                        i === primaryIdx
                          ? "bg-amber-500 text-slate-950"
                          : "bg-black/60 text-white"
                      }`}
                    >
                      ★
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeGalleryImage(i);
                      }}
                      className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-[10px] text-white"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 flex gap-2">
              <Input
                label="یا URL تصویر"
                value={urlInput}
                onChange={setUrlInput}
                placeholder="https://..."
                dir="ltr"
                className="flex-1"
              />
              <Btn
                variant="outline"
                className="mt-6"
                onClick={addUrlImage}
                disabled={!urlInput.trim()}
              >
                افزودن URL
              </Btn>
            </div>
          </div>

          {/* ——— مشخصات خودرو (مشابه فرم گلف) ——— */}
          <div>
            <p className="mb-2 text-[12px] font-bold text-amber-700">مشخصات خودرو</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="عنوان نمایشی"
                value={carForm.title || ""}
                onChange={(v) => setCarForm({ ...carForm, title: v })}
                placeholder="خالی = برند + مدل"
              />
              <Input
                label="برند *"
                value={carForm.brand || ""}
                onChange={(v) => setCarForm({ ...carForm, brand: v })}
                placeholder="تویوتا / پورشه / …"
              />
              <Input
                label="مدل *"
                value={carForm.model || ""}
                onChange={(v) => setCarForm({ ...carForm, model: v })}
                placeholder="لندکروزر / ۹۱۱ …"
              />
              <Input
                label="تریم / نسخه"
                value={carForm.trim || ""}
                onChange={(v) => setCarForm({ ...carForm, trim: v })}
                placeholder="VX / Turbo S / …"
              />
              <Input
                label="سال ساخت"
                value={carForm.year || ""}
                onChange={(v) => setCarForm({ ...carForm, year: v })}
                placeholder="2022"
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  کارکرد (کیلومتر)
                </label>
                <input
                  value={carForm.mileage ? faNum(carForm.mileage) : ""}
                  onChange={(e) =>
                    setCarForm({
                      ...carForm,
                      mileage: digitsOnly(e.target.value),
                    })
                  }
                  inputMode="numeric"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
                  dir="ltr"
                  placeholder="18500"
                />
              </div>
              <Select
                label="نوع بدنه"
                value={carForm.body || "سدان"}
                onChange={(v) => setCarForm({ ...carForm, body: v })}
                options={BODY_TYPE_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
              <Select
                label="وضعیت بدنه"
                value={carForm.bodyCondition || "سالم و بدون رنگ"}
                onChange={(v) => setCarForm({ ...carForm, bodyCondition: v })}
                options={BODY_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
              <Select
                label="رنگ"
                value={carForm.color || ""}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    color: v,
                    specs: { ...(carForm.specs || {}), color: v },
                  })
                }
                options={[
                  { value: "", label: "انتخاب کنید" },
                  ...COLOR_OPTIONS.map((o) => ({ value: o, label: o })),
                ]}
              />
              <Select
                label="مشخصات منطقه‌ای"
                value={carForm.regional || "خلیجی (GCC)"}
                onChange={(v) => setCarForm({ ...carForm, regional: v })}
                options={REGIONAL_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
            </div>
          </div>

          {/* ——— فنی ——— */}
          <div>
            <p className="mb-2 text-[12px] font-bold text-amber-700">فنی و امکانات</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                label="سوخت"
                value={carForm.fuel || "بنزین"}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    fuel: v,
                    specs: { ...(carForm.specs || {}), fuel: v },
                  })
                }
                options={FUEL_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
              <Select
                label="گیربکس"
                value={carForm.transmission || "اتوماتیک"}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    transmission: v,
                    specs: { ...(carForm.specs || {}), transmission: v },
                  })
                }
                options={TRANSMISSION_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
              <Select
                label="سیستم رانش"
                value={carForm.drive || ""}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    drive: v,
                    specs: { ...(carForm.specs || {}), drive: v },
                  })
                }
                options={[
                  { value: "", label: "انتخاب کنید" },
                  ...DRIVE_OPTIONS.map((o) => ({ value: o, label: o })),
                ]}
              />
              <Input
                label="حجم موتور (لیتر)"
                value={carForm.engineVolume || carForm.specs?.engine || ""}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    engineVolume: v,
                    specs: { ...(carForm.specs || {}), engine: v },
                  })
                }
                placeholder="مثلاً ۲.۵ یا ۴"
              />
              <Input
                label="تعداد سیلندر"
                value={carForm.cylinders || carForm.specs?.cylinders || ""}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    cylinders: v,
                    specs: { ...(carForm.specs || {}), cylinders: v },
                  })
                }
                placeholder="مثلاً ۶ یا ۸"
              />
              <Input
                label="قدرت موتور (اسب) — اختیاری"
                value={carForm.enginePower || carForm.specs?.power || ""}
                onChange={(v) =>
                  setCarForm({
                    ...carForm,
                    enginePower: v,
                    specs: { ...(carForm.specs || {}), power: v },
                  })
                }
                placeholder="مثلاً ۲۵۰"
              />
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-slate-500">پکیج امکانات</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["normal", "عادی"],
                    ["semi_full", "نیمه‌فول"],
                    ["full", "فول‌آپشن"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOptionPackage(key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                      carForm.optionPackage === key
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-100 text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3">
              <p className="mb-2 text-xs font-medium text-slate-500">امکانات</p>
              <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                {ALL_FEATURES.map((f) => (
                  <label
                    key={f}
                    className="flex cursor-pointer items-center gap-2 text-xs text-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={(carForm.features || []).includes(f)}
                      onChange={() => toggleFeature(f)}
                      className="accent-amber-500"
                    />
                    {f}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-3">
              <TextArea
                label="توضیحات فنی (اختیاری)"
                value={carForm.technical || ""}
                onChange={(v) => setCarForm({ ...carForm, technical: v })}
                rows={2}
                placeholder="جزئیات فنی بیشتر..."
              />
            </div>
          </div>

          {/* ——— قیمت و مکان ——— */}
          <div>
            <p className="mb-2 text-[12px] font-bold text-amber-700">قیمت و مکان</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  قیمت درهم (AED) *
                </label>
                <input
                  value={carForm.priceAed ? faNum(carForm.priceAed) : ""}
                  onChange={(e) => onPriceAedChange(e.target.value)}
                  inputMode="numeric"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
                  dir="ltr"
                  placeholder="مثلاً ۱۸۵۰۰۰"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  معادل تومان (از نرخ ارز)
                </label>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-amber-700">
                  {carForm.priceAed
                    ? faNum(aedToIrt(carForm.priceAed) || carForm.priceIrt || 0)
                    : "—"}
                  <span className="mr-1 text-[11px] text-slate-500">تومان</span>
                </div>
              </div>
              <Select
                label="کشور"
                value={carForm.country || carForm.originCountry || "امارات"}
                onChange={(v) =>
                  setCarForm({ ...carForm, country: v, originCountry: v })
                }
                options={ORIGIN_OPTIONS.map((o) => ({ value: o, label: o }))}
              />
              <Input
                label="شهر"
                value={carForm.city || ""}
                onChange={(v) => setCarForm({ ...carForm, city: v })}
                placeholder="دبی / ابوظبی / …"
              />
            </div>
          </div>

          <TextArea
            label="توضیحات فروشنده"
            value={carForm.description || ""}
            onChange={(v) => setCarForm({ ...carForm, description: v })}
            rows={3}
            placeholder="وضعیت خودرو، سرویس‌ها، دلیل فروش..."
          />

          <Checkbox
            label="نمایش در سایت (موجود / قابل سفارش)"
            checked={carForm.available ?? true}
            onChange={(v) => setCarForm({ ...carForm, available: v })}
          />

          <div className="flex gap-2 border-t border-slate-200 pt-4">
            <Btn onClick={saveCar}>ذخیره</Btn>
            <Btn variant="ghost" onClick={() => setCarModal(false)}>
              انصراف
            </Btn>
          </div>
        </div>
      </Modal>

      {/* ═══════ مودال بازه قیمت ═══════ */}
      <Modal
        open={priceModal}
        onClose={() => setPriceModal(false)}
        title={priceEditId ? "ویرایش بازه قیمت" : "افزودن بازه قیمت"}
      >
        <div className="space-y-5">
          <p className="rounded-xl bg-slate-100 p-3 text-xs leading-6 text-slate-500">
            این کارت در صفحه «سفارش» نمایش داده می‌شود. هر کاربر کارت را در بازه بودجه‌ای می‌بیند که قیمت این خودرو با آن هم‌پوشانی دارد. بازه بودجه خودکار تشخیص داده می‌شود.
          </p>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-500">
              عکس (حداکثر {faNum(PRICE_MAX_IMAGES)}؛ عکس اول اصلی است)
            </p>
            <div className="flex flex-wrap gap-2">
              {priceGallery.map((src, i) => (
                <div
                  key={i}
                  className={`relative h-20 w-28 overflow-hidden rounded-xl border-2 ${
                    i === 0 ? "border-amber-500" : "border-slate-200"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  {i === 0 ? (
                    <span className="absolute bottom-1 right-1 rounded bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950">
                      اصلی
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setPriceGallery((g) => [g[i], ...g.filter((_, j) => j !== i)])
                      }
                      className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 text-[10px] text-white"
                    >
                      اصلی کن
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPriceGallery((g) => g.filter((_, j) => j !== i))}
                    className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-[11px] text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
              {priceGallery.length < PRICE_MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => priceFileRef.current?.click()}
                  className="flex h-20 w-28 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500 hover:border-amber-400"
                >
                  {priceUploading ? "..." : "+ افزودن عکس"}
                </button>
              )}
            </div>
            <input
              ref={priceFileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handlePriceFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="برند *"
              value={priceForm.brand || ""}
              onChange={(v) => setPriceForm({ ...priceForm, brand: v })}
              placeholder="تویوتا"
            />
            <Input
              label="مدل *"
              value={priceForm.model || ""}
              onChange={(v) => setPriceForm({ ...priceForm, model: v })}
              placeholder="رافور"
            />
            <Input
              label="سال"
              value={priceForm.year || ""}
              onChange={(v) => setPriceForm({ ...priceForm, year: v })}
              placeholder="2026"
            />
            <Select
              label="نوع بدنه"
              value={priceForm.bodyType || "سدان"}
              onChange={(v) => setPriceForm({ ...priceForm, bodyType: v })}
              options={BODY_TYPES_PRICE.map((b) => ({ value: b, label: b }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">
                حداقل قیمت (درهم) *
              </label>
              <input
                value={priceForm.priceAedMin ? faNum(priceForm.priceAedMin) : ""}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, priceAedMin: digitsOnly(e.target.value) })
                }
                inputMode="numeric"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
                dir="ltr"
              />
              {!!priceForm.priceAedMin && (
                <p className="mt-1 text-[10px] text-slate-500">
                  ≈ {faNum(aedToIrt(priceForm.priceAedMin || 0))} تومان
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">
                حداکثر قیمت (درهم) *
              </label>
              <input
                value={priceForm.priceAedMax ? faNum(priceForm.priceAedMax) : ""}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, priceAedMax: digitsOnly(e.target.value) })
                }
                inputMode="numeric"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
                dir="ltr"
              />
              {!!priceForm.priceAedMax && (
                <p className="mt-1 text-[10px] text-slate-500">
                  ≈ {faNum(aedToIrt(priceForm.priceAedMax || 0))} تومان
                </p>
              )}
            </div>
          </div>

          <Checkbox
            label="نمایش در سایت"
            checked={priceForm.active !== false}
            onChange={(v) => setPriceForm({ ...priceForm, active: v })}
          />

          {priceErr && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {priceErr}
            </p>
          )}

          <div className="flex gap-2 border-t border-slate-200 pt-4">
            <Btn onClick={savePrice}>ذخیره</Btn>
            <Btn variant="ghost" onClick={() => setPriceModal(false)}>
              انصراف
            </Btn>
          </div>
        </div>
      </Modal>

      {/* جزئیات درخواست — همه فیلدهای فرم خریدار */}
      <Modal
        open={!!orderDetail}
        onClose={() => {
          setOrderDetail(null);
        }}
        title="جزئیات درخواست خودرو"
        wide
      >
        {orderDetail && orderCategory(orderDetail) === "brand-model" && (
          <CustomOrderDetail
            o={orderDetail}
            onApprove={() => {
              approveAndSendToSellers(orderDetail);
              setOrderDetail(null);
            }}
            onReject={() => openReject(orderDetail)}
            onDelete={() => hardDelete(orderDetail)}
            onClose={() => setOrderDetail(null)}
            onFound={() => markFound(orderDetail)}
            onCostQuote={() => openCostQuote(orderDetail)}
          />
        )}
        {orderDetail && orderCategory(orderDetail) !== "brand-model" && (
          <div className="space-y-5">
            {/* هدر وضعیت */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                color={
                  STATUS_COLOR[normalizeStatus(orderDetail.status)] || "gray"
                }
              >
                {STATUS_LABEL[normalizeStatus(orderDetail.status)] ||
                  orderDetail.status}
              </Badge>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                {requestTypeLabel(orderDetail)}
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                {orderDetail.id}
              </span>
              <span className="text-[11px] text-slate-500">
                {formatDate(orderDetail.createdAt)}
              </span>
              {orderDetail.isDealerOrder && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                  نمایشگاه{orderDetail.dealerExhibitionName ? ` · ${orderDetail.dealerExhibitionName}` : ""}
                </span>
              )}
            </div>

            {/* مسیر ارسال بعد از تأیید */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-6">
              <p className="text-[11px] text-slate-500">مسیر بعد از تأیید ادمین</p>
              {orderDetail.targetSellerId ||
              (orderDetail.orderType === "existing" &&
                orderDetail.sourceListingId) ? (
                <p className="mt-1 font-medium text-amber-700">
                  فقط فروشنده آگهی:{" "}
                  {sellerLabel(orderDetail.targetSellerId, gulfSellers)}
                  {orderDetail.sourceListingId || orderDetail.carId ? (
                    <span className="text-slate-500 font-normal">
                      {" "}
                      · کد آگهی:{" "}
                      <span className="font-mono">
                        {orderDetail.sourceListingId || orderDetail.carId}
                      </span>
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 font-medium text-emerald-600">
                  همه فروشندگان گلف (فرم / بودجه / قابل‌سفارش)
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                زمان ثبت سفارش: {formatDateTime(orderDetail.createdAt)}
              </p>
            </div>

            {/* بخش ۱: اطلاعات خریدار */}
            <div>
              <p className="mb-2 text-[12px] font-bold text-amber-700">اطلاعات خریدار</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {detailField("نام و نام خانوادگی", fullName(orderDetail))}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">شماره تماس</p>
                  {whatsappHref(phoneOf(orderDetail)) ? (
                    <a
                      href={whatsappHref(phoneOf(orderDetail))!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 break-all font-mono text-sm font-medium text-emerald-600 hover:underline"
                      dir="ltr"
                    >
                      {phoneOf(orderDetail)}
                    </a>
                  ) : (
                    <p className="mt-1.5 font-mono text-sm font-medium text-slate-800" dir="ltr">
                      {phoneOf(orderDetail)}
                    </p>
                  )}
                </div>
                {detailField(
                  "روش ترجیحی تماس",
                  CONTACT_PREF_LABEL[orderDetail.contactPref || ""] ||
                    orderDetail.contactPref ||
                    "—"
                )}
              </div>
            </div>

            {/* بخش ۲: آگهی / مشخصات خودرو */}
            <div>
              {(() => {
                const linked = resolveLinkedListing(orderDetail, inventory, gulfListings);
                const isExisting =
                  orderDetail.orderType === "existing" ||
                  !!orderDetail.carId ||
                  !!orderDetail.carTitle;

                if (isExisting && linked) {
                  const gallery =
                    linked.images && linked.images.length > 0
                      ? linked.images
                      : linked.image
                        ? [linked.image]
                        : [];
                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-bold text-amber-700">مشاهده آگهی انتخاب‌شده</p>
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                          {linked.source === "gulf" ? "آگهی فروشنده گلف" : "کاتالوگ امارات"}
                          {linked.available === false ? " · ناموجود" : " · موجود"}
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-amber-300 bg-white">
                        {/* گالری */}
                        {gallery.length > 0 ? (
                          <div className="grid grid-cols-2 gap-1 bg-slate-50 sm:grid-cols-3">
                            {gallery.slice(0, 6).map((src, i) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={`${linked.id}-${i}`}
                                src={src}
                                alt=""
                                className={`h-28 w-full object-cover sm:h-32 ${i === 0 ? "col-span-2 sm:col-span-1" : ""}`}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="flex h-28 items-center justify-center bg-slate-50 text-slate-300">
                            <Car size={36} />
                          </div>
                        )}

                        <div className="space-y-3 p-4">
                          <div>
                            <h3 className="text-base font-extrabold text-slate-800">
                              {linked.title}
                            </h3>
                            <p className="mt-1 text-[12px] text-slate-500">
                              {[
                                linked.year && `سال ${faNum(linked.year)}`,
                                linked.mileage != null && linked.mileage > 0
                                  ? `${faNum(linked.mileage)} کیلومتر`
                                  : null,
                                linked.bodyCondition,
                                linked.city,
                                linked.country || linked.originCountry,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>

                          {(linked.priceAed != null && linked.priceAed > 0) ||
                          (linked.priceIrt != null && linked.priceIrt > 0) ? (
                            <div className="flex flex-wrap items-baseline gap-2">
                              {linked.priceAed != null && linked.priceAed > 0 && (
                                <p className="font-mono text-lg font-bold text-amber-700">
                                  {faNum(linked.priceAed)} درهم
                                </p>
                              )}
                              {linked.priceIrt != null && linked.priceIrt > 0 && (
                                <p className="text-[12px] text-slate-500">
                                  ({faNum(linked.priceIrt)} تومان)
                                </p>
                              )}
                            </div>
                          ) : null}

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {detailField("برند", linked.brand || "—")}
                            {detailField("مدل", linked.model || "—")}
                            {detailField("سال", linked.year ? faNum(linked.year) : "—", {
                              mono: true,
                            })}
                            {detailField(
                              "کارکرد",
                              linked.mileage != null ? faNum(linked.mileage) : "—",
                              { mono: true }
                            )}
                            {detailField("رنگ", linked.color || "—")}
                            {detailField("بدنه", linked.body || "—")}
                            {detailField("وضعیت بدنه", linked.bodyCondition || "—")}
                            {detailField("تریم", linked.trim || "—")}
                            {detailField("منطقه‌ای", linked.regional || "—")}
                            {detailField("سوخت", linked.fuel || "—")}
                            {detailField("گیربکس", linked.transmission || "—")}
                            {detailField("محرک", linked.drive || "—")}
                            {detailField(
                              "موتور",
                              [
                                linked.engineVolume
                                  ? `${linked.engineVolume} لیتر`
                                  : null,
                                linked.cylinders
                                  ? `${linked.cylinders} سیلندر`
                                  : null,
                                linked.enginePower
                                  ? `${linked.enginePower} اسب`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "—"
                            )}
                            {detailField(
                              "کشور / شهر",
                              [linked.country || linked.originCountry, linked.city]
                                .filter(Boolean)
                                .join(" · ") || "—"
                            )}
                            {linked.optionPackage
                              ? detailField(
                                  "پکیج",
                                  packageLabel(linked.optionPackage)
                                )
                              : null}
                          </div>

                          {linked.features && linked.features.length > 0 && (
                            <div>
                              <p className="mb-1.5 text-[11px] text-slate-500">امکانات</p>
                              <div className="flex flex-wrap gap-1.5">
                                {linked.features.map((f) => (
                                  <span
                                    key={f}
                                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-800"
                                  >
                                    {f}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {(linked.description || linked.technical) && (
                            <div className="space-y-2">
                              {linked.description && (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                  <p className="text-[11px] text-slate-500">توضیحات آگهی</p>
                                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">
                                    {linked.description}
                                  </p>
                                </div>
                              )}
                              {linked.technical && (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                  <p className="text-[11px] text-slate-500">مشخصات فنی</p>
                                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">
                                    {linked.technical}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          <p className="font-mono text-[11px] text-slate-400">
                            کد آگهی: {linked.id}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div>
                    <p className="mb-2 text-[12px] font-bold text-amber-700">
                      مشخصات خودرو درخواستی
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {detailField("برند", orderDetail.brand || "—")}
                      {detailField("مدل", orderDetail.model || "—")}
                      {detailField("سال ساخت", formatYearRange(orderDetail), {
                        mono: true,
                      })}
                      {detailField(
                        "کارکرد (کیلومتر)",
                        orderDetail.km ? faNum(orderDetail.km) : "—",
                        { mono: true }
                      )}
                      {detailField("رنگ", orderDetail.color || "—")}
                      {detailField("نوع بدنه", orderDetail.body || "—")}
                      {detailField("مشخصات منطقه‌ای", orderDetail.regional || "—")}
                      {detailField("سوخت", orderDetail.fuel || "—")}
                      {detailField("کشور مبدأ", orderDetail.sourceCountry || "—")}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* بخش ۳: بودجه، تحویل، فوریت */}
            <div>
              <p className="mb-2 text-[12px] font-bold text-amber-700">بودجه و تحویل</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {detailField("بودجه", formatBudget(orderDetail.budget), { mono: true })}
                {detailField("منطقه آزاد تحویل", regionOf(orderDetail))}
                {detailField(
                  "فوریت",
                  URGENCY_LABEL[orderDetail.urgency || ""] || orderDetail.urgency || "—"
                )}
              </div>
            </div>

            {/* بخش ۴: توضیحات */}
            {(orderDetail.notes || orderDetail.description) && (
              <div>
                <p className="mb-2 text-[12px] font-bold text-amber-700">توضیحات خریدار</p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="whitespace-pre-wrap text-sm leading-7 text-slate-800">
                    {orderDetail.notes || orderDetail.description}
                  </p>
                </div>
              </div>
            )}

            {orderDetail.rejectedReason && (
              <div className="rounded-xl bg-rose-50 p-4">
                <p className="text-xs font-medium text-rose-600">دلیل رد / حذف</p>
                <p className="mt-1 text-sm leading-6 text-slate-800">
                  {orderDetail.rejectedReason}
                </p>
              </div>
            )}

            <BuyerOffersSummary order={orderDetail} />

            {orderDetail.buyerAcceptedOfferId && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4">
                <p className="text-sm font-bold text-amber-700">خریدار پیشنهاد خودرو را تأیید کرده است.</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  اکنون هزینه‌های ترخیص، گمرک، حمل و پلاک را محاسبه و برای خریدار ثبت کنید.
                </p>
                {orderDetail.importCostEstimate && (
                  <p className="mt-2 text-sm text-slate-800">برآورد فعلی: {orderDetail.importCostEstimate}</p>
                )}
                <div className="mt-3">
                  <Btn onClick={() => openCostQuote(orderDetail)}>
                    <Wallet size={14} />{" "}
                    {orderDetail.importCostEstimate ? "ویرایش برآورد هزینه" : "ثبت و ارسال هزینه‌های نهایی"}
                  </Btn>
                </div>
              </div>
            )}

            {/* پیام مستقیم به فروشنده آگهی */}
            {orderDetail.targetSellerId &&
              (orderDetail.sourceListingId || orderDetail.carId) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-4">
                  <p className="mb-2 text-[12px] font-bold text-amber-700">
                    پیام به فروشنده آگهی
                  </p>
                  <p className="mb-2 text-[11px] text-slate-500">
                    فروشنده در پنل گلف، کنار آگهی، اعلان «پیام جدید» می‌بیند.
                  </p>
                  <ListingChatPanel
                    listingId={(orderDetail.sourceListingId || orderDetail.carId)!}
                    sellerId={orderDetail.targetSellerId}
                  />
                </div>
              )}

            {/* اکشن‌ها: روی آگهی موجود فقط رد — سفارش اختصاصی/بودجه: تأیید و رد */}
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              {!isExistingListingOrder(orderDetail) &&
                normalizeStatus(orderDetail.status) === "new" && (
                  <Btn
                    variant="success"
                    onClick={() => {
                      approveAndSendToSellers(orderDetail);
                      setOrderDetail(null);
                    }}
                  >
                    <Check size={14} /> تأیید و ارسال به فروشنده
                  </Btn>
                )}
              {!isExistingListingOrder(orderDetail) &&
                normalizeStatus(orderDetail.status) === "searching" && (
                  <Btn variant="outline" onClick={() => markFound(orderDetail)}>
                    <SearchIcon size={14} /> علامت‌گذاری یافت شد
                  </Btn>
                )}
              {normalizeStatus(orderDetail.status) !== "rejected" && (
                <Btn variant="danger" onClick={() => openReject(orderDetail)}>
                  <X size={14} />{" "}
                  {isExistingListingOrder(orderDetail)
                    ? "رد درخواست (فروش رفته)"
                    : "رد با دلیل"}
                </Btn>
              )}
              {whatsappHref(phoneOf(orderDetail)) && (
                <a
                  href={whatsappHref(phoneOf(orderDetail))!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-600 hover:bg-emerald-100"
                >
                  <Phone size={14} /> چت واتساپ
                </a>
              )}
              <div className="flex-1" />
              <Btn size="sm" variant="ghost" onClick={() => hardDelete(orderDetail)}>
                <Trash2 size={13} /> حذف کامل
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => setOrderDetail(null)}>
                بستن
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* مودال برآورد هزینه — فقط بعد از تأیید اولیه خریدار */}
      <Modal open={!!costQuoteModal} onClose={() => setCostQuoteModal(null)} title="اعلام هزینه‌های نهایی واردات" wide>
        {costQuoteModal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-3 text-sm leading-6 text-slate-800">
              سفارش {costQuoteModal.id} — {costQuoteModal.title || [costQuoteModal.brand, costQuoteModal.model].filter(Boolean).join(" ") || "خودرو"}
              <p className="mt-1 text-xs text-slate-500">این مرحله فقط پس از تأیید اولیه پیشنهاد از طرف خریدار فعال می‌شود.</p>
            </div>
            <TextArea label="مبلغ یا جمع‌بندی هزینه‌ها *" value={costQuoteEstimate} onChange={setCostQuoteEstimate} rows={2} placeholder="مثلاً: برآورد کل هزینه‌های جانبی ... تومان" />
            <TextArea label="جزئیات هزینه‌ها (اختیاری)" value={costQuoteDetails} onChange={setCostQuoteDetails} rows={5} placeholder="هزینه گمرک، ترخیص، حمل، پلاک و موارد احتمالی را تفکیک کنید." />
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <Btn onClick={saveCostQuote} disabled={!costQuoteEstimate.trim()}><Check size={14} /> ثبت و ارسال به خریدار</Btn>
              <Btn variant="ghost" onClick={() => setCostQuoteModal(null)}>انصراف</Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* پیش‌نمایش کامل آگهی — دقیقاً مثل بازبینی فروشنده */}
      <Modal
        open={!!listingPreview}
        onClose={() => setListingPreview(null)}
        title=""
        wide
      >
        {listingPreview && (
          <div
            className="-mx-1 max-h-[75dvh] space-y-0 overflow-y-auto rounded-2xl border border-slate-200 bg-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: "none" }}
            dir="rtl"
          >
            {(() => {
              const linked = listingPreview.linked;
              const owner = listingPreview.seller;
              const images =
                linked.images && linked.images.length > 0
                  ? linked.images
                  : linked.image
                    ? [linked.image]
                    : [];
              const safeIdx = images.length
                ? Math.min(previewImgIdx, images.length - 1)
                : 0;
              const kmNum = linked.mileage ?? 0;
              const kmLabel =
                linked.mileage == null
                  ? "—"
                  : kmNum === 0
                    ? "صفر کیلومتر"
                    : `${faNum(kmNum)} کیلومتر`;
              const priceAed = linked.priceAed || 0;
              const tomanLabel =
                priceAed > 0
                  ? faNum(aedToIrt(priceAed))
                  : "—";
              const foreignPriceLabel =
                priceAed > 0 ? `${faNum(priceAed)} درهم` : "—";
              const title = `${linked.brand || ""} ${linked.model || ""}${
                linked.trim ? ` ${linked.trim}` : ""
              }`.trim() || linked.title;
              const countryCity = [linked.country || linked.originCountry, linked.city]
                .filter(Boolean)
                .join(" · ");

              const engineVolDisplay = (() => {
                const vol = linked.engineVolume?.trim();
                if (!vol) return "";
                const cyl = linked.cylinders?.trim();
                return cyl ? `${vol} لیتر (${cyl} سیلندر)` : `${vol} لیتر`;
              })();

              const techRows: { k: string; v: string }[] = [
                { k: "برند", v: linked.brand || "" },
                { k: "مدل", v: linked.model || "" },
                { k: "تریم / نسخه", v: linked.trim || "" },
                { k: "رنگ", v: linked.color || "" },
                ...(engineVolDisplay
                  ? [{ k: "حجم موتور", v: engineVolDisplay }]
                  : []),
                ...(linked.transmission
                  ? [{ k: "گیربکس", v: linked.transmission }]
                  : []),
                ...(linked.body ? [{ k: "نوع بدنه", v: linked.body }] : []),
                ...(linked.enginePower?.trim()
                  ? [
                      {
                        k: "قدرت موتور",
                        v: `${linked.enginePower.trim()} اسب بخار`,
                      },
                    ]
                  : []),
                ...(linked.drive ? [{ k: "محرک", v: linked.drive }] : []),
                ...(linked.fuel ? [{ k: "سوخت", v: linked.fuel }] : []),
                ...(linked.regional
                  ? [{ k: "مشخصات منطقه‌ای", v: linked.regional }]
                  : []),
              ].filter((row) => row.v && String(row.v).trim());

              const features = linked.features || [];
              const visibleFeatures = previewFeatExpanded
                ? features
                : features.slice(0, 6);
              const desc = (linked.description || "").trim();
              const descShort =
                desc.length > 180 ? desc.slice(0, 180) + "…" : desc;

              const summaryCards = [
                {
                  label: "سال ساخت",
                  value: linked.year ? faNum(linked.year) : "—",
                },
                { label: "کارکرد", value: kmLabel },
                {
                  label: "وضعیت بدنه",
                  value: linked.bodyCondition || "—",
                },
                { label: "سفارش", value: "سفارش خلیج" },
              ];

              return (
                <>
                  {/* گالری — دقیقاً مثل ویزارد */}
                  {images.length > 0 && (
                    <div className="relative bg-[#c5cdd6]">
                      <div className="relative aspect-[16/10] w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={images[safeIdx]}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                        {images.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImgIdx(
                                  (i) =>
                                    (i - 1 + images.length) % images.length
                                )
                              }
                              className="absolute start-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                              >
                                <polyline points="9 18 15 12 9 6" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImgIdx(
                                  (i) => (i + 1) % images.length
                                )
                              }
                              className="absolute end-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                              >
                                <polyline points="15 18 9 12 15 6" />
                              </svg>
                            </button>
                            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
                              {images.map((_, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setPreviewImgIdx(i)}
                                  className={`h-1.5 rounded-full transition-all ${
                                    i === safeIdx
                                      ? "w-4 bg-white"
                                      : "w-1.5 bg-white/50"
                                  }`}
                                />
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-6 px-5 py-5 md:px-6">
                    {/* عنوان */}
                    <div>
                      <h3 className="text-[20px] font-extrabold leading-snug text-slate-900">
                        {title}
                      </h3>
                      <p className="mt-1 text-[13px] text-slate-500">
                        {countryCity || "—"}
                      </p>
                    </div>

                    {/* قیمت — تومان بزرگ + درهم */}
                    <div className="rounded-2xl bg-slate-50 px-5 py-4">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-[26px] font-extrabold tracking-tight text-slate-900 tabular-nums md:text-[30px]">
                          {tomanLabel}
                        </span>
                        <span className="text-[14px] font-medium text-slate-500">
                          تومان
                        </span>
                      </div>
                      <p className="mt-1 text-[13.5px] text-slate-500">
                        ({foreignPriceLabel})
                      </p>
                    </div>

                    {/* کارت‌های خلاصه */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {summaryCards.map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl bg-slate-50 px-3.5 py-3.5 text-center"
                        >
                          <div className="mb-1 text-[11.5px] text-slate-500">
                            {item.label}
                          </div>
                          <div className="text-[14px] font-bold text-slate-900">
                            {item.value}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* توضیحات */}
                    {desc && (
                      <div>
                        <h4 className="mb-3 text-[16px] font-extrabold text-slate-900">
                          توضیحات
                        </h4>
                        <p className="whitespace-pre-line text-[13.5px] leading-7 text-slate-500">
                          {previewDescExpanded ? desc : descShort}
                        </p>
                        {desc.length > 180 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDescExpanded((v) => !v)
                            }
                            className="mt-2 text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c]"
                          >
                            {previewDescExpanded
                              ? "نمایش کمتر"
                              : "نمایش بیشتر"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* امکانات */}
                    {features.length > 0 && (
                      <div>
                        <h4 className="mb-3 text-[16px] font-extrabold text-slate-900">
                          امکانات
                        </h4>
                        <div className="rounded-2xl bg-slate-50 p-5">
                          <div className="grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2">
                            {visibleFeatures.map((f) => (
                              <div
                                key={f}
                                className="flex items-center gap-2.5 text-[13.5px] text-slate-900"
                              >
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                {f}
                              </div>
                            ))}
                          </div>
                        </div>
                        {features.length > 6 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFeatExpanded((v) => !v)
                            }
                            className="mt-2 text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c]"
                          >
                            {previewFeatExpanded
                              ? "نمایش کمتر"
                              : "نمایش بیشتر"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* مشخصات فنی — جدول دو ستونه */}
                    <div>
                      <h4 className="mb-3 text-[16px] font-extrabold text-slate-900">
                        مشخصات فنی
                      </h4>
                      <div className="overflow-hidden rounded-2xl border border-slate-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2">
                          {techRows.map((row) => (
                            <div
                              key={row.k}
                              className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5 text-[13.5px]"
                            >
                              <span className="font-medium text-slate-500">
                                {row.k}
                              </span>
                              <span className="font-bold text-slate-900">
                                {row.v}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {linked.technical?.trim() && (
                      <div>
                        <h4 className="mb-3 text-[16px] font-extrabold text-slate-900">
                          توضیحات فنی
                        </h4>
                        <p className="whitespace-pre-line text-[13.5px] leading-7 text-slate-500">
                          {linked.technical}
                        </p>
                      </div>
                    )}

                    {/* فروشنده */}
                    {owner && (
                      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-5 py-4">
                        <p className="text-[14px] font-extrabold text-slate-900">
                          فروشنده: {owner.name}
                        </p>
                        <p
                          className="mt-1 text-[13px] text-slate-600"
                          dir="ltr"
                        >
                          واتساپ: {owner.whatsapp || "—"}
                          {owner.phone ? ` · ایران: ${owner.phone}` : ""}
                        </p>
                        <p className="mt-0.5 text-[12px] text-slate-500">
                          {[owner.city, owner.country]
                            .filter(Boolean)
                            .join("، ") || "—"}
                        </p>
                      </div>
                    )}

                    <p className="font-mono text-[11px] text-slate-400">
                      کد آگهی: {linked.id}
                    </p>

                    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setListingPreview(null)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white py-3.5 text-[14px] font-semibold hover:bg-slate-50"
                      >
                        بستن
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const lid = listingPreview.linked.id;
                          const match = orders.find(
                            (o) =>
                              orderCategory(o) === "by-car" &&
                              (o.carId === lid || o.sourceListingId === lid)
                          );
                          setListingPreview(null);
                          setReqCategory("by-car");
                          setReqFilter("all");
                          setReqQ("");
                          setExpandedNoteId(null);
                          setCarGroupOpen(match ? carGroupKey(match) : `id:${lid}`);
                          setView("requests");
                        }}
                        className="flex-1 rounded-xl bg-emerald-600 py-3.5 text-[14px] font-bold text-white shadow-sm hover:bg-emerald-500"
                      >
                        درخواست‌های این آگهی
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Modal>

      {/* پیام چندتایی به فروشنده از لیست آگهی */}
      <Modal
        open={!!groupSellerMsg}
        onClose={() => setGroupSellerMsg(null)}
        title="پیام به فروشنده"
      >
        {groupSellerMsg && (
          <div className="space-y-3 text-right">
            <p className="text-sm text-slate-600">
              آگهی:{" "}
              <span className="font-bold text-slate-900">
                {groupSellerMsg.title}
              </span>
            </p>
            <ListingChatPanel
              listingId={groupSellerMsg.listingId}
              sellerId={groupSellerMsg.sellerId}
            />
            <Btn variant="ghost" onClick={() => setGroupSellerMsg(null)}>
              بستن
            </Btn>
          </div>
        )}
      </Modal>

      {/* افزودن فروشنده گلف توسط ادمین */}
      <Modal open={sellerModal} onClose={() => setSellerModal(false)} title="افزودن فروشنده گلف">
        <div className="space-y-3">
          <Input
            label="نام *"
            value={sellerForm.name}
            onChange={(v) => setSellerForm({ ...sellerForm, name: v })}
          />
          <Input
            label="واتساپ (با کد کشور) *"
            value={sellerForm.whatsapp}
            onChange={(v) => setSellerForm({ ...sellerForm, whatsapp: v })}
            placeholder="+971 50 123 4567"
            dir="ltr"
          />
          <Input
            label="شماره موبایل ایران"
            value={sellerForm.phone}
            onChange={(v) => setSellerForm({ ...sellerForm, phone: v })}
            placeholder="09123456789"
            dir="ltr"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="کشور *"
              value={sellerForm.country}
              onChange={(v) => setSellerForm({ ...sellerForm, country: v })}
              options={ORIGIN_OPTIONS.map((o) => ({ value: o, label: o }))}
            />
            <Input
              label="شهر"
              value={sellerForm.city}
              onChange={(v) => setSellerForm({ ...sellerForm, city: v })}
              placeholder="دبی"
            />
          </div>
          {sellerErr && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {sellerErr}
            </p>
          )}
          <div className="flex gap-2 border-t border-slate-200 pt-4">
            <Btn onClick={createGulfSeller}>
              <Check size={14} /> ساخت و دریافت لینک
            </Btn>
            <Btn variant="ghost" onClick={() => setSellerModal(false)}>
              انصراف
            </Btn>
          </div>
        </div>
      </Modal>

      {/* لینک فعال‌سازی */}
      <Modal open={!!linkModal} onClose={() => setLinkModal(null)} title="لینک فعال‌سازی فروشنده">
        {linkModal && linkModal.activationToken && (
          <div className="space-y-4 text-right">
            <p className="text-sm leading-7 text-slate-600">
              لینک زیر را برای <b className="text-slate-800">{linkModal.name}</b> بفرستید. فروشنده با آن رمز
              عبور خودش را می‌سازد؛ لینک یک‌بارمصرف است و تا{" "}
              {formatDateTime(linkModal.activationExpiresAt)} معتبر می‌ماند.
            </p>
            <div
              className="break-all rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800"
              dir="ltr"
            >
              {gulfActivationLink(linkModal.activationToken)}
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={activationWaHref(linkModal)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-600 hover:bg-emerald-100"
              >
                <Phone size={14} /> ارسال در واتساپ
              </a>
              <Btn
                variant="outline"
                onClick={() => {
                  try {
                    navigator.clipboard?.writeText(gulfActivationLink(linkModal.activationToken!));
                  } catch {
                    /* ignore */
                  }
                  setLinkCopied(true);
                }}
              >
                {linkCopied ? "کپی شد ✓" : "کپی لینک"}
              </Btn>
              <Btn variant="ghost" onClick={() => setLinkModal(null)}>
                بستن
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* مودال تأیید حذف آگهی فروشنده */}
      <Modal
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="حذف آگهی"
      >
        {deleteConfirm && (
          <div className="space-y-4 text-right">
            <p className="text-sm leading-7 text-slate-700">
              مطمئنید می‌خواهید آگهی{" "}
              <b className="text-slate-900">
                {deleteConfirm.brand} {deleteConfirm.model}
              </b>{" "}
              را حذف کنید؟
            </p>
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12.5px] leading-6 text-rose-700">
              {deleteConfirm.sellerId === ADMIN_SELLER_ID
                ? "آگهی برای همیشه از سایت حذف می‌شود. این کار قابل بازگشت نیست."
                : "آگهی برای همیشه از سایت و از پنل فروشنده حذف می‌شود و برای فروشنده پیام «این آگهی توسط ادمین حذف شد» نمایش داده می‌شود. این کار قابل بازگشت نیست."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn variant="danger" onClick={confirmDeleteListing}>
                <Trash2 size={14} /> بله، حذف شود
              </Btn>
              <Btn variant="ghost" onClick={() => setDeleteConfirm(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* مودال رد درخواست */}
      <Modal
        open={!!rejectModal}
        onClose={() => setRejectModal(null)}
        title={
          rejectModal && isExistingListingOrder(rejectModal)
            ? "ماشین فروخته شد — پیام برای خریدار"
            : "رد درخواست — دلیل"
        }
      >
        {rejectModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              درخواست{" "}
              <span className="text-slate-800">
                {fullName(rejectModal)}
              </span>
              {" · "}
              {whatsappHref(phoneOf(rejectModal)) ? (
                <a
                  href={whatsappHref(phoneOf(rejectModal))!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-emerald-600 hover:underline"
                >
                  {phoneOf(rejectModal)}
                </a>
              ) : (
                <span className="font-mono text-slate-800">
                  {phoneOf(rejectModal)}
                </span>
              )}
            </p>
            <TextArea
              label={
                isExistingListingOrder(rejectModal)
                  ? "متن پیام برای خریدار (ارسال می‌شود) *"
                  : "دلیل رد / حذف (برای کاربر ارسال می‌شود) *"
              }
              value={rejectReason}
              onChange={setRejectReason}
              rows={4}
              placeholder="مثلاً: خودرو با این بودجه در حال حاضر موجود نیست..."
            />
            <div className="flex gap-2">
              <Btn
                variant="danger"
                onClick={confirmReject}
                disabled={!rejectReason.trim()}
              >
                <X size={14} />{" "}
                {isExistingListingOrder(rejectModal)
                  ? "ارسال پیام به خریدار"
                  : "حذف و ارسال دلیل"}
              </Btn>
              <Btn variant="ghost" onClick={() => setRejectModal(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
