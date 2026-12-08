"use client";

import { Suspense, useState, useMemo, useRef, useEffect, useCallback, type TouchEvent as ReactTouchEvent, type UIEvent as ReactUIEvent } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Link from "next/link";
import AuthModal, {
  getStoredPhone,
  getStoredDealer,
  isValidIranianMobile,
} from "@/components/AuthModal";
import { useSession } from "@/components/SessionProvider";
import { getAllSpecBrands, getModelsForBrand, getTrimsForModel } from "@/lib/carSpecs";
import {
  createDemandFromOrder,
  getApprovedGulfListings,
  getApprovedResponsesForOrder,
  acceptGulfOfferForOrder,
  setGulfOfferRejectedForOrder,
  type GulfListing,
  type BuyerVisibleGulfResponse,
} from "@/lib/gulfStore";
import { RESTORE_SCROLL_FLAG } from "@/lib/goBack";

/** موقعیت اسکرول کل صفحه /order (برای بازگشت از فوتر و صفحات داخلی) */
const ORDER_PAGE_SCROLL_KEY = "freezzle_order_page_scroll";

/* ---------- داده خودروهای خلیج فارس ---------- */
type UaeCar = {
  id: string;
  brand: string;
  model: string;
  year: number;
  price: number; // درهم امارات (تقریبی) — همیشه برای فیلتر/مرتب‌سازی
  km: number;
  city: string;
  country: string;
  tag: string;
  body: string;
  bodyCondition?: string;
  images?: string[];
  description?: string;
  color?: string;
  features?: string[];
  technical?: string;
  trim?: string;
  /** مشخصات منطقه‌ای اعلام‌شده توسط فروشنده */
  regional?: string;
  /** حجم موتور (لیتر) */
  engineVolume?: string;
  /** تعداد سیلندر */
  cylinders?: string;
  /** قدرت موتور (اسب بخار) — اختیاری */
  enginePower?: string;
  fuel?: string;
  transmission?: string;
  drive?: string;
  sellerListing?: boolean;
  /** شناسه فروشنده گلف (برای هدایت درخواست فقط به همان فروشنده) */
  gulfSellerId?: string;
  /** ارز اصلی اعلام‌شده توسط فروشنده */
  currency?: "AED" | "USD";
  /** قیمت دلاری اصلی (اگر فروشنده دلار انتخاب کرده باشد) */
  priceUsd?: number;
  /** آگهی ثبت‌شده توسط ادمین: موجود نیست، فقط «قابل سفارش» */
  orderable?: boolean;
};

function mapGulfListingToUaeCar(listing: GulfListing): UaeCar {
  return {
    id: listing.id,
    brand: listing.brand,
    model: listing.model,
    year: listing.year,
    price: listing.priceAed,
    km: listing.km,
    city: listing.city,
    country: listing.country,
    tag: listing.sellerId === "admin_freezzle" ? "قابل سفارش" : "آگهی تأییدشده فری‌زل",
    body: listing.body,
    bodyCondition: listing.bodyCondition,
    images: Array.isArray(listing.images) ? listing.images.filter(Boolean) : [],
    description: listing.description,
    color: listing.color,
    features: listing.features || [],
    technical: listing.technical,
    trim: listing.trim,
    regional: listing.regional,
    engineVolume: listing.engineVolume,
    cylinders: listing.cylinders,
    enginePower: listing.enginePower,
    fuel: listing.fuel,
    transmission: listing.transmission,
    drive: listing.drive,
    sellerListing: true,
    gulfSellerId: listing.sellerId,
    currency: listing.currency,
    priceUsd: listing.priceUsd,
    orderable: listing.sellerId === "admin_freezzle",
  };
}

/** نمایش حجم موتور مثل «۴ لیتر (۸ سیلندر)» */
function carEngineVolumeLabel(car: UaeCar): string | null {
  const vol = car.engineVolume?.trim();
  if (!vol) return null;
  const cyl = car.cylinders?.trim();
  if (cyl) return `${vol} لیتر (${cyl} سیلندر)`;
  return `${vol} لیتر`;
}

/** برچسب متا کارت: مشخصات منطقه‌ای فروشنده، در غیر این‌صورت سفارش خلیج */
function carRegionalLabel(car: UaeCar): string {
  const raw = car.regional?.trim() || "";
  if (!raw) return "خلیجی";
  // فقط «خلیجی» — بدون GCC یا پرانتز اضافه
  if (/gcc|خلیج/i.test(raw)) return "خلیجی";
  return raw;
}

/** نمایش کارکرد — اگر ۰ باشد همیشه «صفر کیلومتر» */
function carKmLabel(car: UaeCar): string {
  const km = Number(car.km) || 0;
  if (km === 0) return "صفر کیلومتر";
  return `${fmt(km)} کیلومتر`;
}

/** قیمت تومان بر اساس ارز اصلی فروشنده */
function carPriceToman(car: UaeCar, aedRate: number, usdRate: number): number {
  if (car.currency === "USD" && car.priceUsd && car.priceUsd > 0) {
    return Math.round(car.priceUsd * usdRate);
  }
  return Math.round(car.price * aedRate);
}

/** برچسب ارز خارجی: اگر فروشنده دلار زده همان دلار، وگرنه درهم */
function carForeignLabel(car: UaeCar): string {
  if (car.currency === "USD" && car.priceUsd && car.priceUsd > 0) {
    return `${fmt(car.priceUsd)} دلار`;
  }
  return `${fmt(car.price)} درهم`;
}

const countries = ["امارات", "قطر", "عمان", "کویت", "بحرین", "عربستان"];

const brands = [
  // محبوب‌ها
  "تویوتا", "مرسدس‌بنز", "بی‌ام‌و", "کیا", "نیسان", "هیوندای", "آئودی",
  "لکسوس", "لندروور", "پورشه", "هوندا", "مزدا", "میتسوبیشی", "فولکس‌واگن",
  "رنو", "پژو", "جیلی", "چری", "ام‌جی", "بی‌وای‌دی",
  // لوکس و اسپرت
  "رولز رویس", "لامبورگینی", "فراری", "بنتلی", "مکلارن", "آستون مارتین",
  "مازراتی", "جگوار", "جنسیس", "اینفینیتی", "کادیلاک", "لینکلن",
  // بقیه
  "تسلا", "جیپ", "سوزوکی", "سوبارو", "فورد", "شورولت", "دوج", "فیات",
  "سیتروئن", "اوپل", "اشکودا", "ولوو", "مینی", "هاوال", "گریت‌وال",
  "چانگان", "جک", "سانگ‌یانگ", "آکورا",
];

const bodyTypes = ["سدان", "شاسی‌بلند (SUV)", "کراس‌اوور", "کوپه", "وانت", "هاچ‌بک", "سایر"];

const carColors = ["مشکی", "سفید", "نقره‌ای", "خاکستری", "سفید مرواریدی", "آبی", "قرمز", "قهوه‌ای", "بژ", "سبز"];

const budgets = [
  "زیر ۲ میلیارد تومان",
  "۲ تا ۴ میلیارد تومان",
  "۴ تا ۶ میلیارد تومان",
  "۶ تا ۱۰ میلیارد تومان",
  "بالای ۱۰ میلیارد تومان",
  "نامشخص / مشاوره می‌خوام",
];

const urgencyOptions = [
  { v: "asap", label: "سریع‌ترین زمان" },
  { v: "1m", label: "حداکثر ۱ ماه" },
  { v: "3m", label: "حداکثر ۳ ماه" },
  { v: "none", label: "عجله‌ای ندارم" },
];

const freeZones = ["قشم", "کیش", "ارس", "اروند", "ماکو", "انزلی", "چابهار", "مازندران", "اینچه‌برون", "بوشهر", "قصر شیرین", "سایر مناطق"];

type View = "home" | "browse" | "detail" | "order" | "myorders" | "quickorder" | "budget";
type Step = 1 | 2 | 3;

/** شماره واتساپ فری‌زل (بدون صفر اول، با کد کشور ۹۸) — در صورت نیاز عوض کنید */
const WHATSAPP_NUMBER = "989123456789";

type OrderForm = {
  name: string;
  phone: string;
  /** روش ترجیحی تماس: any | call | sms | whatsapp */
  contactPref: string;
  brand: string;
  model: string;
  trim: string;
  yearFrom: string;
  yearTo: string;
  km: string;
  sourceCountry: string;
  budget: string;
  color: string;
  body: string;
  zone: string;
  zoneOther: string;
  urgency: string;
  notes: string;
  /** مشخصات منطقه‌ای مورد نظر (GCC / آمریکا / اروپا / …) */
  regional: string;
  /** نوع سوخت مورد نظر */
  fuel: string;
};

const CONTACT_PREF_OPTIONS: { value: string; label: string }[] = [
  { value: "any", label: "فرقی نمی‌کند" },
  { value: "call", label: "تماس تلفنی" },
  { value: "sms", label: "پیامک" },
  { value: "whatsapp", label: "واتساپ" },
];

const initialForm: OrderForm = {
  name: "",
  phone: "",
  contactPref: "any",
  brand: "",
  model: "",
  trim: "",
  yearFrom: "",
  yearTo: "",
  km: "",
  sourceCountry: "",
  budget: "",
  color: "",
  body: "",
  zone: "",
  zoneOther: "",
  urgency: "1m",
  notes: "",
  regional: "",
  fuel: "",
};

type SavedOrder = {
  id: string;
  title: string;
  status: "new" | "searching" | "found" | "rejected";
  date: string;
  rejectedReason?: string;
  /**
   * نوع سفارش:
   * - existing: انتخاب از خودروهای موجود (بدون مرحله «در حال جستجو»)
   * - custom: سفارش اختصاصی (جستجو تا یافتن گزینه)
   * - budget: بر اساس بودجه (ترکیب جستجو + پیشنهاد موجود)
   */
  orderType?: "existing" | "custom" | "budget";
  /** شماره موبایل کاربر پس از تأیید OTP — برای نمایش در پنل و سفارش‌های من */
  phone?: string;
  name?: string;
  brand?: string;
  model?: string;
  yearFrom?: string;
  yearTo?: string;
  year?: string;
  km?: string;
  budget?: string;
  color?: string;
  body?: string;
  sourceCountry?: string;
  zone?: string;
  urgency?: string;
  notes?: string;
  regional?: string;
  fuel?: string;
  /** روش ترجیحی تماس */
  contactPref?: string;
  /** شناسه خودرو کاتالوگ (سفارش سریع از لیست) */
  carId?: string;
  /** عنوان خودرو برای گروه‌بندی در پنل ادمین */
  carTitle?: string;
  /**
   * اگر از آگهی موجود فروشنده گلف باشد — بعد از تأیید ادمین فقط همان فروشنده می‌بیند
   * برای فرم / بودجه / قابل‌سفارش خالی می‌ماند (همه فروشندگان)
   */
  targetSellerId?: string;
  sourceListingId?: string;
  /** نسخهٔ کوچک از مشخصات خودرو هنگام ثبت (برای وقتی که آگهی حذف شد) */
  carSnapshot?: { year?: number; km?: number; priceAed?: number; priceUsd?: number; currency?: "AED" | "USD" };
  /** آگهی توسط ادمین/فروشنده حذف شده است */
  listingDeleted?: boolean;
  createdAt?: string;
  /** پیشنهاد فروشنده فقط پس از تأیید ادمین قابل انتخاب است */
  buyerAcceptedOfferId?: string;
  rejectedOfferIds?: string[];
  buyerAcceptedOfferAt?: string;
  /** برآورد هزینه‌ها فقط بعد از تأیید اولیه خریدار ثبت می‌شود */
  importCostEstimate?: string;
  importCostDetails?: string;
  importCostUpdatedAt?: string;
  /** سفارش ثبت‌شده توسط نمایشگاه‌دار — به نام نمایشگاه */
  isDealerOrder?: boolean;
  dealerUsername?: string;
  dealerExhibitionName?: string;
  dealerSlug?: string;
  /** شماره session کارمند/مدیری که سفارش را ثبت کرده */
  dealerSessionPhone?: string;
};

const ORDERS_KEY = "freezzle_uae_orders";
const CONSULT_KEY = "freezzle_consult_requests";

type ConsultRequest = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  note?: string;
  /** منطقه آزاد مقصد (اختیاری) */
  zone?: string;
  budgetHint?: string;
  source?: "budget" | "browse" | "home";
  createdAt: string;
};

function saveConsultRequest(req: Omit<ConsultRequest, "id" | "createdAt">): ConsultRequest {
  const item: ConsultRequest = {
    ...req,
    id: `C-${Date.now().toString(36).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };
  if (typeof window === "undefined") return item;
  try {
    const list = JSON.parse(localStorage.getItem(CONSULT_KEY) || "[]") as ConsultRequest[];
    const next = Array.isArray(list) ? list : [];
    next.unshift(item);
    localStorage.setItem(CONSULT_KEY, JSON.stringify(next.slice(0, 100)));
  } catch {
    /* ignore */
  }
  return item;
}

function loadAllOrders(): SavedOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(ORDERS_KEY) || "[]") as SavedOrder[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** نرمال‌سازی موبایل ایران برای مقایسه (۰۹xxxxxxxxx) */
function normalizeIranPhone(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("98") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("9") && d.length === 10) d = "0" + d;
  return d;
}

/** سفارش‌های کاربر لاگین‌شده (بر اساس شماره تأییدشده) */
function loadOrdersForPhone(phone: string | null): SavedOrder[] {
  const all = loadAllOrders();
  if (!phone) return [];
  const p = normalizeIranPhone(phone);
  return all.filter((o) => {
    const op = normalizeIranPhone(o.phone || "");
    return op && op === p;
  });
}

/** متادیتای نمایشگاه در صورت ورود به‌عنوان نمایشگاه‌دار تأییدشده */
function getDealerOrderMeta(): Pick<
  SavedOrder,
  | "isDealerOrder"
  | "dealerUsername"
  | "dealerExhibitionName"
  | "dealerSlug"
  | "dealerSessionPhone"
> {
  try {
    const d = getStoredDealer();
    if (!d || d.status !== "approved") return {};
    return {
      isDealerOrder: true,
      dealerUsername: d.username || undefined,
      dealerExhibitionName: d.exhibitionName || undefined,
      dealerSlug: d.slug || undefined,
      dealerSessionPhone: d.sessionPhone || d.mobile || undefined,
    };
  } catch {
    return {};
  }
}

/** سفارش‌های یک نمایشگاه (بر اساس username یا شماره مدیر/کارمند) */
function loadOrdersForDealer(
  username: string | null | undefined,
  phones: string[]
): SavedOrder[] {
  const all = loadAllOrders();
  const uname = (username || "").trim().toLowerCase();
  const phoneSet = new Set(
    phones.map((p) => normalizeIranPhone(p)).filter(Boolean)
  );
  return all.filter((o) => {
    if (uname && o.dealerUsername && o.dealerUsername.toLowerCase() === uname) {
      return true;
    }
    const op = normalizeIranPhone(o.phone || "");
    if (op && phoneSet.has(op)) return true;
    const sp = normalizeIranPhone(o.dealerSessionPhone || "");
    if (sp && phoneSet.has(sp)) return true;
    return false;
  });
}

/**
 * بارگذاری سفارش‌های کاربر جاری:
 * - اگر نمایشگاه‌دار تأییدشده باشد → سفارش‌های نمایشگاه
 * - در غیر این صورت → سفارش‌های متصل به شماره پنل
 */
function loadOrdersForCurrentUser(phoneHint?: string | null): SavedOrder[] {
  try {
    const dealer = getStoredDealer();
    if (dealer && dealer.status === "approved") {
      const phones = [
        dealer.mobile,
        dealer.sessionPhone,
        ...(dealer.employees || []).map((e) => e.phone),
        phoneHint || "",
      ].filter(Boolean) as string[];
      return loadOrdersForDealer(dealer.username, phones);
    }
  } catch {
    /* ignore */
  }
  const phone = phoneHint || getStoredPhone();
  return loadOrdersForPhone(phone);
}

/** آیا این شماره قبلاً برای همین خودرو درخواست داده؟ */
function hasOrderForCar(phone: string | null | undefined, carId: string | null | undefined): boolean {
  const p = normalizeIranPhone(phone || "");
  const id = (carId || "").trim();
  if (!p || !id) return false;
  return loadAllOrders().some(
    (o) => normalizeIranPhone(o.phone || "") === p && (o.carId || "") === id
  );
}

function persistOrder(order: SavedOrder) {
  try {
    const list = loadAllOrders();
    // اگر نمایشگاه‌دار وارد باشد، سفارش به نام نمایشگاه ذخیره می‌شود (متای نمایشگاه اولویت دارد)
    // شماره تماس سفارش همیشه همان شماره حساب/پنل است (از قبل normalize شده)
    const finalOrder: SavedOrder = { ...order, ...getDealerOrderMeta() };
    list.unshift(finalOrder);
    localStorage.setItem(ORDERS_KEY, JSON.stringify(list.slice(0, 80)));
    try {
      window.dispatchEvent(new Event("freezzle-orders-store"));
    } catch {
      /* ignore */
    }
    // ارسال به فروشنده فقط بعد از تأیید ادمین انجام می‌شود (نه در لحظه ثبت خریدار)
  } catch {
    /* ignore */
  }
}

/* ---------- ابزارهای کوچک ---------- */
const toPersianDigits = (n: number | string) =>
  String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const toEnglishDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

const fmt = (n: number) => toPersianDigits(n.toLocaleString("en-US"));

/** نرمال‌سازی متن برای جستجو: ارقام فارسی/عربی/انگلیسی، ی و ک عربی، فاصله و نیم‌فاصله */
const normSearch = (s: string) =>
  toEnglishDigits(String(s || ""))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c\-_.]/g, "")
    .toLowerCase();

const bodyStyles: Record<string, { grad: string; icon: string }> = {
  "شاسی‌بلند": { grad: "from-[#D9C9A8] to-[#B9A57C]", icon: "🚙" },
  "کوپه": { grad: "from-[#C9D3DC] to-[#98A9B8]", icon: "🏎️" },
  "سدان": { grad: "from-[#D6D0C8] to-[#B4AA9C]", icon: "🚗" },
};
const bodyStyle = (b: string) => bodyStyles[b] ?? { grad: "from-[#E8E4DA] to-[#D5CFC2]", icon: "🚘" };

const countryMeta: Record<string, { flag: string; label: string }> = {
  امارات: { flag: "🇦🇪", label: "خلیجی · امارات" },
  قطر: { flag: "🇶🇦", label: "خلیجی · قطر" },
  عمان: { flag: "🇴🇲", label: "خلیجی · عمان" },
  کویت: { flag: "🇰🇼", label: "خلیجی · کویت" },
  بحرین: { flag: "🇧🇭", label: "خلیجی · بحرین" },
  عربستان: { flag: "🇸🇦", label: "خلیجی · عربستان" },
};
const getCountry = (c: string) => countryMeta[c] ?? { flag: "🌍", label: c };

/** نرخ پیش‌فرض ارز→تومان — در صورت نبودن مقدار مدیر سایت */
const DEFAULT_AED_TO_TOMAN = 53_000;
const DEFAULT_USD_TO_TOMAN = 198_000;
const RATES_KEY = "freezzle_exchange_rates_v2";

type ExchangeRates = { aed: number; usd: number };

/** خواندن نرخ ارز از localStorage (تنظیم‌شده توسط مدیر سایت) */
function loadExchangeRates(): ExchangeRates {
  const fallback: ExchangeRates = { aed: DEFAULT_AED_TO_TOMAN, usd: DEFAULT_USD_TO_TOMAN };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(RATES_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { aed?: number; usd?: number };
    const aed = Number(parsed?.aed);
    const usd = Number(parsed?.usd);
    return {
      aed: Number.isFinite(aed) && aed > 0 ? aed : DEFAULT_AED_TO_TOMAN,
      usd: Number.isFinite(usd) && usd > 0 ? usd : DEFAULT_USD_TO_TOMAN,
    };
  } catch {
    return fallback;
  }
}

function loadAedToToman(): number {
  return loadExchangeRates().aed;
}

type PriceGuideItem = {
  id: string;
  brand: string;
  model: string;
  yearHint: string;
  subtitle?: string;
  priceMinAed: number;
  priceMaxAed: number;
  body: string;
  images: string[];
};

const PRICE_LIST_KEY = "freezzle_uae_price_list";

function loadPriceGuide(): PriceGuideItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(PRICE_LIST_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p: any) => p && p.active !== false && p.brand && p.model)
      .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
      .map((p: any): PriceGuideItem => {
        const min = Number(p.priceAedMin) || 0;
        const max = Number(p.priceAedMax) || min;
        const images: string[] =
          Array.isArray(p.images) && p.images.length
            ? p.images.filter(Boolean)
            : p.image
              ? [p.image]
              : [];
        if (p.image && images.length > 1) {
          const i = images.indexOf(p.image);
          if (i > 0) images.unshift(images.splice(i, 1)[0]);
        }
        return {
          id: String(p.id),
          brand: String(p.brand),
          model: String(p.model),
          yearHint: p.year ? toPersianDigits(String(p.year)) : "",
          subtitle: p.subtitle || undefined,
          priceMinAed: min,
          priceMaxAed: Math.max(min, max),
          body: p.bodyType || "سدان",
          images,
        };
      })
      .filter((p: PriceGuideItem) => p.priceMinAed > 0);
  } catch {
    return [];
  }
}

const priceToman = (aed: number, rate: number) => aed * rate;
const tomanToAed = (toman: number, rate: number) => Math.round(toman / rate);

/** پیشنهاد هوشمند قیمت بر اساس عدد تایپ‌شده (فقط برای اعداد کوچک) */
function getPriceSuggestions(raw: string): { label: string; value: string }[] {
  const num = Number(toEnglishDigits(raw).replace(/[^\d]/g, ""));
  if (!num || num <= 0 || num >= 1000) return [];

  const suggestions: { label: string; value: string }[] = [];

  // اگر عدد دو رقمی مثل 65 → اول 6.5 میلیارد
  if (num >= 10 && num < 100 && num % 10 !== 0) {
    const half = num / 10;
    suggestions.push({
      label: `${toPersianDigits(half)} میلیارد`,
      value: String(Math.round(half * 1_000_000_000)),
    });
  }
  // X میلیارد
  suggestions.push({
    label: `${toPersianDigits(num)} میلیارد`,
    value: String(num * 1_000_000_000),
  });
  // X0 میلیارد (مثلاً 70 میلیارد برای 7)
  if (num < 100) {
    suggestions.push({
      label: `${toPersianDigits(num * 10)} میلیارد`,
      value: String(num * 10 * 1_000_000_000),
    });
  }

  return suggestions.slice(0, 4);
}

/** فرمت کردن عدد با جداکننده سه‌رقمی (برای نمایش داخل اینپوت) */
function formatPriceInput(raw: string): string {
  const eng = toEnglishDigits(raw).replace(/[^\d]/g, "");
  if (!eng) return "";
  return toPersianDigits(Number(eng).toLocaleString("en-US"));
}

/** گرفتن عدد خالص از اینپوت فرمت‌شده */
function parsePriceInput(raw: string): string {
  return toEnglishDigits(raw).replace(/[^\d]/g, "");
}

function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className={className}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

const stepMeta: { n: Step; label: string }[] = [
  { n: 1, label: "مشخصات خودرو" },
  { n: 2, label: "بودجه و ترجیحات" },
  { n: 3, label: "اطلاعات تماس" },
];

const stepFields: Record<Step, (keyof OrderForm)[]> = {
  1: ["brand", "model", "yearFrom", "yearTo", "km", "color"],
  2: ["budget", "zone", "zoneOther", "notes"],
  3: ["name", "phone"],
};

function MobileChoiceChips({
  options,
  value,
  onChange,
}: {
  options: { v: string; l: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.v === value);
  const label = current?.l || options[0]?.l || "";
  return (
    <div className="hidden max-sm:block">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-4 py-3.5 text-right text-[14px] font-semibold outline-none"
      >
        <span className={value ? "text-[var(--text)]" : "text-[var(--muted)]"}>{label}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[115] bg-black/40" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-0 bottom-0 z-[120] max-h-[72vh] overflow-y-auto rounded-t-[26px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_48px_rgba(0,0,0,0.28)] animate-[fzSheetUp_.22s_ease-out]">
            <div className="flex items-center justify-between px-5 pt-5 pb-2">
              <span className="text-[16px] font-extrabold text-[var(--text)]">انتخاب کنید</span>
              <button type="button" onClick={() => setOpen(false)} className="h-9 w-9 flex items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
            </div>
            <div className="py-1">
              {options.map((o) => {
                const on = value === o.v;
                return (
                  <button
                    key={o.v || "all"}
                    type="button"
                    onClick={() => {
                      onChange(o.v);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-5 py-3.5 text-right text-[15px] font-semibold ${
                      on ? "bg-[var(--green-pale)] text-[var(--green)]" : "text-[var(--text)]"
                    }`}
                  >
                    <span>{o.l}</span>
                    {on && <CheckIcon className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** برندها و مدل‌ها — همان لیست ثبت آگهی */
const WIZARD_BRAND_MODELS: { name: string; models: string[] }[] = [
  { name: "آئودی", models: ["A1", "A3", "A4", "A5", "A6", "A7", "A8", "Q2", "Q3", "Q5", "Q7", "Q8", "TT", "R8", "e-tron", "e-tron GT", "Q4 e-tron", "Q6 e-tron", "S3", "S4", "S5", "S6", "S7", "S8", "RS3", "RS4", "RS5", "RS6", "RS7", "RS Q8"] },
  { name: "آکورا", models: ["ILX", "TLX", "RLX", "MDX", "RDX", "ADX", "Integra", "NSX", "ZDX", "CDX", "RDX Type S", "MDX Type S"] },
  { name: "اپل", models: ["آسترا", "کورسا", "اینسیگنیا", "موکا", "گراندلند", "کروس‌لند", "آدام", "مریاو", "زافیرا", "ویوارو", "کامبو"] },
  { name: "اشکودا", models: ["فابیا", "اسکالا", "اکتاویا", "سوپرب", "کامیک", "کاروک", "کودیاک", "الروک", "سیتیگو", "راپید", "ییتی"] },
  { name: "استون مارتین", models: ["DB11", "DB12", "Vantage", "DBS", "DBX", "DBX707", "Valkyrie", "Valhalla", "Rapide", "Vanquish", "Virage"] },
  { name: "اینفینیتی", models: ["Q50", "Q60", "Q70", "QX50", "QX55", "QX60", "QX80", "G35", "G37", "FX35", "FX50", "EX35", "M35", "M37"] },
  { name: "ایسوزو", models: ["D-Max", "MUX", "Trooper", "Rodeo", "Ascender", "i-Series"] },
  { name: "بی‌ام‌و", models: ["سری ۱", "سری ۲", "سری ۳", "سری ۴", "سری ۵", "سری ۶", "سری ۷", "سری ۸", "X1", "X2", "X3", "X4", "X5", "X6", "X7", "XM", "Z4", "iX", "i4", "i5", "i7", "iX1", "iX2", "iX3", "M2", "M3", "M4", "M5", "M8", "X3 M", "X4 M", "X5 M", "X6 M"] },
  { name: "بی‌وای‌دی", models: ["اتو ۳", "سونگ پلاس", "سونگ L", "هان", "تانگ", "سیل", "دولفین", "سیل یون", "یوان پلاس", "تانگ DM-i", "هان EV", "سی لایت"] },
  { name: "بنتلی", models: ["کانتیننتال GT", "کانتیننتال GTC", "فلایینگ اسپور", "بنتایگا", "مولسان", "آژور", "بروکلندز", "آرnage"] },
  { name: "پورشه", models: ["۹۱۱", "۷۱۸ باکستر", "۷۱۸ کیمن", "کایین", "ماکان", "پانامرا", "تایکان", "۹۱۸ اسپایدر", "کاررا GT", "۹۱۱ توربو", "۹۱۱ GT3", "۹۱۱ GT2 RS"] },
  { name: "پژو", models: ["۲۰۸", "۲۰۰۸", "۳۰۸", "۳۰۰۸", "۵۰۸", "۵۰۰۸", "۴۰۸", "۳۰۱", "۲۰۷", "۴۰۶", "۴۰۷", "۶۰۷", "پارتنر", "ریفتر", "اکس‌پرت"] },
  { name: "تسلا", models: ["Model 3", "Model Y", "Model S", "Model X", "Cybertruck", "Roadster", "Semi", "Model S Plaid", "Model X Plaid"] },
  { name: "تویوتا", models: ["کرولا", "کمری", "یاریس", "آوالون", "پریوس", "راو۴", "هایلندر", "فورچونر", "لندکروزر", "پرادو", "هایلوکس", "تاکوما", "تاندرا", "سی‌اچ‌آر", "کراون", "سوپرا", "جی تی 86", "هایس", "سی‌یننا", "ونزا", "بِی‌زد۴ایکس"] },
  { name: "جک", models: ["S3", "S5", "S7", "J4", "J5", "J7", "T6", "T8", "T9", "X7", "JS4", "JS6", "iEV"] },
  { name: "جگوار", models: ["XE", "XF", "XJ", "F-Type", "F-Pace", "E-Pace", "I-Pace", "XK", "S-Type", "X-Type"] },
  { name: "جیپ", models: ["رانگلر", "چروکی", "گرند چروکی", "کامپس", "رنیگید", "گلا‌دیاتور", "واگنیر", "گرند واگنیر", "پاتریوت", "لیبرتی", "کماندر"] },
  { name: "جیلی", models: ["کولری", "امگرند", "آطلس", "آطلس پرو", "مونجارو", "پریفیس", "جِی‌کی", "بِین‌ریو", "ویژن"] },
  { name: "جی‌ام‌سی", models: ["یوکان", "یوکان XL", "سیرا", "تررین", "آکادیا", "کانیون", "هامِر EV", "ساوانا"] },
  { name: "جنسیس", models: ["G70", "G80", "G90", "GV60", "GV70", "GV80", "Electrified G80", "Electrified GV70"] },
  { name: "چانگان", models: ["CS15", "CS35", "CS55", "CS75", "CS85", "CS95", "UNI-T", "UNI-K", "UNI-V", "Eado", "Alsvin", "Hunter"] },
  { name: "چری", models: ["آریزو ۵", "آریزو ۶", "آریزو ۸", "تیگو ۲", "تیگو ۴", "تیگو ۵", "تیگو ۷", "تیگو ۸", "تیگو ۹", "آریزو GX", "Arrizo 5e", "eQ"] },
  { name: "دوج", models: ["چلنجر", "چارجر", "دورانگو", "رم ۱۵۰۰", "رم ۲۵۰۰", "رم ۳۵۰۰", "هورنت", "ویپر", "کالیبر", "آونجر", "نیترو"] },
  { name: "رنو", models: ["کلیو", "مگان", "کپچر", "کادجار", "کولئوس", "داستر", "تالیسمان", "سیمبول", "ساندرو", "لوگان", "اسپاس", "کانگو", "ترا فیک", "مگان RS"] },
  { name: "رولز رویس", models: ["فانتوم", "گست", "کولینان", "ریس", "اسپکتور", "داون", "ریث", "سولِیس", "سیلور شادو", "کورنیش"] },
  { name: "سانگ‌یانگ", models: ["رکستون", "تیوولی", "کوراندو", "موسو", "اکتیون", "کایرون", "چیرمن", "رودئوس", "تورِس"] },
  { name: "سوبارو", models: ["ایمپرزا", "لگاسی", "اوتبک", "فارستر", "ایکس‌وی", "کروزترک", "آسنت", "BRZ", "WRX", "WRX STI", "لِوورگ"] },
  { name: "سوزوکی", models: ["سوئیفت", "بالنو", "سیاز", "ویتارا", "گرند ویتارا", "جیمنی", "اسکودو", "اس‌کراس", "ایگنیس", "سلریو", "آلتو", "واگون آر"] },
  { name: "سیتروئن", models: ["C3", "C4", "C5", "C5 Aircross", "C3 Aircross", "برلینگو", "C-Elysee", "C1", "C4 Cactus", "اسپیس‌تورر", "جامپی", "اِکس‌انتیا"] },
  { name: "شورولت", models: ["اسپارک", "سونیک", "کروز", "مالیبو", "ایمپالا", "کامارو", "کوروِت", "تاهو", "سابوربن", "تراورس", "اکوئینوکس", "تریل‌بلیزر", "سیلورADO", "کلرادو", "بولت", "اوپترا"] },
  { name: "فراری", models: ["۴۸۸", "۴۸۸ پیستا", "F8 تریبوتو", "SF90 استراداله", "SF90 اسپایدر", "روما", "پوروسانگه", "۲۹۶ GTB", "۲۹۶ GTS", "۸۱۲ سوپرفست", "۸۱۲ GTS", "F12", "LaFerrari", "Enzo", "California", "Portofino", "GTC4Lusso", "Monza SP"] },
  { name: "فیات", models: ["۵۰۰", "۵۰۰X", "۵۰۰L", "پاندا", "تیپو", "دوبلو", "پونتو", "براوو", "لینِآ", "کوئبو", "اسکودو", "تالانگو"] },
  { name: "فورد", models: ["فیستا", "فوکوس", "مونتئو", "فیوژن", "موستانگ", "اکسپلورر", "اج", "اِسکیپ", "اِکواسپورت", "رنجر", "F-150", "F-250", "برونکو", "ماوریک", "ترانزیت", "توروس", "GT"] },
  { name: "فولکس‌واگن", models: ["پولو", "گلف", "جتا", "پاسات", "آرتئون", "تیگوان", "توارگ", "اطلس", "تی‌راک", "تی‌کراس", "آید.۳", "آید.۴", "آید.۵", "آید.۷", "آپ!", "بیتل", "سی‌سی", "شیروکو"] },
  { name: "کادیلاک", models: ["CT4", "CT5", "CT6", "XT4", "XT5", "XT6", "اسکالید", "اسکالید ESV", "لیرا", "اِلس‌دی", "اِتس", "اس‌آر‌ایکس", "سی‌تی‌اس"] },
  { name: "کیا", models: ["پیکانتو", "ریو", "سراتو", "فورته", "اپتیما", "کادنزا", "استینگر", "اسپورتیج", "سورنتو", "تلوراید", "سلتوس", "نیرو", "سول", "کارنیوال", "اِو۶", "اِو۹", "کِی۵"] },
  { name: "گریت‌وال", models: ["هاوال H6", "هاوال H9", "هاوال جولیان", "پو", "وِی", "تانک ۳۰۰", "تانک ۵۰۰", "اورا", "وینگل"] },
  { name: "لامبورگینی", models: ["اوروس", "اوروس پرفورمانته", "هوراکان", "هوراکان اِوو", "هوراکان استوجادا", "اونتادور", "اونتادور اس‌وی‌جی", "روئلتو", "گالاردو", "موراسیه‌لاگو", "کانتاش", "سیان"] },
  { name: "لکسوس", models: ["IS", "ES", "GS", "LS", "RC", "LC", "UX", "NX", "NX 200h", "NX 250", "NX 350", "NX 350h", "NX 450h+", "RX", "RX 350", "RX 500h", "GX", "LX", "LX 600", "TX", "CT", "LFA"] },
  { name: "لندروور", models: ["رنج‌روور", "رنج‌روور اسپرت", "رنج‌روور ولار", "رنج‌روور ایووک", "دیسکاوری", "دیسکاوری اسپرت", "دیفندر", "دیفندر ۹۰", "دیفندر ۱۱۰", "دیفندر ۱۳۰", "فری‌لندر"] },
  { name: "لینکلن", models: ["ناویگیتور", "آویاتور", "کورسایر", "نوتیلوس", "کانتیننتال", "ام‌کی‌زد", "ام‌کی‌ایکس", "ام‌کی‌سی", "تاون‌کار"] },
  { name: "مازراتی", models: ["گیبلی", "کواتروپورته", "لوانته", "MC20", "گرن‌توریسمو", "گرنکبریو", "گرکاله", "الفیِری", "کوبانگ"] },
  { name: "میباخ", models: ["S 580", "S 680", "GLS 600", "EQS SUV", "۵۷", "۶۲", "۵۷S", "۶۲S", "S 650", "S 560", "Exelero"] },
  { name: "مرسدس بنز", models: ["A کلاس", "B کلاس", "C کلاس", "E کلاس", "S کلاس", "CLA", "CLS", "GLA", "GLB", "GLC", "GLE", "GLS", "G کلاس", "SL", "SLC", "AMG GT", "EQA", "EQB", "EQC", "EQE", "EQS", "EQE SUV", "EQS SUV", "V کلاس", "اسپرینتر"] },
  { name: "مزدا", models: ["مزدا ۲", "مزدا ۳", "مزدا ۶", "CX-3", "CX-30", "CX-5", "CX-50", "CX-60", "CX-70", "CX-8", "CX-9", "CX-90", "MX-5", "MX-30", "BT-50"] },
  { name: "مک‌لارن", models: ["۵۷۰S", "۶۰۰LT", "۶۲۰R", "۷۲۰S", "۷۶۵LT", "آرتورا", "GT", "سننا", "اِلوا", "اسپیدتیل", "P1", "F1", "۶۵۰S", "۶۷۵LT"] },
  { name: "ام‌جی", models: ["۳", "۵", "۶", "ZS", "HS", "RX5", "RX8", "One", "Marvel R", "Cyberster", "GT"] },
  { name: "میتسوبیشی", models: ["میرَژ", "لنسر", "گالانت", "اوتلندر", "اوتلندر PHEV", "ASX", "اکلیپس کراس", "پاجرو", "پاجرو اسپرت", "L200", "ترایتون", "دلیکا", "آی‌می‌اِو"] },
  { name: "مینی", models: ["Cooper", "Cooper S", "Cooper SE", "John Cooper Works", "Countryman", "Clubman", "Paceman", "Convertible", "Coupe", "Roadster"] },
  { name: "نیسان", models: ["میکرا", "سانی", "آلتیما", "ماکسیما", "سنترا", "جوک", "قاشقای", "ایکس‌تریل", "روگ", "مورانو", "پاترول", "آرمادا", "ناوارا", "فرونتیِر", "لیف", "آریا", "ز", "GT-R", "۳۷۰Z"] },
  { name: "هاوال", models: ["H2", "H6", "H6 GT", "H9", "Jolion", "Dargo", "F7", "F7x", "M6", "Big Dog", "Coolbear"] },
  { name: "هوندا", models: ["سیتی", "سیویک", "آکورد", "جز", "سی‌آر‌وی", "اچ‌آر‌وی", "پایلوت", "پاسپورت", "ریج‌لاین", "اودیسی", "ای‌ان‌وی", "سی‌آر‌زی", "اس۲۰۰۰", "ان‌اس‌ایکس"] },
  { name: "هیوندای", models: ["آی۱۰", "آی۲۰", "اکسنت", "النترا", "سوناتا", "آزلرا", "توسان", "سانتافه", "پالیسید", "کونا", "ونِیو", "آیونیک", "آیونیک ۵", "آیونیک ۶", "آیونیک ۷", "کونا الکتریک", "استاریا", "اچ‌وان", "جنسیس کوپه"] },
  { name: "ولوو", models: ["S60", "S90", "V60", "V90", "XC40", "XC60", "XC90", "C40", "EX30", "EX90", "C30", "S40", "V40", "XC70"] },
].sort((a, b) => a.name.localeCompare(b.name, "fa"));

const WIZARD_BRAND_NAMES = WIZARD_BRAND_MODELS.map((b) => b.name);

/** پیشنهاد تریم بر اساس مدل (همان منطق ثبت آگهی) */
function getWizardTrimSuggestions(model: string): string[] {
  const m = model.toLowerCase();
  if (/لندکروزر|land\s*cruiser/.test(m)) return ["GXR", "VXR", "VX", "GX", "EXR", "GR Sport", "First Edition"];
  if (/پرادو|prado/.test(m)) return ["TXL", "VXL", "VX", "TX", "Adventure"];
  if (/پاترول|patrol/.test(m)) return ["XE", "SE", "LE", "Titanium", "Platinum", "NISMO"];
  if (/هایلوکس|hilux/.test(m)) return ["GL", "GLX", "SR5", "Adventure", "GR Sport"];
  if (/کمری|camry/.test(m)) return ["LE", "SE", "XLE", "XSE", "TRD"];
  if (/کرولا|corolla/.test(m)) return ["XLi", "GLi", "SE", "XLE", "Hybrid"];
  if (/هایلندر|highlander/.test(m)) return ["LE", "XLE", "Limited", "Platinum", "Hybrid LE", "Hybrid XLE", "Hybrid Limited", "Hybrid Platinum"];
  if (/راو|rav\s*4/.test(m)) return [
    "LE", "XLE", "XLE Premium", "SE", "XSE", "Limited", "Adventure", "TRD Off-Road",
    "Hybrid LE", "Hybrid XLE", "Hybrid SE", "Hybrid XSE", "Hybrid Limited", "Hybrid Woodland",
    "Prime SE", "Prime XSE", "GL", "GLi", "GLX", "VXR",
  ];
  if (/سانتافه|santa\s*fe/.test(m)) return ["Base", "SEL", "Limited", "Calligraphy"];
  if (/توسان|tucson/.test(m)) return ["SE", "SEL", "N Line", "Limited"];
  if (/سورنتو|sorento/.test(m)) return ["LX", "S", "EX", "SX", "X-Line"];
  if (/اسپورتیج|sportage/.test(m)) return ["LX", "EX", "SX", "X-Line"];
  if (/e کلاس|e-class|e\s*کلاس/.test(m)) return ["E200", "E300", "E350", "E450", "AMG E53"];
  if (/c کلاس|c-class|c\s*کلاس/.test(m)) return ["C180", "C200", "C300", "AMG C43", "AMG C63"];
  if (/s کلاس|s-class|s\s*کلاس/.test(m)) return ["S450", "S500", "S580", "Maybach", "AMG S63"];
  if (/glc/.test(m)) return ["GLC 200", "GLC 300", "GLC 43 AMG", "GLC 63 AMG"];
  if (/gle/.test(m)) return ["GLE 350", "GLE 450", "GLE 53 AMG", "GLE 63 AMG"];
  if (/x5/.test(m)) return ["xDrive40i", "xDrive50i", "M50i", "X5 M"];
  if (/x3/.test(m)) return ["sDrive30i", "xDrive30i", "M40i", "X3 M"];
  if (/سری ۵|series 5|5 series/.test(m)) return ["520i", "530i", "540i", "M550i", "M5"];
  if (/سری ۳|series 3|3 series/.test(m)) return ["320i", "330i", "340i", "M3"];
  if (/کایین|cayenne/.test(m)) return ["Base", "S", "GTS", "Turbo", "Turbo GT", "E-Hybrid"];
  if (/ماکان|macan/.test(m)) return ["Base", "S", "GTS", "Turbo"];
  if (/lx\b/.test(m)) return ["LX 570", "LX 600", "LX 600 F Sport", "LX 600 Ultra Luxury"];
  if (/gx\b/.test(m)) return ["GX 460", "GX 550", "GX 550 Overtrail"];
  if (/rx\b/.test(m)) return ["RX 350", "RX 350h", "RX 500h", "F Sport"];
  if (/رنج.?روور|range\s*rover/.test(m)) return ["SE", "HSE", "Autobiography", "SV", "First Edition"];
  if (/پاجرو|pajero/.test(m)) return ["GLS", "GLX", "Gold", "Full Option"];
  if (/موستانگ|mustang/.test(m)) return ["EcoBoost", "GT", "Mach 1", "Shelby GT500"];
  if (/تیگوان|tiguan/.test(m)) return ["Life", "Elegance", "R-Line"];
  // پیش‌فرض عمومی
  return ["Base", "Mid", "Full Option", "Sport", "Luxury"];
}

function resolveWizardTrims(brand: string, model: string): string[] {
  if (!model) return [];
  try {
    const fromDb = getTrimsForModel(brand, model);
    if (fromDb && fromDb.length > 0) return fromDb;
  } catch {
    /* ignore */
  }
  return getWizardTrimSuggestions(model);
}

/** انتخابگر شیت موبایل با جستجو و تایپ دستی (فقط زیر ۶۴۰px دیده می‌شود) */
function MobileSearchSheet({
  title,
  value,
  options,
  placeholder,
  searchPlaceholder,
  disabled = false,
  clearLabel,
  customLabel,
  labels,
  allowCustom = true,
  error = false,
  onChange,
}: {
  title: string;
  value: string;
  options: string[];
  placeholder: string;
  searchPlaceholder: string;
  disabled?: boolean;
  clearLabel?: string;
  /** برچسب نوع مقدار دستی (مثلاً «مدل» یا «تریم») */
  customLabel?: string;
  /** نمایش برچسب فارسی برای مقدارهای انگلیسی */
  labels?: Record<string, string>;
  /** اجازه ثبت مقدار دستی (پیش‌فرض: بله) */
  allowCustom?: boolean;
  /** حاشیه قرمز هنگام خطا */
  error?: boolean;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const close = () => {
    setOpen(false);
    setQ("");
  };
  const term = q.trim().toLowerCase();
  const lab = (o: string) => labels?.[o] ?? o;
  const list = term ? options.filter((o) => lab(o).toLowerCase().includes(term) || o.toLowerCase().includes(term)) : options;
  const hasExact = options.some((o) => lab(o).toLowerCase() === term || o.toLowerCase() === term);
  const pick = (v: string) => {
    onChange(v);
    close();
  };
  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between rounded-xl max-sm:rounded-2xl border border-[var(--line)] px-3.5 max-sm:px-4 py-2.5 max-sm:py-3.5 text-right text-[14px] font-semibold outline-none sm:focus:border-[var(--green)] ${
          disabled ? "bg-[var(--paper)]/60 opacity-70 cursor-not-allowed" : error ? "bg-[var(--red-pale)] !border-[var(--red-text)]" : "bg-[var(--paper)]"
        }`}
      >
        <span className={value ? "text-[var(--text)]" : "text-[var(--muted)]"}>{value ? lab(value) : placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`opacity-50 shrink-0 transition-transform ${open ? "sm:rotate-180" : ""}`}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40 max-sm:z-[115] max-sm:bg-black/40" onClick={close} />
          <div className="absolute top-full start-0 end-0 mt-1.5 z-50 flex max-h-[300px] flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-[0_12px_32px_rgba(20,23,28,0.12)] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-0 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
            <div className="shrink-0 border-b border-[var(--line)] bg-white p-2 max-sm:px-4 max-sm:pb-3 max-sm:pt-4">
              <div className="mb-3 hidden items-center justify-between px-1 max-sm:flex">
                <span className="text-[16px] font-extrabold text-[var(--text)]">{title}</span>
                <button type="button" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
              </div>
              <input
                type="text"
                value={q}
                autoFocus={!isMobileViewport()}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const v = q.trim();
                    if (allowCustom) {
                      if (v) pick(v);
                    } else if (list.length > 0 && v) {
                      pick(list[0]);
                    }
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg max-sm:rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 max-sm:px-3.5 py-2 max-sm:py-3 text-[13px] max-sm:text-[14px] outline-none focus:border-[var(--green)]"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-1 max-sm:py-0">
              {allowCustom && q.trim() && !hasExact && (
                <button
                  type="button"
                  onClick={() => pick(q.trim())}
                  className="w-full border-b border-[var(--line)] px-3.5 max-sm:px-5 py-2.5 max-sm:py-3.5 text-right text-[13.5px] max-sm:text-[15px] font-bold text-[var(--brass)]"
                >
                  ثبت «{q.trim()}»{customLabel ? ` به‌عنوان ${customLabel}` : ""}
                </button>
              )}
              {clearLabel && !term && (
                <button
                  type="button"
                  onClick={() => pick("")}
                  className={`w-full px-3.5 max-sm:px-5 py-2.5 max-sm:py-3.5 text-right text-[13.5px] max-sm:text-[15px] font-semibold ${
                    !value ? "bg-[var(--green-pale)] text-[var(--green)]" : "text-[var(--muted)] hover:bg-[var(--paper)]"
                  }`}
                >
                  {clearLabel}
                </button>
              )}
              {list.map((o) => {
                const on = value === o;
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => pick(o)}
                    className={`flex w-full items-center justify-between px-3.5 max-sm:px-5 py-2.5 max-sm:py-3.5 text-right text-[13.5px] max-sm:text-[15px] font-semibold ${
                      on ? "bg-[var(--green-pale)] text-[var(--green)]" : "text-[var(--text)] hover:bg-[var(--paper)]"
                    }`}
                  >
                    <span>{lab(o)}</span>
                    {on && <CheckIcon className="shrink-0" />}
                  </button>
                );
              })}
              {list.length === 0 && (
                <p className="px-5 py-6 text-center text-[13px] text-[var(--muted)]">{allowCustom ? "گزینه‌ای نیست — بالا تایپ کنید" : "گزینه‌ای پیدا نشد"}</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** گالری نرم موبایل: اسکرول افقی با snap — فقط زیر ۶۴۰px دیده می‌شود */
function MobilePhotoScroller({
  images,
  alt,
  onImageClick,
  priority = false,
}: {
  images: string[];
  alt: string;
  onImageClick?: (index: number) => void;
  /** فقط برای عکس اول کارت‌های بالای صفحه — بقیه lazy */
  priority?: boolean;
}) {
  const [cur, setCur] = useState(0);
  /** فقط عکس‌های نزدیک به عکس فعلی بارگذاری می‌شوند (سبک‌تر برای موبایل) */
  const [loadedUpTo, setLoadedUpTo] = useState(2);
  const raf = useRef<number | null>(null);
  const total = images.length;
  const onScroll = (e: ReactUIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      if (!el.clientWidth) return;
      const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
      const next = Math.min(Math.max(i, 0), total - 1);
      setCur((p) => (p === next ? p : next));
      setLoadedUpTo((m) => (next + 2 > m ? next + 2 : m));
    });
  };
  if (!total) return null;
  return (
    <>
      <div
        onScroll={onScroll}
        className="hidden max-sm:flex absolute inset-0 z-[2] overflow-x-auto snap-x snap-mandatory overscroll-x-contain bg-[#EEF0F3] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) =>
          i < loadedUpTo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={src}
              alt={alt}
              draggable={false}
              loading={priority && i === 0 ? "eager" : "lazy"}
              decoding="async"
              onClick={onImageClick ? () => onImageClick(i) : undefined}
              className="shrink-0 w-full h-full object-cover object-center snap-center snap-always select-none"
            />
          ) : (
            <div key={i} className="shrink-0 w-full h-full snap-center snap-always" />
          )
        )}
      </div>
      {total > 1 && (
        <>
          <span className="hidden max-sm:inline-flex absolute bottom-3 start-3 z-[3] items-center bg-black/55 text-white text-[11px] font-bold px-2.5 py-1 rounded-full pointer-events-none">
            {toPersianDigits(total)}/{toPersianDigits(cur + 1)}
          </span>
          <div className="hidden max-sm:flex absolute bottom-3 inset-x-0 z-[3] justify-center gap-1.5 pointer-events-none">
            {images.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  i === cur ? "w-5 bg-white" : "w-1.5 bg-white/55"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** ورودی قیمت فیلتر — تایپ با state محلی (سریع)، ثبت در state اصلی هنگام خروج/Enter */
function PriceFilterInput({
  value,
  onCommit,
  placeholder,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);

  const clean = (raw: string) =>
    toEnglishDigits(raw).replace(/\D/g, "").slice(0, 12);

  const commit = () => {
    const digits = clean(local);
    let out = "";
    if (digits) {
      const n = Number(digits);
      if (n > 0) out = n > 500_000_000_000 ? "500000000000" : String(n);
    }
    setLocal(out);
    onCommit(out);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      dir="ltr"
      maxLength={20}
      value={formatPriceInput(local)}
      onChange={(e) => setLocal(clean(e.target.value))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
      placeholder={placeholder}
      className="w-full max-sm:placeholder:text-[13.5px] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] bg-white text-left min-h-[44px]"
    />
  );
}

/** ورودی متن موبایل — تایپ روی state محلی (روان)، ثبت در فرم با تأخیر کوتاه یا هنگام خروج */
function MobileTextInput({
  value,
  onCommit,
  sanitize,
  placeholder,
  maxLength,
  className,
}: {
  value: string;
  onCommit: (v: string) => void;
  sanitize: (v: string) => string;
  placeholder?: string;
  maxLength?: number;
  className: string;
}) {
  const [local, setLocal] = useState(value);
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!focused) setLocal(value);
  }, [value, focused]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  const commit = (v: string) => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    onCommit(v);
  };
  return (
    <input
      type="text"
      value={local}
      onChange={(e) => {
        const v = sanitize(e.target.value);
        setLocal(v);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(v), 400);
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit(local);
      }}
      placeholder={placeholder}
      maxLength={maxLength}
      className={className}
    />
  );
}

/** انتخاب چندگانه به‌صورت شیت پایین — فقط برای موبایل */
function MobileMultiSheet({
  title,
  placeholder,
  searchPlaceholder,
  allLabel,
  options,
  values,
  onToggle,
  onClear,
}: {
  title: string;
  placeholder: string;
  searchPlaceholder: string;
  allLabel: string;
  options: string[];
  values: string[];
  onToggle: (v: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const close = () => {
    setOpen(false);
    setQ("");
  };
  const term = q.trim().toLowerCase();
  const list = term ? options.filter((o) => o.toLowerCase().includes(term)) : options;
  const label =
    values.length === 0
      ? placeholder
      : values.length === 1
        ? values[0]
        : values.length === 2
          ? `${values[0]} و ${values[1]}`
          : `${values[0]} و ${toPersianDigits(values.length - 1)} برند دیگر`;
  const box = (on: boolean) =>
    `w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
      on ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
    }`;
  const tick = (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <path d="M5 12l5 5L19 7" />
    </svg>
  );
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between rounded-2xl border border-[var(--line)] bg-[#FAF7F2] px-4 py-3.5 text-right text-[14px] font-semibold outline-none"
      >
        <span className={values.length ? "text-[var(--text)]" : "text-[var(--muted)]"}>{label}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[115] bg-black/40" onClick={close} />
          <div className="fixed inset-x-0 bottom-0 z-[120] flex max-h-[72vh] flex-col overflow-hidden rounded-t-[26px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_48px_rgba(0,0,0,0.28)] animate-[fzSheetUp_.22s_ease-out]">
            <div className="shrink-0 border-b border-[var(--line)] bg-white px-4 pb-3 pt-4">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-[16px] font-extrabold text-[var(--text)]">{title}</span>
                <button type="button" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
              </div>
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3.5 py-3 text-[14px] outline-none focus:border-[var(--green)]"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!term && (
                <button
                  type="button"
                  onClick={onClear}
                  className={`w-full flex items-center gap-2 px-5 py-3.5 text-right text-[15px] font-semibold ${
                    values.length === 0 ? "bg-[var(--green-pale)] text-[var(--green)]" : "text-[var(--text)]"
                  }`}
                >
                  <span className={box(values.length === 0)}>{values.length === 0 && tick}</span>
                  {allLabel}
                </button>
              )}
              {list.map((o) => {
                const on = values.includes(o);
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => onToggle(o)}
                    className={`w-full flex items-center gap-2 px-5 py-3.5 text-right text-[15px] font-semibold ${
                      on ? "text-[var(--green)]" : "text-[var(--text)]"
                    }`}
                  >
                    <span className={box(on)}>{on && tick}</span>
                    {o}
                  </button>
                );
              })}
              {list.length === 0 && (
                <p className="px-5 py-6 text-center text-[13px] text-[var(--muted)]">برندی پیدا نشد</p>
              )}
            </div>
            <div className="shrink-0 flex gap-2 border-t border-[var(--line)] bg-white p-3">
              {values.length > 0 && (
                <button
                  type="button"
                  onClick={onClear}
                  className="flex-1 rounded-xl border border-[var(--line)] py-3 text-[14px] font-bold text-[var(--muted)] active:scale-[0.99]"
                >
                  پاک کردن
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="flex-1 rounded-xl bg-[var(--green)] py-3 text-[14px] font-extrabold text-white active:scale-[0.99]"
              >
                {values.length > 0 ? `تأیید (${toPersianDigits(values.length)})` : "بستن"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** ورودی بودجه فرم سفارش — فقط موبایل؛ تایپ روی state محلی، ثبت در فرم هنگام خروج */
function MobileBudgetInput({
  value,
  onCommit,
  placeholder,
  className,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder: string;
  className: string;
}) {
  const [local, setLocal] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setLocal(value);
  }, [value, focused]);

  const clean = (raw: string) =>
    toEnglishDigits(raw).replace(/\D/g, "").slice(0, 12);

  const commit = () => {
    const digits = clean(local);
    let out = "";
    if (digits) {
      const n = Number(digits);
      if (n > 0) out = n > 500_000_000_000 ? "500000000000" : String(n);
    }
    setLocal(out);
    onCommit(out);
  };

  const toman = Number(local) > 0 ? Number(local) : 0;

  return (
    <>
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        maxLength={18}
        value={formatPriceInput(local)}
        onChange={(e) => setLocal(clean(e.target.value))}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        placeholder={placeholder}
        className={className}
      />
      {toman > 0 && (
        <p className="text-[12.5px] font-semibold text-[var(--text)] mt-1.5 text-right">
          ({toPersianDigits(tomanToAed(toman, loadAedToToman()).toLocaleString("en-US"))} درهم)
        </p>
      )}
    </>
  );
}

/** نمایش تمام‌صفحه عکس در موبایل: پس‌زمینه مشکی، شمارنده چپ‌بالا، بستن راست‌بالا، سوایپ بین عکس‌ها */
function MobileLightbox({
  images,
  startIndex,
  alt,
  onClose,
}: {
  images: string[];
  startIndex: number;
  alt: string;
  onClose: () => void;
}) {
  const total = images.length;
  const ref = useRef<HTMLDivElement>(null);
  const raf = useRef<number | null>(null);
  const [cur, setCur] = useState(Math.min(Math.max(startIndex, 0), total - 1));

  useEffect(() => {
    const el = ref.current;
    if (el) {
      const rtl = getComputedStyle(el).direction === "rtl";
      el.scrollLeft = (rtl ? -1 : 1) * cur * el.clientWidth;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScroll = (e: ReactUIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      if (!el.clientWidth) return;
      const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
      const next = Math.min(Math.max(i, 0), total - 1);
      setCur((p) => (p === next ? p : next));
    });
  };

  return (
    <div className="hidden max-sm:block fixed inset-0 z-[100] bg-black">
      <div
        ref={ref}
        onScroll={onScroll}
        className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) => (
          <div
            key={i}
            onClick={onClose}
            className="shrink-0 w-full h-full snap-center snap-always flex items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              draggable={false}
              decoding="async"
              onClick={(e) => e.stopPropagation()}
              className="w-full h-auto max-h-full object-contain select-none"
            />
          </div>
        ))}
      </div>

      <span
        dir="ltr"
        className="absolute z-10 left-4 text-white text-[15px] font-bold tabular-nums pointer-events-none"
        style={{ top: "max(1.25rem, env(safe-area-inset-top))" }}
      >
        {toPersianDigits(total)} / {toPersianDigits(cur + 1)}
      </span>

      <button
        type="button"
        onClick={onClose}
        aria-label="بستن"
        className="absolute z-10 right-4 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center active:scale-95 transition-transform"
        style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

/** تعداد ردیف‌های مشخصات فنی که در موبایل قبل از «نمایش بیشتر» دیده می‌شود */
const TECH_COLLAPSED = 4;

/** آیا عرض صفحه موبایل است؟ (فقط برای بهینه‌سازی‌های مخصوص موبایل) */
const isMobileViewport = () =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;

/** اسلایدر بودجه موبایل — state محلی (روان)، ثبت در والد با تأخیر/هنگام رها کردن */
function MobileBudgetSlider({
  value,
  min,
  max,
  step,
  aedRate,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  aedRate: number;
  onCommit: (v: number) => void;
}) {
  const [local, setLocal] = useState(value);
  const dragging = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!dragging.current) setLocal(value);
  }, [value]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const flush = (v: number) => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    onCommit(v);
  };

  const clamped = Math.min(max, Math.max(min, local || min));
  const pct = ((clamped - min) / (max - min)) * 100;

  return (
    <div className="hidden max-sm:block">
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .budget-aed-slider-m{touch-action:pan-y}
        .budget-aed-slider-m::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:28px;height:28px;border-radius:50%;background:var(--green);border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.2);cursor:pointer}
        .budget-aed-slider-m::-moz-range-thumb{width:28px;height:28px;border-radius:50%;background:var(--green);border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.2);cursor:pointer}
      `,
        }}
      />
      <div className="mt-3.5 text-center">
        <span className="font-extrabold text-[34px] text-[var(--text)] tracking-tight leading-none">
          {fmt(local)}
        </span>
        <span className="text-[13.5px] font-bold text-[var(--muted)] mr-2">تومان</span>
      </div>
      <p className="text-center text-[11.5px] text-[var(--muted)] mt-1.5">
        حدود {fmt(Math.round(local / (aedRate || DEFAULT_AED_TO_TOMAN)))} درهم
      </p>
      <div className="mt-3 px-0.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          onPointerDown={() => {
            dragging.current = true;
          }}
          onPointerUp={() => {
            dragging.current = false;
            flush(clamped);
          }}
          onPointerCancel={() => {
            dragging.current = false;
            flush(clamped);
          }}
          onChange={(e) => {
            const v = Number(e.target.value);
            setLocal(v);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => flush(v), 250);
          }}
          className="budget-aed-slider-m w-full h-3 rounded-full appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to left, var(--green) 0%, var(--green) ${pct}%, #e5e0d6 ${pct}%, #e5e0d6 100%)`,
          }}
        />
        <div className="flex justify-between mt-1.5 text-[11px] font-semibold text-[var(--muted)]">
          <span>{fmt(min)}</span>
          <span>{fmt(max)}</span>
        </div>
      </div>
    </div>
  );
}

/* ========== لیست مشترک سفارش‌های امارات (همه‌جا یکسان) ========== */
type UoStatus = "new" | "searching" | "found" | "rejected";

type UoOrder = {
  id: string;
  title: string;
  status: UoStatus;
  date: string;
  createdAt?: string;
  orderType?: "existing" | "custom" | "budget";
  phone?: string;
  name?: string;
  brand?: string;
  model?: string;
  year?: string;
  yearFrom?: string;
  km?: string;
  zone?: string;
  sourceCountry?: string;
  carId?: string;
  sourceListingId?: string;
  rejectedReason?: string;
  carSnapshot?: {
    year?: number;
    km?: number;
    priceAed?: number;
    priceUsd?: number;
    currency?: "AED" | "USD";
  };
  buyerAcceptedOfferId?: string;
  rejectedOfferIds?: string[];
  importCostEstimate?: string;
  isDealerOrder?: boolean;
  dealerUsername?: string;
  dealerExhibitionName?: string;
  dealerSessionPhone?: string;
};

type UoCar = {
  id: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  km: number;
  city: string;
  country: string;
  tag: string;
  body: string;
  images?: string[];
  description?: string;
  color?: string;
  sellerListing?: boolean;
  currency?: "AED" | "USD";
};

const UO_KEY = "freezzle_uae_orders";
const UO_RATES_KEY = "freezzle_exchange_rates_v2";
const UO_DEFAULT_AED_TO_TOMAN = 53_000;
const UO_SCROLL_KEY = "freezzle_orders_scroll";

function uoLoadAedRate(): number {
  if (typeof window === "undefined") return UO_DEFAULT_AED_TO_TOMAN;
  try {
    const raw = localStorage.getItem(UO_RATES_KEY);
    if (!raw) return UO_DEFAULT_AED_TO_TOMAN;
    const n = Number((JSON.parse(raw) as { aed?: number })?.aed);
    return Number.isFinite(n) && n > 0 ? n : UO_DEFAULT_AED_TO_TOMAN;
  } catch {
    return UO_DEFAULT_AED_TO_TOMAN;
  }
}

const uoFa = (n: number | string) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const uoEn = (s: string) =>
  s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
const uoFmt = (n: number) => uoFa(Number(n || 0).toLocaleString("en-US"));

function uoNormPhone(phone: string): string {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("98") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("9") && d.length === 10) d = "0" + d;
  return d;
}

function uoLoadAll(): UoOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(UO_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function uoLoadOrders(phoneHint?: string | null): UoOrder[] {
  const all = uoLoadAll();
  try {
    const d = getStoredDealer();
    if (d && d.status === "approved") {
      const uname = (d.username || "").trim().toLowerCase();
      const phones = new Set(
        [
          d.mobile,
          d.sessionPhone,
          ...(d.employees || []).map((e) => e.phone),
          phoneHint || "",
        ]
          .filter(Boolean)
          .map((p) => uoNormPhone(p as string))
          .filter(Boolean)
      );
      return all.filter((o) => {
        if (uname && o.dealerUsername && o.dealerUsername.toLowerCase() === uname)
          return true;
        const op = uoNormPhone(o.phone || "");
        if (op && phones.has(op)) return true;
        const sp = uoNormPhone(o.dealerSessionPhone || "");
        return !!(sp && phones.has(sp));
      });
    }
  } catch {
    /* ignore */
  }
  const p = uoNormPhone(phoneHint || getStoredPhone() || "");
  if (!p) return [];
  return all.filter((o) => uoNormPhone(o.phone || "") === p);
}

const UO_GONE_MSG =
  "متأسفانه این خودرو به فروش رسیده است. می‌توانید از سایر آگهی‌های موجود یا ثبت سفارش اختصاصی استفاده کنید.";

const uoStatusStyle: Record<string, string> = {
  new: "bg-[#EAF1FB] text-[#2D6FC4]",
  searching: "bg-[var(--brass-pale)] text-[var(--brass)]",
  found: "bg-[var(--green-pale)] text-[var(--green)]",
  rejected: "bg-[var(--red-pale)] text-[var(--red-text)]",
};
const uoStatusShort: Record<string, string> = {
  all: "همه",
  new: "ثبت شد",
  searching: "در حال جستجو",
  found: "مشاهده درخواست",
  rejected: "فروش رفته",
};
const uoStatusLabel: Record<string, string> = {
  new: "ثبت شد",
  searching: "در حال جستجو",
  found: "مشاهده درخواست",
  rejected: "فروش رفته است",
};
const uoOrderTypeLabel = (t?: UoOrder["orderType"]) =>
  t === "existing"
    ? "خودروی موجود"
    : t === "budget"
      ? "بر اساس بودجه"
      : "سفارش اختصاصی";

const uoStatusLabelFor = (o: UoOrder) => {
  if (o.orderType === "existing" || o.carId) {
    return o.status === "rejected" ? "فروش رفته است" : "ثبت شد";
  }
  return uoStatusLabel[o.status] || o.status;
};

function UoChipIcon({ name }: { name: "year" | "km" | "color" | "place" }) {
  const p = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "shrink-0 text-[var(--muted)]",
    "aria-hidden": true,
  };
  switch (name) {
    case "year":
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "km":
      return (
        <svg {...p}>
          <path d="M4 15a8 8 0 1 1 16 0" />
          <path d="M12 15l3-4" />
        </svg>
      );
    case "color":
      return (
        <svg {...p}>
          <path d="M12 3a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A3.6 3.6 0 0 0 21 8.8C21 5.6 17 3 12 3z" />
          <circle cx="7.5" cy="11" r="1" />
          <circle cx="10" cy="7" r="1" />
          <circle cx="15" cy="7" r="1" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
  }
}

function UaeOrdersList({
  phone,
  onViewCar,
  onBrowse,
  onNewOrder,
  hideEmptyCta,
}: {
  phone?: string | null;
  onViewCar?: (car: UoCar, listingId?: string) => void;
  onBrowse?: () => void;
  onNewOrder?: () => void;
  hideEmptyCta?: boolean;
}) {
  const [orders, setOrders] = useState<UoOrder[]>([]);
  const [liveIds, setLiveIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<"all" | UoStatus>("all");
  const router = useRouter();
  const [aedRate, setAedRate] = useState(UO_DEFAULT_AED_TO_TOMAN);

  useEffect(() => {
    const load = () => setAedRate(uoLoadAedRate());
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === UO_RATES_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let saved: { y?: number; t?: number } | null = null;
    try {
      const raw = sessionStorage.getItem(UO_SCROLL_KEY);
      if (raw) saved = JSON.parse(raw);
      sessionStorage.removeItem(UO_SCROLL_KEY);
    } catch {
      saved = null;
    }
    if (!saved || typeof saved.y !== "number") return;
    if (Date.now() - (saved.t || 0) > 30 * 60 * 1000) return;
    const y = saved.y;
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    const apply = () => {
      html.style.scrollBehavior = "auto";
      window.scrollTo(0, y);
    };
    const timers = [0, 80, 250, 600].map((ms) => window.setTimeout(apply, ms));
    timers.push(
      window.setTimeout(() => {
        html.style.scrollBehavior = prev;
      }, 700)
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [loaded]);

  const refresh = useCallback(() => {
    setOrders(uoLoadOrders(phone));
    try {
      setLiveIds(new Set(getApprovedGulfListings().map((l) => l.id)));
    } catch {
      setLiveIds(new Set());
    }
    setLoaded(true);
  }, [phone]);

  useEffect(() => {
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === UO_KEY ||
        e.key === "freezzle_gulf_demands" ||
        e.key === "freezzle_gulf_seller_listings"
      )
        refresh();
    };
    window.addEventListener("freezzle-orders-store", refresh);
    window.addEventListener("freezzle-gulf-store", refresh);
    window.addEventListener("freezzle-auth", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("freezzle-orders-store", refresh);
      window.removeEventListener("freezzle-gulf-store", refresh);
      window.removeEventListener("freezzle-auth", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  const isGone = useCallback(
    (o: UoOrder) =>
      loaded &&
      !!o.carId &&
      (o.orderType === "existing" || !!o.sourceListingId) &&
      !liveIds.has(o.carId),
    [loaded, liveIds]
  );

  const eff = useMemo<UoOrder[]>(
    () =>
      orders.map((o) =>
        isGone(o) && o.status !== "rejected"
          ? {
              ...o,
              status: "rejected" as const,
              rejectedReason: o.rejectedReason || UO_GONE_MSG,
            }
          : o
      ),
    [orders, isGone]
  );

  const aed = (n: number) => uoFmt(n).replace(/,/g, "٬");
  const toman = (n: number) => aed(Math.round((Number(n) || 0) * aedRate));


  const visible = filter === "all" ? eff : eff.filter((o) => o.status === filter);

  const carBtnCls =
    "w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:border-[var(--muted)] py-2.5 text-[13px] font-bold text-[var(--ink)] transition-colors";

  const Chevron = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );

  if (eff.length === 0) {
    const btn =
      "inline-flex items-center gap-2 bg-[var(--ink)] text-white font-bold text-[13.5px] px-6 py-3 rounded-xl hover:bg-black transition-colors";
    return (
      <div className="bg-white border border-[var(--line)] rounded-2xl p-12 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[var(--paper)] flex items-center justify-center text-[var(--muted)]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        </div>
        <p className="text-[var(--muted)] text-[14px] mb-2">هنوز سفارشی ثبت نشده</p>
        <p className={`text-[12.5px] text-[var(--muted)] ${hideEmptyCta ? "" : "mb-5"}`}>
          هم‌زمان می‌توانید چند سفارش برای مدل‌ها یا مشتریان مختلف ثبت کنید.
        </p>
        {!hideEmptyCta &&
          (onNewOrder ? (
            <button onClick={onNewOrder} className={btn}>
              ثبت اولین سفارش
            </button>
          ) : (
            <Link href="/order" className={btn}>
              ثبت اولین سفارش
            </Link>
          ))}
      </div>
    );
  }

  return (
    <>
      <div className="flex gap-2 mb-6 sm:flex-wrap sm:justify-center max-sm:overflow-x-auto max-sm:-mx-1 max-sm:px-1 max-sm:pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(["all", "new", "searching", "found", "rejected"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`shrink-0 px-3.5 py-2 max-sm:min-h-[40px] rounded-full text-[12.5px] font-semibold border transition-colors whitespace-nowrap ${
              filter === s
                ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                : "bg-white text-[var(--muted)] border-[var(--line)] hover:border-[var(--muted)]"
            }`}
          >
            {uoStatusShort[s]}
            <span className="mr-1 opacity-60 tabular-nums">
              ({uoFa(s === "all" ? eff.length : eff.filter((x) => x.status === s).length)})
            </span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-[var(--line)] rounded-2xl p-10 text-center">
          <p className="text-[var(--muted)] text-[13.5px]">سفارشی با این وضعیت پیدا نشد</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => {
            const gone = isGone(o);
            const offers: BuyerVisibleGulfResponse[] = (() => {
              try {
                return getApprovedResponsesForOrder(o.id).filter(
                  (r) => r.action === "found" && r.foundCar
                );
              } catch {
                return [];
              }
            })();

            let dateParts: { d: string; t: string } | null = null;
            if (o.createdAt) {
              try {
                const dt = new Date(o.createdAt);
                if (!Number.isNaN(dt.getTime())) {
                  const parts = new Intl.DateTimeFormat("fa-IR", {
                    timeZone: "Asia/Tehran",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  }).formatToParts(dt);
                  const g = (t: string) => parts.find((x) => x.type === t)?.value || "";
                  dateParts = {
                    d: `${g("year")}/${g("month")}/${g("day")}`,
                    t: `${g("hour")}:${g("minute")}`,
                  };
                }
              } catch {
                /* ignore */
              }
            }

            const infoRows: { k: string; v: string; ltr?: boolean }[] = [
              { k: "نوع سفارش", v: uoOrderTypeLabel(o.orderType) },
              { k: "تاریخ ثبت", v: o.date || "—" },
              ...(o.isDealerOrder || o.dealerUsername
                ? [{ k: "به نام", v: o.dealerExhibitionName || "نمایشگاه" }]
                : []),
              { k: "نام", v: o.name || "—" },
              { k: "شماره تماس", v: o.phone ? uoFa(o.phone) : "—", ltr: true },
              { k: "منطقه مقصد", v: o.zone || "ثبت نشده" },
            ];

            const isExisting = o.orderType === "existing" || !!o.carId;

            return (
              <article
                key={o.id}
                className="bg-white border border-[var(--line)] rounded-2xl px-4 py-4 sm:px-5 sm:py-5 hover:border-[var(--muted)]/40 transition-colors"
              >
                <h3 className="font-extrabold text-[15.5px] text-[var(--text)] leading-7">
                  <bdi>{o.title || "سفارش"}</bdi>
                </h3>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                    کد پیگیری
                    <bdi dir="ltr" className="font-bold text-[var(--text)] tabular-nums tracking-wide">
                      {o.id}
                    </bdi>
                  </span>
                  <span
                    className={`text-[11.5px] font-bold px-3 py-1.5 rounded-full whitespace-nowrap ${
                      uoStatusStyle[o.status] || "bg-[var(--paper)] text-[var(--muted)]"
                    }`}
                  >
                    {uoStatusLabelFor(o)}
                  </span>
                </div>

                {o.status === "rejected" && (
                  <div className="mt-3 rounded-xl border border-[var(--red-text)]/20 bg-[var(--red-pale)] px-3.5 py-3 text-[13px] leading-6 text-[var(--red-text)]">
                    {o.rejectedReason ||
                      (isExisting
                        ? "متأسفانه این خودرو به فروش رسیده است."
                        : "درخواست شما رد شده است.")}
                  </div>
                )}

                <dl className="mt-3.5 border-t border-[var(--line)] sm:grid sm:grid-cols-2 sm:gap-x-8">
                  {infoRows.map((r) => (
                    <div
                      key={r.k}
                      className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--line)]/70 text-[13px] last:border-b-0"
                    >
                      <dt className="text-[var(--muted)] shrink-0">{r.k}</dt>
                      <dd
                        dir={r.ltr ? "ltr" : undefined}
                        className="font-semibold text-[var(--text)] text-left min-w-0 break-words"
                      >
                        {r.k === "تاریخ ثبت" && dateParts ? (
                          <>
                            <span dir="ltr" className="inline-block">{dateParts.d}</span>
                            <span className="mx-1.5 font-medium text-[var(--muted)]">ساعت</span>
                            <span dir="ltr" className="inline-block">{dateParts.t}</span>
                          </>
                        ) : (
                          r.v
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                {gone && (
                  <div className="mt-3.5 space-y-2">
                    {o.carSnapshot && (
                      <p className="text-[12px] text-[var(--muted)]">
                        {[
                          o.carSnapshot.year ? uoFa(o.carSnapshot.year) : "",
                          o.carSnapshot.km != null
                            ? o.carSnapshot.km === 0
                              ? "صفر کیلومتر"
                              : `${uoFmt(o.carSnapshot.km)} کیلومتر`
                            : "",
                          o.carSnapshot.currency === "USD" && o.carSnapshot.priceUsd
                            ? `${uoFmt(o.carSnapshot.priceUsd)} دلار`
                            : o.carSnapshot.priceAed
                              ? `${uoFmt(o.carSnapshot.priceAed)} درهم`
                              : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] py-2.5 text-[13px] font-bold text-[var(--muted)] opacity-70 cursor-not-allowed"
                    >
                      این آگهی دیگر موجود نیست
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      {onBrowse ? (
                        <button
                          type="button"
                          onClick={onBrowse}
                          className="rounded-xl border border-[var(--line)] bg-white py-2.5 text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)]"
                        >
                          خودروهای مشابه
                        </button>
                      ) : (
                        <Link
                          href="/order?view=browse"
                          className="text-center rounded-xl border border-[var(--line)] bg-white py-2.5 text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)]"
                        >
                          خودروهای مشابه
                        </Link>
                      )}
                      {onNewOrder ? (
                        <button
                          type="button"
                          onClick={onNewOrder}
                          className="rounded-xl bg-[var(--ink)] py-2.5 text-[12.5px] font-bold text-white hover:bg-black"
                        >
                          ثبت سفارش اختصاصی
                        </button>
                      ) : (
                        <Link
                          href="/order"
                          className="text-center rounded-xl bg-[var(--ink)] py-2.5 text-[12.5px] font-bold text-white hover:bg-black"
                        >
                          ثبت سفارش اختصاصی
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {isExisting && !gone && (
                  <div className="mt-3.5">
                    {onViewCar ? (
                      <button
                        type="button"
                        onClick={() => {
                          const year =
                            Number(uoEn(String(o.year || o.yearFrom || "")).replace(/\D/g, "")) ||
                            new Date().getFullYear();
                          const parts = (o.title || "")
                            .replace(/\s*·\s*/g, " ")
                            .trim()
                            .split(/\s+/);
                          onViewCar(
                            {
                              id: o.carId || `order-${o.id}`,
                              brand: o.brand || parts[0] || "خودرو",
                              model: o.model || parts.slice(1).join(" ") || "",
                              year,
                              price: 0,
                              km: Number(uoEn(String(o.km || "0")).replace(/\D/g, "")) || 0,
                              city: "",
                              country: o.sourceCountry || "امارات",
                              tag: "سفارش ثبت‌شده",
                              body: "",
                              sellerListing: false,
                              currency: "AED",
                            },
                            o.carId
                          );
                        }}
                        className={carBtnCls}
                      >
                        مشاهده خودرو {Chevron}
                      </button>
                    ) : (
                      <Link href="/order?view=myorders" className={carBtnCls}>
                        مشاهده خودرو {Chevron}
                      </Link>
                    )}
                  </div>
                )}

                {offers.length > 0 && (
                  <section className="mt-3 rounded-xl border border-[var(--brass)]/25 bg-[var(--brass-pale)]/50 p-2.5">
                    <header className="flex items-center gap-2.5 mb-2 px-0.5">
                      <span className="w-8 h-8 rounded-lg bg-[var(--brass)] text-white flex items-center justify-center shrink-0">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z" />
                          <path d="M9 12l2 2 4-4" />
                        </svg>
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-[13px] font-extrabold text-[var(--text)] leading-5">
                          خودروهای پیشنهادی برای سفارش شما
                        </h4>
                        <p className="text-[11.5px] text-[var(--muted)] leading-5">
                          این خودروها بررسی شده و برای سفارش شما تأیید شده‌اند
                        </p>
                      </div>
                      <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-white border border-[var(--brass)]/30 text-[var(--brass)] text-[12px] font-extrabold flex items-center justify-center tabular-nums shrink-0">
                        {uoFa(offers.length)}
                      </span>
                    </header>

                    <div className="space-y-2">
                      {offers.map((offer, idx) => {
                        const car = offer.foundCar!;
                        const accepted = o.buyerAcceptedOfferId === offer.id;
                        const chips: { icon: "year" | "km" | "color" | "place"; text: string }[] = [
                          { icon: "year" as const, text: car.year ? uoFa(car.year) : "" },
                          {
                            icon: "km" as const,
                            text: car.km === 0 ? "صفر کیلومتر" : `${aed(car.km)} کیلومتر`,
                          },
                          { icon: "color" as const, text: car.color ? `رنگ ${car.color}` : "" },
                          {
                            icon: "place" as const,
                            text: [car.country, car.city].filter(Boolean).join("، "),
                          },
                        ].filter((c) => c.text);
                        const desc = car.description || offer.message;
                        const isRej = (o.rejectedOfferIds || []).includes(offer.id) && !accepted;
                        const lockedByOther = !!o.buyerAcceptedOfferId && !accepted;
                        return (
                          <div
                            key={offer.id}
                            className={`bg-white rounded-xl border overflow-hidden flex flex-col sm:flex-row gap-3 p-3 ${
                              accepted
                                ? "border-[var(--green)] ring-1 ring-[var(--green)]/30"
                                : "border-[var(--line)]"
                            } ${isRej || lockedByOther ? "opacity-60" : ""}`}
                          >
                            <div className="relative h-28 w-full sm:w-36 shrink-0 rounded-lg overflow-hidden bg-[var(--ink)]">
                              {car.images?.[0] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={car.images[0]}
                                  alt={`${car.brand} ${car.model}`}
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                              ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-[12px] text-white/40">
                                  بدون تصویر
                                </div>
                              )}
                              <span className="absolute top-2 start-2 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-[var(--brass)] text-white shadow-md ring-2 ring-white/90">
                                پیشنهاد {uoFa(idx + 1)}
                              </span>
                            </div>

                            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h5 className="font-extrabold text-[13.5px] text-[var(--text)] leading-6 min-w-0">
                                  <bdi>
                                    {car.brand} {car.model}
                                  </bdi>
                                </h5>
                                {accepted && (
                                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--green-pale)] border border-[var(--green)]/30 text-[var(--green)] text-[11.5px] font-bold whitespace-nowrap">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M20 6L9 17l-5-5" />
                                    </svg>
                                    تأیید شد
                                  </span>
                                )}
                                {isRej && (
                                  <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--red-pale)] border border-[var(--red-text)]/25 text-[var(--red-text)] text-[11.5px] font-bold whitespace-nowrap">
                                    رد شد
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-1">
                                {chips.map((c) => (
                                  <span
                                    key={c.icon}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[11px] font-medium text-[var(--text)]"
                                  >
                                    <UoChipIcon name={c.icon} />
                                    {c.text}
                                  </span>
                                ))}
                              </div>

                              {desc && (
                                <p className="text-[12px] text-[var(--muted)] leading-5 line-clamp-1">
                                  {desc}
                                </p>
                              )}

                              {accepted && !o.importCostEstimate && (
                                <div className="rounded-lg bg-[var(--green-pale)]/60 border border-[var(--green)]/25 px-3 py-2 text-[12.5px] leading-6 text-[var(--text)]">
                                  تأیید اولیه شما ثبت شد. کارشناس فری‌زل در اولین فرصت برای هماهنگی مراحل بعدی با شما تماس می‌گیرد.
                                </div>
                              )}
                              {accepted && o.importCostEstimate && (
                                <div className="rounded-lg bg-[var(--green-pale)]/60 border border-[var(--green)]/25 px-3 py-2 text-[12.5px] text-[var(--text)]">
                                  برآورد هزینه فری‌زل:{" "}
                                  <span className="font-bold">{o.importCostEstimate}</span>
                                </div>
                              )}

                              <div className="mt-auto pt-2 border-t border-dashed border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="text-[10.5px] font-medium text-[var(--muted)]">
                                    قیمت پیشنهادی
                                  </div>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-[15px] font-extrabold text-[var(--brass)] tabular-nums leading-tight">
                                      {toman(car.priceAed)}
                                    </span>
                                    <span className="text-[11px] font-semibold text-[var(--muted)]">
                                      تومان
                                    </span>
                                  </div>
                                  <div dir="rtl" className="text-[11px] text-[var(--muted)] tabular-nums">
                                    ({aed(car.priceAed)} درهم)
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5 max-sm:w-full">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const payload: UoCar = {
                                        id: `offer-${offer.id}`,
                                        brand: car.brand,
                                        model: car.model,
                                        year: car.year,
                                        price: car.priceAed,
                                        km: car.km,
                                        city: car.city || "",
                                        country: car.country || "",
                                        tag: "پیشنهاد تأییدشده",
                                        body: car.body || "",
                                        images: car.images || [],
                                        description: car.description || offer.message,
                                        color: car.color,
                                      };
                                      if (onViewCar) {
                                        onViewCar(payload);
                                        return;
                                      }
                                      const save = (c: UoCar) =>
                                        sessionStorage.setItem(
                                          "freezzle_open_offer",
                                          JSON.stringify({ orderId: o.id, offerId: offer.id, car: c })
                                        );
                                      try {
                                        save(payload);
                                      } catch {
                                        try {
                                          save({ ...payload, images: [] });
                                        } catch {
                                          /* ignore */
                                        }
                                      }
                                      try {
                                        sessionStorage.setItem(
                                          UO_SCROLL_KEY,
                                          JSON.stringify({ y: window.scrollY, t: Date.now() })
                                        );
                                      } catch {
                                        /* ignore */
                                      }
                                      const html = document.documentElement;
                                      const prevBehavior = html.style.scrollBehavior;
                                      html.style.scrollBehavior = "auto";
                                      router.push("/order?view=detail");
                                      window.setTimeout(() => {
                                        html.style.scrollBehavior = prevBehavior;
                                      }, 800);
                                    }}
                                    className="max-sm:flex-1 max-sm:min-w-[96px] px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-[12px] font-bold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
                                  >
                                    مشاهده جزئیات
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function OrderPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [view, setView] = useState<View>(() =>
    searchParams.get("view") === "order" && (searchParams.get("ostep") || searchParams.get("ointent")) ? "order" : "home"
  );
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [trimFilter, setTrimFilter] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [bodyFilter, setBodyFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [regionalFilter, setRegionalFilter] = useState("");
  const [featureFilters, setFeatureFilters] = useState<string[]>([]);
  const [featureCustom, setFeatureCustom] = useState("");
  const [fuelFilter, setFuelFilter] = useState("");
  const [gearFilter, setGearFilter] = useState("");
  const [cylindersFilter, setCylindersFilter] = useState("");
  const [driveFilter, setDriveFilter] = useState("");
  const [yearMin, setYearMin] = useState("");
  const [yearMax, setYearMax] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [kmMin, setKmMin] = useState("");
  const [kmMax, setKmMax] = useState("");
  // فیلترهای اعمال‌شده (فقط با دکمه اعمال تغییر می‌کنند)
  const [applied, setApplied] = useState({
    brand: "", model: "", trim: "", body: "", color: "", regional: "",
    fuel: "", gear: "", cylinders: "", drive: "",
    yearMin: "", yearMax: "",
    priceMin: "", priceMax: "", kmMin: "", kmMax: "", query: "",
    features: [] as string[],
  });
  const [showFilters, setShowFilters] = useState(false);
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const [bodyOpen, setBodyOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [regionalOpen, setRegionalOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [fuelOpen, setFuelOpen] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const [cylindersOpen, setCylindersOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [brandSearch, setBrandSearch] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [trimSearch, setTrimSearch] = useState("");
  const [colorSearch, setColorSearch] = useState("");
  const [priceFocus, setPriceFocus] = useState<"min" | "max" | null>(null);
  const [orderBrandOpen, setOrderBrandOpen] = useState(false);
  const [orderBrandSearch, setOrderBrandSearch] = useState("");
  const [zoneOpen, setZoneOpen] = useState(false);
  const [orderPriceFocus, setOrderPriceFocus] = useState(false);
  const [orderIntent, setOrderIntent] = useState<"model" | "budget" | null>(() => {
    const i = searchParams.get("ointent");
    return searchParams.get("view") === "order" && (i === "model" || i === "budget") ? i : null;
  });
  /** برندهای چندانتخابی در فرم سفارش بر اساس بودجه */
  const [orderBudgetBrands, setOrderBudgetBrands] = useState<string[]>([]);
  const [orderBudgetBrandOpen, setOrderBudgetBrandOpen] = useState(false);
  const [orderBudgetBrandSearch, setOrderBudgetBrandSearch] = useState("");

  // جلوگیری از restore خودکار اسکرول مرورگر (باعث می‌شد بعد از Back صفحه «نیمه‌اسکرول» دیده شود)
  useEffect(() => {
    if (typeof window === "undefined" || !("scrollRestoration" in window.history)) return;
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = prev;
    };
  }, []);

  /** اسکرول فوری به بالای صفحه — بدون smooth تا Back عجیب نشود */
  const forceScrollTop = useCallback(() => {
    if (typeof window === "undefined") return;
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    html.style.scrollBehavior = prev;
  }, []);

  // ذخیره اسکرول صفحه سفارش + پرچم بازگشت هنگام کلیک روی لینک‌های خارج از /order (فوتر و ...)
  const orderScrollSaveEnabledRef = useRef(false);
  useEffect(() => {
    const save = () => {
      if (!orderScrollSaveEnabledRef.current) return;
      if (typeof window === "undefined") return;
      if (!window.location.pathname.startsWith("/order")) return;
      try {
        sessionStorage.setItem(ORDER_PAGE_SCROLL_KEY, String(Math.round(window.scrollY)));
      } catch {
        /* ignore */
      }
    };
    const onClick = (e: MouseEvent) => {
      save();
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      try {
        const url = new URL(anchor.href, window.location.origin);
        const leavingOrder =
          url.origin === window.location.origin && !url.pathname.startsWith("/order");
        if (leavingOrder) {
          sessionStorage.setItem(RESTORE_SCROLL_FLAG, String(Date.now()));
          sessionStorage.setItem(ORDER_PAGE_SCROLL_KEY, String(Math.round(window.scrollY)));
        }
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("scroll", save, { passive: true });
    document.addEventListener("click", onClick, true);
    // بعد از اولین فریم اجازه ذخیره بده (تا restore قبلی را خراب نکند)
    const t = window.setTimeout(() => {
      orderScrollSaveEnabledRef.current = true;
    }, 400);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", save);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  /** اگر با Back از فوتر/صفحات داخلی برگشته، اسکرول قبلی /order را برگردان */
  const tryRestoreOrderPageScroll = useCallback((): boolean => {
    if (typeof window === "undefined") return false;
    try {
      const flag = Number(sessionStorage.getItem(RESTORE_SCROLL_FLAG) || 0);
      sessionStorage.removeItem(RESTORE_SCROLL_FLAG);
      let fromBack = !!(flag && Date.now() - flag < 15000);
      if (!fromBack) {
        try {
          const nav = performance.getEntriesByType?.(
            "navigation"
          )?.[0] as PerformanceNavigationTiming | undefined;
          fromBack = nav?.type === "back_forward";
        } catch {
          /* ignore */
        }
      }
      if (!fromBack) return false;
      const y = Number(sessionStorage.getItem(ORDER_PAGE_SCROLL_KEY) || 0) || 0;
      if (y <= 0) return false;
      const jump = () => window.scrollTo({ top: y, left: 0, behavior: "instant" as ScrollBehavior });
      jump();
      let tries = 0;
      const tick = () => {
        jump();
        tries += 1;
        if (Math.abs(window.scrollY - y) > 2 && tries < 20) {
          window.setTimeout(tick, 50);
        }
      };
      window.setTimeout(tick, 0);
      return true;
    } catch {
      return false;
    }
  }, []);

  // همگام‌سازی view با URL — دکمه Back مرورگر هم کار می‌کند
  useEffect(() => {
    const v = searchParams.get("view");
    if (v === "browse" || v === "order" || v === "myorders" || v === "quickorder" || v === "detail" || v === "budget") {
      setView(v as View);
      // فقط وقتی از detail برگشتیم (flag فعال) اسکرول لیست را برگردان — نه هر بار ورود به browse
      if (v === "browse" && pendingBrowseRestoreRef.current && browseScrollRef.current) {
        pendingBrowseRestoreRef.current = false;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => restoreBrowseScroll());
        });
      } else {
        // ورود تازه به browse / order / … → از بالای صفحه؛ موقعیت ذخیره‌شده را پاک کن
        if (v !== "detail") {
          pendingBrowseRestoreRef.current = false;
          browseScrollRef.current = null;
        }
        // بازگشت به «سفارش‌های من» از جزئیات: موقعیت اسکرول لیست خودش برمی‌گردد
        let keepOrdersScroll = false;
        if (v === "myorders") {
          try {
            keepOrdersScroll = !!sessionStorage.getItem(UO_SCROLL_KEY);
          } catch {
            keepOrdersScroll = false;
          }
        }
        if (!keepOrdersScroll) {
          requestAnimationFrame(() => {
            if (!tryRestoreOrderPageScroll()) forceScrollTop();
          });
        }
      }
    } else {
      // بدون ?view= → حالت home (مثلاً لینک /order یا /order#budget-section)
      setView("home");
      pendingBrowseRestoreRef.current = false;
      browseScrollRef.current = null;
      // اگر hash بودجه است، effect بعدی به بخش بودجه اسکرول می‌کند؛ وگرنه restore یا بالا
      if (typeof window !== "undefined" && window.location.hash !== "#budget-section") {
        requestAnimationFrame(() => {
          if (!tryRestoreOrderPageScroll()) forceScrollTop();
        });
      }
    }
  }, [searchParams, forceScrollTop, tryRestoreOrderPageScroll]);

  // جستجوی هدر روی موبایل: /order?view=browse&q=... → همین‌جا فیلتر شود
  const urlQRef = useRef("");
  useEffect(() => {
    const q = searchParams.get("q") ?? "";
    if (q === urlQRef.current) return;
    urlQRef.current = q;
    setQuery(q);
    setApplied((p) => ({ ...p, query: q }));
  }, [searchParams]);

  // لینک فوتر #budget-section → رفتن به home و اسکرول به بخش بودجه
  useEffect(() => {
    const go = () => {
      if (typeof window === "undefined") return;
      if (window.location.hash !== "#budget-section") return;
      setView("home");
      // کمی صبر تا view=home رندر شود و المنت در DOM باشد
      const tryScroll = () => {
        const el = document.getElementById("budget-section");
        if (!el) return false;
        const y = el.getBoundingClientRect().top + window.scrollY - 80;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
        return true;
      };
      requestAnimationFrame(() => {
        if (!tryScroll()) {
          setTimeout(tryScroll, 80);
          setTimeout(tryScroll, 200);
        }
      });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [searchParams]);


  const [sort, setSort] = useState<"default" | "price_asc" | "price_desc" | "year_new" | "year_old" | "km_asc" | "km_desc">("default");
  const [form, setForm] = useState<OrderForm>(initialForm);
  const [step, setStep] = useState<Step>(() =>
    searchParams.get("view") === "order" && searchParams.get("ostep") === "2" ? 2 : 1
  );
  const [submitted, setSubmitted] = useState(false);
  const [refCode, setRefCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<SavedOrder[]>([]);
  const [ordersFilter, setOrdersFilter] = useState<"all" | SavedOrder["status"]>("all");
  const [copied, setCopied] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authPurpose, setAuthPurpose] = useState<"submit" | "myorders" | null>(null);
  const [userPhone, setUserPhone] = useState<string | null>(null);
  // نشست ایمیل/رمز هویت را می‌دهد؛ شماره تماس سفارش مستقل از آن است.
  const { isAuthenticated: sessionAuthed } = useSession();
  /** برای جلوگیری از Hydration mismatch: خواندن localStorage فقط بعد از mount */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  /** هشدار تکراری بودن درخواست همان خودرو */
  const [orderBlockMsg, setOrderBlockMsg] = useState("");
  const pendingOrderRef = useRef<{
    title: string;
    form: OrderForm;
    kind?: "custom" | "quick";
  } | null>(null);

  /* ---------- فرم کوتاه درخواست مشاوره ---------- */
  const [consultOpen, setConsultOpen] = useState(false);
  const [consultSource, setConsultSource] = useState<"budget" | "browse" | "home">("home");
  const [consultFirstName, setConsultFirstName] = useState("");
  const [consultLastName, setConsultLastName] = useState("");
  const [consultPhone, setConsultPhone] = useState("");
  const [consultNote, setConsultNote] = useState("");
  const [consultZone, setConsultZone] = useState("");
  const [consultErrors, setConsultErrors] = useState<{
    firstName?: string;
    lastName?: string;
    phone?: string;
  }>({});
  const [consultLoading, setConsultLoading] = useState(false);
  const [consultDone, setConsultDone] = useState(false);

  const openConsultModal = (source: "budget" | "browse" | "home") => {
    setConsultSource(source);
    setConsultFirstName("");
    setConsultLastName("");
    setConsultPhone(userPhone || getStoredPhone() || "");
    setConsultNote(
      source === "budget" && budgetToman > 0
        ? `بودجه حدودی: ${fmt(budgetToman)} تومان`
        : ""
    );
    setConsultZone("");
    setConsultErrors({});
    setConsultDone(false);
    setConsultLoading(false);
    setConsultOpen(true);
  };

  const submitConsult = () => {
    const errs: typeof consultErrors = {};
    const fn = consultFirstName.trim();
    const ln = consultLastName.trim();
    const phoneDigits = toEnglishDigits(consultPhone).replace(/\D/g, "");
    const normalized = normalizeIranPhone(phoneDigits);

    if (!fn) errs.firstName = "نام را وارد کنید";
    if (!ln) errs.lastName = "نام خانوادگی را وارد کنید";
    if (!/^09\d{9}$/.test(normalized)) errs.phone = "شماره موبایل معتبر وارد کنید";

    setConsultErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setConsultLoading(true);
    try {
      saveConsultRequest({
        firstName: fn,
        lastName: ln,
        phone: normalized,
        note: consultNote.trim() || undefined,
        zone: consultZone.trim() || undefined,
        budgetHint:
          consultSource === "budget" && budgetToman > 0
            ? String(budgetToman)
            : undefined,
        source: consultSource,
      });
      setConsultDone(true);
    } finally {
      setConsultLoading(false);
    }
  };
  const [errors, setErrors] = useState<Partial<Record<keyof OrderForm, string>>>({});
  const [photoIndex, setPhotoIndex] = useState<Record<string, number>>({});
  const [selectedCar, setSelectedCar] = useState<UaeCar | null>(null);
  /** مبدأ باز شدن جزئیات — برای «خودروهای مشابه» */
  const [detailFrom, setDetailFrom] = useState<"browse" | "budget" | "none">("none");
  const [approvedGulfCars, setApprovedGulfCars] = useState<UaeCar[]>([]);
  const [gulfLoaded, setGulfLoaded] = useState(false);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [featExpanded, setFeatExpanded] = useState(false);
  const [techExpanded, setTechExpanded] = useState(false);
  /** بازه بودجه انتخاب‌شده در راهنمای صفحه اول (تومان) */
  const [homeBudgetRange, setHomeBudgetRange] = useState<{
    label: string;
    min: number;
    max: number;
  } | null>(null);
  /** محدودیت بودجه وقتی از کارت راهنمای قیمت آمده (تومان) */
  const [budgetLimit, setBudgetLimit] = useState<{ min: number; max: number } | null>(null);

  /* ---------- انتخاب بر اساس بودجه (صفحه اختصاصی) ---------- */
  const BUDGET_SLIDER_MIN = 500_000_000;
  const BUDGET_SLIDER_MAX = 300_000_000_000;
  const [budgetToman, setBudgetToman] = useState(7_685_000_000);
  /** پیشنهاد سریع هنگام تایپ عدد کوتاه (مثلاً ۴ → ۴ میلیارد؛ ۹۲ → ۹.۲ میلیارد) */
  const budgetSuggestions = useMemo(() => {
    if (budgetToman <= 0 || budgetToman >= 1_000_000_000) return [] as { label: string; value: number }[];
    if (budgetToman > 300) return [];
    const out: { label: string; value: number }[] = [];
    const push = (label: string, value: number) => {
      if (value >= BUDGET_SLIDER_MIN && value <= BUDGET_SLIDER_MAX && !out.some((x) => x.value === value)) {
        out.push({ label, value });
      }
    };
    // یک‌رقمی: ۴ → ۴ میلیارد / ۴۰ میلیارد
    if (budgetToman >= 1 && budgetToman <= 9) {
      push(`${toPersianDigits(budgetToman)} میلیارد`, budgetToman * 1_000_000_000);
      push(`${toPersianDigits(budgetToman * 10)} میلیارد`, budgetToman * 10_000_000_000);
    }
    // دو‌رقمی: ۹۲ → ۹.۲ میلیارد (اصلی) و در صورت نیاز ۹۲ میلیارد
    else if (budgetToman >= 10 && budgetToman <= 99) {
      const whole = Math.floor(budgetToman / 10);
      const frac = budgetToman % 10;
      const decimalLabel = `${toPersianDigits(whole)}.${toPersianDigits(frac)} میلیارد`;
      push(decimalLabel, budgetToman * 100_000_000); // ۹۲ → ۹٬۲۰۰٬۰۰۰٬۰۰۰
      push(`${toPersianDigits(budgetToman)} میلیارد`, budgetToman * 1_000_000_000);
    }
    // سه‌رقمی تا ۱۴۰: فقط N میلیارد
    else {
      push(`${toPersianDigits(budgetToman)} میلیارد`, budgetToman * 1_000_000_000);
    }
    return out;
  }, [budgetToman]);
  /** برندهای انتخاب‌شده؛ آرایه خالی = همه برندها */
  const [budgetBrands, setBudgetBrands] = useState<string[]>([]);
  const [budgetYear, setBudgetYear] = useState("");
  const [budgetBody, setBudgetBody] = useState("");
  const [budgetBrandOpen, setBudgetBrandOpen] = useState(false);
  const [budgetBrandSearch, setBudgetBrandSearch] = useState("");
  const [budgetYearOpen, setBudgetYearOpen] = useState(false);
  const [budgetBodyOpen, setBudgetBodyOpen] = useState(false);
  const [budgetMoreOpen, setBudgetMoreOpen] = useState(false);
  const [budgetFiltersOpen, setBudgetFiltersOpen] = useState(false);
  const BUDGET_PAGE_SIZE = 24;
  const [budgetVisibleCount, setBudgetVisibleCount] = useState(BUDGET_PAGE_SIZE);
  const BUDGET_YEAR_OPTIONS = ["2027", "2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019", "2018"];
  const [guidePhotoIdx, setGuidePhotoIdx] = useState(0);
  const [guideImages, setGuideImages] = useState<string[]>([]);
  const [guideBody, setGuideBody] = useState("");

  /** نرخ ارز از تنظیمات مدیر سایت */
  const [aedRate, setAedRate] = useState(DEFAULT_AED_TO_TOMAN);
  const [usdRate, setUsdRate] = useState(DEFAULT_USD_TO_TOMAN);
  const [showRatePopover, setShowRatePopover] = useState(false);
  const [priceGuide, setPriceGuide] = useState<PriceGuideItem[]>([]);

  // ورود از پنل (دکمه «مشاهده کامل» پیشنهادها): خودرو از sessionStorage خوانده می‌شود
  useEffect(() => {
    if (searchParams.get("view") !== "detail" || selectedCar) return;
    try {
      const raw = sessionStorage.getItem("freezzle_open_offer");
      if (!raw) return;
      const data = JSON.parse(raw) as { car?: UaeCar };
      if (data && data.car) {
        setSelectedCar(data.car);
        setDetailPhotoIdx(0);
        setDetailFrom("none");
      }
    } catch {
      /* ignore */
    }
  }, [searchParams, selectedCar]);

  useEffect(() => {
    const load = () => setPriceGuide(loadPriceGuide());
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === PRICE_LIST_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    const onFocusPg = () => {
      if (!isMobileViewport()) load();
    };
    window.addEventListener("focus", onFocusPg);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocusPg);
    };
  }, []);
  const ratePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rates = loadExchangeRates();
    setAedRate(rates.aed);
    setUsdRate(rates.usd);
    const onStorage = (e: StorageEvent) => {
      if (e.key === RATES_KEY) {
        const r = loadExchangeRates();
        setAedRate(r.aed);
        setUsdRate(r.usd);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const refreshGulfListings = () => {
      // The public order page must contain only listings explicitly approved by admin.
      setApprovedGulfCars(getApprovedGulfListings().map(mapGulfListingToUaeCar));
      setGulfLoaded(true);
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === "freezzle_gulf_seller_listings") refreshGulfListings();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isMobileViewport()) refreshGulfListings();
    };
    const onFocusGulf = () => {
      if (!isMobileViewport()) refreshGulfListings();
    };

    refreshGulfListings();
    window.addEventListener("freezzle-gulf-store", refreshGulfListings);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocusGulf);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("freezzle-gulf-store", refreshGulfListings);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocusGulf);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const refreshOrders = () => {
      const phone = getStoredPhone();
      if (phone) setUserPhone(normalizeIranPhone(phone));
      setOrders(loadOrdersForCurrentUser(phone));
    };
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === "freezzle_uae_orders" ||
        event.key === "freezzle_gulf_demands"
      ) {
        refreshOrders();
      }
    };
    // بارگذاری اولیه سفارش‌ها (لازم برای تشخیص پیشنهاد در صفحه جزئیات وقتی از پنل/رفرش وارد می‌شویم)
    refreshOrders();
    window.addEventListener("freezzle-orders-store", refreshOrders);
    window.addEventListener("freezzle-gulf-store", refreshOrders);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("freezzle-orders-store", refreshOrders);
      window.removeEventListener("freezzle-gulf-store", refreshOrders);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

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

  /* ---------- پیشنهاد فروشنده (باز شده از «سفارش‌های من») ---------- */
  const [offerTick, setOfferTick] = useState(0);
  const [offerDone, setOfferDone] = useState(false);
  const offerCtx = useMemo(() => {
    if (!selectedCar || !selectedCar.id.startsWith("offer-")) return null;
    const offerId = selectedCar.id.slice(6);
    // هم سفارش‌های کاربر/نمایشگاه و هم کل سفارش‌های ذخیره‌شده را بگرد تا پیشنهاد حتماً پیدا شود
    const candidates = [...orders, ...loadAllOrders()];
    for (const o of candidates) {
      try {
        if (getApprovedResponsesForOrder(o.id).some((r) => r.id === offerId)) {
          return {
            orderId: o.id,
            offerId,
            accepted: o.buyerAcceptedOfferId === offerId,
            rejected: (o.rejectedOfferIds || []).includes(offerId),
            lockedByOther: !!o.buyerAcceptedOfferId && o.buyerAcceptedOfferId !== offerId,
          };
        }
      } catch {
        /* ignore */
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCar, orders, offerTick]);
  const offerRejected = !!offerCtx?.rejected && !offerCtx.accepted;
  const offerAccept = () => {
    if (!offerCtx) return;
    if (!window.confirm("تأیید اولیه این پیشنهاد را ثبت کنیم؟ (هنوز قرارداد نهایی نیست)")) return;
    if (!acceptGulfOfferForOrder(offerCtx.orderId, offerCtx.offerId)) {
      window.alert("ثبت تأیید انجام نشد.");
      return;
    }
    setOrders(loadOrdersForCurrentUser(getStoredPhone()));
    setOfferTick((t) => t + 1);
    setOfferDone(true);
  };
  const offerSetRejected = (on: boolean) => {
    if (!offerCtx) return;
    if (on && !window.confirm("این پیشنهاد رد شود؟")) return;
    if (!setGulfOfferRejectedForOrder(offerCtx.orderId, offerCtx.offerId, on)) {
      window.alert("ثبت انجام نشد.");
      return;
    }
    setOrders(loadOrdersForCurrentUser(getStoredPhone()));
    setOfferTick((t) => t + 1);
  };

  const orderTopRef = useRef<HTMLDivElement>(null);

  /* ---------- موبایل: مراحل فرم سفارش در history ثبت می‌شوند تا دکمه Back به مرحله قبل برگردد ---------- */
  const stepPushedRef = useRef(searchParams.get("ostep") === "2");
  const intentPushedRef = useRef(!!searchParams.get("ointent"));
  /** پرش فوری و قطعی به بالای صفحه (حتی اگر CSS یا Next اسکرول نرم داشته باشند) */
  const instantTopBurst = useCallback(() => {
    if (typeof window === "undefined") return;
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    const go = () => window.scrollTo(0, 0);
    go();
    requestAnimationFrame(go);
    setTimeout(go, 60);
    setTimeout(go, 160);
    setTimeout(() => {
      html.style.scrollBehavior = prev;
    }, 450);
  }, []);
  const pushOrderParams = (changes: { ostep?: "2"; ointent?: "model" | "budget" }) => {
    if (!isMobileViewport()) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", "order");
    if (changes.ostep) {
      params.set("ostep", changes.ostep);
      stepPushedRef.current = true;
    }
    if (changes.ointent) {
      params.set("ointent", changes.ointent);
      intentPushedRef.current = true;
    }
    router.push(`/order?${params.toString()}`, { scroll: false });
  };
  useEffect(() => {
    if (searchParams.get("view") !== "order") return;
    const st = searchParams.get("ostep");
    const it = searchParams.get("ointent");
    if (st === "2") setStep(2);
    else if (stepPushedRef.current) {
      stepPushedRef.current = false;
      setStep(1);
      instantTopBurst();
    }
    if (it === "model" || it === "budget") setOrderIntent(it);
    else if (intentPushedRef.current) {
      intentPushedRef.current = false;
      setOrderIntent(null);
      setErrors({});
      instantTopBurst();
    }
  }, [searchParams, instantTopBurst]);

  /** سوایپ عکس‌ها (فقط لمسی) */
  const swipeStartRef = useRef<number | null>(null);
  const swipeBlockRef = useRef(false);
  const swipeHandlers = (count: number, go: (dir: 1 | -1) => void) => ({
    onTouchStart: (e: ReactTouchEvent) => {
      swipeStartRef.current = e.touches[0].clientX;
    },
    onTouchEnd: (e: ReactTouchEvent) => {
      const x0 = swipeStartRef.current;
      swipeStartRef.current = null;
      if (x0 == null || count < 2) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) < 45) return;
      swipeBlockRef.current = true;
      setTimeout(() => {
        swipeBlockRef.current = false;
      }, 350);
      go(dx < 0 ? 1 : -1);
    },
  });

  const HOME_BUDGET_RANGES = [
    {
      label: "تا ۴ میلیارد",
      min: 0,
      max: 4_000_000_000,
      image: "/budget-cars/elantra.png",
    },
    {
      label: "۴ تا ۱۰ میلیارد",
      min: 4_000_000_000,
      max: 10_000_000_000,
      image: "/budget-cars/cross.png",
    },
    {
      label: "۱۰ تا ۲۵ میلیارد",
      min: 10_000_000_000,
      max: 25_000_000_000,
      image: "/budget-cars/prado.png",
    },
    {
      label: "۲۵ میلیارد به بالا",
      min: 25_000_000_000,
      max: Number.POSITIVE_INFINITY,
      image: "/budget-cars/lx.png",
    },
  ] as const;

  /** فقط آگهی‌های واقعی و تأییدشده فروشندگان گلف نمایش داده می‌شوند. */
  const listings = approvedGulfCars.filter((c) => !c.orderable);

  /** راهنمای قیمت بر اساس بودجه — بازه قیمت مدل‌ها (نه موجودی لحظه‌ای) */
  const homeBudgetGuide = useMemo(() => {
    if (!homeBudgetRange) return [];
    return priceGuide
      .filter((item) => {
        const minT = priceToman(item.priceMinAed, aedRate);
        const maxT = priceToman(item.priceMaxAed, aedRate);
        // همپوشانی بازه قیمت مدل با بازه بودجه کاربر
        return maxT >= homeBudgetRange.min && minT < homeBudgetRange.max;
      })
      .sort((a, b) => a.priceMinAed - b.priceMinAed);
  }, [homeBudgetRange, aedRate, priceGuide]);

  /** خودروهای موجود واقعی در بازه بودجه انتخاب‌شده */
  const homeBudgetListings = useMemo(() => {
    if (!homeBudgetRange) return [];
    return listings
      .filter((l) => {
        const toman = carPriceToman(l, aedRate, usdRate);
        if (toman < homeBudgetRange.min) return false;
        if (homeBudgetRange.max !== Number.POSITIVE_INFINITY && toman >= homeBudgetRange.max)
          return false;
        return true;
      })
      .sort((a, b) => a.price - b.price);
  }, [homeBudgetRange, aedRate, usdRate, listings]);

  /** نتایج صفحه انتخاب بودجه — از راهنمای قیمت + آگهی‌های واقعی */
  type BudgetResultItem = {
    id: string;
    brand: string;
    model: string;
    yearLabel: string;
    kmHint: string;
    priceAed: number;
    totalToman: number;
    image?: string;
    images?: string[];
    source: "guide" | "listing";
    listing?: UaeCar;
  };

  const budgetFinderResults = useMemo((): BudgetResultItem[] => {
    const items: BudgetResultItem[] = [];
    const brandSet = budgetBrands.length > 0 ? new Set(budgetBrands) : null;
    const brandOk = (b: string) => !brandSet || brandSet.has(b);
    const yearOk = (yearStr: string, yearNum?: number) => {
      if (!budgetYear) return true;
      const want = toEnglishDigits(budgetYear).replace(/[^\d]/g, "");
      if (yearNum != null && yearNum > 0) return String(yearNum) === want;
      const digits = toEnglishDigits(yearStr || "").replace(/[^\d]/g, "");
      return digits.includes(want);
    };
    const bodyOk = (body: string) => {
      if (!budgetBody) return true;
      return (body || "").includes(budgetBody) || budgetBody.includes(body || "");
    };

    for (const g of priceGuide) {
      if (!brandOk(g.brand)) continue;
      if (!yearOk(g.yearHint || "")) continue;
      if (!bodyOk(g.body || "")) continue;
      const baseAed = g.priceMinAed;
      if (baseAed <= 0) continue;
      const totalT = Math.round(baseAed * aedRate);
      if (totalT > budgetToman) continue;
      items.push({
        id: `g-${g.id}`,
        brand: g.brand,
        model: g.model,
        yearLabel: g.yearHint || "",
        kmHint: "برآورد کارکرد",
        priceAed: baseAed,
        totalToman: totalT,
        image: g.images?.[0],
        images: g.images,
        source: "guide",
      });
    }

    for (const l of approvedGulfCars) {
      if (!brandOk(l.brand)) continue;
      if (!yearOk("", l.year)) continue;
      if (!bodyOk(l.body || "")) continue;
      const baseAed = l.currency === "USD" && l.priceUsd ? Math.round((l.priceUsd * usdRate) / aedRate) : l.price;
      if (baseAed <= 0) continue;
      const totalT = Math.round(
        l.currency === "USD" && l.priceUsd && l.priceUsd > 0
          ? l.priceUsd * usdRate
          : baseAed * aedRate
      );
      if (totalT > budgetToman) continue;
      items.push({
        id: `l-${l.id}`,
        brand: l.brand,
        model: l.model,
        yearLabel: toPersianDigits(l.year),
        kmHint: carKmLabel(l),
        priceAed: baseAed,
        totalToman: totalT,
        image: l.images?.[0],
        images: l.images,
        source: "listing",
        listing: l,
      });
    }

    // ارزان‌ترها اول — همه آگهی‌ها نگه داشته می‌شوند (۱۰ لندکروز جداگانه می‌مانند)
    items.sort((a, b) => a.totalToman - b.totalToman);
    return items;
  }, [priceGuide, approvedGulfCars, budgetToman, budgetBrands, budgetYear, budgetBody, aedRate, usdRate]);

  // با تغییر فیلتر/بودجه، از اول لیست نشان بده و به نتایج اسکرول کن
  useEffect(() => {
    setBudgetVisibleCount(BUDGET_PAGE_SIZE);
  }, [budgetToman, budgetBrands, budgetYear, budgetBody]);

  // فقط با عوض شدن فیلترهای برند/سال/بدنه به نتایج اسکرول کن (نه با هر تایپ بودجه)
  useEffect(() => {
    if (typeof window === "undefined" || view !== "budget") return;
    // موبایل: نتایج از قبل بالای صفحه است؛ اسکرول خودکار هنگام ورود باعث پرش می‌شد
    if (isMobileViewport()) return;
    const el = document.getElementById("budget-results-anchor");
    if (!el) return;
    const t = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgetBrands, budgetYear, budgetBody]);

  /** ساخت خودروی مجازی از نتیجه بودجه (برای باز کردن جزئیات) */
  const budgetResultToCar = (item: BudgetResultItem): UaeCar => {
    if (item.source === "listing" && item.listing) return item.listing;
    const yearNum =
      Number(toEnglishDigits(item.yearLabel || "").replace(/[^\d]/g, "")) || new Date().getFullYear();
    return {
      id: item.id,
      brand: item.brand,
      model: item.model,
      year: yearNum,
      price: item.priceAed,
      km: 0,
      city: "",
      country: "امارات",
      tag: "قابل سفارش",
      body: budgetBody || "سدان",
      images: item.image ? [item.image] : [],
      description:
        "این مدل در حال حاضر به‌صورت سفارش از شبکه فروشندگان خلیج قابل تأمین است. جزئیات نهایی پس از ثبت درخواست هماهنگ می‌شود.",
      regional: "خلیجی",
      sellerListing: false,
      currency: "AED",
    };
  };

  const budgetVisibleResults = useMemo(
    () => budgetFinderResults.slice(0, budgetVisibleCount),
    [budgetFinderResults, budgetVisibleCount]
  );

  const budgetBrandOptions = useMemo(() => {
    const set = new Set<string>();
    priceGuide.forEach((g) => set.add(g.brand));
    listings.forEach((l) => set.add(l.brand));
    brands.forEach((b) => set.add(b));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  }, [priceGuide, listings]);

  const toggleBudgetBrand = useCallback((b: string) => {
    setBudgetBrands((prev) =>
      prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]
    );
  }, []);

  const budgetBrandLabel = useMemo(() => {
    if (budgetBrands.length === 0) return "همه برندها";
    if (budgetBrands.length === 1) return budgetBrands[0];
    if (budgetBrands.length === 2) return `${budgetBrands[0]} و ${budgetBrands[1]}`;
    return `${budgetBrands[0]} و ${toPersianDigits(budgetBrands.length - 1)} برند دیگر`;
  }, [budgetBrands]);

  const toggleOrderBudgetBrand = useCallback((b: string) => {
    setOrderBudgetBrands((prev) =>
      prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]
    );
  }, []);

  const orderBudgetBrandLabel = useMemo(() => {
    if (orderBudgetBrands.length === 0) return "انتخاب برندها (اختیاری)";
    if (orderBudgetBrands.length === 1) return orderBudgetBrands[0];
    if (orderBudgetBrands.length === 2) return `${orderBudgetBrands[0]} و ${orderBudgetBrands[1]}`;
    return `${orderBudgetBrands[0]} و ${toPersianDigits(orderBudgetBrands.length - 1)} برند دیگر`;
  }, [orderBudgetBrands]);

  const filteredOrderBudgetBrandOptions = useMemo(() => {
    const q = orderBudgetBrandSearch.trim();
    const opts = isMobileViewport() ? WIZARD_BRAND_NAMES : brands;
    if (!q) return opts;
    return opts.filter((b) => b.includes(q));
  }, [orderBudgetBrandSearch]);

  const filteredBudgetBrandOptions = useMemo(() => {
    const q = budgetBrandSearch.trim();
    if (!q) return budgetBrandOptions;
    return budgetBrandOptions.filter((b) => b.includes(q));
  }, [budgetBrandOptions, budgetBrandSearch]);

  const brandList = useMemo(() => [...new Set(listings.map((l) => l.brand))], [listings]);

  /** همه برندها (کاتالوگ کامل + لیست صفحه) — نه فقط موجودی */
  const filterBrandOptions = useMemo(() => {
    const set = new Set<string>([...brands, ...getAllSpecBrands()]);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  }, []);

  /** مدل‌ها — فقط وقتی برند انتخاب شده (محدود به همان برند) */
  const filterModelOptions = useMemo(() => {
    if (!brandFilter) return [];
    const set = new Set<string>();
    getModelsForBrand(brandFilter).forEach((m) => set.add(m));
    listings.filter((l) => l.brand === brandFilter).forEach((l) => l.model && set.add(l.model));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  }, [brandFilter, listings]);

  /** تریم‌ها — فقط وقتی برند و مدل هر دو انتخاب شده‌اند */
  const filterTrimOptions = useMemo(() => {
    if (!brandFilter || !modelFilter) return [];
    const set = new Set<string>();
    getTrimsForModel(brandFilter, modelFilter).forEach((t) => set.add(t));
    listings
      .filter((l) => l.brand === brandFilter && l.model === modelFilter && l.trim)
      .forEach((l) => set.add(l.trim as string));
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b, "fa"));
  }, [brandFilter, modelFilter, listings]);

  const FILTER_FEATURE_OPTIONS = [
    "کروز کنترل",
    "کروز کنترل تطبیقی",
    "دوربین دنده عقب",
    "دوربین ۳۶۰ درجه",
    "سنسور پارک جلو و عقب",
    "سنسور باران",
    "صندلی چرم",
    "صندلی حافظه‌دار",
    "گرم‌کن صندلی",
    "تهویه صندلی",
    "ماساژور صندلی",
    "سانروف",
    "سانروف پانوراما",
    "سقف برقی",
    "رینگ آلومینیومی",
    "Android Auto / CarPlay",
    "کلید هوشمند و استارت دکمه‌ای",
    "شارژر وایرلس",
    "صفحه نمایش لمسی",
    "هشدار نقطه کور",
    "ترمز اضطراری خودکار",
    "نگهدارنده بین خطوط",
    "کروز کنترل تطبیقی با توقف",
    "آینه برقی تاشو",
    "آینه الکتروکرومیک",
    "سیستم صوتی پریمیوم",
    "هدآپ دیسپلی",
    "چهارچرخ‌محرک",
    "دیفرانسیل قفل‌شونده",
    "کمک‌پارک خودکار",
    "در صندوق برقی",
    "پرده برقی عقب",
    "نورپردازی داخلی",
    "سیستم تعلیق بادی",
    "تریلر هچ",
  ];

  const REGIONAL_OPTIONS = ["GCC", "آمریکایی", "اروپایی", "کانادایی", "سایر"];
  const FUEL_OPTIONS = ["بنزین", "دیزل", "هیبرید", "پلاگین هیبرید", "برقی", "گازسوز"];
  const GEAR_OPTIONS = ["اتوماتیک", "دستی", "CVT", "دوکلاچه (DCT)"];
  const CYLINDER_OPTIONS = ["۳", "۴", "۵", "۶", "۸", "۱۰", "۱۲"];
  const DRIVE_OPTIONS = ["جلو", "عقب", "چهارچرخ‌محرک"];

  const filteredBrandOptions = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return filterBrandOptions;
    return filterBrandOptions.filter((b) => b.toLowerCase().includes(q));
  }, [brandSearch, filterBrandOptions]);

  const filteredModelOptions = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return filterModelOptions;
    return filterModelOptions.filter((m) => m.toLowerCase().includes(q));
  }, [modelSearch, filterModelOptions]);

  const filteredTrimOptions = useMemo(() => {
    const q = trimSearch.trim().toLowerCase();
    if (!q) return filterTrimOptions;
    return filterTrimOptions.filter((t) => t.toLowerCase().includes(q));
  }, [trimSearch, filterTrimOptions]);

  const filteredColorOptions = useMemo(() => {
    const q = colorSearch.trim().toLowerCase();
    if (!q) return carColors;
    return carColors.filter((c) => c.toLowerCase().includes(q));
  }, [colorSearch]);

  const activeFilterCount = [
    applied.brand, applied.model, applied.trim, applied.body, applied.color, applied.regional,
    applied.fuel, applied.gear, applied.cylinders, applied.drive,
    applied.yearMin, applied.yearMax,
    applied.priceMin, applied.priceMax,
    applied.kmMin, applied.kmMax, applied.query,
    ...(applied.features || []),
  ].filter(Boolean).length;

  // قفل اسکرول پشت شیت فیلتر — فقط موبایل
  useEffect(() => {
    if (typeof window === "undefined" || !showFilters) return;
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showFilters]);

  // فقط موبایل: قفل اسکرول پشت شیت فیلتر بودجه + بستن هنگام خروج از صفحه
  useEffect(() => {
    if (view !== "budget") {
      setBudgetFiltersOpen(false);
      return;
    }
    if (!budgetFiltersOpen || !isMobileViewport()) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [budgetFiltersOpen, view]);

  const closeAllFilterDropdowns = () => {
    setBrandOpen(false);
    setModelOpen(false);
    setTrimOpen(false);
    setBodyOpen(false);
    setColorOpen(false);
    setRegionalOpen(false);
    setFeaturesOpen(false);
    setFuelOpen(false);
    setGearOpen(false);
    setCylindersOpen(false);
    setDriveOpen(false);
    setSortOpen(false);
  };

  const applyFilters = () => {
    const yMin = clampYearValue(yearMin);
    const yMax = clampYearValue(yearMax);
    const pMin = clampPriceValue(priceMin);
    const pMax = clampPriceValue(priceMax);
    const kMin = clampKmValue(kmMin);
    const kMax = clampKmValue(kmMax);
    setYearMin(yMin);
    setYearMax(yMax);
    setPriceMin(pMin);
    setPriceMax(pMax);
    setKmMin(kMin);
    setKmMax(kMax);
    setApplied({
      brand: brandFilter,
      model: modelFilter,
      trim: trimFilter,
      body: bodyFilter,
      color: colorFilter,
      regional: regionalFilter,
      fuel: fuelFilter,
      gear: gearFilter,
      cylinders: cylindersFilter,
      drive: driveFilter,
      yearMin: yMin,
      yearMax: yMax,
      priceMin: pMin,
      priceMax: pMax,
      kmMin: kMin,
      kmMax: kMax,
      query,
      features: [...featureFilters],
    });
    setShowFilters(false);
    closeAllFilterDropdowns();
  };

  const resetFilters = () => {
    setBrandFilter("");
    setModelFilter("");
    setTrimFilter("");
    setBrandSearch("");
    setModelSearch("");
    setTrimSearch("");
    setColorSearch("");
    setCountryFilter("");
    setBodyFilter("");
    setColorFilter("");
    setRegionalFilter("");
    setFeatureFilters([]);
    setFeatureCustom("");
    setFuelFilter("");
    setGearFilter("");
    setCylindersFilter("");
    setDriveFilter("");
    setYearMin("");
    setYearMax("");
    setPriceMin("");
    setPriceMax("");
    setKmMin("");
    setKmMax("");
    setQuery("");
    setSort("default");
    closeAllFilterDropdowns();
    setApplied({
      brand: "", model: "", trim: "", body: "", color: "", regional: "",
      fuel: "", gear: "", cylinders: "", drive: "",
      yearMin: "", yearMax: "",
      priceMin: "", priceMax: "", kmMin: "", kmMax: "", query: "",
      features: [],
    });
  };

  const filtered = useMemo(() => {
    let list = listings.filter((l) => {
      if (applied.brand) {
        const want = normSearch(applied.brand);
        if (!normSearch(l.brand || "").includes(want)) return false;
      }
      if (applied.model && !normSearch(l.model || "").includes(normSearch(applied.model))) return false;
      if (applied.trim) {
        const carTrim = (l.trim || "").toLowerCase();
        if (!carTrim.includes(applied.trim.trim().toLowerCase())) return false;
      }
      if (applied.body && l.body !== applied.body) return false;
      if (applied.color) {
        const carColor = (l.color || "").toLowerCase();
        if (!carColor.includes(applied.color.trim().toLowerCase())) return false;
      }
      if (applied.regional) {
        const reg = (l.regional || "").toLowerCase();
        const want = applied.regional.toLowerCase();
        if (want === "gcc") {
          if (!reg.includes("gcc") && !reg.includes("خلیج") && !reg.includes("امارات") && !reg.includes("قطر")) return false;
        } else if (!reg.includes(want) && !reg.includes(applied.regional)) return false;
      }
      if (applied.fuel) {
        const fuel = (l.fuel || "").toLowerCase();
        const want = applied.fuel.toLowerCase();
        if (want === "هیبرید") {
          if (!fuel.includes("هیبرید") && !fuel.includes("hybrid") && !fuel.includes("plug")) return false;
        } else if (want === "پلاگین هیبرید") {
          if (!fuel.includes("پلاگین") && !fuel.includes("plug")) return false;
        } else if (want === "برقی") {
          if (!fuel.includes("برقی") && !fuel.includes("electric") && !fuel.includes("ev")) return false;
        } else if (want === "دیزل") {
          if (!fuel.includes("دیزل") && !fuel.includes("diesel")) return false;
        } else if (want === "گازسوز") {
          if (!fuel.includes("گاز") && !fuel.includes("cng") && !fuel.includes("lpg")) return false;
        } else if (want === "بنزین") {
          if (fuel.includes("برقی") && !fuel.includes("هیبرید")) return false;
          if (fuel.includes("دیزل") && !fuel.includes("بنزین")) return false;
        } else if (fuel && !fuel.includes(want)) {
          return false;
        }
      }
      if (applied.gear) {
        const gear = (l.transmission || "").toLowerCase();
        const want = applied.gear.toLowerCase();
        if (want.includes("اتومات")) {
          if (!gear.includes("اتومات") && !gear.includes("auto") && !gear.includes("cvt") && !gear.includes("dct") && !gear.includes("دوکلاچه")) return false;
        } else if (want.includes("دستی")) {
          if (!gear.includes("دستی") && !gear.includes("manual")) return false;
        } else if (want.includes("cvt")) {
          if (!gear.includes("cvt")) return false;
        } else if (want.includes("دوکلاچه") || want.includes("dct")) {
          if (!gear.includes("دوکلاچه") && !gear.includes("dct") && !gear.includes("dsg")) return false;
        } else if (gear && !gear.includes(want)) {
          return false;
        }
      }
      if (applied.cylinders) {
        const cyl = (l.cylinders || "").replace(/[^\d]/g, "");
        const want = toEnglishDigits(applied.cylinders).replace(/[^\d]/g, "");
        if (want && cyl !== want) return false;
      }
      if (applied.drive) {
        const drive = (l.drive || "").toLowerCase();
        const want = applied.drive.toLowerCase();
        if (want.includes("چهار") || want.includes("awd") || want.includes("4wd")) {
          if (!drive.includes("چهار") && !drive.includes("awd") && !drive.includes("4wd") && !drive.includes("4") && !drive.includes("all")) return false;
        } else if (want.includes("جلو") || want.includes("fwd")) {
          if (!drive.includes("جلو") && !drive.includes("fwd") && !drive.includes("front")) return false;
        } else if (want.includes("عقب") || want.includes("rwd")) {
          if (!drive.includes("عقب") && !drive.includes("rwd") && !drive.includes("rear")) return false;
        } else if (drive && !drive.includes(want)) {
          return false;
        }
      }
      if (applied.yearMin && l.year < Number(toEnglishDigits(applied.yearMin))) return false;
      if (applied.yearMax && l.year > Number(toEnglishDigits(applied.yearMax))) return false;
      if (applied.priceMin && l.price < Number(toEnglishDigits(applied.priceMin)) / aedRate) return false;
      if (applied.priceMax && l.price > Number(toEnglishDigits(applied.priceMax)) / aedRate) return false;
      if (applied.kmMin && l.km < Number(toEnglishDigits(applied.kmMin))) return false;
      if (applied.kmMax && l.km > Number(toEnglishDigits(applied.kmMax))) return false;
      if (applied.features?.length) {
        const feats = (l.features || []).map((f) => f.toLowerCase());
        const hay = `${l.brand} ${l.model} ${(l.fuel || "")}`.toLowerCase();
        for (const f of applied.features) {
          const nf = f.toLowerCase();
          if (nf === "هیبرید") {
            if (!hay.includes("hybrid") && !hay.includes("هیبرید") && !(l.fuel || "").includes("هیبرید")) return false;
          } else if (!feats.some((x) => x.includes(nf) || nf.includes(x))) {
            if (feats.length > 0) return false;
          }
        }
      }
      if (applied.query.trim()) {
        const hayN = normSearch(`${l.brand} ${l.model} ${l.trim || ""} ${l.country} ${l.city}`);
        const tokens = applied.query.trim().split(/\s+/).map(normSearch).filter(Boolean);
        if (!tokens.every((t) => hayN.includes(t))) return false;
      }
      return true;
    });
    if (sort === "price_asc") list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "price_desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sort === "year_new") list = [...list].sort((a, b) => b.year - a.year);
    if (sort === "year_old") list = [...list].sort((a, b) => a.year - b.year);
    if (sort === "km_asc") list = [...list].sort((a, b) => a.km - b.km);
    if (sort === "km_desc") list = [...list].sort((a, b) => b.km - a.km);
    return list;
  }, [listings, applied, sort, aedRate]);

  /* ---------- موبایل: رندر تدریجی لیست خودروها (دسکتاپ بدون تغییر) ---------- */
  const MOBILE_PAGE = 12;
  const [isMobile, setIsMobile] = useState(false);
  const [mobileVisible, setMobileVisible] = useState(MOBILE_PAGE);
  const moreSentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setIsMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    setMobileVisible(MOBILE_PAGE);
  }, [applied, sort]);
  const shownCars = isMobile ? filtered.slice(0, mobileVisible) : filtered;
  const mobileHasMore = isMobile && mobileVisible < filtered.length;
  useEffect(() => {
    if (!mobileHasMore || view !== "browse") return;
    const el = moreSentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setMobileVisible((n) => n + MOBILE_PAGE);
      },
      { rootMargin: "800px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [mobileHasMore, view, mobileVisible]);

  /** موبایل: ۸ کارت در هر صفحه (سبک‌تر)؛ دسکتاپ بدون تغییر */
  const BUDGET_MOBILE_STEP = 8;
  const budgetShown = isMobile
    ? budgetFinderResults.slice(0, Math.max(BUDGET_MOBILE_STEP, budgetVisibleCount - (BUDGET_PAGE_SIZE - BUDGET_MOBILE_STEP)))
    : budgetVisibleResults;
  const budgetStep = isMobile ? BUDGET_MOBILE_STEP : BUDGET_PAGE_SIZE;

  const GONE_MSG =
    "متأسفانه این خودرو به فروش رسیده است. می‌توانید از سایر آگهی‌های موجود یا ثبت سفارش اختصاصی استفاده کنید.";
  /** آگهی این سفارش دیگر در لیست منتشرشده نیست (حذف یا فروخته شده) */
  const isListingGone = (o: SavedOrder) =>
    gulfLoaded &&
    !!o.carId &&
    (o.orderType === "existing" || !!o.sourceListingId) &&
    !approvedGulfCars.some((c) => c.id === o.carId);
  /** سفارش‌ها با وضعیت واقعی: اگر آگهی حذف شده، «فروش رفته» */
  const ordersEff = useMemo(
    () =>
      orders.map((o) =>
        isListingGone(o) && o.status !== "rejected"
          ? { ...o, status: "rejected" as const, rejectedReason: o.rejectedReason || GONE_MSG, listingDeleted: true }
          : o
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, approvedGulfCars, gulfLoaded]
  );
  const visibleOrders = useMemo(
    () => (ordersFilter === "all" ? ordersEff : ordersEff.filter((o) => o.status === ordersFilter)),
    [ordersEff, ordersFilter]
  );

  const scrollFormTop = () => {
    const el = orderTopRef.current;
    if (!el) return;
    // موبایل: پرش فوری به بالای فرم (بدون اسکرول آهسته از پایین)
    if (isMobileViewport()) {
      const html = document.documentElement;
      const prev = html.style.scrollBehavior;
      html.style.scrollBehavior = "auto";
      el.scrollIntoView({ block: "start" });
      html.style.scrollBehavior = prev;
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const refreshUserPhone = useCallback(() => {
    const p = getStoredPhone();
    setUserPhone(p);
    return p;
  }, []);

  useEffect(() => {
    const p = refreshUserPhone();
    if (p) {
      // شماره فرم همیشه همان شماره حساب است
      setForm((prev) => ({ ...prev, phone: p }));
    }
    const onAuth = () => {
      const next = refreshUserPhone();
      if (next) setForm((prev) => ({ ...prev, phone: next }));
    };
    window.addEventListener("freezzle-auth", onAuth as EventListener);
    return () => window.removeEventListener("freezzle-auth", onAuth as EventListener);
  }, [refreshUserPhone]);

  /** اسکرول لیست browse قبل از رفتن به detail — برای بازگشت دقیق */
  const browseScrollRef = useRef<{
    y: number;
    topInView: number | null;
    carId: string | null;
  } | null>(null);
  /** فقط وقتی از detail به browse برمی‌گردیم true است — ورود تازه به لیست همیشه از بالا */
  const pendingBrowseRestoreRef = useRef(false);

  const restoreBrowseScroll = useCallback(() => {
    const saved = browseScrollRef.current;
    if (!saved) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    const apply = () => {
      if (saved.carId && typeof saved.topInView === "number") {
        const el = document.querySelector(
          `[data-uae-car-id="${saved.carId}"]`
        ) as HTMLElement | null;
        if (el) {
          const delta = el.getBoundingClientRect().top - saved.topInView;
          window.scrollTo(0, Math.max(0, window.scrollY + delta));
          return;
        }
      }
      window.scrollTo(0, Math.max(0, saved.y));
    };
    const html = document.documentElement;
    html.style.scrollBehavior = "auto";
    html.style.opacity = "0";
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(() => {
        apply();
        html.style.opacity = "";
      });
    });
  }, []);

  const openView = (v: View, opts?: { restoreBrowse?: boolean }) => {
    setView(v);
    setSubmitted(false);
    if (v === "myorders") {
      const phone = getStoredPhone();
      const phoneNorm = phone ? normalizeIranPhone(phone) : null;
      setUserPhone(phoneNorm);
      if (!phoneNorm) {
        setOrders([]);
        setOrdersFilter("all");
        setAuthPurpose("myorders");
        setAuthOpen(true);
      } else {
        // شماره فرم همیشه برابر شماره پنل
        setForm((prev) => ({ ...prev, phone: phoneNorm }));
        setOrders(loadOrdersForCurrentUser(phoneNorm));
        setOrdersFilter("all");
      }
    }

    // ثبت در history مرورگر تا دکمه Back درست کار کند
    const params = new URLSearchParams(searchParams.toString());
    params.delete("ostep");
    params.delete("ointent");
    stepPushedRef.current = false;
    intentPushedRef.current = false;
    if (v === "home") {
      params.delete("view");
    } else {
      params.set("view", v);
    }
    const q = params.toString();
    const url = q ? `/order?${q}` : "/order";
    router.push(url, { scroll: false });

    // بازگشت از جزئیات خودرو به لیست — همان جای قبلی
    if (v === "browse" && opts?.restoreBrowse) {
      pendingBrowseRestoreRef.current = true;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          restoreBrowseScroll();
          pendingBrowseRestoreRef.current = false;
        });
      });
      return;
    }
    // ورود تازه به browse/home/… — موقعیت ذخیره‌شده را پاک کن تا از بالا شروع شود
    if (v === "browse" || v === "home") {
      pendingBrowseRestoreRef.current = false;
      browseScrollRef.current = null;
    }
    if (v === "detail") {
      // پرش فوری به بالا؛ بدون انیمیشن (CSS سراسری scroll-behavior: smooth را دور می‌زنیم)
      const html = document.documentElement;
      const prevSb = html.style.scrollBehavior;
      html.style.scrollBehavior = "auto";
      window.scrollTo(0, 0);
      window.setTimeout(() => {
        window.scrollTo(0, 0);
        html.style.scrollBehavior = prevSb;
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  /**
   * دکمه بازگشت UI در بخش سفارش:
   * history.back یا بازگشت به home
   */
  const goBackNav = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    openView("home");
  }, [router]);

  const startFreshOrder = () => {
    setForm(initialForm);
    setErrors({});
    setStep(1);
    setOrderIntent(null);
    setOrderBudgetBrands([]);
    setOrderBudgetBrandSearch("");
    setOrderBudgetBrandOpen(false);
    setBudgetLimit(null);
    setGuideBody("");
    setGuidePhotoIdx(0);
    openView("order");
  };

  const goOrderWithQuery = () => {
    setForm({ ...initialForm, model: query.trim() });
    setErrors({});
    setStep(1);
    setOrderIntent(query.trim() ? "model" : null);
    setBudgetLimit(null);
    setGuideBody("");
    setGuidePhotoIdx(0);
    openView("order");
  };

  const requestCar = (car: UaeCar) => {
    setSelectedCar(car);
    const accountPhone = userPhone || getStoredPhone() || "";
    setForm({
      ...initialForm,
      brand: car.brand,
      model: car.model,
      yearFrom: String(car.year),
      yearTo: String(car.year),
      km: String(car.km),
      sourceCountry: car.country,
      phone: accountPhone ? normalizeIranPhone(accountPhone) : "",
    });
    setErrors({});
    setOrderBlockMsg(
      accountPhone && hasOrderForCar(accountPhone, car.id)
        ? "قبلاً برای این خودرو درخواست داده‌اید"
        : ""
    );
    setSubmitted(false);
    setRefCode("");
    openView("quickorder");
  };

  const getQuickErrors = () => {
    const next: Partial<Record<keyof OrderForm, string>> = {};
    const name = form.name.trim();
    if (!name) next.name = "نام را وارد کنید";
    else if (name.length < 3) next.name = "نام باید حداقل ۳ حرف باشد";
    else if (name.length > 30) next.name = "نام حداکثر ۳۰ کاراکتر باشد";
    else if (!/^[\u0600-\u06FFa-zA-Z\s‌]+$/.test(name)) next.name = "فقط حروف فارسی یا انگلیسی مجاز است";

    const phone = normalizeIranPhone(form.phone || "");
    if (!phone) next.phone = "شماره موبایل را وارد کنید";
    else if (!/^09\d{9}$/.test(phone)) next.phone = "شماره موبایل معتبر وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹)";

    if (!form.zone) next.zone = "منطقه آزاد را انتخاب کنید";
    else if (form.zone === "سایر مناطق" && !form.zoneOther.trim()) {
      next.zoneOther = "نام منطقه آزاد را بنویسید";
    }

    if (form.notes && form.notes.length > 300) next.notes = "توضیح حداکثر ۳۰۰ کاراکتر باشد";
    return next;
  };

  /** ثبت سفارش خودروی موجود — همیشه با شماره حساب پنل */
  const finalizeQuickOrder = (accountPhone: string, snapshot?: OrderForm) => {
    const f = snapshot || form;
    const car = selectedCar;
    const title = car ? `${car.brand} ${car.model}` : `${f.brand} ${f.model}`.trim();
    // اولویت با شماره پنل/حساب تأییدشده — نه شماره آزاد فرم
    const panelPhone = normalizeIranPhone(getStoredPhone() || accountPhone || "");
    const phoneNorm = panelPhone || normalizeIranPhone(accountPhone);

    if (!phoneNorm) {
      setOrderBlockMsg("برای ثبت سفارش باید وارد حساب شوید");
      setLoading(false);
      pendingOrderRef.current = null;
      setAuthPurpose("submit");
      setAuthOpen(true);
      return;
    }

    if (car?.id && hasOrderForCar(phoneNorm, car.id)) {
      setOrderBlockMsg("قبلاً برای این خودرو درخواست داده‌اید");
      setLoading(false);
      pendingOrderRef.current = null;
      return;
    }

    setLoading(true);
    setOrderBlockMsg("");
    setTimeout(() => {
      const ref = "FZ-" + Math.floor(100000 + Math.random() * 900000);
      const now = new Date().toISOString();
      persistOrder({
        id: ref,
        title,
        status: "new",
        orderType: car ? (car.orderable ? "budget" : "existing") : "custom",
        date: "همین الان ثبت شد",
        createdAt: now,
        phone: phoneNorm,
        name: f.name.trim(),
        brand: car?.brand || f.brand || undefined,
        model: car?.model || f.model || undefined,
        yearFrom: car ? String(car.year) : f.yearFrom || undefined,
        yearTo: car ? String(car.year) : f.yearTo || undefined,
        year: car ? String(car.year) : undefined,
        km: car ? String(car.km) : f.km || undefined,
        budget: f.budget || undefined,
        color: f.color || car?.color || undefined,
        body: f.body || car?.body || undefined,
        sourceCountry: car?.country || f.sourceCountry || undefined,
        zone: f.zone === "سایر مناطق" ? f.zoneOther.trim() || f.zone : f.zone || undefined,
        urgency: f.urgency || undefined,
        notes: f.notes.trim() || undefined,
        regional: f.regional || car?.regional || undefined,
        fuel: f.fuel || car?.fuel || undefined,
        contactPref: f.contactPref || undefined,
        carId: car?.id,
        carTitle: car ? `${car.brand} ${car.model}`.trim() : undefined,
        // فقط آگهی واقعی فروشنده گلف → هدف‌گیری همان فروشنده
        targetSellerId:
          car?.sellerListing && car?.gulfSellerId && !car.orderable ? car.gulfSellerId : undefined,
        sourceListingId:
          car?.sellerListing && car?.id && !car.orderable ? car.id : undefined,
        carSnapshot: car
          ? { year: car.year, km: car.km, priceAed: car.price, priceUsd: car.priceUsd, currency: car.currency }
          : undefined,
      });
      setForm((prev) => ({ ...prev, phone: phoneNorm }));
      setUserPhone(phoneNorm);
      setOrders(loadOrdersForCurrentUser(phoneNorm));
      setRefCode(ref);
      setSubmitted(true);
      setLoading(false);
      pendingOrderRef.current = null;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 600);
  };

  const handleQuickSubmit = () => {
    const stored = getStoredPhone();
    const storedNorm = stored ? normalizeIranPhone(stored) : "";
    // شماره تماس سفارش همیشه باید با شماره پنل یکی باشد
    const formPhone = storedNorm || normalizeIranPhone(form.phone);
    const car = selectedCar;

    const all = getQuickErrors();
    // وقتی لاگین است، خطای شماره فرم را نادیده بگیر
    if (storedNorm) delete all.phone;
    else if (!formPhone) all.phone = "شماره موبایل را وارد کنید";
    setErrors(all);
    if (Object.keys(all).length > 0) return;

    // هر شماره فقط یک‌بار برای یک ماشین مشخص
    if (storedNorm && car?.id && hasOrderForCar(storedNorm, car.id)) {
      setOrderBlockMsg("قبلاً برای این خودرو درخواست داده‌اید");
      return;
    }
    setOrderBlockMsg("");

    // اگر وارد حساب است: شماره پنل قفل است و مستقیم ثبت می‌شود
    if (storedNorm) {
      const formSnapshot: OrderForm = { ...form, phone: storedNorm };
      finalizeQuickOrder(storedNorm, formSnapshot);
      return;
    }

    // نشست ایمیل/رمز: هویت از بک‌اند، شماره تماس از همان فرم سفارش
    if (sessionAuthed && isValidIranianMobile(formPhone)) {
      finalizeQuickOrder(formPhone, { ...form, phone: formPhone });
      return;
    }

    // اگر وارد نیست: اول لاگین (OTP) — بعد از تأیید، سفارش با همان شماره پنل ثبت می‌شود
    const formSnapshot: OrderForm = { ...form, phone: formPhone };
    const title = car ? `${car.brand} ${car.model}` : `${form.brand} ${form.model}`.trim();
    pendingOrderRef.current = { title, form: formSnapshot, kind: "quick" };
    setAuthPurpose("submit");
    setAuthOpen(true);
  };

  const buildWhatsAppUrl = () => {
    const car = selectedCar;
    const contactLabel =
      CONTACT_PREF_OPTIONS.find((o) => o.value === form.contactPref)?.label || form.contactPref;
    const lines = [
      "سلام، درخواست خودرو از فری‌زل:",
      car ? `${car.brand} ${car.model} — ${toPersianDigits(car.year)}` : `${form.brand} ${form.model}`,
      car ? `قیمت تقریبی: ${fmt(carPriceToman(car, aedRate, usdRate))} تومان (${carForeignLabel(car)})` : "",
      car ? `مبدأ: ${car.country} · ${car.city}` : "",
      `کد پیگیری: ${refCode}`,
      `نام: ${form.name}`,
      `موبایل: ${form.phone}`,
      contactLabel ? `روش تماس: ${contactLabel}` : "",
      form.zone
        ? `منطقه آزاد: ${form.zone === "سایر مناطق" ? form.zoneOther.trim() || form.zone : form.zone}`
        : "",
      form.notes ? `توضیح: ${form.notes}` : "",
    ].filter(Boolean);
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const openDetail = (car: UaeCar) => {
    // ذخیره موقعیت لیست قبل از رفتن به جزئیات
    let topInView: number | null = null;
    try {
      const el = document.querySelector(
        `[data-uae-car-id="${car.id}"]`
      ) as HTMLElement | null;
      if (el) topInView = el.getBoundingClientRect().top;
    } catch {
      /* ignore */
    }
    browseScrollRef.current = {
      y: window.scrollY,
      topInView,
      carId: car.id,
    };
    pendingBrowseRestoreRef.current = true;

    setSelectedCar(car);
    setDetailPhotoIdx(0);
    setLightboxOpen(false);
    setDescExpanded(false);
    setFeatExpanded(false);
    setTechExpanded(false);
    setDetailFrom("browse"); openView("detail");
  };

  const update = (field: keyof OrderForm, value: string) => {
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: undefined }));
  };

  const MAX_KM = 1_000_000;
  /** سقف قیمت فیلتر/بودجه — ۵۰۰ میلیارد تومان (۱۲ رقم) */
  const MAX_PRICE_TOMAN = 500_000_000_000;
  const MAX_PRICE_DIGITS = 12;
  const MAX_KM_DIGITS = 7;
  const MIN_YEAR = 2010;
  const MAX_YEAR = new Date().getFullYear() + 1;

  /** فقط رقم، حداکثر ۴ کاراکتر — برای فیلتر و فرم سفارش */
  const sanitizeYearInput = (raw: string) =>
    toEnglishDigits(raw).replace(/\D/g, "").slice(0, 4);

  /** بعد از خروج از فیلد، سال را در بازه مجاز نگه می‌دارد */
  const clampYearValue = (raw: string) => {
    const digits = sanitizeYearInput(raw);
    if (!digits) return "";
    if (digits.length < 4) return digits; // هنوز در حال تایپ
    const n = Number(digits);
    if (!Number.isFinite(n)) return "";
    if (n < MIN_YEAR) return String(MIN_YEAR);
    if (n > MAX_YEAR) return String(MAX_YEAR);
    return String(n);
  };

  /** قیمت: فقط رقم، حداکثر ۱۲ رقم */
  const sanitizePriceInput = (raw: string) =>
    toEnglishDigits(raw).replace(/\D/g, "").slice(0, MAX_PRICE_DIGITS);

  const clampPriceValue = (raw: string) => {
    const digits = sanitizePriceInput(raw);
    if (!digits) return "";
    const n = Number(digits);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n > MAX_PRICE_TOMAN) return String(MAX_PRICE_TOMAN);
    return String(n);
  };

  /** کارکرد: فقط رقم، حداکثر ۷ رقم و سقف ۱ میلیون */
  const sanitizeKmInput = (raw: string) =>
    toEnglishDigits(raw).replace(/\D/g, "").slice(0, MAX_KM_DIGITS);

  const clampKmValue = (raw: string) => {
    const digits = sanitizeKmInput(raw);
    if (!digits) return "";
    const n = Number(digits);
    if (!Number.isFinite(n) || n < 0) return "";
    if (n > MAX_KM) return String(MAX_KM);
    return String(n);
  };

  const getErrors = () => {
    const next: Partial<Record<keyof OrderForm, string>> = {};
    const name = form.name.trim();
    if (!name) next.name = "نام را وارد کنید";
    else if (name.length < 3) next.name = "نام باید حداقل ۳ حرف باشد";
    else if (name.length > 30) next.name = "نام حداکثر ۳۰ کاراکتر باشد";

    // اگر وارد حساب است شماره پنل معتبر است (حتی اگر form.phone خالی مانده باشد)
    const accountPhone = normalizeIranPhone(userPhone || getStoredPhone() || "");
    const phoneDigits = accountPhone || normalizeIranPhone(form.phone || "");
    if (!phoneDigits) next.phone = "شماره موبایل را وارد کنید";
    else if (!/^09\d{9}$/.test(phoneDigits))
      next.phone = "شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹)";

    if (orderIntent === "model" && !form.brand) next.brand = "برند را انتخاب کنید";
    if (orderIntent === "budget" || budgetLimit) {
      if (!form.budget) next.budget = "بودجه را وارد کنید";
      else {
        const b = Number(parsePriceInput(form.budget));
        if (!Number.isFinite(b) || b <= 0) next.budget = "بودجه معتبر وارد کنید";
        else if (b > MAX_PRICE_TOMAN)
          next.budget = `بودجه حداکثر ${fmt(MAX_PRICE_TOMAN)} تومان است`;
      }
    } else if (form.budget) {
      const b = Number(parsePriceInput(form.budget));
      if (Number.isFinite(b) && b > MAX_PRICE_TOMAN)
        next.budget = `بودجه حداکثر ${fmt(MAX_PRICE_TOMAN)} تومان است`;
    }
    if (budgetLimit && form.budget) {
      const b = Number(parsePriceInput(form.budget));
      const hardMin = Math.round(budgetLimit.min * 0.5);
      if (Number.isFinite(b) && b < hardMin) {
        next.budget = `بودجه خیلی کمتر از قیمت بازار این مدل است (حداقل حدود ${fmt(hardMin)} تومان)`;
      }
    }
    if (!form.zone) next.zone = "منطقه آزاد را انتخاب کنید";
    else if (form.zone === "سایر مناطق" && !form.zoneOther.trim())
      next.zoneOther = "نام منطقه آزاد را بنویسید";

    const kmNum = Number(parsePriceInput(form.km) || "0");
    if (form.km && Number.isFinite(kmNum) && kmNum > MAX_KM) {
      next.km = `کارکرد حداکثر ${toPersianDigits(MAX_KM.toLocaleString("en-US"))} کیلومتر است`;
    }

    const yFrom = Number(toEnglishDigits(form.yearFrom));
    const yTo = Number(toEnglishDigits(form.yearTo));
    if (!form.yearFrom.trim()) {
      next.yearFrom = "سال شروع را وارد کنید";
    } else if (!Number.isFinite(yFrom) || yFrom < MIN_YEAR || yFrom > MAX_YEAR) {
      next.yearFrom = `سال باید بین ${toPersianDigits(MIN_YEAR)} تا ${toPersianDigits(MAX_YEAR)} باشد`;
    }
    if (!form.yearTo.trim()) {
      next.yearTo = "سال پایان را وارد کنید";
    } else if (!Number.isFinite(yTo) || yTo < MIN_YEAR || yTo > MAX_YEAR) {
      next.yearTo = `سال باید بین ${toPersianDigits(MIN_YEAR)} تا ${toPersianDigits(MAX_YEAR)} باشد`;
    }
    if (form.yearFrom && form.yearTo && Number.isFinite(yFrom) && Number.isFinite(yTo) && yFrom > yTo) {
      next.yearTo = "سال پایانی نباید از سال شروع کمتر باشد";
    }

    return next;
  };

  const stepOfField = (field: keyof OrderForm): Step => {
    if (stepFields[1].includes(field)) return 1;
    if (stepFields[2].includes(field)) return 2;
    return 3;
  };

  const goNext = () => {
    const all = getErrors();
    const requiredForStep: Record<Step, (keyof OrderForm)[]> = {
      1: [
        ...(orderIntent === "model" ? (["brand"] as (keyof OrderForm)[]) : []),
        "yearFrom",
        "yearTo",
      ],
      2: [
        ...(orderIntent === "budget" || budgetLimit
          ? (["budget"] as (keyof OrderForm)[])
          : []),
        "zone",
        ...(form.zone === "سایر مناطق" ? (["zoneOther"] as (keyof OrderForm)[]) : []),
      ],
      3: ["name", "phone"],
    };
    const stepErrors: Partial<Record<keyof OrderForm, string>> = {};
    for (const f of requiredForStep[step]) {
      if (all[f]) stepErrors[f] = all[f];
    }
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    setErrors({});
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s));
    scrollFormTop();
  };

  const goBack = () => {
    setErrors({});
    setStep((s) => (s > 1 ? ((s - 1) as Step) : s));
    scrollFormTop();
  };

  const finalizeOrder = useCallback(
    (phone: string, title: string, snapshot?: OrderForm) => {
      // اولویت با شماره پنل تأییدشده — شماره فرم آزاد پذیرفته نمی‌شود
      const panelPhone = normalizeIranPhone(getStoredPhone() || phone || "");
      const phoneNorm = panelPhone || normalizeIranPhone(phone);
      if (!phoneNorm) {
        setOrderBlockMsg("برای ثبت سفارش باید وارد حساب شوید");
        setLoading(false);
        pendingOrderRef.current = null;
        setAuthPurpose("submit");
        setAuthOpen(true);
        return;
      }

      setLoading(true);
      const f = snapshot || form;
      const deliveryZone =
        f.zone === "سایر مناطق" ? f.zoneOther.trim() || f.zone : f.zone;
      setTimeout(() => {
        const ref = "FZ-" + Math.floor(100000 + Math.random() * 900000);
        const now = new Date().toISOString();
        // نوع سفارش فقط از مسیر ورود تعیین می‌شود — نه از پر بودن فیلد بودجه
        // budget: کارت «انتخاب بر اساس بودجه» یا intent بودجه
        // custom: کارت «سفارش خودرو دلخواه» / مدل
        // existing: از لیست موجودی (finalizeQuickOrder)
        const orderType: SavedOrder["orderType"] =
          orderIntent === "budget" ? "budget" : "custom";
        // همه سفارش‌های جدید با وضعیت new — ارسال به فروشنده فقط بعد از تأیید ادمین
        persistOrder({
          id: ref,
          title,
          status: "new",
          orderType,
          date: "همین الان ثبت شد",
          createdAt: now,
          phone: phoneNorm,
          name: f.name.trim(),
          brand: f.brand || undefined,
          model: f.model || undefined,
          yearFrom: f.yearFrom || undefined,
          yearTo: f.yearTo || undefined,
          km: f.km || undefined,
          budget: f.budget || undefined,
          color: f.color || undefined,
          body: f.body || undefined,
          sourceCountry: f.sourceCountry || undefined,
          zone: deliveryZone || undefined,
          urgency: f.urgency || undefined,
          notes: f.notes.trim() || undefined,
          regional: f.regional || undefined,
          fuel: f.fuel || undefined,
          contactPref: f.contactPref || undefined,
        });
        setRefCode(ref);
        setSubmitted(true);
        setLoading(false);
        setForm({ ...initialForm, phone: phoneNorm });
        setStep(1);
        setOrderIntent(null);
        setOrderBudgetBrands([]);
        setOrderBudgetBrandSearch("");
        setOrderBudgetBrandOpen(false);
        setBudgetLimit(null);
        setGuideBody("");
        setGuidePhotoIdx(0);
        pendingOrderRef.current = null;
        setUserPhone(phoneNorm);
        setOrders(loadOrdersForCurrentUser(phoneNorm));
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 600);
    },
    [form, orderIntent]
  );

  const handleSubmit = () => {
    // همگام‌سازی اجباری شماره فرم با شماره پنل قبل از اعتبارسنجی
    const accountPhone = normalizeIranPhone(userPhone || getStoredPhone() || "");
    if (accountPhone && form.phone !== accountPhone) {
      setForm((p) => ({ ...p, phone: accountPhone }));
    }

    const all = getErrors();
    // اگر لاگین است، خطای خالی بودن form.phone را حذف کن
    if (accountPhone) delete all.phone;

    const step3Fields: (keyof OrderForm)[] = ["name", "phone"];
    const step3Errors: Partial<Record<keyof OrderForm, string>> = {};
    for (const f of step3Fields) {
      if (all[f]) step3Errors[f] = all[f];
    }
    if (Object.keys(step3Errors).length > 0) {
      setErrors(step3Errors);
      setStep(3);
      scrollFormTop();
      return;
    }
    if (Object.keys(all).length > 0) {
      setErrors(all);
      const badField = (Object.keys(all) as (keyof OrderForm)[])[0];
      setStep(stepOfField(badField));
      scrollFormTop();
      return;
    }
    const brandStr =
      orderIntent === "budget"
        ? orderBudgetBrands.length > 0
          ? orderBudgetBrands.join("، ")
          : form.brand
        : form.brand;
    const formSnapshot: OrderForm = {
      ...form,
      brand: brandStr,
      km: form.km || "0",
      // شماره همیشه از پنل؛ اگر لاگین نیست بعد از OTP جایگزین می‌شود
      phone: accountPhone || normalizeIranPhone(form.phone),
    };
    const title =
      orderIntent === "budget"
        ? brandStr
          ? `بر اساس بودجه · ${brandStr}`
          : "پیشنهاد بر اساس بودجه"
        : `${formSnapshot.brand} ${formSnapshot.model}`.trim() || "سفارش اختصاصی";

    // اگر وارد حساب است: مستقیم با شماره پنل ثبت کن
    const stored = getStoredPhone();
    const storedNorm = stored ? normalizeIranPhone(stored) : "";
    if (storedNorm) {
      finalizeOrder(storedNorm, title, { ...formSnapshot, phone: storedNorm });
      return;
    }

    // نشست ایمیل/رمز: هویت مستقل از شماره تماس است؛ شماره معتبرِ فرم پذیرفته می‌شود
    if (sessionAuthed && isValidIranianMobile(formSnapshot.phone)) {
      const contactPhone = normalizeIranPhone(formSnapshot.phone);
      finalizeOrder(contactPhone, title, { ...formSnapshot, phone: contactPhone });
      return;
    }

    // اگر وارد نیست: اول لاگین — بعد از OTP سفارش با شماره تأییدشده پنل ثبت می‌شود
    pendingOrderRef.current = {
      title,
      form: formSnapshot,
      kind: "custom",
    };
    setAuthPurpose("submit");
    setAuthOpen(true);
  };

  const onAuthSuccess = () => {
    // ورود ایمیل/رمز شماره تماس نمی‌سازد: شماره موجود حفظ می‌شود و هیچ‌گاه
    // ایمیل در فیلد یا متغیر شماره قرار نمی‌گیرد.
    setAuthOpen(false);

    const storedPhone = normalizeIranPhone(userPhone || getStoredPhone() || "");
    const pendingPhone = normalizeIranPhone(
      pendingOrderRef.current?.form.phone || form.phone || ""
    );
    const contactPhone = isValidIranianMobile(storedPhone)
      ? storedPhone
      : isValidIranianMobile(pendingPhone)
        ? pendingPhone
        : "";

    if (contactPhone) {
      setUserPhone(contactPhone);
      setForm((p) => ({ ...p, phone: contactPhone }));
    }

    if (authPurpose === "submit" && pendingOrderRef.current) {
      const pending = pendingOrderRef.current;
      if (contactPhone) {
        // بعد از لاگین، سفارش با همان شماره تماسِ موجود ثبت می‌شود
        if (pending.kind === "quick") {
          finalizeQuickOrder(contactPhone, { ...pending.form, phone: contactPhone });
        } else {
          finalizeOrder(contactPhone, pending.title, { ...pending.form, phone: contactPhone });
        }
      } else {
        // بدون شماره معتبر سفارش ناتمام می‌ماند؛ شماره را باید در فرم وارد کرد
        setOrderBlockMsg("برای ثبت سفارش، شماره موبایل معتبر وارد کنید");
        setErrors((p) => ({
          ...p,
          phone: "شماره موبایل معتبر وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹)",
        }));
      }
    }
    if (authPurpose === "myorders" && contactPhone) {
      setOrders(loadOrdersForCurrentUser(contactPhone));
      setOrdersFilter("all");
      setView("myorders");
      try {
        const params = new URLSearchParams(window.location.search);
        params.set("view", "myorders");
        const q = params.toString();
        window.history.replaceState(null, "", q ? `/order?${q}` : "/order?view=myorders");
      } catch {
        /* ignore */
      }
    }
    setAuthPurpose(null);
  };

  const copyRefCode = async () => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const statusStyle: Record<string, string> = {
    new: "bg-[#EAF1FB] text-[#2D6FC4]",
    searching: "bg-[var(--brass-pale)] text-[var(--brass)]",
    found: "bg-[var(--green-pale)] text-[var(--green)]",
    rejected: "bg-[var(--red-pale)] text-[var(--red-text)]",
  };
  /** برچسب کوتاه فیلتر وضعیت در «سفارش‌های من» */
  const statusShort: Record<string, string> = {
    all: "همه",
    new: "ثبت شد",
    searching: "در حال جستجو",
    found: "مشاهده درخواست",
    rejected: "فروش رفته",
  };
  const statusLabel: Record<string, string> = {
    new: "ثبت شد",
    searching: "در حال جستجو",
    found: "مشاهده درخواست",
    rejected: "فروش رفته است",
  };
  /** برچسب وضعیت — روی آگهی موجود همیشه «ثبت شد» مگر رد (فروش رفته) */
  const statusLabelFor = (o: SavedOrder) => {
    const isExisting =
      o.orderType === "existing" || Boolean(o.carId);
    if (isExisting) {
      if (o.status === "rejected") return "فروش رفته است";
      return "ثبت شد";
    }
    return statusLabel[o.status] || o.status;
  };
  const orderTypeLabel = (t?: SavedOrder["orderType"]) => {
    if (t === "existing") return "خودروی موجود";
    if (t === "budget") return "بر اساس بودجه";
    return "سفارش اختصاصی";
  };

  const inputCls = (err?: string) =>
    `w-full border rounded-xl max-sm:rounded-2xl px-3.5 max-sm:px-4 py-2.5 max-sm:py-3.5 text-[14px] max-sm:placeholder:text-[13.5px] outline-none transition-colors focus:ring-2 focus:ring-offset-0 ${
      err
        ? "border-[var(--red-text)] bg-[var(--red-pale)] focus:ring-[var(--red-text)]/20"
        : "border-[var(--line)] bg-[var(--paper)] focus:border-[var(--green)] focus:bg-white focus:ring-[var(--green)]/15"
    }`;

  return (
    <div
      className="min-h-screen bg-[var(--paper)] max-sm:overflow-x-clip"
      style={{
        backgroundImage: "radial-gradient(var(--line) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className={view === "detail" ? "max-sm:hidden sm:contents" : "contents"}>
        <Header />
      </div>

      {/* فقط موبایل (زیر ۶۴۰px) — روی دسکتاپ هیچ اثری ندارد */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes fzSheetUp {
          from { transform: translateY(28px); opacity: 0; }
          to { transform: none; opacity: 1; }
        }
        @media (max-width: 639px) {
          h1, h2, h3 { text-wrap-style: balance; }
          span[class*="rounded-full"] { white-space: nowrap; } .fz-hero-badge { white-space: normal !important; min-width: 0; overflow-wrap: anywhere; }
          input[class*="text-[12"],
          input[class*="text-[13"],
          input[class*="text-[14"],
          input[class*="text-[15"],
          select[class*="text-[12"],
          select[class*="text-[13"],
          select[class*="text-[14"],
          select[class*="text-[15"],
          textarea[class*="text-[12"],
          textarea[class*="text-[13"],
          textarea[class*="text-[14"],
          textarea[class*="text-[15"] {
            font-size: 16px !important;
          }
          /* حذف همه اسکرول‌بارهای خاکستری (لیست‌ها، شیت‌ها، فیلترها) — اسکرول لمسی سالم می‌ماند */
          div, ul, section, aside {
            scrollbar-width: none;
          }
          div::-webkit-scrollbar, ul::-webkit-scrollbar, section::-webkit-scrollbar, aside::-webkit-scrollbar {
            display: none;
            width: 0;
            height: 0;
          }
          /* اسکرول روان‌تر داخل شیت‌ها و لیست‌ها */
          [class*="overflow-y-auto"], [class*="overflow-x-auto"] {
            -webkit-overflow-scrolling: touch;
            overscroll-behavior: contain;
          }
          /* انیمیشن سبک‌تر: فقط ویژگی‌های ارزان */
          .transition-all {
            transition-property: transform, opacity, background-color, border-color, color !important;
          }
          button, a, input, select, textarea {
            transition-duration: 120ms;
            -webkit-tap-highlight-color: transparent;
          }
          button,
          select,
          [role="button"] {
            touch-action: manipulation;
          }
          html {
            -webkit-text-size-adjust: 100%;
          }
        }
      `,
        }}
      />

      {/* ========== HOME ========== */}
      {view === "home" && (
        <>
          <section className="relative bg-[var(--ink)] text-white overflow-hidden">
            <div
              className="absolute inset-0 opacity-[0.06] pointer-events-none"
              style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "20px 20px" }}
            />
            <div
              className="absolute -left-20 -top-16 w-[360px] h-[360px] rounded-full pointer-events-none"
              style={{ background: "radial-gradient(circle, rgba(192,138,62,0.18) 0%, transparent 70%)" }}
            />
            <div
              className="absolute -right-24 bottom-0 w-[300px] h-[300px] rounded-full pointer-events-none"
              style={{ background: "radial-gradient(circle, rgba(192,138,62,0.10) 0%, transparent 70%)" }}
            />
            <div className="relative max-w-[780px] mx-auto px-6 py-14 md:py-20 text-center">
              <h1 className="font-extrabold text-[30px] max-sm:text-[25px] max-sm:leading-[1.75] md:text-[36px] leading-[1.4]">
                خودروی رویایی‌ات را از{" "}
                <span className="text-[var(--brass-light)]">امارات و <span className="md:whitespace-nowrap">کشورهای حاشیه خلیج فارس</span></span> برایت می‌آوریم
              </h1>
              <p className="mt-4 text-[#b9c0c4] text-[15px] leading-7 max-w-[480px] mx-auto">
                فری‌زل خودرو را در امارات، قطر، عمان، کویت و بحرین پیدا و خریداری می‌کند و در قشم، کیش یا هر منطقه آزادی که بخواهید تحویل می‌دهد.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-6 max-sm:grid max-sm:grid-cols-[repeat(3,minmax(0,1fr))] max-sm:gap-1.5 max-sm:mt-5">
                <span className="bg-white/10 text-white text-[11.5px] font-bold px-3.5 py-1.5 rounded-full border border-white/15 max-sm:rounded-xl max-sm:px-1.5 max-sm:py-2 max-sm:text-[10.5px] max-sm:leading-[1.6] max-sm:text-center max-sm:flex max-sm:items-center max-sm:justify-center fz-hero-badge">
                  بدون هزینه تا یافتن خودرو
                </span>
                <span className="bg-white/10 text-white text-[11.5px] font-bold px-3.5 py-1.5 rounded-full border border-white/15 max-sm:rounded-xl max-sm:px-1.5 max-sm:py-2 max-sm:text-[10.5px] max-sm:leading-[1.6] max-sm:text-center max-sm:flex max-sm:items-center max-sm:justify-center fz-hero-badge">
                  پاسخ تا ۴۸ ساعت
                </span>
                <span className="bg-white/10 text-white text-[11.5px] font-bold px-3.5 py-1.5 rounded-full border border-white/15 max-sm:rounded-xl max-sm:px-1.5 max-sm:py-2 max-sm:text-[10.5px] max-sm:leading-[1.6] max-sm:text-center max-sm:flex max-sm:items-center max-sm:justify-center fz-hero-badge">
                  تحویل در تمامی مناطق آزاد
                </span>
              </div>
            </div>
          </section>

          {/* سه مسیر — اندازه مشابه اسکرین‌شات، مشاهده رنگی */}
          <div className="w-full px-3 sm:px-5 lg:px-8 -mt-[28px] sm:-mt-[30px] relative z-10">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5 max-w-[1280px] mx-auto">
              {/* لیست خودروهای موجود */}
              <button
                type="button"
                onClick={() => openView("browse")}
                className="group relative w-full bg-white border-2 border-[var(--green)]/35 hover:border-[var(--green)] rounded-[22px] px-5 sm:px-6 py-[18px] sm:py-5 flex items-center gap-4 text-right max-sm:rounded-[18px] max-sm:px-4 max-sm:py-3.5 max-sm:gap-2.5 shadow-[0_14px_36px_rgba(20,23,28,0.10)] hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(14,64,52,0.16)] transition-all cursor-pointer min-h-[88px] sm:min-h-[96px] max-sm:min-h-[72px] active:scale-[0.99]"
              >
                <div className="w-12 h-12 sm:w-[52px] sm:h-[52px] max-sm:w-11 max-sm:h-11 rounded-xl bg-[var(--green)] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-md">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M21 21l-4.3-4.3" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-[15px] sm:text-[16px] max-sm:text-[14px] text-[var(--text)] leading-snug">
                    لیست خودروهای موجود
                  </h3>
                  <p className="text-[12.5px] sm:text-[13px] text-[var(--muted)] leading-5 mt-1.5 max-sm:hidden">
                    نمونه‌های امارات و حاشیه خلیج فارس
                  </p>
                </div>
                <span className="shrink-0 flex items-center gap-1 max-sm:gap-0.5 text-[13.5px] max-sm:text-[12.5px] font-extrabold text-[var(--green)] group-hover:text-[var(--green)] transition-colors">
                  مشاهده
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </span>
              </button>

              {/* سفارش خودرو دلخواه */}
              <button
                type="button"
                onClick={startFreshOrder}
                className="group relative w-full bg-white border-2 border-[var(--brass)]/40 hover:border-[var(--brass)] rounded-[22px] px-5 sm:px-6 py-[18px] sm:py-5 flex items-center gap-4 text-right max-sm:rounded-[18px] max-sm:px-4 max-sm:py-3.5 max-sm:gap-2.5 shadow-[0_14px_36px_rgba(20,23,28,0.10)] hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(192,138,62,0.18)] transition-all cursor-pointer min-h-[88px] sm:min-h-[96px] max-sm:min-h-[72px] active:scale-[0.99]"
              >
                <div className="w-12 h-12 sm:w-[52px] sm:h-[52px] max-sm:w-11 max-sm:h-11 rounded-xl bg-[var(--brass)] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-md">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-[15px] sm:text-[16px] max-sm:text-[14px] text-[var(--text)] leading-snug">
                    سفارش خودرو دلخواه
                  </h3>
                  <p className="text-[12.5px] sm:text-[13px] text-[var(--muted)] leading-5 mt-1.5 max-sm:hidden">
                    مدل یا بودجه‌ات را بگو — پیدا می‌کنیم
                  </p>
                </div>
                <span className="shrink-0 flex items-center gap-1 max-sm:gap-0.5 text-[13.5px] max-sm:text-[12.5px] font-extrabold text-[var(--brass)] group-hover:text-[var(--brass)] transition-colors">
                  سفارش
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </span>
              </button>

              {/* انتخاب بر اساس بودجه */}
              <button
                type="button"
                onClick={() => {
                  setBudgetToman(7_685_000_000);
                  setBudgetBrands([]);
                  setBudgetBrandSearch("");
                  setBudgetYear("");
                  setBudgetBody("");
                  setBudgetVisibleCount(BUDGET_PAGE_SIZE);
                  openView("budget");
                }}
                className="group relative w-full bg-white border-2 border-[var(--brass)]/30 hover:border-[var(--brass)]/70 rounded-[22px] px-5 sm:px-6 py-[18px] sm:py-5 flex items-center gap-4 text-right max-sm:rounded-[18px] max-sm:px-4 max-sm:py-3.5 max-sm:gap-2.5 shadow-[0_14px_36px_rgba(20,23,28,0.10)] hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(192,138,62,0.14)] transition-all cursor-pointer min-h-[88px] sm:min-h-[96px] max-sm:min-h-[72px] active:scale-[0.99]"
              >
                <div className="w-12 h-12 sm:w-[52px] sm:h-[52px] max-sm:w-11 max-sm:h-11 rounded-xl bg-[var(--brass-pale)] text-[var(--brass)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-md border border-[var(--brass)]/25">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2.5L21.5 12 12 21.5 2.5 12 12 2.5z" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-[15px] sm:text-[16px] max-sm:text-[14px] text-[var(--text)] leading-snug">
                    انتخاب بر اساس بودجه
                  </h3>
                  <p className="text-[12.5px] sm:text-[13px] text-[var(--muted)] leading-5 mt-1.5 max-sm:hidden">
                    بودجه‌ات را بگو تا گزینه‌های متناسب را ببینی
                  </p>
                </div>
                <span className="shrink-0 flex items-center gap-1 max-sm:gap-0.5 text-[13.5px] max-sm:text-[12.5px] font-extrabold text-[var(--green)] group-hover:text-[var(--green)] transition-colors">
                  شروع
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </span>
              </button>
            </div>
            <p className="text-center text-[12.5px] max-sm:text-[13.5px] max-sm:leading-7 max-sm:[text-wrap:balance] max-sm:px-3 text-[var(--muted)] mt-5 leading-6">
              اول لیست موجود را ببینید؛ اگر خودرویتان نبود، سفارش اختصاصی ثبت کنید.
            </p>
          </div>

          {/* نقشه راه سفارش — از اولین درخواست تا تحویل */}
          <div className="w-full mt-8 sm:mt-10 py-10 sm:py-12 bg-[var(--paper)]">
            <div className="max-w-[1100px] mx-auto px-5 sm:px-6">
              <p className="text-center text-[12.5px] font-bold text-[var(--brass)] tracking-wide mb-2">
                نقشه راه سفارش
              </p>
              <h2 className="text-center text-[22px] sm:text-[26px] max-sm:text-[23px] max-sm:[text-wrap:balance] font-extrabold text-[var(--text)] leading-snug mb-2">
                از اولین درخواست تا تحویل خودرو
              </h2>
              <p className="text-center text-[13.5px] max-sm:text-[14px] max-sm:leading-7 max-sm:[text-wrap:balance] text-[var(--muted)] leading-6 mb-10 sm:mb-12 max-w-[520px] mx-auto">
                در هر مرحله می‌دانی درخواستت در چه وضعیتی است و قدم بعدی چیست.
              </p>

              <div className="relative">
                {/* خط اتصال افقی — فقط دسکتاپ */}
                <div className="hidden lg:block absolute top-[22px] left-[8%] right-[8%] h-px bg-[var(--brass)]/25" />

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 max-sm:gap-x-1.5 gap-y-8">
                  {[
                    {
                      n: "۱",
                      t: "انتخاب خودرو",
                      d: "از موجودی یا سفارش اختصاصی، مشخصات را انتخاب می‌کنی.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="9" />
                          <circle cx="12" cy="12" r="5" />
                          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
                        </svg>
                      ),
                    },
                    {
                      n: "۲",
                      t: "ثبت درخواست",
                      d: "نام، شماره تماس، خودرو و منطقه آزاد مقصد ثبت می‌شود.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                        </svg>
                      ),
                    },
                    {
                      n: "۳",
                      t: "بررسی و استعلام",
                      d: "موجودی، مشخصات، شرایط ورود و هزینه‌های جانبی بررسی می‌شود.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      ),
                    },
                    {
                      n: "۴",
                      t: "اعلام پیش‌فاکتور",
                      d: "جزئیات هزینه‌ها برای بررسی و تأیید در اختیار شما قرار می‌گیرد.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      ),
                    },
                    {
                      n: "۵",
                      t: "هماهنگی خرید و حمل",
                      d: "بعد از تأیید شما، هماهنگی‌های اجرایی و مدارک انجام می‌شود.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M19 12H5" />
                          <path d="m11 18-6-6 6-6" />
                        </svg>
                      ),
                    },
                    {
                      n: "۶",
                      t: "ترخیص و تحویل",
                      d: "مراحل لازم تا تحویل در مقصد طبق توافق پیگیری می‌شود.",
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                          <line x1="4" y1="22" x2="4" y2="15" />
                        </svg>
                      ),
                    },
                  ].map((s) => (
                    <div key={s.n} className="relative flex flex-col items-center text-center">
                      <div className="w-12 h-12 rounded-[14px] bg-white border border-[var(--line)] text-[var(--ink)] flex items-center justify-center mb-3 shadow-[0_2px_10px_rgba(20,23,28,0.05)] relative z-10">
                        {s.icon}
                      </div>
                      <div className="text-[13.5px] max-sm:text-[13px] max-sm:[text-wrap:balance] font-extrabold text-[var(--text)] mb-1.5 leading-snug">
                        {s.n}. {s.t}
                      </div>
                      <div className="text-[11.5px] text-[var(--muted)] leading-5 max-w-[160px] max-sm:text-[12.5px] max-sm:leading-6 max-sm:max-w-none max-sm:[text-wrap:balance]">
                        {s.d}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* اعتماد */}
          <div className="max-w-[960px] mx-auto px-6 mt-10 mb-2">
            <div className="rounded-2xl bg-white border border-[var(--line)] p-6 md:p-8">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center sm:text-right">
                <div>
                  <div className="w-11 h-11 mx-auto sm:mx-0 rounded-xl bg-[var(--paper)] text-[var(--ink)] flex items-center justify-center mb-3">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                  </div>
                  <div className="text-[14px] max-sm:text-[15.5px] max-sm:mb-2 font-extrabold text-[var(--text)] mb-1.5">واسطه مطمئن، نه فروشنده</div>
                  <p className="text-[12.5px] text-[var(--muted)] leading-6 max-sm:text-[13.5px] max-sm:leading-[1.9] max-sm:[text-wrap:balance] max-sm:px-1">
                    خودرو را از فروشنده امارات می‌خریم و تا لحظه تحویل در کنار شما هستیم. سود ما در رضایت شماست.
                  </p>
                </div>
                <div>
                  <div className="w-11 h-11 mx-auto sm:mx-0 rounded-xl bg-[var(--paper)] text-[var(--ink)] flex items-center justify-center mb-3">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 6v6l4 2" />
                    </svg>
                  </div>
                  <div className="text-[14px] max-sm:text-[15.5px] max-sm:mb-2 font-extrabold text-[var(--text)] mb-1.5">بدون هزینه تا یافتن</div>
                  <p className="text-[12.5px] text-[var(--muted)] leading-6 max-sm:text-[13.5px] max-sm:leading-[1.9] max-sm:[text-wrap:balance] max-sm:px-1">
                    تا وقتی گزینه مناسب پیدا نشود و شما تأیید نکنید، هیچ هزینه‌ای بابت جستجو پرداخت نمی‌کنید.
                  </p>
                </div>
                <div>
                  <div className="w-11 h-11 mx-auto sm:mx-0 rounded-xl bg-[var(--paper)] text-[var(--ink)] flex items-center justify-center mb-3">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  </div>
                  <div className="text-[14px] max-sm:text-[15.5px] max-sm:mb-2 font-extrabold text-[var(--text)] mb-1.5">تحویل در منطقه آزاد</div>
                  <p className="text-[12.5px] text-[var(--muted)] leading-6 max-sm:text-[13.5px] max-sm:leading-[1.9] max-sm:[text-wrap:balance] max-sm:px-1">
                    تحویل در قشم، کیش، ارس، اروند و سایر مناطق آزاد — هر منطقه‌ای که خودتان انتخاب کنید.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* نوار مشاوره — صفحه اصلی سفارش */}
          <div className="max-w-[960px] mx-auto px-6 mt-8">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 rounded-2xl bg-white border border-[var(--brass)]/30 px-5 sm:px-7 py-5 shadow-[0_10px_32px_rgba(192,138,62,0.10)]">
              <div className="flex-1 text-right min-w-0">
                <p className="text-[15px] sm:text-[16px] font-extrabold text-[var(--text)] leading-snug">
                  بین گزینه‌ها مردد هستید؟
                </p>
                <p className="text-[12.5px] sm:text-[13px] max-sm:text-[13.5px] max-sm:leading-7 max-sm:[text-wrap:balance] text-[var(--muted)] leading-6 mt-1.5">
                  درخواست مشاوره ثبت کنید تا بر اساس بودجه، برند و مقصد راهنمایی شوید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openConsultModal("home")}
                className="shrink-0 self-stretch sm:self-auto inline-flex items-center justify-center px-5 sm:px-6 py-3 rounded-xl bg-[var(--brass)] hover:bg-[var(--brass-light)] text-white text-[13.5px] font-extrabold transition-colors active:scale-[0.98]"
              >
                ثبت درخواست مشاوره
              </button>
            </div>
          </div>

          <div className="text-center pb-12 pt-6">
            <button
              type="button"
              onClick={() => openView("myorders")}
              className="text-[13.5px] font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors"
            >
              مشاهده سفارش‌های من ←
            </button>
          </div>
        </>
      )}

      {/* ========== BUDGET FINDER ========== */}
      {view === "budget" && (
        <div className="min-h-[calc(100vh-80px)] bg-[#F3EDE3]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-16">
            <div className="flex items-center justify-between mb-5">
              <button
                type="button"
                onClick={() => setBudgetFiltersOpen(true)}
                aria-label="فیلترها"
                className="hidden max-sm:inline-flex relative items-center gap-2 rounded-full bg-[var(--ink)] text-white px-4 py-2.5 text-[13.5px] font-bold shadow-sm active:scale-[0.97] transition-transform whitespace-nowrap"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                  <path d="M4 6h16M7 12h10M10 18h4" />
                </svg>
                فیلترها
                {(budgetBrands.length > 0 || budgetYear || budgetBody) && (
                  <span className="absolute -top-1 -end-1 h-3.5 w-3.5 rounded-full bg-[var(--brass)] border-2 border-[#F3EDE3]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => openView("home")}
                className="max-sm:hidden inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[var(--line)] text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--paper)] transition-colors shadow-sm"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18l6-6-6-6" />
                </svg>
                بازگشت
              </button>
              <p className="text-[12.5px] text-[var(--muted)] font-medium hidden sm:block">
                ماشین‌ها بر اساس بودجه · فرم بودجه
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-2 lg:gap-2 items-start">
              {/* ——— فرم بودجه (راست) ——— */}
              {budgetFiltersOpen && (
                <div
                  className="hidden max-sm:block fixed inset-0 z-[105] bg-black/45"
                  onClick={() => setBudgetFiltersOpen(false)}
                />
              )}
              <aside
                className={`order-1 bg-white border border-[var(--line)]/80 rounded-[24px] p-5 sm:p-6 shadow-[0_10px_40px_rgba(20,23,28,0.07)] sticky max-lg:static top-4 h-fit ${
                  budgetFiltersOpen
                    ? "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-[8vh] max-sm:h-auto max-sm:z-[110] max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:animate-[fzSheetUp_.22s_ease-out] max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden"
                    : "max-sm:hidden"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setBudgetFiltersOpen(false)}
                  aria-label="بستن فیلترها"
                  className="hidden max-sm:flex absolute top-4 left-4 z-10 h-9 w-9 items-center justify-center rounded-full bg-[var(--paper)] border border-[var(--line)] text-[20px] leading-none"
                >
                  ×
                </button>
                <div className="text-center mb-1 max-sm:pt-7">
                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#F3EDE3] text-[var(--green)] mb-3 max-sm:hidden">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 2.5L21.5 12 12 21.5 2.5 12 12 2.5z" />
                    </svg>
                  </div>
                  <h1 className="font-extrabold text-[19px] sm:text-[21px] max-sm:text-[18px] text-[var(--text)] leading-snug">
                    بودجه‌ات چقدر است؟
                  </h1>
                  <p className="text-[12.5px] text-[var(--muted)] mt-2 leading-6 max-w-[260px] mx-auto">
                    مبلغ را به تومان مشخص کن؛ و ماشین‌های آن بازه را مشاهده کن.
                  </p>
                </div>

                {/* برند — چندانتخابی تمیز */}
                <div className="mt-6 max-sm:hidden">
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 text-right max-sm:text-[13.5px] max-sm:mb-2">
                    برندهای موردعلاقه
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetBrandOpen((o) => !o);
                        setBudgetYearOpen(false);
                        setBudgetBodyOpen(false);
                        if (budgetBrandOpen) setBudgetBrandSearch("");
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#FAF7F2] border border-[var(--line)] rounded-xl max-sm:rounded-2xl px-3.5 py-2.5 max-sm:py-3.5 text-[14px] text-right hover:border-[var(--muted)] transition-colors"
                    >
                      <span className={`flex-1 text-right font-semibold ${budgetBrands.length ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
                        {budgetBrandLabel}
                      </span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 text-[var(--muted)] transition-transform ${budgetBrandOpen ? "rotate-180" : ""}`}>
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                    {budgetBrandOpen && (
                      <>
                        <div className="fixed inset-0 z-20 max-sm:z-[115] max-sm:bg-black/40" onClick={() => { setBudgetBrandOpen(false); setBudgetBrandSearch(""); }} />
                        <div className="absolute top-full start-0 end-0 mt-1.5 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[320px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                          <div className="p-2.5 border-b border-[var(--line)]">
                            <input
                              type="text"
                              value={budgetBrandSearch}
                              onChange={(e) => setBudgetBrandSearch(e.target.value)}
                              placeholder="جستجوی برند..."
                              className="w-full bg-[#FAF7F2] border border-[var(--line)] rounded-lg px-3 py-2 text-[13px] text-right outline-none focus:border-[var(--green)]"
                              autoFocus
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setBudgetBrands([])}
                            className={`w-full flex items-center justify-between gap-2 text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${
                              budgetBrands.length === 0 ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"
                            }`}
                          >
                            <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
                              budgetBrands.length === 0 ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
                            }`}>
                              {budgetBrands.length === 0 && (
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L19 7" /></svg>
                              )}
                            </span>
                            <span className="flex-1">همه برندها</span>
                          </button>
                          <div className="overflow-y-auto">
                            {filteredBudgetBrandOptions.map((b) => {
                              const on = budgetBrands.includes(b);
                              return (
                                <button
                                  key={b}
                                  type="button"
                                  onClick={() => toggleBudgetBrand(b)}
                                  className={`w-full flex items-center justify-between gap-2 text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${
                                    on ? "text-[var(--green)] bg-[var(--green-pale)]/40" : "text-[var(--text)]"
                                  }`}
                                >
                                  <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
                                    on ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
                                  }`}>
                                    {on && (
                                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L19 7" /></svg>
                                    )}
                                  </span>
                                  <span className="flex-1">{b}</span>
                                </button>
                              );
                            })}
                            {filteredBudgetBrandOptions.length === 0 && (
                              <p className="text-center text-[12.5px] text-[var(--muted)] py-4">برندی پیدا نشد</p>
                            )}
                          </div>
                          <div className="border-t border-[var(--line)] p-2 flex gap-2">
                            {budgetBrands.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setBudgetBrands([])}
                                className="flex-1 py-2 rounded-xl border border-[var(--line)] text-[13px] font-bold text-[var(--muted)] hover:bg-[var(--paper)]"
                              >
                                پاک کردن
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => { setBudgetBrandOpen(false); setBudgetBrandSearch(""); }}
                              className="flex-1 py-2 rounded-xl bg-[var(--green)] text-white text-[13px] font-bold"
                            >
                              {budgetBrands.length > 0
                                ? `تأیید (${toPersianDigits(budgetBrands.length)})`
                                : "بستن"}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  {budgetBrands.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-1.5 mt-2">
                      {budgetBrands.map((b) => (
                        <span
                          key={b}
                          className="inline-flex items-center gap-1 bg-[var(--green-pale)] text-[var(--green)] border border-[var(--green)]/20 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold"
                        >
                          {b}
                          <button type="button" onClick={() => toggleBudgetBrand(b)} className="opacity-60 hover:opacity-100 leading-none text-[14px]" aria-label={`حذف ${b}`}>×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* بودجه به تومان */}
                <div className="mt-5">
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 text-right max-sm:text-[13.5px] max-sm:mb-2">
                    بودجه به تومان
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={budgetToman > 0 ? toPersianDigits(budgetToman.toLocaleString("en-US")) : ""}
                      onChange={(e) => {
                        const digits = toEnglishDigits(e.target.value).replace(/[^\d]/g, "").slice(0, 12);
                        if (!digits) {
                          setBudgetToman(0);
                          return;
                        }
                        const n = Number(digits);
                        if (!Number.isFinite(n) || n <= 0) {
                          setBudgetToman(0);
                          return;
                        }
                        setBudgetToman(Math.min(BUDGET_SLIDER_MAX, n));
                      }}
                      className="w-full bg-[#FAF7F2] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[15px] font-bold text-right outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green)]/12 focus:bg-white transition-colors"
                    />
                    {budgetSuggestions.length > 0 && (
                      <div className="absolute top-full start-0 end-0 mt-1.5 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1">
                        {budgetSuggestions.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            onClick={() => setBudgetToman(s.value)}
                            className="w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold text-[var(--text)] hover:bg-[var(--paper)] hover:text-[var(--green)] transition-colors"
                          >
                            {s.label}
                            <span className="text-[11.5px] text-[var(--muted)] font-medium mr-2">
                              ({fmt(s.value)} تومان)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <MobileBudgetSlider
                    value={budgetToman}
                    min={BUDGET_SLIDER_MIN}
                    max={BUDGET_SLIDER_MAX}
                    step={50_000_000}
                    aedRate={aedRate}
                    onCommit={setBudgetToman}
                  />
                  <div className="mt-3.5 text-center max-sm:hidden">
                    <span className="font-extrabold text-[28px] sm:text-[32px] max-sm:text-[34px] text-[var(--text)] tracking-tight leading-none">
                      {fmt(budgetToman)}
                    </span>
                    <span className="text-[13.5px] font-bold text-[var(--muted)] mr-2">تومان</span>
                  </div>
                  <p className="text-center text-[11.5px] text-[var(--muted)] mt-1.5 max-sm:hidden">
                    حدود {fmt(Math.round(budgetToman / (aedRate || DEFAULT_AED_TO_TOMAN)))} درهم
                  </p>
                  <div className="mt-3 px-0.5 max-sm:hidden">
                    <input
                      type="range"
                      min={BUDGET_SLIDER_MIN}
                      max={BUDGET_SLIDER_MAX}
                      step={50_000_000}
                      value={Math.min(BUDGET_SLIDER_MAX, Math.max(BUDGET_SLIDER_MIN, budgetToman || BUDGET_SLIDER_MIN))}
                      onChange={(e) => setBudgetToman(Number(e.target.value))}
                      className="budget-aed-slider w-full h-2 max-sm:h-3 rounded-full appearance-none cursor-pointer"
                      style={{
                        background: `linear-gradient(to left, var(--green) 0%, var(--green) ${((Math.min(BUDGET_SLIDER_MAX, Math.max(BUDGET_SLIDER_MIN, budgetToman || BUDGET_SLIDER_MIN)) - BUDGET_SLIDER_MIN) / (BUDGET_SLIDER_MAX - BUDGET_SLIDER_MIN)) * 100}%, #e5e0d6 ${((Math.min(BUDGET_SLIDER_MAX, Math.max(BUDGET_SLIDER_MIN, budgetToman || BUDGET_SLIDER_MIN)) - BUDGET_SLIDER_MIN) / (BUDGET_SLIDER_MAX - BUDGET_SLIDER_MIN)) * 100}%, #e5e0d6 100%)`,
                      }}
                    />
                    <div className="flex justify-between mt-1.5 text-[11px] font-semibold text-[var(--muted)]">
                      <span>{fmt(BUDGET_SLIDER_MIN)}</span>
                      <span>{fmt(BUDGET_SLIDER_MAX)}</span>
                    </div>
                  </div>
                </div>

                {/* سال */}
                <div className="mt-5 max-sm:hidden">
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 text-right max-sm:text-[13.5px] max-sm:mb-2">سال</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetYearOpen((o) => !o);
                        setBudgetBrandOpen(false);
                        setBudgetBodyOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#FAF7F2] border border-[var(--line)] rounded-xl max-sm:rounded-2xl px-3.5 py-2.5 max-sm:py-3.5 text-[14px] text-right hover:border-[var(--muted)] transition-colors"
                    >
                      <span className={`flex-1 text-right font-semibold ${budgetYear ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
                        {budgetYear ? toPersianDigits(budgetYear) : "همه سال‌ها"}
                      </span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 text-[var(--muted)] transition-transform ${budgetYearOpen ? "rotate-180" : ""}`}>
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                    {budgetYearOpen && (
                      <>
                        <div className="fixed inset-0 z-20 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setBudgetYearOpen(false)} />
                        <div className="absolute top-full start-0 end-0 mt-1.5 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden max-h-[240px] overflow-y-auto py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                          <button type="button" onClick={() => { setBudgetYear(""); setBudgetYearOpen(false); }}
                            className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${!budgetYear ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"}`}>
                            همه سال‌ها
                          </button>
                          {BUDGET_YEAR_OPTIONS.map((y) => (
                            <button key={y} type="button" onClick={() => { setBudgetYear(y); setBudgetYearOpen(false); }}
                              className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${budgetYear === y ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"}`}>
                              {toPersianDigits(y)}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* نوع بدنه */}
                <div className="mt-5 max-sm:hidden">
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 text-right max-sm:text-[13.5px] max-sm:mb-2">نوع بدنه</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetBodyOpen((o) => !o);
                        setBudgetBrandOpen(false);
                        setBudgetYearOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#FAF7F2] border border-[var(--line)] rounded-xl max-sm:rounded-2xl px-3.5 py-2.5 max-sm:py-3.5 text-[14px] text-right hover:border-[var(--muted)] transition-colors"
                    >
                      <span className={`flex-1 text-right font-semibold ${budgetBody ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
                        {budgetBody || "همه"}
                      </span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 text-[var(--muted)] transition-transform ${budgetBodyOpen ? "rotate-180" : ""}`}>
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                    {budgetBodyOpen && (
                      <>
                        <div className="fixed inset-0 z-20 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setBudgetBodyOpen(false)} />
                        <div className="absolute top-full start-0 end-0 mt-1.5 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden max-h-[240px] overflow-y-auto py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                          <button type="button" onClick={() => { setBudgetBody(""); setBudgetBodyOpen(false); }}
                            className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${!budgetBody ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"}`}>
                            همه
                          </button>
                          {bodyTypes.map((b) => (
                            <button key={b} type="button" onClick={() => { setBudgetBody(b); setBudgetBodyOpen(false); }}
                              className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--paper)] ${budgetBody === b ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"}`}>
                              {b}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {/* فیلترهای موبایل */}
                <div className="hidden max-sm:block mt-5">
                  <div className="mb-2 text-[13.5px] font-bold text-[var(--text)]">بودجه‌های پیشنهادی</div>
                  <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {[2, 4, 6, 8, 10, 15, 25, 50].map((b) => {
                      const v = b * 1_000_000_000;
                      const on = budgetToman === v;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBudgetToman(v)}
                          className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-bold transition-colors ${
                            on
                              ? "bg-[var(--green)] border-[var(--green)] text-white"
                              : "bg-[#FAF7F2] border-[var(--line)] text-[var(--text)]"
                          }`}
                        >
                          {toPersianDigits(b)} میلیارد
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 space-y-4">
                    <div>
                      <label className="mb-2 block text-[13.5px] font-bold text-[var(--text)]">برند</label>
                      <MobileMultiSheet
                        title="انتخاب برندها"
                        placeholder="همه برندها"
                        searchPlaceholder="جستجوی برند..."
                        allLabel="همه برندها"
                        options={budgetBrandOptions}
                        values={budgetBrands}
                        onToggle={toggleBudgetBrand}
                        onClear={() => setBudgetBrands([])}
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-[13.5px] font-bold text-[var(--text)]">سال ساخت</label>
                      <MobileSearchSheet
                        title="سال ساخت"
                        value={budgetYear}
                        options={BUDGET_YEAR_OPTIONS}
                        labels={Object.fromEntries(BUDGET_YEAR_OPTIONS.map((y) => [y, toPersianDigits(y)]))}
                        placeholder="همه سال‌ها"
                        searchPlaceholder="جستجوی سال..."
                        clearLabel="همه سال‌ها"
                        allowCustom={false}
                        onChange={(v) => setBudgetYear(v)}
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-[13.5px] font-bold text-[var(--text)]">نوع بدنه</label>
                      <MobileSearchSheet
                        title="نوع بدنه"
                        value={budgetBody}
                        options={bodyTypes}
                        placeholder="همه"
                        searchPlaceholder="جستجوی نوع بدنه..."
                        clearLabel="همه"
                        allowCustom={false}
                        onChange={(v) => setBudgetBody(v)}
                      />
                    </div>
                  </div>
                </div>



                <button
                  type="button"
                  onClick={() => {
                    const go = () => {
                      const el = document.getElementById("budget-results-anchor");
                      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                    };
                    if (isMobileViewport()) {
                      setBudgetFiltersOpen(false);
                      setTimeout(go, 60);
                    } else {
                      go();
                    }
                  }}
                  className="mt-6 w-full bg-[#3D4F3F] hover:bg-[#334236] text-white font-extrabold text-[14.5px] py-3.5 max-sm:py-4 rounded-full shadow-[0_8px_24px_rgba(61,79,63,0.25)] active:scale-[0.99] transition-all"
                >
                  پیدا کردن گزینه‌های مناسب
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForm({
                      ...initialForm,
                      budget: String(budgetToman),
                      body: budgetBody || "",
                    });
                    setOrderBudgetBrands(budgetBrands.length ? [...budgetBrands] : []);
                    setOrderIntent("budget");
                    setBudgetLimit(null);
                    setStep(1);
                    setErrors({});
                    openView("order");
                  }}
                  className="mt-2.5 w-full text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)] py-2 transition-colors"
                >
                  مدل مدنظرت نیست؟ سفارش با همین بودجه ←
                </button>
              </aside>

              {/* ——— ماشین‌ها بر اساس بودجه (چپ) ——— */}
              <section
                id="budget-results-anchor"
                className="order-2 bg-white border border-[var(--line)]/80 rounded-[24px] p-4 sm:p-5 shadow-[0_10px_40px_rgba(20,23,28,0.06)] min-h-[480px] max-sm:bg-transparent max-sm:border-0 max-sm:rounded-none max-sm:shadow-none max-sm:p-0 max-sm:min-h-0"
              >
                <div className="flex items-center justify-between gap-3 mb-4 px-1">
                  <div className="text-right">
                    <h2 className="font-extrabold text-[16px] sm:text-[17px] text-[var(--text)] max-sm:whitespace-nowrap max-sm:text-[15px]">
                      ماشین‌ها بر اساس بودجه
                    </h2>
                    <p className="text-[11.5px] text-[var(--muted)] mt-0.5 hidden sm:block">
                      موجود و قابل سفارش در سقف بودجه تو
                    </p>
                  </div>
                  <span className="text-[12px] font-bold text-[var(--muted)] bg-[#FAF7F2] border border-[var(--line)] rounded-full px-3 py-1 tabular-nums shrink-0 whitespace-nowrap">
                    {toPersianDigits(budgetFinderResults.length)} خودرو
                  </span>
                </div>

                {budgetFinderResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                    <div className="w-14 h-14 rounded-2xl bg-[#FAF7F2] border border-[var(--line)] flex items-center justify-center mb-4 text-[var(--muted)]">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <circle cx="11" cy="11" r="7" />
                        <path d="M21 21l-4.3-4.3" />
                      </svg>
                    </div>
                    <p className="text-[14.5px] font-bold text-[var(--text)] mb-1">گزینه‌ای در این بودجه پیدا نشد</p>
                    <p className="text-[13px] text-[var(--muted)] leading-6 max-w-[280px]">
                      بودجه یا برند را تغییر بده، یا سفارش اختصاصی با همین بودجه ثبت کن.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          ...initialForm,
                          budget: String(budgetToman),
                          body: budgetBody || "",
                        });
                        setOrderBudgetBrands(budgetBrands.length ? [...budgetBrands] : []);
                        setOrderIntent("budget");
                        setBudgetLimit(null);
                        setStep(1);
                        setErrors({});
                        openView("order");
                      }}
                      className="mt-5 text-[13.5px] font-bold text-[var(--green)] hover:underline"
                    >
                      ثبت سفارش با این بودجه ←
                    </button>
                  </div>
                ) : (
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                    {budgetShown.map((item) => {
                      const isAvailable = item.source === "listing" && !!item.listing && !item.listing.orderable;
                      /** ساخت خودروی مجازی از پیشنهاد قابل‌سفارش تا جزئیات مثل موجود باز شود */
                      const toDetailCar = (): UaeCar => {
                        if (item.listing) return item.listing;
                        const yearNum = Number(toEnglishDigits(item.yearLabel || "").replace(/[^\d]/g, "")) || new Date().getFullYear();
                        return {
                          id: item.id,
                          brand: item.brand,
                          model: item.model,
                          year: yearNum,
                          price: item.priceAed,
                          km: 0,
                          city: "",
                          country: "امارات",
                          tag: "قابل سفارش",
                          body: budgetBody || "سدان",
                          images: item.image ? [item.image] : [],
                          description: "این مدل در حال حاضر به‌صورت سفارش از شبکه فروشندگان خلیج قابل تأمین است. جزئیات نهایی پس از ثبت درخواست هماهنگ می‌شود.",
                          regional: "خلیجی",
                          sellerListing: false,
                          currency: "AED",
                        };
                      };
                      return (
                        <article
                          key={item.id}
                          onClick={() => {
                            setSelectedCar(toDetailCar());
                            setDetailFrom("budget"); openView("detail");
                          }}
                          className="bg-white border border-[var(--line)] rounded-2xl max-sm:rounded-3xl overflow-hidden flex flex-col transition-colors hover:border-[var(--muted)]/40 cursor-pointer shadow-sm max-sm:[content-visibility:auto] max-sm:[contain-intrinsic-size:auto_440px]"
                        >
                          {/* تصویر */}
                          <div className="h-[170px] max-sm:h-auto max-sm:aspect-[16/10] sm:h-[185px] lg:h-[190px] bg-gradient-to-br from-[#E8EEF2] to-[#C9D3DC] relative overflow-hidden">
                            {item.image ? (
                              isMobile ? null : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.image}
                                  alt={`${item.brand} ${item.model}`}
                                  loading="lazy"
                                  decoding="async"
                                  className="absolute inset-0 w-full h-full object-cover max-sm:hidden"
                                />
                              )
                            ) : (
                              <div className="absolute inset-0 flex items-center justify-center text-[var(--muted)]">
                                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="opacity-40">
                                  <path d="M5 17h14v-5l-2-5H7L5 12v5z" />
                                  <circle cx="7.5" cy="17.5" r="1.5" />
                                  <circle cx="16.5" cy="17.5" r="1.5" />
                                </svg>
                              </div>
                            )}
                            <MobilePhotoScroller
                              images={(item.images && item.images.length ? item.images : item.image ? [item.image] : []).filter(Boolean)}
                              alt={`${item.brand} ${item.model}`}
                            />
                            {/* تگ موجود / قابل سفارش — همان جای اول مثل عکس */}
                            <span
                              className={`absolute top-3 start-3 z-10 text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow-sm ${
                                isAvailable
                                  ? "bg-[var(--green)] text-white"
                                  : "bg-[var(--brass)] text-white"
                              }`}
                            >
                              {isAvailable ? "موجود" : "قابل سفارش"}
                            </span>
                          </div>

                          <div className="p-4 max-sm:p-5 flex flex-col flex-1">
                            <h3 className="font-bold text-[15.5px] max-sm:text-[16.5px] text-[var(--text)] leading-snug">
                              {item.brand} {item.model}
                            </h3>

                            {/* متا — یکسان برای موجود و قابل‌سفارش */}
                            <div className="flex flex-nowrap max-sm:flex-wrap max-sm:gap-y-1.5 items-center gap-x-2.5 mt-2.5 text-[12.5px] text-[var(--muted)] overflow-hidden max-sm:overflow-visible max-sm:gap-1.5 max-sm:[&>span]:rounded-full max-sm:[&>span]:bg-[var(--paper)] max-sm:[&>span]:border max-sm:[&>span]:border-[var(--line)] max-sm:[&>span]:px-2 max-sm:[&>span]:py-1 max-sm:[&>span]:gap-1 max-sm:[&>span]:whitespace-nowrap max-sm:[&>span]:text-[11.5px] max-sm:[&>span]:text-[var(--text)]">
                              <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
                                  <rect x="3" y="4" width="18" height="18" rx="2" />
                                  <path d="M16 2v4M8 2v4M3 10h18" />
                                </svg>
                                {item.yearLabel || "—"}
                              </span>
                              <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
                                  <path d="M12 14a2 2 0 100-4 2 2 0 000 4z" fill="currentColor" stroke="none" />
                                  <path d="M12 12l4-5" strokeLinecap="round" />
                                  <path d="M4.93 15.5A8 8 0 0112 6a8 8 0 017.07 9.5" strokeLinecap="round" />
                                </svg>
                                {item.listing
                                  ? carKmLabel(item.listing)
                                  : "صفر کیلومتر"}
                              </span>
                              <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70 shrink-0">
                                  <circle cx="12" cy="12" r="10" />
                                  <path d="M2 12h20M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20" />
                                </svg>
                                {item.listing
                                  ? carRegionalLabel(item.listing)
                                  : "خلیجی"}
                              </span>
                            </div>

                            <div className="mt-auto pt-4">
                              <div className="mb-3">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-[22px] max-sm:text-[23px] font-extrabold text-[var(--ink)] tracking-tight max-sm:whitespace-nowrap">
                                    {fmt(item.totalToman)}
                                  </span>
                                  <span className="text-[13.5px] text-[var(--muted)] font-medium">تومان</span>
                                </div>
                                <div className="text-[13.5px] text-[var(--muted)] mt-0.5">
                                  {item.listing
                                    ? `(${carForeignLabel(item.listing)})`
                                    : `(${fmt(item.priceAed)} درهم)`}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCar(toDetailCar());
                                  setDetailFrom("budget"); openView("detail");
                                }}
                                className="w-full bg-[var(--green-pale)] hover:bg-[var(--green)]/20 text-[var(--green)] border border-[var(--green)]/30 text-[13px] max-sm:text-[14px] font-bold py-2.5 max-sm:py-3 rounded-xl max-sm:rounded-2xl transition-colors"
                              >
                                {isAvailable ? "جزئیات و سفارش" : "ثبت سفارش این مدل"}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {budgetShown.length < budgetFinderResults.length && (
                    <div className="mt-5 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBudgetVisibleCount((n) => n + budgetStep)}
                        className="w-full sm:w-auto min-w-[220px] bg-[#FAF7F2] hover:bg-[var(--green-pale)] border border-[var(--line)] hover:border-[var(--green)]/40 text-[var(--text)] font-bold text-[13.5px] py-3 px-6 rounded-full transition-colors"
                      >
                        نمایش بیشتر
                        <span className="text-[var(--muted)] font-semibold mr-1.5">
                          ({toPersianDigits(Math.min(budgetStep, budgetFinderResults.length - budgetShown.length))} از {toPersianDigits(budgetFinderResults.length - budgetShown.length)} باقی‌مانده)
                        </span>
                      </button>
                    </div>
                  )}
                  </>
                )}
              </section>
            </div>

            {/* نوار مشاوره — بدون چاپ، هماهنگ با تم سایت */}
            <div className="mt-8 sm:mt-10">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 rounded-2xl bg-white border border-[var(--brass)]/30 px-5 sm:px-7 py-5 shadow-[0_10px_32px_rgba(192,138,62,0.10)]">
                <div className="flex-1 text-right min-w-0">
                  <p className="text-[15px] sm:text-[16px] font-extrabold text-[var(--text)] leading-snug">
                    بین گزینه‌ها مردد هستید؟
                  </p>
                  <p className="text-[12.5px] sm:text-[13px] max-sm:text-[13.5px] max-sm:leading-7 max-sm:[text-wrap:balance] text-[var(--muted)] leading-6 mt-1.5">
                    درخواست مشاوره ثبت کنید تا بر اساس بودجه، برند و مقصد راهنمایی شوید.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openConsultModal("budget")}
                  className="shrink-0 self-stretch sm:self-auto inline-flex items-center justify-center px-5 sm:px-6 py-3 rounded-xl bg-[var(--brass)] hover:bg-[var(--brass-light)] text-white text-[13.5px] font-extrabold transition-colors active:scale-[0.98]"
                >
                  ثبت درخواست مشاوره
                </button>
              </div>
            </div>
          </div>

          <style jsx>{`
            .budget-aed-slider::-webkit-slider-thumb {
              -webkit-appearance: none;
              appearance: none;
              width: 20px;
              height: 20px;
              border-radius: 50%;
              background: var(--green);
              border: 3px solid #fff;
              box-shadow: 0 1px 6px rgba(0, 0, 0, 0.2);
              cursor: pointer;
            }
            .budget-aed-slider::-moz-range-thumb {
              width: 20px;
              height: 20px;
              border-radius: 50%;
              background: var(--green);
              border: 3px solid #fff;
              box-shadow: 0 1px 6px rgba(0, 0, 0, 0.2);
              cursor: pointer;
            }
            @media (max-width: 639px) {
              .budget-aed-slider::-webkit-slider-thumb {
                width: 28px;
                height: 28px;
              }
              .budget-aed-slider::-moz-range-thumb {
                width: 28px;
                height: 28px;
              }
            }
          `}</style>
        </div>
      )}

      {/* ========== BROWSE ========== */}
      {view === "browse" && (
        <div className="relative">
          <div
            className="absolute inset-x-0 top-0 h-[280px] pointer-events-none"
            style={{
              backgroundImage:
                "radial-gradient(var(--line) 1px, transparent 1px), radial-gradient(circle, rgba(192,138,62,0.10) 0%, transparent 60%)",
              backgroundSize: "22px 22px, 100% 100%",
              backgroundPosition: "0 0, 50% -10%",
            }}
          />
          <div className="relative max-w-[1080px] mx-auto px-6 max-sm:px-4 py-8 pb-16">
            <button
              onClick={goBackNav}
              className="max-sm:hidden inline-flex items-center gap-2 px-4 py-2 max-sm:px-3.5 max-sm:py-1.5 max-sm:gap-1.5 rounded-full bg-white border border-[var(--line)] text-[13.5px] max-sm:text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] active:scale-[0.98] transition-all duration-200 shadow-sm mb-6 max-sm:mb-4"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
              بازگشت
            </button>

            <div className="text-center mb-5">
              <h2 className="text-[22px] max-sm:text-[23px] max-sm:leading-[1.7] max-sm:[text-wrap:balance] font-extrabold text-[var(--text)]">
                خودروهای موجود در خلیج فارس
              </h2>
              <p className="text-[13.5px] max-sm:text-[14px] max-sm:leading-8 max-sm:[text-wrap:balance] max-sm:px-2 text-[var(--muted)] mt-2 max-w-[520px] mx-auto leading-7">
                نمونه‌هایی از خودروهای موجود در شبکه فروشندگان حاشیه خلیج فارس.
                <br className="max-sm:hidden" /><span className="sm:hidden"> </span>
                <span className="max-sm:hidden">اگر مدل مورد نظرتان نیست، سفارش اختصاصی ثبت کنید.</span>
              </p>
            </div>

            <div className="max-w-[760px] mx-auto mb-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-[var(--paper)] border border-[var(--line)] rounded-xl px-4 py-3.5 max-sm:bg-white max-sm:rounded-2xl max-sm:px-4 max-sm:py-3 max-sm:gap-3 max-sm:flex-row max-sm:items-center max-sm:shadow-[0_6px_22px_rgba(20,23,28,0.06)]">
                <p className="flex-1 text-[12.5px] max-sm:text-[13px] max-sm:leading-6 max-sm:text-right text-[var(--muted)] leading-6 text-right">
                  <span className="max-sm:hidden">اگر خودروی مورد نظرتان در لیست نیست، سفارش اختصاصی ثبت کنید.</span>
                  <span className="hidden max-sm:inline font-bold text-[var(--text)]">خودروی مورد نظرتان نیست؟</span>
                </p>
                <button
                  type="button"
                  onClick={startFreshOrder}
                  className="shrink-0 self-stretch max-sm:self-auto sm:self-auto text-[12.5px] font-bold text-[var(--ink)] bg-white border border-[var(--line)] px-4 py-2.5 rounded-lg hover:border-[var(--ink)] transition-colors max-sm:bg-[var(--ink)] max-sm:text-white max-sm:border-[var(--ink)] max-sm:text-[13px] max-sm:py-2.5 max-sm:px-4 max-sm:whitespace-nowrap max-sm:rounded-xl max-sm:font-extrabold max-sm:active:scale-[0.98]"
                >
                  سفارش اختصاصی
                </button>
              </div>
            </div>

            <div className="max-w-[760px] mx-auto">
              <div className="flex items-center bg-white border-[1.5px] border-[var(--line)] rounded-full px-2 py-1.5 max-sm:px-1.5 max-sm:gap-1 gap-2 shadow-sm focus-within:border-[var(--brass)] transition-colors">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-40 ms-3 max-sm:ms-2.5 shrink-0">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M21 21l-4.3-4.3" />
                </svg>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  enterKeyHint="search"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setApplied((p) => ({ ...p, query }));
                    }
                  }}
                  placeholder="جستجوی برند، مدل یا کشور... مثلا G63 یا قطر"
                  className="flex-1 max-sm:min-w-0 border-none bg-transparent outline-none text-[14.5px] py-2.5 text-[var(--text)] placeholder:text-[var(--muted)]"
                />
                {(query || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    aria-label="پاک کردن جستجو و فیلترها"
                    className="text-[var(--muted)] hover:text-[var(--text)] shrink-0 w-7 h-7 rounded-full hover:bg-[var(--paper)] flex items-center justify-center transition-colors"
                  >
                    ×
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFilters((s) => !s)}
                  className={`relative shrink-0 flex items-center justify-center gap-1.5 px-4 max-sm:px-0 max-sm:w-11 max-sm:h-11 py-2.5 rounded-full text-[13px] font-bold transition-colors ${
                    showFilters ? "bg-[var(--ink)] text-white" : "bg-[var(--paper)] text-[var(--text)] hover:bg-[var(--line)]/40"
                  }`}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                    <path d="M4 6h16M7 12h10M10 18h4" />
                  </svg>
                  <span className="max-sm:sr-only">فیلترها</span>
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -end-1.5 w-4.5 h-4.5 min-w-[18px] px-1 rounded-full bg-[var(--brass)] text-[var(--ink)] text-[10px] font-extrabold flex items-center justify-center">
                      {toPersianDigits(activeFilterCount)}
                    </span>
                  )}
                </button>
              </div>
            </div>

              {showFilters && (
                <>
                <div
                  className="hidden max-sm:block fixed inset-0 z-[105] bg-black/45"
                  onClick={() => {
                    setShowFilters(false);
                    closeAllFilterDropdowns();
                  }}
                />
                <div className="mt-4 w-full rounded-[22px] border border-[var(--line)] bg-[var(--paper)] overflow-visible shadow-[0_8px_28px_rgba(20,23,28,0.06)] min-h-[320px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-[10vh] max-sm:z-[110] max-sm:mt-0 max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:overflow-y-auto max-sm:min-h-0 max-sm:border-b-0 max-sm:overscroll-contain max-sm:animate-[fzSheetUp_.22s_ease-out] max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
                  {/* هدر — عنوان سمت راست (در RTL: start = راست) */}
                  <div className="flex items-center justify-start max-sm:justify-between max-sm:sticky max-sm:top-0 max-sm:z-10 max-sm:bg-[var(--paper)] max-sm:border-b max-sm:border-[var(--line)] px-5 sm:px-6 pt-5 pb-3 max-sm:pt-4">
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-extrabold text-[var(--text)]">فیلترهای خودرو</span>
                      {activeFilterCount > 0 && (
                        <span className="text-[11px] font-bold text-[var(--brass)] bg-[var(--brass-pale)] border border-[var(--brass)]/20 px-2 py-0.5 rounded-full">
                          {toPersianDigits(activeFilterCount)}
                        </span>
                      )}
                    </div>
                  <button type="button" onClick={() => { setShowFilters(false); closeAllFilterDropdowns(); }} className="hidden max-sm:flex h-9 w-9 items-center justify-center rounded-full bg-white border border-[var(--line)] text-[var(--text)] text-[20px] leading-none" aria-label="بستن فیلترها">×</button>
                  </div>

                  <div className="px-5 sm:px-6 pb-4 space-y-4">
                    {/* ردیف ۱: برند · مدل · تریم · نوع بدنه */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {/* برند */}
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">برند</label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !brandOpen;
                            closeAllFilterDropdowns();
                            setBrandOpen(next);
                            if (next) setBrandSearch("");
                          }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px] shadow-none"
                        >
                          <span className={brandFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {brandFilter || "همه برندها"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${brandOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {brandOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setBrandOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[280px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="p-2.5 border-b border-[var(--line)] shrink-0">
                                <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--paper)]/70 px-3 py-2 focus-within:border-[var(--brass)] transition-colors">
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-40 shrink-0">
                                    <circle cx="11" cy="11" r="7" />
                                    <path d="M21 21l-4.3-4.3" />
                                  </svg>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={brandSearch}
                                    onChange={(e) => setBrandSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const v = brandSearch.trim();
                                        if (!v) return;
                                        setBrandFilter(v);
                                        setModelFilter("");
                                        setTrimFilter("");
                                        setBrandOpen(false);
                                        setBrandSearch("");
                                        setModelSearch("");
                                        setTrimSearch("");
                                      }
                                    }}
                                    placeholder="جستجو یا تایپ دستی برند..."
                                    className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--muted)]"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                              <div className="overflow-y-auto flex-1 py-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBrandFilter("");
                                    setModelFilter("");
                                    setTrimFilter("");
                                    setBrandOpen(false);
                                    setBrandSearch("");
                                  }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] transition-colors ${
                                    !brandFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  همه برندها
                                </button>
                                {brandSearch.trim() &&
                                  !filteredBrandOptions.some(
                                    (b) => b.toLowerCase() === brandSearch.trim().toLowerCase()
                                  ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const v = brandSearch.trim();
                                      setBrandFilter(v);
                                      setModelFilter("");
                                      setTrimFilter("");
                                      setBrandOpen(false);
                                      setBrandSearch("");
                                      setModelSearch("");
                                      setTrimSearch("");
                                    }}
                                    className="w-full text-right px-3.5 py-2.5 text-[13.5px] font-bold text-[var(--brass)] hover:bg-[var(--brass-pale)] transition-colors border-b border-[var(--line)]"
                                  >
                                    استفاده از «{brandSearch.trim()}»
                                  </button>
                                )}
                                {filteredBrandOptions.map((b) => (
                                  <button
                                    key={b}
                                    type="button"
                                    onClick={() => {
                                      setBrandFilter(b);
                                      setModelFilter("");
                                      setTrimFilter("");
                                      setBrandOpen(false);
                                      setBrandSearch("");
                                      setModelSearch("");
                                      setTrimSearch("");
                                    }}
                                    className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                      brandFilter === b
                                        ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                        : "hover:bg-[var(--paper)] text-[var(--text)]"
                                    }`}
                                  >
                                    {b}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* مدل */}
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">مدل</label>
                        <button
                          type="button"
                          disabled={!brandFilter}
                          onClick={() => {
                            if (!brandFilter) return;
                            const next = !modelOpen;
                            closeAllFilterDropdowns();
                            setModelOpen(next);
                            if (next) setModelSearch("");
                          }}
                          className={`w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none text-right transition-all min-h-[44px] ${
                            brandFilter
                              ? "bg-white hover:border-[var(--brass)]/50 focus:border-[var(--brass)]"
                              : "bg-[var(--paper)]/60 opacity-70 cursor-not-allowed"
                          }`}
                        >
                          <span className={modelFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {!brandFilter ? "ابتدا برند را انتخاب کنید" : modelFilter || "همه مدل‌ها"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${modelOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {modelOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setModelOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[280px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="p-2.5 border-b border-[var(--line)] shrink-0">
                                <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--paper)]/70 px-3 py-2 focus-within:border-[var(--brass)] transition-colors">
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-40 shrink-0">
                                    <circle cx="11" cy="11" r="7" />
                                    <path d="M21 21l-4.3-4.3" />
                                  </svg>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={modelSearch}
                                    onChange={(e) => setModelSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const v = modelSearch.trim();
                                        if (!v) return;
                                        setModelFilter(v);
                                        setTrimFilter("");
                                        setModelOpen(false);
                                        setModelSearch("");
                                        setTrimSearch("");
                                      }
                                    }}
                                    placeholder="جستجو یا تایپ دستی مدل..."
                                    className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--muted)]"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                              <div className="overflow-y-auto flex-1 py-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModelFilter("");
                                    setTrimFilter("");
                                    setModelOpen(false);
                                  }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] transition-colors ${
                                    !modelFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  همه مدل‌ها
                                </button>
                                {modelSearch.trim() &&
                                  !filteredModelOptions.some(
                                    (m) => m.toLowerCase() === modelSearch.trim().toLowerCase()
                                  ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const v = modelSearch.trim();
                                      setModelFilter(v);
                                      setTrimFilter("");
                                      setModelOpen(false);
                                      setModelSearch("");
                                      setTrimSearch("");
                                    }}
                                    className="w-full text-right px-3.5 py-2.5 text-[13.5px] font-bold text-[var(--brass)] hover:bg-[var(--brass-pale)] transition-colors border-b border-[var(--line)]"
                                  >
                                    استفاده از «{modelSearch.trim()}»
                                  </button>
                                )}
                                {filteredModelOptions.map((m) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => {
                                      setModelFilter(m);
                                      setTrimFilter("");
                                      setModelOpen(false);
                                      setModelSearch("");
                                      setTrimSearch("");
                                    }}
                                    className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                      modelFilter === m
                                        ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                        : "hover:bg-[var(--paper)] text-[var(--text)]"
                                    }`}
                                  >
                                    {m}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* تریم */}
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">تریم</label>
                        <button
                          type="button"
                          disabled={!brandFilter || !modelFilter}
                          onClick={() => {
                            if (!brandFilter || !modelFilter) return;
                            const next = !trimOpen;
                            closeAllFilterDropdowns();
                            setTrimOpen(next);
                            if (next) setTrimSearch("");
                          }}
                          className={`w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none text-right transition-all min-h-[44px] ${
                            brandFilter && modelFilter
                              ? "bg-white hover:border-[var(--brass)]/50 focus:border-[var(--brass)]"
                              : "bg-[var(--paper)]/60 opacity-70 cursor-not-allowed"
                          }`}
                        >
                          <span className={trimFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {!brandFilter || !modelFilter
                              ? "ابتدا برند و مدل را انتخاب کنید"
                              : trimFilter || "همه تریم‌ها"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${trimOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {trimOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setTrimOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[280px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="p-2.5 border-b border-[var(--line)] shrink-0">
                                <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--paper)]/70 px-3 py-2 focus-within:border-[var(--brass)] transition-colors">
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-40 shrink-0">
                                    <circle cx="11" cy="11" r="7" />
                                    <path d="M21 21l-4.3-4.3" />
                                  </svg>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={trimSearch}
                                    onChange={(e) => setTrimSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const v = trimSearch.trim();
                                        if (!v) return;
                                        setTrimFilter(v);
                                        setTrimOpen(false);
                                        setTrimSearch("");
                                      }
                                    }}
                                    placeholder="جستجو یا تایپ دستی تریم..."
                                    className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--muted)]"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                              <div className="overflow-y-auto flex-1 py-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTrimFilter("");
                                    setTrimOpen(false);
                                  }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] transition-colors ${
                                    !trimFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  همه تریم‌ها
                                </button>
                                {trimSearch.trim() &&
                                  !filteredTrimOptions.some(
                                    (t) => t.toLowerCase() === trimSearch.trim().toLowerCase()
                                  ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTrimFilter(trimSearch.trim());
                                      setTrimOpen(false);
                                      setTrimSearch("");
                                    }}
                                    className="w-full text-right px-3.5 py-2.5 text-[13.5px] font-bold text-[var(--brass)] hover:bg-[var(--brass-pale)] transition-colors border-b border-[var(--line)]"
                                  >
                                    استفاده از «{trimSearch.trim()}»
                                  </button>
                                )}
                                {filteredTrimOptions.length === 0 && !trimSearch.trim() ? (
                                  <p className="px-3 py-4 text-[12.5px] text-[var(--muted)] text-center">تریمي یافت نشد — دستی تایپ کنید</p>
                                ) : (
                                  filteredTrimOptions.map((t) => (
                                    <button
                                      key={t}
                                      type="button"
                                      onClick={() => {
                                        setTrimFilter(t);
                                        setTrimOpen(false);
                                        setTrimSearch("");
                                      }}
                                      className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                        trimFilter === t
                                          ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                          : "hover:bg-[var(--paper)] text-[var(--text)]"
                                      }`}
                                    >
                                      {t}
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* نوع بدنه */}
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">نوع بدنه</label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !bodyOpen;
                            closeAllFilterDropdowns();
                            setBodyOpen(next);
                          }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px] shadow-none"
                        >
                          <span className={bodyFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {bodyFilter || "همه بدنه‌ها"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${bodyOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {bodyOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setBodyOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-h-[240px] overflow-y-auto max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              {["", "شاسی‌بلند", "سدان", "کوپه", "کراس‌اوور", "وانت", "هاچ‌بک"].map((b) => (
                                <button
                                  key={b || "all"}
                                  type="button"
                                  onClick={() => {
                                    setBodyFilter(b);
                                    setBodyOpen(false);
                                  }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                    bodyFilter === b
                                      ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                      : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  {b || "همه بدنه‌ها"}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* ردیف ۲: سال از/تا · قیمت از/تا */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-sm:grid-cols-2">
                      <div>
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">سال ساخت از</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={4}
                          value={isMobile ? toPersianDigits(yearMin) : yearMin}
                          onChange={(e) => setYearMin(sanitizeYearInput(e.target.value))}
                          onBlur={() => setYearMin((v) => clampYearValue(v))}
                          placeholder={toPersianDigits(String(MIN_YEAR))}
                          className="w-full max-sm:placeholder:text-[13.5px] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] bg-white text-left min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">سال ساخت تا</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={4}
                          value={isMobile ? toPersianDigits(yearMax) : yearMax}
                          onChange={(e) => setYearMax(sanitizeYearInput(e.target.value))}
                          onBlur={() => setYearMax((v) => clampYearValue(v))}
                          placeholder={toPersianDigits(String(MAX_YEAR))}
                          className="w-full max-sm:placeholder:text-[13.5px] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] bg-white text-left min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">قیمت از (تومان)</label>
                        <PriceFilterInput value={priceMin} onCommit={setPriceMin} placeholder="حداقل" />
                      </div>
                      <div>
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">قیمت تا (تومان)</label>
                        <PriceFilterInput value={priceMax} onCommit={setPriceMax} placeholder="حداکثر" />
                      </div>
                    </div>

                    {/* ردیف ۳: مشخصات منطقه‌ای · رنگ · حداکثر کارکرد */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">مشخصات منطقه‌ای</label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !regionalOpen;
                            closeAllFilterDropdowns();
                            setRegionalOpen(next);
                          }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px] shadow-none"
                        >
                          <span className={regionalFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {regionalFilter || "همه"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${regionalOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {regionalOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setRegionalOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <button
                                type="button"
                                onClick={() => { setRegionalFilter(""); setRegionalOpen(false); }}
                                className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                  !regionalFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"
                                }`}
                              >
                                همه
                              </button>
                              {REGIONAL_OPTIONS.map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => { setRegionalFilter(r); setRegionalOpen(false); }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                    regionalFilter === r
                                      ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                      : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  {r}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>

                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">رنگ</label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !colorOpen;
                            closeAllFilterDropdowns();
                            setColorOpen(next);
                            if (next) setColorSearch("");
                          }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px] shadow-none"
                        >
                          <span className={colorFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {colorFilter || "همه رنگ‌ها"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${colorOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {colorOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setColorOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[280px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="p-2.5 border-b border-[var(--line)] shrink-0">
                                <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--paper)]/70 px-3 py-2 focus-within:border-[var(--brass)] transition-colors">
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-40 shrink-0">
                                    <circle cx="11" cy="11" r="7" />
                                    <path d="M21 21l-4.3-4.3" />
                                  </svg>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={colorSearch}
                                    onChange={(e) => setColorSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const v = colorSearch.trim();
                                        if (!v) return;
                                        setColorFilter(v);
                                        setColorOpen(false);
                                        setColorSearch("");
                                      }
                                    }}
                                    placeholder="جستجو یا تایپ دستی رنگ..."
                                    className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--muted)]"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                              <div className="overflow-y-auto flex-1 py-1">
                                <button
                                  type="button"
                                  onClick={() => { setColorFilter(""); setColorOpen(false); setColorSearch(""); }}
                                  className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                    !colorFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"
                                  }`}
                                >
                                  همه رنگ‌ها
                                </button>
                                {colorSearch.trim() &&
                                  !filteredColorOptions.some(
                                    (c) => c.toLowerCase() === colorSearch.trim().toLowerCase()
                                  ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setColorFilter(colorSearch.trim());
                                      setColorOpen(false);
                                      setColorSearch("");
                                    }}
                                    className="w-full text-right px-3.5 py-2.5 text-[13.5px] font-bold text-[var(--brass)] hover:bg-[var(--brass-pale)] transition-colors border-b border-[var(--line)]"
                                  >
                                    استفاده از «{colorSearch.trim()}»
                                  </button>
                                )}
                                {filteredColorOptions.map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => { setColorFilter(c); setColorOpen(false); setColorSearch(""); }}
                                    className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                                      colorFilter === c
                                        ? "bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                        : "hover:bg-[var(--paper)] text-[var(--text)]"
                                    }`}
                                  >
                                    {c}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      <div>
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">حداکثر کارکرد (کیلومتر)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={10}
                          value={formatPriceInput(kmMax)}
                          onChange={(e) => setKmMax(sanitizeKmInput(e.target.value))}
                          onBlur={() => setKmMax((v) => clampKmValue(v))}
                          placeholder="مثلاً ۵۰٬۰۰۰"
                          className="w-full max-sm:placeholder:text-[13.5px] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] bg-white text-left min-h-[44px]"
                        />
                      </div>

                      {/* امکانات */}
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">امکانات</label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !featuresOpen;
                            closeAllFilterDropdowns();
                            setFeaturesOpen(next);
                          }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px] shadow-none"
                        >
                          <span className={featureFilters.length ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {featureFilters.length
                              ? `${toPersianDigits(featureFilters.length)} مورد انتخاب‌شده`
                              : "انتخاب امکانات"}
                          </span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${featuresOpen ? "rotate-180" : ""}`}>
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {featuresOpen && (
                          <>
                            <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setFeaturesOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden flex flex-col max-h-[340px] min-w-[240px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--line)] shrink-0">
                                <span className="text-[12px] font-bold text-[var(--text)]">امکانات</span>
                                {featureFilters.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setFeatureFilters([])}
                                    className="text-[11.5px] font-semibold text-[var(--muted)] hover:text-[var(--text)]"
                                  >
                                    پاک کردن
                                  </button>
                                )}
                              </div>
                              <div className="p-2.5 border-b border-[var(--line)] shrink-0">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={featureCustom}
                                    onChange={(e) => setFeatureCustom(e.target.value.slice(0, 40))}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const v = featureCustom.trim();
                                        if (!v) return;
                                        setFeatureFilters((prev) =>
                                          prev.includes(v) ? prev : [...prev, v]
                                        );
                                        setFeatureCustom("");
                                      }
                                    }}
                                    placeholder="امکان دیگر بنویسید..."
                                    className="flex-1 min-w-0 border border-[var(--line)] rounded-lg px-2.5 py-2 text-[12.5px] outline-none focus:border-[var(--brass)] bg-[var(--paper)]"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const v = featureCustom.trim();
                                      if (!v) return;
                                      setFeatureFilters((prev) =>
                                        prev.includes(v) ? prev : [...prev, v]
                                      );
                                      setFeatureCustom("");
                                    }}
                                    className="shrink-0 h-9 px-3 rounded-lg text-[12px] font-bold bg-[var(--ink)] text-white hover:bg-black transition-colors"
                                  >
                                    افزودن
                                  </button>
                                </div>
                              </div>
                              <div className="overflow-y-auto flex-1 py-1">
                                {[
                                  ...FILTER_FEATURE_OPTIONS,
                                  ...featureFilters.filter((f) => !FILTER_FEATURE_OPTIONS.includes(f)),
                                ].map((f) => {
                                  const checked = featureFilters.includes(f);
                                  return (
                                    <button
                                      key={f}
                                      type="button"
                                      onClick={() => {
                                        setFeatureFilters((prev) =>
                                          checked ? prev.filter((x) => x !== f) : [...prev, f]
                                        );
                                      }}
                                      className={`w-full flex items-center gap-2.5 text-right px-3.5 py-2.5 text-[13px] transition-colors ${
                                        checked
                                          ? "bg-[var(--green-pale)]/60 text-[var(--green)] font-bold"
                                          : "hover:bg-[var(--paper)] text-[var(--text)]"
                                      }`}
                                    >
                                      <span
                                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                          checked
                                            ? "bg-[var(--green)] border-[var(--green)] text-white"
                                            : "border-[var(--line)] bg-white"
                                        }`}
                                      >
                                        {checked && (
                                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                                            <path d="M5 12l5 5L20 7" />
                                          </svg>
                                        )}
                                      </span>
                                      <span className="flex-1 font-semibold">{f}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* ردیف ۴: نوع سوخت · گیربکس · تعداد سیلندر · سیستم رانش */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-sm:grid-cols-2">
                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">نوع سوخت</label>
                        <button type="button" onClick={() => { const next = !fuelOpen; closeAllFilterDropdowns(); setFuelOpen(next); }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px]">
                          <span className={fuelFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>{fuelFilter || "همه"}</span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${fuelOpen ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                        </button>
                        {fuelOpen && (<>
                          <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setFuelOpen(false)} />
                          <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                            <button type="button" onClick={() => { setFuelFilter(""); setFuelOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${!fuelFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>همه</button>
                            {FUEL_OPTIONS.map((f) => (
                              <button key={f} type="button" onClick={() => { setFuelFilter(f); setFuelOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${fuelFilter === f ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>{f}</button>
                            ))}
                          </div>
                        </>)}
                      </div>

                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">گیربکس</label>
                        <button type="button" onClick={() => { const next = !gearOpen; closeAllFilterDropdowns(); setGearOpen(next); }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px]">
                          <span className={gearFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>{gearFilter || "همه"}</span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${gearOpen ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                        </button>
                        {gearOpen && (<>
                          <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setGearOpen(false)} />
                          <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                            <button type="button" onClick={() => { setGearFilter(""); setGearOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${!gearFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>همه</button>
                            {GEAR_OPTIONS.map((g) => (
                              <button key={g} type="button" onClick={() => { setGearFilter(g); setGearOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${gearFilter === g ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>{g}</button>
                            ))}
                          </div>
                        </>)}
                      </div>

                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">تعداد سیلندر</label>
                        <button type="button" onClick={() => { const next = !cylindersOpen; closeAllFilterDropdowns(); setCylindersOpen(next); }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px]">
                          <span className={cylindersFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>{cylindersFilter ? `${cylindersFilter} سیلندر` : "همه"}</span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${cylindersOpen ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                        </button>
                        {cylindersOpen && (<>
                          <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setCylindersOpen(false)} />
                          <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                            <button type="button" onClick={() => { setCylindersFilter(""); setCylindersOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${!cylindersFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>همه</button>
                            {CYLINDER_OPTIONS.map((c) => (
                              <button key={c} type="button" onClick={() => { setCylindersFilter(c); setCylindersOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${cylindersFilter === c ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>{c} سیلندر</button>
                            ))}
                          </div>
                        </>)}
                      </div>

                      <div className="relative">
                        <label className="block text-[12px] font-extrabold text-[var(--text)] mb-1.5">سیستم رانش</label>
                        <button type="button" onClick={() => { const next = !driveOpen; closeAllFilterDropdowns(); setDriveOpen(next); }}
                          className="w-full flex items-center justify-between border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold outline-none hover:border-[var(--brass)]/50 focus:border-[var(--brass)] text-right transition-all bg-white min-h-[44px]">
                          <span className={driveFilter ? "text-[var(--text)]" : "text-[var(--muted)]"}>{driveFilter || "همه"}</span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-40 transition-transform shrink-0 ${driveOpen ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                        </button>
                        {driveOpen && (<>
                          <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setDriveOpen(false)} />
                          <div className="absolute top-full start-0 end-0 mt-1 z-30 bg-white border border-[var(--line)] rounded-2xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden py-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                            <button type="button" onClick={() => { setDriveFilter(""); setDriveOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${!driveFilter ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>همه</button>
                            {DRIVE_OPTIONS.map((d) => (
                              <button key={d} type="button" onClick={() => { setDriveFilter(d); setDriveOpen(false); }} className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${driveFilter === d ? "bg-[var(--green-pale)] text-[var(--green)] font-bold" : "hover:bg-[var(--paper)] text-[var(--text)]"}`}>{d}</button>
                            ))}
                          </div>
                        </>)}
                      </div>
                    </div>
                  </div>

                  {/* فوتر دکمه‌ها — سمت چپ */}
                  <div className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-6 pb-5 pt-1 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:flex-nowrap max-sm:justify-between max-sm:bg-[var(--paper)] max-sm:border-t max-sm:border-[var(--line)] max-sm:pt-3 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="h-11 px-2 text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                    >
                      پاک‌کردن فیلترها
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyFilters();
                        setShowFilters(false);
                      }}
                      className="inline-flex items-center gap-2 max-sm:flex-1 max-sm:justify-center h-11 px-6 rounded-full text-[13.5px] font-extrabold bg-[var(--ink)] hover:bg-black text-white transition-colors shadow-sm active:scale-[0.99]"
                    >
                      اعمال فیلترها
                    </button>
                  </div>
                </div>
                </>
              )}

              {(() => {
                const COLLAPSED = 6;
                const brandCounts = listings.reduce<Record<string, number>>((acc, l) => {
                  acc[l.brand] = (acc[l.brand] || 0) + 1;
                  return acc;
                }, {});
                const brandsWithAds = Object.entries(brandCounts)
                  .map(([name, count]) => ({ name, count }))
                  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fa"));
                const totalAds = listings.length;
                const visible = showAllBrands ? brandsWithAds : brandsWithAds.slice(0, COLLAPSED);
                const pillClass = (active: boolean) =>
                  `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13.5px] font-medium border transition-colors whitespace-nowrap max-sm:shrink-0 ${
                    active
                      ? "bg-[var(--green)] border-[var(--green)] text-white"
                      : "bg-white border-[var(--line)] text-[var(--text)] hover:border-[var(--green)]"
                  }`;
                return (
                  <div className="flex flex-wrap items-center gap-2.5 justify-center mt-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:justify-start max-sm:-mx-4 max-sm:px-4 max-sm:pb-1 max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setBrandFilter("");
                        setApplied((p) => ({ ...p, brand: "" }));
                      }}
                      className={pillClass(!applied.brand)}
                    >
                      <span className="font-semibold">همه برندها</span>
                      {totalAds > 0 && (
                        <span className={`font-normal ${!applied.brand ? "text-white/80" : "text-[var(--muted)]"}`}>
                          ({toPersianDigits(totalAds)})
                        </span>
                      )}
                    </button>
                    {brandsWithAds.map((b, bi) => {
                      const extra = !showAllBrands && bi >= COLLAPSED;
                      const active = applied.brand === b.name;
                      return (
                        <button
                          key={b.name}
                          type="button"
                          onClick={() => {
                            // کلیک دوباره روی برند فعال → برگشت به همه برندها
                            const next = active ? "" : b.name;
                            setBrandFilter(next);
                            setApplied((p) => ({ ...p, brand: next }));
                          }}
                          className={pillClass(active) + (extra ? " hidden max-sm:inline-flex" : "")}
                        >
                          <span className="font-semibold">{b.name}</span>
                          <span className={`font-normal ${active ? "text-white/80" : "text-[var(--muted)]"}`}>
                            ({toPersianDigits(b.count)})
                          </span>
                        </button>
                      );
                    })}
                    {brandsWithAds.length > COLLAPSED && (
                      <button
                        type="button"
                        onClick={() => setShowAllBrands((v) => !v)}
                        className="text-[13.5px] font-semibold text-[var(--green)] hover:underline px-1 py-2 max-sm:hidden"
                      >
                        {showAllBrands ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </div>
                );
              })()}

            <div className="flex items-center justify-between max-sm:flex-nowrap max-sm:gap-2 mt-8 max-sm:mt-6 mb-1 px-1">
              <p className="text-[12.5px] max-sm:text-[12px] max-sm:shrink-0 max-sm:whitespace-nowrap text-[var(--muted)] font-semibold">
                {toPersianDigits(filtered.length)} خودرو یافت شد
              </p>

              <div className="relative max-sm:min-w-0">
                <button
                  type="button"
                  onClick={() => setSortOpen((v) => !v)}
                  className="inline-flex items-center gap-2 bg-white border border-[var(--line)] rounded-full px-4 py-2 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] transition-colors shadow-sm max-sm:px-3 max-sm:py-2.5 max-sm:gap-1.5 max-sm:max-w-full max-sm:text-[12.5px]"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-50 shrink-0">
                    <path d="M3 6h18M6 12h12M9 18h6" />
                  </svg>
                  <span className="max-sm:hidden">مرتب‌سازی: </span><span className="max-sm:truncate max-sm:min-w-0">{{
                    default: "جدیدترین آگهی",
                    price_asc: "ارزان‌ترین",
                    price_desc: "گران‌ترین",
                    year_new: "جدیدترین سال ساخت",
                    year_old: "قدیمی‌ترین سال ساخت",
                    km_asc: "کم‌کارکردترین",
                    km_desc: "پرکارکردترین",
                  }[sort]}</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`opacity-50 shrink-0 transition-transform ${sortOpen ? "rotate-180" : ""}`}>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {sortOpen && (
                  <>
                    <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setSortOpen(false)} />
                    <div className="absolute end-0 top-full mt-2 z-20 w-[220px] bg-white border border-[var(--line)] rounded-2xl shadow-[0_12px_40px_rgba(20,23,28,0.12)] overflow-hidden py-1.5 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                      <div className="hidden max-sm:flex items-center justify-between px-5 pt-5 pb-2">
                        <span className="text-[16px] font-extrabold text-[var(--text)]">مرتب‌سازی</span>
                        <button type="button" onClick={() => setSortOpen(false)} className="h-9 w-9 flex items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
                      </div>
                      {[
                        { key: "default", label: "جدیدترین آگهی" },
                        { key: "price_asc", label: "ارزان‌ترین" },
                        { key: "price_desc", label: "گران‌ترین" },
                        { key: "year_new", label: "جدیدترین سال ساخت" },
                        { key: "year_old", label: "قدیمی‌ترین سال ساخت" },
                        { key: "km_asc", label: "کم‌کارکردترین" },
                        { key: "km_desc", label: "پرکارکردترین" },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setSort(opt.key as typeof sort);
                            setSortOpen(false);
                          }}
                          className={`w-full text-right px-4 py-2.5 max-sm:px-5 max-sm:py-3.5 max-sm:text-[15px] text-[13.5px] font-medium transition-colors flex items-center justify-between ${
                            sort === opt.key
                              ? "bg-[#E8F5EC] text-[#1E8A4C]"
                              : "text-[var(--text)] hover:bg-[var(--paper)]"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {sort === opt.key && (
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                              <path d="M20 6L9 17l-5-5" />
                            </svg>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {filtered.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 max-sm:gap-4 mt-3">
                {shownCars.map((car, ci) => {
                  const style = bodyStyle(car.body);
                  const toman = carPriceToman(car, aedRate, usdRate);
                  const photos = car.images?.length
                    ? car.images.map((src) => ({ src, grad: style.grad, icon: style.icon }))
                    : [
                        { src: undefined as string | undefined, grad: style.grad, icon: style.icon },
                        { src: undefined as string | undefined, grad: "from-[#C9D3DC] to-[#98A9B8]", icon: "🚘" },
                        { src: undefined as string | undefined, grad: "from-[#D6D0C8] to-[#B4AA9C]", icon: "🚗" },
                      ];
                  const pIdx = photoIndex[car.id] ?? 0;
                  const photo = photos[pIdx % photos.length];
                  return (
                    <article
                      key={car.id}
                      data-uae-car-id={car.id}
                      onClick={() => {
                        if (swipeBlockRef.current) return;
                        openDetail(car);
                      }}
                      className="bg-white border border-[var(--line)] rounded-2xl max-sm:rounded-3xl overflow-hidden flex flex-col transition-colors hover:border-[var(--muted)]/40 cursor-pointer max-sm:shadow-sm"
                    >
                      {/* تصویر + فلش چپ و راست — فقط با hover روی تصویر */}
                      <div
                        className={`group h-[190px] max-sm:h-auto max-sm:aspect-[16/10] bg-gradient-to-br ${photo.grad} flex items-center justify-center relative overflow-hidden`}
                      >
                        <div
                          className="absolute inset-0 opacity-[0.15]"
                          style={{ backgroundImage: "radial-gradient(#1B1F24 1px, transparent 1px)", backgroundSize: "14px 14px" }}
                        />
                        <MobilePhotoScroller
                          images={(car.images || []).filter(Boolean)}
                          alt={`${car.brand} ${car.model}`}
                          priority={ci < 2}
                        />
                        {/* اشتراک‌گذاری */}
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const text = `${car.brand} ${car.model} ${toPersianDigits(car.year)} — فری‌زل\nقیمت تقریبی: ${fmt(toman)} تومان`;
                            try {
                              if (navigator.share) {
                                await navigator.share({ title: `${car.brand} ${car.model}`, text, url: window.location.href });
                              } else {
                                await navigator.clipboard.writeText(text + "\n" + window.location.href);
                                alert("لینک و مشخصات کپی شد");
                              }
                            } catch { /* ignore */ }
                          }}
                          className="absolute top-3 end-3 z-10 w-8 h-8 max-sm:w-7 max-sm:h-7 rounded-full bg-white/90 hover:bg-white text-[var(--text)] flex items-center justify-center shadow-sm transition-colors"
                          aria-label="اشتراک‌گذاری"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="max-sm:w-[13px] max-sm:h-[13px]">
                            <circle cx="18" cy="5" r="3" />
                            <circle cx="6" cy="12" r="3" />
                            <circle cx="18" cy="19" r="3" />
                            <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                          </svg>
                        </button>

                        {/* فلش‌ها فقط وقتی بیش از یک عکس واقعی وجود دارد */}
                        {(car.images?.filter(Boolean).length ?? 0) > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPhotoIndex((prev) => ({
                                  ...prev,
                                  [car.id]: ((prev[car.id] ?? 0) + 1) % photos.length,
                                }));
                              }}
                              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center shadow-sm opacity-0 group-hover:opacity-100 transition-opacity max-sm:hidden [@media(hover:none)]:opacity-100"
                              aria-label="عکس بعدی"
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                <path d="M15 18l-6-6 6-6" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPhotoIndex((prev) => ({
                                  ...prev,
                                  [car.id]: ((prev[car.id] ?? 0) - 1 + photos.length) % photos.length,
                                }));
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center shadow-sm opacity-0 group-hover:opacity-100 transition-opacity max-sm:hidden [@media(hover:none)]:opacity-100"
                              aria-label="عکس قبلی"
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                <path d="M9 18l6-6-6-6" />
                              </svg>
                            </button>
                          </>
                        )}

                        {photo.src ? (
                          <img src={photo.src} alt={`${car.brand} ${car.model}`} className="absolute inset-0 z-[1] h-full w-full object-cover max-sm:hidden" loading="lazy" />
                        ) : (
                          <span className="text-[52px] leading-none z-10 drop-shadow-sm select-none pointer-events-none">
                            {photo.icon}
                          </span>
                        )}

                        {/* نقاط گالری — فقط وقتی بیش از یک عکس باشد */}
                        {photos.length > 1 && (
                          <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-10 max-sm:hidden">
                            {photos.map((_, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPhotoIndex((prev) => ({ ...prev, [car.id]: i }));
                                }}
                                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                  i === pIdx % photos.length ? "bg-white/90" : "bg-white/40"
                                }`}
                                aria-label={`عکس ${i + 1}`}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="p-4 max-sm:p-5 flex flex-col flex-1">
                        <h3 className="font-bold text-[15.5px] max-sm:text-[16.5px] text-[var(--text)] leading-snug">
                          {car.brand} {car.model}
                        </h3>

                        {/* متا دقیقاً مثل طرح: سال + کارکرد + سفارش خلیج با آیکون */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2.5 text-[12.5px] text-[var(--muted)] max-sm:gap-1.5 max-sm:[&>span]:rounded-full max-sm:[&>span]:bg-[var(--paper)] max-sm:[&>span]:border max-sm:[&>span]:border-[var(--line)] max-sm:[&>span]:px-2 max-sm:[&>span]:py-1 max-sm:[&>span]:gap-1 max-sm:[&>span]:whitespace-nowrap max-sm:[&>span]:text-[11.5px] max-sm:[&>span]:text-[var(--text)]">
                          <span className="inline-flex items-center gap-1.5">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                              <rect x="3" y="4" width="18" height="18" rx="2" />
                              <path d="M16 2v4M8 2v4M3 10h18" />
                            </svg>
                            {toPersianDigits(car.year)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                              <path d="M12 14a2 2 0 100-4 2 2 0 000 4z" fill="currentColor" stroke="none" />
                              <path d="M12 12l4-5" strokeLinecap="round" />
                              <path d="M4.93 15.5A8 8 0 0112 6a8 8 0 017.07 9.5" strokeLinecap="round" />
                            </svg>
                            {carKmLabel(car)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                              <circle cx="12" cy="12" r="10" />
                              <path d="M2 12h20M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20" />
                            </svg>
                            {carRegionalLabel(car)}
                          </span>
                        </div>

                        <div className="mt-auto pt-4">
                          <div className="mb-3">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-[22px] max-sm:text-[23px] font-extrabold text-[var(--ink)] tracking-tight max-sm:whitespace-nowrap">{fmt(toman)}</span>
                              <span className="text-[13.5px] text-[var(--muted)] font-medium">تومان</span>
                            </div>
                            <div className="text-[13.5px] text-[var(--muted)] mt-0.5">
                              ({carForeignLabel(car)})
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetail(car);
                            }}
                            className="w-full bg-[var(--green-pale)] hover:bg-[var(--green)]/20 text-[var(--green)] border border-[var(--green)]/30 text-[13px] max-sm:text-[14px] font-bold py-2.5 max-sm:py-3 rounded-xl max-sm:rounded-2xl transition-colors"
                          >
                            جزئیات و سفارش
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {mobileHasMore && (
                  <div ref={moreSentinelRef} className="col-span-full flex justify-center py-3 sm:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileVisible((n) => n + MOBILE_PAGE)}
                      className="rounded-full border border-[var(--line)] bg-white px-6 py-3 text-[13.5px] font-bold text-[var(--text)] active:scale-[0.98]"
                    >
                      نمایش خودروهای بیشتر ({toPersianDigits(filtered.length - mobileVisible)})
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-9 bg-white border-[1.5px] border-dashed border-[var(--line)] rounded-2xl p-10 md:p-12 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[var(--brass-pale)] text-[var(--brass)] flex items-center justify-center text-[28px]">
                  🔍
                </div>
                <h3 className="text-[18px] font-extrabold text-[var(--text)] mb-2">
                  <span className="max-sm:hidden">ماشین مورد نظرت در لیست فعلی نیست</span>
                  <span className="hidden max-sm:block max-sm:leading-8 max-sm:[text-wrap:balance]">خودروی مورد نظر شما در لیست موجود نیست</span>
                </h3>
                <p className="text-[14px] text-[var(--muted)] max-w-[440px] mx-auto mb-2 leading-7 max-sm:hidden">
                  {query.trim() || brandFilter || modelFilter ? (
                    <>
                      «
                      <span className="font-bold text-[var(--text)]">
                        {[brandFilter, modelFilter || query].filter(Boolean).join(" ") || query}
                      </span>
                      » با این فیلترها الان در نمونه‌ها نیست.
                    </>
                  ) : (
                    <>با فیلترهای انتخاب‌شده چیزی پیدا نشد.</>
                  )}
                </p>
                <p className="text-[13.5px] text-[var(--muted)] max-w-[420px] mx-auto mb-6 leading-7 max-sm:hidden">
                  نگران نباش — بیشتر خودروهای خلیجی با <b className="text-[var(--text)]">سفارش اختصاصی</b> از شبکه فروشندگان دبی پیدا می‌شوند. حداکثر تا ۴۸ ساعت گزینه می‌فرستیم.
                </p>
                <div className="hidden max-sm:block mb-6">
                  <p className="text-[14px] text-[var(--muted)] mx-auto mb-3 leading-8 [text-wrap:balance]">
                    {query.trim() || brandFilter || modelFilter ? (
                      <>
                        «<span className="font-bold text-[var(--text)]">{[brandFilter, modelFilter || query].filter(Boolean).join(" ") || query}</span>» در خودروهای موجود پیدا نشد.
                      </>
                    ) : (
                      <>با فیلترهای انتخاب‌شده خودرویی پیدا نشد.</>
                    )}
                  </p>
                  <p className="text-[13.5px] text-[var(--muted)] mx-auto leading-8 [text-wrap:balance]">
                    جای نگرانی نیست؛ بیشتر خودروهای خلیجی از طریق <b className="text-[var(--text)]">سفارش اختصاصی</b> و از شبکه فروشندگان دبی تأمین می‌شوند. حداکثر ظرف ۴۸ ساعت گزینه‌ها را برایتان ارسال می‌کنیم.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderIntent(query.trim() || brandFilter || modelFilter ? "model" : "budget");
                      setForm({
                        ...initialForm,
                        brand: brandFilter || "",
                        model: (modelFilter || query).trim(),
                      });
                      setErrors({});
                      setStep(1);
                      openView("order");
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[14px] px-7 py-3.5 rounded-xl transition-colors"
                  >
                    <span className="max-sm:hidden">سفارش اختصاصی همین مشخصات</span>
                    <span className="hidden max-sm:inline">ثبت سفارش اختصاصی</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center justify-center gap-2 border border-[var(--line)] hover:border-[var(--muted)] text-[var(--text)] font-bold text-[14px] px-7 py-3.5 rounded-xl transition-colors"
                  >
                    پاک کردن فیلترها
                  </button>
                </div>
              </div>
            )}

            {/* نوار مشاوره — لیست موجود */}
            <div className="mt-10">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 rounded-2xl bg-white border border-[var(--brass)]/30 px-5 sm:px-7 py-5 shadow-[0_10px_32px_rgba(192,138,62,0.10)]">
                <div className="flex-1 text-right min-w-0">
                  <p className="text-[15px] sm:text-[16px] font-extrabold text-[var(--text)] leading-snug">
                    بین گزینه‌ها مردد هستید؟
                  </p>
                  <p className="text-[12.5px] sm:text-[13px] max-sm:text-[13.5px] max-sm:leading-7 max-sm:[text-wrap:balance] text-[var(--muted)] leading-6 mt-1.5">
                    درخواست مشاوره ثبت کنید تا بر اساس بودجه، برند و مقصد راهنمایی شوید.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openConsultModal("browse")}
                  className="shrink-0 self-stretch sm:self-auto inline-flex items-center justify-center px-5 sm:px-6 py-3 rounded-xl bg-[var(--brass)] hover:bg-[var(--brass-light)] text-white text-[13.5px] font-extrabold transition-colors active:scale-[0.98]"
                >
                  ثبت درخواست مشاوره
                </button>
              </div>
            </div>

            <p className="text-center text-[12px] text-[var(--muted)] mt-8 leading-6">
              هزینه‌های حمل، گمرک، ترخیص و پلاک منطقه آزاد پس از تأیید اولیه خودروی پیشنهادی توسط شما، جداگانه و شفاف اعلام می‌شود.
            </p>
          </div>
        </div>
      )}

      {/* ========== DETAIL ========== */}
      {view === "detail" && selectedCar && (
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-8 pb-16 max-sm:px-0 max-sm:py-0 max-sm:pb-28">
          <button
            onClick={() => {
              // مثل دکمه Back مرورگر — از history برمی‌گردد تا URL درست بماند
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                openView("browse", { restoreBrowse: true });
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 max-sm:px-3.5 max-sm:py-1.5 max-sm:gap-1.5 rounded-full bg-white border border-[var(--line)] text-[13.5px] max-sm:text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] active:scale-[0.98] transition-all duration-200 shadow-sm mb-6 max-sm:mb-4 max-sm:hidden"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
            بازگشت به لیست
          </button>

          {(() => {
            const car = selectedCar;
            const style = bodyStyle(car.body);
            const toman = carPriceToman(car, aedRate, usdRate);
            const country = getCountry(car.country);
            const photos = car.images?.length
              ? car.images.map((src) => ({ src, grad: style.grad, icon: style.icon }))
              : [
                  { src: undefined as string | undefined, grad: style.grad, icon: style.icon },
                  { src: undefined as string | undefined, grad: "from-[#C9D3DC] to-[#98A9B8]", icon: "🚘" },
                  { src: undefined as string | undefined, grad: "from-[#D6D0C8] to-[#B4AA9C]", icon: "🚗" },
                  { src: undefined as string | undefined, grad: "from-[#E8E4DA] to-[#D5CFC2]", icon: "🚙" },
                ];
            const photo = photos[detailPhotoIdx % photos.length];
            const features = car.sellerListing
              ? (car.features || [])
              : [
                  "سیستم صوتی پریمیوم",
                  "سانروف پانوراما",
                  "صندلی چرم حافظه‌دار",
                  "دوربین ۳۶۰ درجه",
                  "کروز کنترل تطبیقی",
                  "هشدار نقطه کور",
                  "سیستم هشدار تصادف",
                  "صفحه نمایش لمسی",
                  "نورپردازی داخلی",
                  "سنسور پارک جلو و عقب",
                  "تهویه دو منطقه‌ای",
                  "آینه‌های تاشو برقی",
                  "سیستم ورود بدون کلید",
                  "شارژر وایرلس",
                ];
            const visibleFeatures = featExpanded ? features : features.slice(0, 6);

            const engineVolLabel = carEngineVolumeLabel(car);
            const techRows = car.sellerListing
              ? [
                  { k: "برند", v: car.brand },
                  { k: "مدل", v: car.model },
                  { k: "تریم", v: car.trim || "—" },
                  { k: "رنگ بدنه", v: car.color || "—" },
                  ...(engineVolLabel ? [{ k: "حجم موتور", v: engineVolLabel }] : []),
                  ...(car.transmission ? [{ k: "گیربکس", v: car.transmission }] : []),
                  { k: "نوع بدنه", v: car.body },
                  ...(car.enginePower?.trim()
                    ? [{ k: "قدرت موتور", v: `${car.enginePower.trim()} اسب بخار` }]
                    : []),
                  ...(car.drive ? [{ k: "سیستم رانش", v: car.drive }] : []),
                  ...(car.fuel ? [{ k: "سوخت", v: car.fuel }] : []),
                ]
              : [
                  { k: "برند", v: car.brand },
                  { k: "مدل", v: car.model },
                  { k: "تریم", v: car.tag === "فول آپشن" ? "فول آپشن" : "استاندارد" },
                  { k: "رنگ بدنه", v: "سفید مرواریدی" },
                  { k: "حجم موتور", v: "۴ لیتر (۸ سیلندر)" },
                  { k: "گیربکس", v: "اتوماتیک ۹ سرعته" },
                  { k: "نوع بدنه", v: car.body },
                  { k: "قدرت موتور", v: "۵۸۵ اسب بخار" },
                  { k: "سیستم رانش", v: "چهارچرخ محرک" },
                  { k: "سوخت", v: "بنزین" },
                ];

            const sellerDesc = car.description?.trim() || "";
            const descFull = car.sellerListing
              ? sellerDesc || "توضیحاتی ثبت نشده است."
              : `این خودرو از شبکه فروشندگان معتبر خلیج فارس (امارات، قطر، عمان و ...) تأمین می‌شود. هزینه‌های حمل، گمرک، ترخیص و پلاک منطقه آزاد پس از تأیید اولیه خودروی پیشنهادی توسط شما، جداگانه و شفاف اعلام می‌شود.

تحویل در یکی از مناطق آزاد ایران (قشم، کیش، ارس، اروند و ...) انجام می‌شود. تمامی مدارک و اصالت خودرو قبل از خرید بررسی می‌شود و گزارش کامل برای شما ارسال خواهد شد.

در صورت نیاز به تغییر رنگ، آپشن یا مدل مشابه، تیم فری‌زل گزینه‌های جایگزین را نیز پیشنهاد می‌دهد.`;
            const descCanExpand = descFull.length > 180;
            const descShort = descCanExpand ? descFull.slice(0, 180) + "…" : descFull;

            return (
              <>
                {/* هدر موبایل صفحه جزئیات: بازگشت (راست) · لوگو (وسط) · اشتراک‌گذاری (چپ) */}
                <div className="hidden max-sm:flex sticky top-0 z-[55] items-center justify-between h-16 px-3 bg-white border-b border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined" && window.history.length > 1) {
                        router.back();
                      } else {
                        openView("browse", { restoreBrowse: true });
                      }
                    }}
                    className="w-11 h-11 flex items-center justify-center text-[var(--text)] active:scale-95 transition-transform"
                    aria-label="بازگشت"
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                  <span className="font-extrabold text-[24px] leading-none text-[var(--text)] select-none">
                    فری‌زل<span className="text-[var(--brass)]">.</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const shareText = `${car.brand} ${car.model} ${toPersianDigits(car.year)} — فری‌زل\nقیمت تقریبی: ${fmt(toman)} تومان`;
                      try {
                        if (navigator.share) {
                          await navigator.share({ title: `${car.brand} ${car.model}`, text: shareText, url: window.location.href });
                        } else {
                          await navigator.clipboard.writeText(shareText + "\n" + window.location.href);
                          alert("لینک و مشخصات کپی شد");
                        }
                      } catch { /* ignore */ }
                    }}
                    className="w-11 h-11 flex items-center justify-center text-[var(--text)] active:scale-95 transition-transform"
                    aria-label="اشتراک‌گذاری"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                    </svg>
                  </button>
                </div>
                <div className="overflow-hidden rounded-2xl bg-white shadow-sm max-sm:rounded-none max-sm:shadow-none">
                  {/* گالری حرفه‌ای — ابعاد ثابت و بزرگ برای همه عکس‌ها */}
                  <div
                    className="group relative aspect-[16/10] w-full overflow-hidden rounded-t-2xl max-sm:rounded-none bg-[#EEF0F3]"
                  >
                    <MobilePhotoScroller
                      images={(car.images || []).filter(Boolean)}
                      alt={`${car.brand} ${car.model}`}
                      priority
                      onImageClick={(i) => {
                        setDetailPhotoIdx(i);
                        setLightboxOpen(true);
                      }}
                    />
                    {photo.src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photo.src}
                        alt={`${car.brand} ${car.model}`}
                        className="absolute inset-0 h-full w-full object-cover object-center select-none max-sm:hidden"
                        draggable={false}
                      />
                    ) : (
                      <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${photo.grad}`}>
                        <span className="select-none text-[88px] leading-none drop-shadow-sm md:text-[110px]">
                          {photo.icon}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const shareText = `${car.brand} ${car.model} ${toPersianDigits(car.year)} — فری‌زل\nقیمت تقریبی: ${fmt(toman)} تومان`;
                        try {
                          if (navigator.share) {
                            await navigator.share({ title: `${car.brand} ${car.model}`, text: shareText, url: window.location.href });
                          } else {
                            await navigator.clipboard.writeText(shareText + "\n" + window.location.href);
                            alert("لینک و مشخصات کپی شد");
                          }
                        } catch { /* ignore */ }
                      }}
                      className="absolute top-4 end-4 z-10 flex h-10 w-10 max-sm:hidden items-center justify-center rounded-full bg-white/90 text-[var(--text)] shadow-md backdrop-blur-sm transition-colors hover:bg-white"
                      aria-label="اشتراک‌گذاری"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                      </svg>
                    </button>

                    {(car.images?.filter(Boolean).length ?? 0) > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailPhotoIdx((i) => (i + 1) % photos.length);
                          }}
                          className="absolute left-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[var(--text)] shadow-md backdrop-blur-sm opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden [@media(hover:none)]:opacity-100 hover:bg-white"
                          aria-label="عکس بعدی"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M15 18l-6-6 6-6" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
                          }}
                          className="absolute right-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[var(--text)] shadow-md backdrop-blur-sm opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden [@media(hover:none)]:opacity-100 hover:bg-white"
                          aria-label="عکس قبلی"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M9 18l6-6-6-6" />
                          </svg>
                        </button>
                      </>
                    )}

                    {photos.length > 1 && (
                      <div className="absolute bottom-4 inset-x-0 z-10 flex justify-center gap-1.5 max-sm:hidden">
                        {photos.map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailPhotoIdx(i);
                            }}
                            className={`h-1.5 rounded-full transition-all ${
                              i === detailPhotoIdx % photos.length
                                ? "w-5 bg-white shadow-sm"
                                : "w-1.5 bg-white/55 hover:bg-white/80"
                            }`}
                            aria-label={`عکس ${i + 1}`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* مشخصات */}
                  <div className="p-6 max-sm:p-4 md:p-8">
                    <h1 className="text-[22px] md:text-[26px] font-extrabold text-[var(--text)] leading-snug mb-1">
                      {car.brand} {car.model}
                    </h1>

                    <p className="text-[14px] text-[var(--muted)] mb-6">
                      {car.country}
                    </p>

                    {/* قیمت */}
                    <div className="bg-[var(--paper)] rounded-2xl px-5 py-4 mb-6">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[28px] md:text-[32px] font-extrabold text-[var(--ink)] tracking-tight">
                          {fmt(toman)}
                        </span>
                        <span className="text-[15px] text-[var(--muted)] font-medium">تومان</span>
                      </div>
                      <div className="relative flex items-center gap-1.5 text-[14px] text-[var(--muted)] mt-1" ref={ratePopoverRef}>
                        <span>({carForeignLabel(car)})</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowRatePopover((v) => !v);
                          }}
                          className="inline-flex items-center justify-center w-[16px] h-[16px] rounded-full shrink-0"
                          style={{ background: "linear-gradient(180deg, #5BB8FF 0%, #2B9BFF 100%)" }}
                          aria-label="نرخ ارز روز"
                        >
                          <svg width="8" height="8" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="6.5" r="2" fill="#fff" />
                            <rect x="10.2" y="10.5" width="3.6" height="9" rx="1.2" fill="#fff" />
                          </svg>
                        </button>
                        {showRatePopover && (
                          <div className="absolute top-full start-0 mt-2 z-30 min-w-[180px] bg-white border border-[var(--line)] rounded-xl shadow-[0_8px_28px_rgba(20,23,28,0.14)] px-4 py-3 text-right">
                            <div className="text-[13px] font-bold text-[var(--text)] mb-2.5">نرخ ارز روز</div>
                            <div className="flex items-center justify-between gap-6 text-[13px] py-1">
                              <span className="text-[var(--muted)]">دلار</span>
                              <span className="font-semibold text-[var(--text)] tabular-nums">
                                {toPersianDigits(usdRate.toLocaleString("en-US"))} تومان
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-6 text-[13px] py-1">
                              <span className="text-[var(--muted)]">درهم</span>
                              <span className="font-semibold text-[var(--text)] tabular-nums">
                                {toPersianDigits(aedRate.toLocaleString("en-US"))} تومان
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* کارت‌های مشخصات کلی */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                      {[
                        {
                          label: "سال ساخت",
                          value: toPersianDigits(car.year),
                          icon: (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="3" y="5" width="18" height="16" rx="2" />
                              <path d="M16 3v4M8 3v4M3 11h18" />
                            </svg>
                          ),
                        },
                        {
                          label: "کارکرد",
                          value: carKmLabel(car),
                          icon: (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M5 19a9 9 0 1114 0" />
                              <path d="M12 15l3-5" />
                              <circle cx="12" cy="15" r="1.5" fill="currentColor" stroke="none" />
                            </svg>
                          ),
                        },
                        {
                          label: "وضعیت بدنه",
                          value: car.bodyCondition || car.body || "—",
                          icon: (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M7 17h10M5.5 17l1.2-4.5h10.6L18.5 17" />
                              <path d="M8 12.5V10l1.8-2.5h4.4L16 10v2.5" />
                              <circle cx="8" cy="17" r="1.3" />
                              <circle cx="16" cy="17" r="1.3" />
                            </svg>
                          ),
                        },
                        {
                          label: "مشخصات منطقه‌ای",
                          value: carRegionalLabel(car),
                          icon: (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="9" />
                              <path d="M3 12h18" />
                              <path d="M12 3a14 14 0 010 18" />
                              <path d="M12 3a14 14 0 000 18" />
                            </svg>
                          ),
                        },
                      ].map((item) => (
                        <div key={item.label} className="bg-[var(--paper)] rounded-xl px-3.5 py-3.5 text-center">
                          <div className="flex justify-center text-[var(--muted)] mb-1.5 opacity-70">
                            {item.icon}
                          </div>
                          <div className="text-[11.5px] text-[var(--muted)] mb-1">{item.label}</div>
                          <div className="text-[14px] font-bold text-[var(--text)]">{item.value}</div>
                        </div>
                      ))}
                    </div>

                    {/* توضیحات */}
                    <h2 className="text-[16px] font-extrabold text-[var(--text)] mb-3">توضیحات</h2>
                    <div className="text-[13.5px] text-[var(--muted)] leading-7 mb-2 whitespace-pre-line">
                      {descExpanded || !descCanExpand ? descFull : descShort}
                    </div>
                    {descCanExpand ? (
                      <button
                        type="button"
                        onClick={() => setDescExpanded((v) => !v)}
                        className="text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c] mb-8 transition-colors"
                      >
                        {descExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    ) : (
                      <div className="mb-8" />
                    )}

                    {/* امکانات */}
                    <h2 className="text-[16px] font-extrabold text-[var(--text)] mb-3">امکانات</h2>
                    <div className="bg-[var(--paper)] rounded-2xl p-5 mb-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                        {visibleFeatures.map((f) => (
                          <div key={f} className="flex items-center gap-2.5 text-[13.5px] text-[var(--text)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] shrink-0" />
                            {f}
                          </div>
                        ))}
                      </div>
                    </div>
                    {features.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setFeatExpanded((v) => !v)}
                        className="text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c] mb-8 transition-colors"
                      >
                        {featExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}

                    {/* مشخصات فنی */}
                    <h2 className="text-[16px] font-extrabold text-[var(--text)] mb-3">مشخصات فنی</h2>
                    <div className={`border border-[var(--line)] rounded-2xl overflow-hidden mb-8 ${techRows.length > TECH_COLLAPSED ? "max-sm:mb-3" : ""}`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2">
                        {techRows.map((row, idx) => {
                          // نام برند/مدل/تریم همان‌طور که هست؛ بقیه مقادیر با ارقام فارسی یکدست
                          const keepLatin = row.k === "برند" || row.k === "مدل" || row.k === "تریم";
                          const hiddenOnMobile = !techExpanded && idx >= TECH_COLLAPSED;
                          const lastVisibleOnMobile = !techExpanded && idx === TECH_COLLAPSED - 1;
                          return (
                            <div
                              key={row.k}
                              className={`flex items-center justify-between max-sm:gap-3 px-5 max-sm:px-4 py-3.5 text-[13.5px] border-b border-[var(--line)] last:border-b-0 bg-[var(--paper)] ${
                                hiddenOnMobile ? "max-sm:hidden" : ""
                              } ${lastVisibleOnMobile ? "max-sm:border-b-0" : ""}`}
                            >
                              <span className="text-[var(--muted)] font-medium shrink-0">{row.k}</span>
                              <span className="font-bold text-[var(--text)] text-left">
                                {keepLatin ? row.v : toPersianDigits(row.v)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    {techRows.length > TECH_COLLAPSED && (
                      <button
                        type="button"
                        onClick={() => setTechExpanded((v) => !v)}
                        className="hidden max-sm:block text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c] mb-8 transition-colors"
                      >
                        {techExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}

                    {/* دکمه درخواست */}
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] px-4 py-3 text-[12.5px] text-[var(--muted)] leading-6 mb-4 max-sm:text-[13px] max-sm:leading-7 max-sm:text-justify max-sm:[text-wrap:pretty]">
                      <b className="text-[var(--text)]">شفافیت هزینه:</b>{" "}
                      هزینه‌های حمل، گمرک، ترخیص و پلاک منطقه آزاد پس از تأیید اولیه خودروی پیشنهادی توسط شما، جداگانه و شفاف اعلام می‌شود.
                    </div>

                    {offerCtx ? (
                      <div className={offerCtx.accepted ? "" : "max-sm:hidden"}>
                        {offerCtx.lockedByOther ? (
                          <div className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-5 py-4 text-center text-[13.5px] leading-7 text-[var(--muted)]">
                            شما پیشنهاد دیگری را برای این سفارش تأیید کرده‌اید؛ این پیشنهاد دیگر قابل انتخاب نیست.
                          </div>
                        ) : offerCtx.accepted ? (
                          <div className="rounded-2xl border border-[var(--green)]/30 bg-[var(--green-pale)] px-5 py-5 text-right">
                            <div className="flex items-center gap-3">
                              <span className="w-10 h-10 rounded-full bg-[var(--green)] text-white flex items-center justify-center shrink-0">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M20 6L9 17l-5-5" />
                                </svg>
                              </span>
                              <div className="text-[15.5px] font-extrabold text-[var(--green)]">
                                تأیید اولیه شما ثبت شد
                              </div>
                            </div>
                            <p className="mt-3 text-[13.5px] leading-7 text-[var(--text)]">
                              کارشناس فری‌زل در اولین فرصت (حداکثر ظرف ۴۸ ساعت) برای هماهنگی مراحل بعدی و اعلام شفاف هزینه‌های حمل، گمرک و ترخیص با شما تماس می‌گیرد.
                            </p>
                            <p className="mt-1.5 text-[12px] leading-6 text-[var(--muted)]">
                              این تأیید، قرارداد نهایی محسوب نمی‌شود و تا زمان تأیید نهایی شما هیچ هزینه‌ای دریافت نخواهد شد.
                            </p>
                          </div>
                        ) : offerRejected ? (
                          <div className="flex gap-3">
                            <div className="flex-1 text-center rounded-xl bg-[var(--red-pale)] text-[var(--red-text)] font-extrabold text-[16px] py-4">
                              رد شد
                            </div>
                            <button
                              type="button"
                              onClick={() => offerSetRejected(false)}
                              className="flex-1 rounded-xl border border-[var(--line)] bg-white text-[var(--text)] font-extrabold text-[16px] py-4 hover:bg-[var(--paper)] transition-colors"
                            >
                              بازگردانی
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-3">
                            <button
                              type="button"
                              onClick={offerAccept}
                              className="flex-[2] bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[16px] py-4 rounded-xl transition-colors shadow-sm"
                            >
                              تأیید اولیه
                            </button>
                            <button
                              type="button"
                              onClick={() => offerSetRejected(true)}
                              className="flex-1 rounded-xl border border-[var(--red-text)]/25 bg-[var(--red-pale)] text-[var(--red-text)] font-extrabold text-[16px] py-4 hover:bg-[var(--red-text)] hover:text-white transition-colors"
                            >
                              رد پیشنهاد
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        onClick={() => requestCar(car)}
                        className="w-full max-sm:hidden bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[16px] py-4 rounded-xl transition-colors shadow-sm"
                      >
                        درخواست این خودرو
                      </button>
                    )}

                    <div className="flex flex-wrap justify-center gap-2 mt-4">
                      <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                        بدون هزینه تا یافتن خودرو
                      </span>
                      <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                        پاسخ تا ۴۸ ساعت
                      </span>
                    </div>
                  </div>
                </div>

                {/* خودروهای مشابه */}
                {(() => {
                  type Cand = { car: UaeCar; toman: number };
                  let pool: Cand[] = [];
                  if (detailFrom === "budget") {
                    // هم «قابل سفارش» و هم «موجود» از همان نتایج بودجه
                    pool = budgetFinderResults
                      .filter((it) => it.id !== car.id && it.listing?.id !== car.id)
                      .map((it) => ({ car: budgetResultToCar(it), toman: it.totalToman }));
                  } else if (detailFrom === "browse") {
                    pool = listings
                      .filter((l) => l.id !== car.id)
                      .map((l) => ({ car: l, toman: carPriceToman(l, aedRate, usdRate) }));
                  }
                  if (!pool.length) return null;
                  const sameBrand = (c: UaeCar) => normSearch(c.brand) === normSearch(car.brand);
                  const sameModel = (c: UaeCar) => sameBrand(c) && normSearch(c.model) === normSearch(car.model);
                  const dist = (p: Cand) => Math.abs(p.toman - toman);
                  const byDist = (a: Cand, b: Cand) => dist(a) - dist(b);
                  // ۱) مدل مشابه  ۲) نزدیک‌ترین قیمت (±۳۰٪)  ۳) برند مشابه
                  const t1 = pool.filter((p) => sameModel(p.car)).sort(byDist);
                  const r1 = pool.filter((p) => !sameModel(p.car));
                  const t2 = r1.filter((p) => dist(p) <= toman * 0.3).sort(byDist);
                  const r2 = r1.filter((p) => !t2.includes(p));
                  const t3 = r2.filter((p) => sameBrand(p.car)).sort(byDist);
                  const similar = [...t1, ...t2, ...t3].slice(0, 6);
                  if (!similar.length) return null;
                  return (
                    <section className="mt-8 max-sm:mt-6 max-sm:px-4">
                      <h2 className="text-[17px] font-extrabold text-[var(--text)] mb-4">خودروهای مشابه</h2>
                      <div className="grid grid-cols-3 gap-4 max-sm:flex max-sm:gap-3 max-sm:overflow-x-auto max-sm:snap-x max-sm:snap-mandatory max-sm:-mx-4 max-sm:px-4 max-sm:pb-2 max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
                        {similar.map(({ car: c, toman: t }) => (
                          <article
                            key={c.id}
                            onClick={() => {
                              setSelectedCar(c);
                              setDetailPhotoIdx(0);
                              setLightboxOpen(false);
                              setDescExpanded(false);
                              setFeatExpanded(false);
                              setTechExpanded(false);
                              window.scrollTo({ top: 0, behavior: "auto" });
                            }}
                            className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden flex flex-col cursor-pointer hover:border-[var(--muted)]/40 transition-colors shadow-sm max-sm:w-[74%] max-sm:shrink-0 max-sm:snap-start"
                          >
                            <div className="relative aspect-[16/10] bg-gradient-to-br from-[#E8EEF2] to-[#C9D3DC] overflow-hidden">
                              {c.images?.[0] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={c.images[0]}
                                  alt={`${c.brand} ${c.model}`}
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              ) : (
                                <span className="absolute inset-0 flex items-center justify-center text-[40px] opacity-50 select-none">
                                  {bodyStyle(c.body).icon}
                                </span>
                              )}
                              <span
                                className={`absolute top-2.5 start-2.5 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full text-white ${
                                  c.sellerListing ? "bg-[var(--green)]" : "bg-[var(--brass)]"
                                }`}
                              >
                                {c.sellerListing ? "موجود" : "قابل سفارش"}
                              </span>
                            </div>
                            <div className="p-4 max-sm:p-3.5 flex flex-col flex-1">
                              <h3 className="font-bold text-[15.5px] max-sm:text-[15px] text-[var(--text)] leading-snug">
                                {c.brand} {c.model}
                              </h3>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2.5 text-[12.5px] text-[var(--muted)] max-sm:gap-1.5 max-sm:[&>span]:rounded-full max-sm:[&>span]:bg-[var(--paper)] max-sm:[&>span]:border max-sm:[&>span]:border-[var(--line)] max-sm:[&>span]:px-2 max-sm:[&>span]:py-1 max-sm:[&>span]:gap-1 max-sm:[&>span]:whitespace-nowrap max-sm:[&>span]:text-[11.5px] max-sm:[&>span]:text-[var(--text)]">
                                <span className="inline-flex items-center gap-1.5">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                                    <rect x="3" y="4" width="18" height="18" rx="2" />
                                    <path d="M16 2v4M8 2v4M3 10h18" />
                                  </svg>
                                  {toPersianDigits(c.year)}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                                    <path d="M12 14a2 2 0 100-4 2 2 0 000 4z" fill="currentColor" stroke="none" />
                                    <path d="M12 12l4-5" strokeLinecap="round" />
                                    <path d="M4.93 15.5A8 8 0 0112 6a8 8 0 017.07 9.5" strokeLinecap="round" />
                                  </svg>
                                  {carKmLabel(c)}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                                    <circle cx="12" cy="12" r="10" />
                                    <path d="M2 12h20M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20" />
                                  </svg>
                                  {carRegionalLabel(c)}
                                </span>
                              </div>
                              <div className="mt-auto pt-4 max-sm:pt-3">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-[22px] max-sm:text-[19px] font-extrabold text-[var(--ink)] tracking-tight whitespace-nowrap">{fmt(t)}</span>
                                  <span className="text-[13.5px] max-sm:text-[12px] text-[var(--muted)] font-medium">تومان</span>
                                </div>
                                <div className="text-[13.5px] max-sm:text-[12px] text-[var(--muted)] mt-0.5">({carForeignLabel(c)})</div>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  );
                })()}

                {/* نوار ثابت درخواست — فقط موبایل */}
                <div className="hidden max-sm:flex fixed inset-x-0 bottom-0 z-[60] items-center gap-3 bg-white border-t border-[var(--line)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(20,23,28,0.10)]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1">
                      <span className="text-[16px] font-extrabold text-[var(--ink)] whitespace-nowrap">{fmt(toman)}</span>
                      <span className="text-[12px] text-[var(--muted)] whitespace-nowrap">تومان</span>
                    </div>
                    <div className="text-[11.5px] text-[var(--muted)] whitespace-nowrap">({carForeignLabel(car)})</div>
                  </div>
                  {offerCtx ? (
                    offerCtx.lockedByOther ? (
                      <span className="shrink-0 whitespace-nowrap bg-[var(--paper)] border border-[var(--line)] text-[var(--muted)] font-bold text-[13px] px-4 py-3 rounded-2xl">
                        انتخاب نشد
                      </span>
                    ) : offerCtx.accepted ? (
                      <span className="shrink-0 whitespace-nowrap bg-[var(--green-pale)] text-[var(--green)] font-extrabold text-[14px] px-5 py-3 rounded-2xl">
                        تأیید شد
                      </span>
                    ) : offerRejected ? (
                      <>
                        <span className="shrink-0 whitespace-nowrap bg-[var(--red-pale)] text-[var(--red-text)] font-extrabold text-[14px] px-4 py-3 rounded-2xl">
                          رد شد
                        </span>
                        <button
                          type="button"
                          onClick={() => offerSetRejected(false)}
                          className="shrink-0 whitespace-nowrap border border-[var(--line)] bg-white text-[var(--text)] font-extrabold text-[14px] px-4 py-3 rounded-2xl active:scale-[0.98]"
                        >
                          بازگردانی
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => offerSetRejected(true)}
                          className="shrink-0 whitespace-nowrap border border-[var(--red-text)]/25 bg-[var(--red-pale)] text-[var(--red-text)] font-extrabold text-[14px] px-4 py-3 rounded-2xl active:scale-[0.98]"
                        >
                          رد
                        </button>
                        <button
                          type="button"
                          onClick={offerAccept}
                          className="shrink-0 whitespace-nowrap bg-[var(--ink)] text-white font-extrabold text-[14px] px-5 py-3 rounded-2xl active:scale-[0.98] transition-transform"
                        >
                          تأیید اولیه
                        </button>
                      </>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => requestCar(car)}
                      className="shrink-0 whitespace-nowrap bg-[var(--ink)] text-white font-extrabold text-[14px] px-5 py-3 rounded-2xl active:scale-[0.98] transition-transform"
                    >
                      درخواست خودرو
                    </button>
                  )}
                </div>

                {offerDone && (
                  <div
                    className="fixed inset-0 z-[130] bg-black/50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0"
                    onClick={() => setOfferDone(false)}
                  >
                    <div
                      className="bg-white rounded-2xl w-full max-w-md p-7 text-center shadow-xl max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:max-w-none max-sm:pb-[max(1.75rem,env(safe-area-inset-bottom))] max-sm:animate-[fzSheetUp_.22s_ease-out]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative w-16 h-16 mx-auto mb-5">
                        <div className="absolute inset-0 rounded-full bg-[var(--green)]/20 animate-ping" />
                        <div className="relative w-16 h-16 rounded-full bg-[var(--green)] text-white flex items-center justify-center">
                          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        </div>
                      </div>
                      <h3 className="text-[19px] font-extrabold text-[var(--text)] mb-2">
                        تأیید اولیه شما ثبت شد
                      </h3>
                      <p className="text-[14px] text-[var(--muted)] leading-7">
                        از اعتماد شما سپاسگزاریم. کارشناس فری‌زل در اولین فرصت (حداکثر ظرف ۴۸ ساعت) با شما تماس می‌گیرد تا مراحل بعدی و هزینه‌های حمل، گمرک و ترخیص را شفاف توضیح دهد.
                      </p>
                      <p className="text-[12px] text-[var(--muted)] leading-6 mt-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] px-3.5 py-2.5">
                        این تأیید، قرارداد نهایی نیست و تا تصمیم نهایی شما هیچ هزینه‌ای دریافت نمی‌شود.
                      </p>
                      <div className="flex gap-2.5 mt-6">
                        <button
                          type="button"
                          onClick={() => setOfferDone(false)}
                          className="flex-1 border border-[var(--line)] bg-white text-[var(--text)] font-semibold text-[14px] py-3 rounded-xl hover:border-[var(--muted)] transition-colors"
                        >
                          متوجه شدم
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOfferDone(false);
                            openView("myorders");
                          }}
                          className="flex-1 bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[14px] py-3 rounded-xl transition-colors"
                        >
                          سفارش‌های من
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Lightbox — بزرگ‌نمایی عکس */}
                {lightboxOpen && (car.images?.filter(Boolean).length ?? 0) > 0 && (
                  <MobileLightbox
                    images={(car.images || []).filter(Boolean)}
                    startIndex={detailPhotoIdx}
                    alt={`${car.brand} ${car.model}`}
                    onClose={() => setLightboxOpen(false)}
                  />
                )}
                {lightboxOpen && (
                  <div
                    className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4 max-sm:hidden"
                    onClick={() => setLightboxOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(false)}
                      className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                      aria-label="بستن"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailPhotoIdx((i) => (i + 1) % photos.length);
                      }}
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                      aria-label="عکس بعدی"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
                      }}
                      className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                      aria-label="عکس قبلی"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                    </button>

                    <div
                      className={`w-full max-w-[700px] h-[50vh] sm:h-[70vh] rounded-2xl bg-gradient-to-br ${photo.grad} flex items-center justify-center`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {photo.src ? (
                        <img src={photo.src} alt={`${car.brand} ${car.model}`} className="relative z-10 h-full w-full object-contain" />
                      ) : (
                        <span className="text-[120px] sm:text-[160px] leading-none select-none">
                          {photo.icon}
                        </span>
                      )}
                    </div>

                    <div className="absolute bottom-6 inset-x-0 flex justify-center gap-2">
                      {photos.map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailPhotoIdx(i);
                          }}
                          className={`w-2.5 h-2.5 rounded-full transition-colors ${
                            i === detailPhotoIdx % photos.length ? "bg-white" : "bg-white/40"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* ========== QUICK ORDER (از آگهی) ========== */}
      {view === "quickorder" && selectedCar && (
        <div className="max-w-[640px] md:max-w-[720px] mx-auto px-6 max-sm:px-4 py-8 pb-16">
          <button
            onClick={() => {
              // history.back تا detail دوباره push نشود و حلقه بازگشت ساخته نشود
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                openView("detail");
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 max-sm:px-3.5 max-sm:py-1.5 max-sm:gap-1.5 rounded-full bg-white border border-[var(--line)] text-[13.5px] max-sm:text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] active:scale-[0.98] transition-all duration-200 shadow-sm mb-6 max-sm:mb-4 max-sm:hidden"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
            بازگشت به جزئیات
          </button>

          {!submitted ? (
            <div className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden shadow-sm">
              <div className="px-6 py-5 border-b border-[var(--line)] bg-[var(--paper)]/50">
                <h2 className="text-[17px] font-extrabold text-[var(--text)]">درخواست این خودرو</h2>
              </div>

              <div className="p-6 space-y-4">
                {/* خلاصه خودرو */}
                <div className="bg-[var(--paper)] rounded-xl px-4 py-3.5 flex items-center gap-3.5 max-sm:flex-col max-sm:items-stretch max-sm:p-3 max-sm:gap-3">
                  {selectedCar.images?.[0] && (
                    <div className="w-[88px] h-[66px] sm:w-[100px] sm:h-[74px] max-sm:w-full max-sm:h-auto max-sm:aspect-[16/10] rounded-xl overflow-hidden shrink-0 bg-white border border-[var(--line)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedCar.images[0]}
                        alt={`${selectedCar.brand} ${selectedCar.model}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-[15px] text-[var(--text)]">
                      {selectedCar.brand} {selectedCar.model}
                    </div>
                    <div className="text-[12.5px] text-[var(--muted)] mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="opacity-60 shrink-0">
                          <rect x="3" y="5" width="18" height="16" rx="2" />
                          <path d="M16 3v4M8 3v4M3 11h18" />
                        </svg>
                        {toPersianDigits(selectedCar.year)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="opacity-60 shrink-0">
                          <path d="M5 19a9 9 0 1114 0" />
                          <path d="M12 15l3-5" />
                          <circle cx="12" cy="15" r="1.5" fill="currentColor" stroke="none" />
                        </svg>
                        {carKmLabel(selectedCar)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="opacity-60 shrink-0">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
                        </svg>
                        {carRegionalLabel(selectedCar)}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <div className="text-[14px] max-sm:text-[17px] font-bold text-[var(--ink)] whitespace-nowrap">
                        {fmt(carPriceToman(selectedCar, aedRate, usdRate))} تومان
                      </div>
                      <div className="text-[12.5px] font-medium text-[var(--muted)] mt-0.5">
                        ({carForeignLabel(selectedCar)})
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                    نام و نام خانوادگی <span className="text-[var(--red-text)]">*</span>
                  </label>
                  <div className="hidden max-sm:block">
                    <MobileTextInput
                      value={form.name}
                      onCommit={(v) => update("name", v)}
                      sanitize={(v) => v.replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "").slice(0, 30)}
                      placeholder="علی محمدی"
                      maxLength={30}
                      className={inputCls(errors.name)}
                    />
                  </div>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => {
                      const v = e.target.value
                        .replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "")
                        .slice(0, 30);
                      update("name", v);
                    }}
                    placeholder="علی محمدی"
                    maxLength={30}
                    className={`${inputCls(errors.name)} max-sm:hidden`}
                  />
                  {errors.name && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.name}</p>}
                </div>

                <div>
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                    موبایل <span className="text-[var(--red-text)]">*</span>
                  </label>
                  {(() => {
                    const accountPhone = mounted ? userPhone || getStoredPhone() || "" : "";
                    const phoneLocked = !!accountPhone;
                    const displayPhone = phoneLocked
                      ? normalizeIranPhone(accountPhone)
                      : form.phone;
                    return (
                      <>
                        <input
                          type="tel"
                          dir="ltr"
                          value={displayPhone}
                          onChange={(e) => {
                            if (phoneLocked) return;
                            update(
                              "phone",
                              toEnglishDigits(e.target.value).replace(/\D/g, "").slice(0, 11)
                            );
                          }}
                          readOnly={phoneLocked}
                          placeholder="09123456789"
                          maxLength={11}
                          className={`${inputCls(errors.phone)} text-left ${
                            phoneLocked
                              ? "!bg-gray-200 !text-gray-700 !border-gray-300 cursor-default"
                              : ""
                          }`}
                        />
                        <p className="text-[11.5px] text-[var(--muted)] mt-1.5 leading-5">
                          {phoneLocked
                            ? "شماره حساب پنل شماست و قابل تغییر نیست؛ سفارش به همین حساب وصل می‌شود."
                            : "پس از ثبت، کد تأیید به این شماره ارسال می‌شود و سفارش به همان وصل می‌شود."}
                        </p>
                      </>
                    );
                  })()}
                  {errors.phone && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.phone}</p>}
                </div>

                <div>
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                    منطقه آزاد <span className="text-[var(--red-text)]">*</span>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setZoneOpen((v) => !v)}
                      className={`${inputCls(errors.zone)} w-full flex items-center justify-between pe-3 cursor-pointer text-right`}
                    >
                      <span className={form.zone ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                        {form.zone || "انتخاب کنید"}
                      </span>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`opacity-50 shrink-0 transition-transform ${zoneOpen ? "rotate-180" : ""}`}
                        aria-hidden
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                    {zoneOpen && (
                      <>
                        <div className="fixed inset-0 z-10 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setZoneOpen(false)} />
                        <div className="absolute top-full start-0 end-0 mt-1.5 z-20 bg-white border border-[var(--line)] rounded-xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden max-h-[240px] flex flex-col max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                          <div className="hidden max-sm:flex items-center justify-between px-5 pt-5 pb-2 shrink-0">
                              <span className="text-[16px] font-extrabold text-[var(--text)]">منطقه آزاد</span>
                              <button type="button" onClick={() => setZoneOpen(false)} className="h-9 w-9 flex items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
                            </div>
                            <div className="overflow-y-auto py-1">
                            {freeZones.map((z) => (
                              <button
                                key={z}
                                type="button"
                                onClick={() => {
                                  update("zone", z);
                                  if (z !== "سایر مناطق") update("zoneOther", "");
                                  setZoneOpen(false);
                                }}
                                className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors max-sm:flex max-sm:items-center max-sm:justify-between max-sm:px-5 max-sm:py-3.5 max-sm:text-[15px] ${
                                  form.zone === z
                                    ? "bg-[var(--paper)] text-[var(--text)] max-sm:bg-[var(--green-pale)] max-sm:text-[var(--green)]"
                                    : "text-[var(--text)] hover:bg-[var(--paper)]"
                                }`}
                              >
                                {z}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  {errors.zone && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.zone}</p>}
                  {form.zone === "سایر مناطق" && (
                    <div className="mt-3">
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        نام منطقه آزاد خود را بنویسید <span className="text-[var(--red-text)]">*</span>
                      </label>
                      <input
                        type="text"
                        value={form.zoneOther}
                        onChange={(e) => update("zoneOther", e.target.value.slice(0, 40))}
                        placeholder="قصرشیرین و ..."
                        maxLength={40}
                        className={inputCls(errors.zoneOther)}
                      />
                      {errors.zoneOther && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.zoneOther}</p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">توضیح (اختیاری)</label>
                  <textarea
                    value={form.notes}
                    onChange={(e) => update("notes", e.target.value.slice(0, 300))}
                    rows={4}
                    maxLength={300}
                    placeholder="آپشن یا نکته خاص..."
                    className={`${inputCls(errors.notes)} resize-none min-h-[100px]`}
                  />
                  {errors.notes && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.notes}</p>}
                </div>

                {orderBlockMsg && (
                  <div
                    className="rounded-xl border border-[var(--red-text)]/25 bg-[var(--red-pale)] px-4 py-3 text-[13.5px] font-bold text-[var(--red-text)] text-center leading-6"
                    role="alert"
                  >
                    {orderBlockMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleQuickSubmit}
                  disabled={loading || !!orderBlockMsg}
                  className="w-full bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[15px] py-3.5 max-sm:py-4 rounded-xl max-sm:rounded-2xl transition-colors disabled:opacity-60"
                >
                  {loading ? "در حال ثبت..." : "ثبت درخواست"}
                </button>

                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    بدون هزینه تا یافتن خودرو
                  </span>
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    پاسخ تا ۴۸ ساعت
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[var(--line)] rounded-2xl p-8 text-center shadow-sm">
              <div className="relative w-16 h-16 mx-auto mb-5">
                <div className="absolute inset-0 rounded-full bg-[var(--green)]/20 animate-ping" />
                <div className="relative w-16 h-16 rounded-full bg-[var(--green)] text-white flex items-center justify-center">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
              </div>
              <h3 className="text-[19px] font-extrabold text-[var(--green)] mb-2">درخواست ثبت شد</h3>
              <p className="text-[14px] text-[var(--muted)] max-w-[360px] mx-auto leading-7">
                تیم فری‌زل حداکثر تا ۴۸ ساعت از طریق تماس یا پیام با شما هماهنگ می‌کند.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 mt-7">
                <button
                  onClick={() => openView("home")}
                  className="flex-1 bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[14px] py-3 rounded-xl transition-colors"
                >
                  صفحه اصلی
                </button>
                <button
                  onClick={() => openView("myorders")}
                  className="flex-1 border border-[var(--line)] bg-white text-[var(--text)] font-semibold text-[14px] py-3 rounded-xl hover:border-[var(--muted)] transition-colors"
                >
                  سفارش‌های من
                </button>
              </div>
            </div>
          )}
        </div>
      )}

{/* ========== ORDER FORM ========== */}
      {view === "order" && (
        <div className={`${!submitted && orderIntent && budgetLimit && form.brand ? "max-w-[900px] px-4 sm:px-6" : "max-w-[720px] px-6 max-sm:px-4"} mx-auto py-8 pb-16 ${!submitted ? "max-sm:!px-0 max-sm:py-0 max-sm:pb-0" : ""}`} ref={orderTopRef}>
          <button
            onClick={goBackNav}
            className={`inline-flex items-center gap-2 px-4 py-2 max-sm:px-3.5 max-sm:py-1.5 max-sm:gap-1.5 rounded-full bg-white border border-[var(--line)] text-[13.5px] max-sm:text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] active:scale-[0.98] transition-all duration-200 shadow-sm mb-6 max-sm:mb-4 max-sm:hidden`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
            بازگشت
          </button>

          {!submitted ? (
            (
            <div className={`bg-white border border-[var(--line)] rounded-2xl shadow-sm overflow-visible max-sm:border-0 max-sm:rounded-none max-sm:shadow-none ${orderIntent || budgetLimit ? "max-sm:min-h-[calc(100vh-64px)]" : ""}`}>
              {/* گالری عکس وقتی از راهنمای قیمت آمده */}
              {budgetLimit && form.brand && (() => {
                const style = bodyStyle(guideBody || "شاسی‌بلند");
                const imgs = guideImages;
                const photoSrc = imgs.length ? imgs[guidePhotoIdx % imgs.length] : undefined;
                return (
                  <div
                    className={`relative h-[320px] sm:h-[400px] md:h-[460px] bg-gradient-to-br ${style.grad} flex items-center justify-center overflow-hidden`}
                  >
                    <span className="absolute top-3 start-3 bg-[var(--ink)] text-white text-[11px] font-bold px-2.5 py-1 rounded-full z-10">
                      {guideBody || "خودرو"}
                    </span>
                    {photoSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={photoSrc}
                        src={photoSrc}
                        alt={`${form.brand} ${form.model}`}
                        className="absolute inset-0 z-[5] w-full h-full object-cover object-center select-none pointer-events-none"
                        draggable={false}
                      />
                    ) : (
                      <span className="text-[72px] leading-none drop-shadow-sm select-none">
                        {style.icon}
                      </span>
                    )}
                    {imgs.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setGuidePhotoIdx((i) => (i + 1) % imgs.length)}
                          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center"
                          aria-label="عکس بعدی"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M15 18l-6-6 6-6" /></svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setGuidePhotoIdx((i) => (i - 1 + imgs.length) % imgs.length)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center"
                          aria-label="عکس قبلی"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 18l6-6-6-6" /></svg>
                        </button>
                        <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-10">
                          {imgs.map((_, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setGuidePhotoIdx(i)}
                              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                i === guidePhotoIdx % imgs.length ? "bg-white" : "bg-white/40"
                              }`}
                              aria-label={`عکس ${i + 1}`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              <div className="px-6 max-sm:px-4 md:px-8 py-5 border-b border-[var(--line)] bg-[var(--paper)]/50">
                <div className="flex items-start justify-between gap-3 max-sm:flex-col-reverse max-sm:items-stretch">
                  <div>
                    <h2 className="text-[18px] font-extrabold text-[var(--text)]">
                      {budgetLimit && form.brand
                        ? `${form.brand} ${form.model}`
                        : !orderIntent
                          ? "سفارش خودرو دلخواه"
                          : step >= 2
                            ? "تأیید و ثبت سفارش"
                            : orderIntent === "budget"
                              ? "سفارش بر اساس بودجه"
                              : "سفارش بر اساس برند و مدل"}
                    </h2>
                    <p className="text-[13px] text-[var(--muted)] mt-1.5 leading-6">
                      {budgetLimit
                        ? "فرم درخواست این خودرو — مشخصات از قبل پر شده است."
                        : !orderIntent
                          ? (
                          <>
                            <span className="max-sm:hidden">نوع سفارش را انتخاب کن: مدل مشخص یا بر اساس بودجه.</span>
                            <span className="hidden max-sm:block max-sm:[text-wrap:balance]">
                              لطفاً نوع سفارش خود را انتخاب کنید.
                            </span>
                          </>
                        )
                          : step >= 2
                            ? "خلاصه سفارش را بررسی کن و اطلاعات تماس را وارد کن."
                            : orderIntent === "budget"
                              ? "بودجه را مشخص کن؛ می‌توانی چند برند هم انتخاب کنی."
                              : "برند و مدل مدنظرت را وارد کن تا پیدا کنیم."}
                    </p>
                  </div>
                  {orderIntent && !budgetLimit && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderIntent(null);
                        setStep(1);
                        setErrors({});
                        setOrderBudgetBrands([]);
                        setOrderBudgetBrandSearch("");
                        setOrderBudgetBrandOpen(false);
                      }}
                      className="shrink-0 max-sm:hidden text-[12.5px] font-bold text-[var(--green)] hover:underline"
                    >
                      تغییر سفارش ←
                    </button>
                  )}
                </div>
                {(orderIntent || budgetLimit) && (
                  <div className="hidden max-sm:block mt-4">
                    <div className="mb-2 flex items-center justify-between text-[12px] font-bold text-[var(--muted)]">
                      <span>مرحله {toPersianDigits(step >= 2 ? 2 : 1)} از ۲</span>
                      <span>{step >= 2 ? "اطلاعات تماس" : "مشخصات سفارش"}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <span className="h-1.5 flex-1 rounded-full bg-[var(--green)]" />
                      <span className={`h-1.5 flex-1 rounded-full ${step >= 2 ? "bg-[var(--green)]" : "bg-[var(--line)]"}`} />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6 max-sm:p-4 md:p-8 space-y-4 max-sm:space-y-6">
                {!orderIntent && !budgetLimit ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setOrderIntent("model");
                        setStep(1);
                        setErrors({});
                        pushOrderParams({ ointent: "model" });
                      }}
                      className="group text-right bg-[var(--paper)] hover:bg-[var(--green-pale)] border-2 border-[var(--line)] hover:border-[var(--green)]/40 rounded-2xl p-5 transition-all max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:grid-rows-[auto_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-1 max-sm:bg-white max-sm:border max-sm:border-[var(--green)]/25 max-sm:p-4 max-sm:shadow-[0_8px_24px_rgba(20,23,28,0.07)] max-sm:active:scale-[0.99]"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--green)] text-white flex items-center justify-center mb-3 group-hover:scale-105 transition-transform max-sm:col-start-1 max-sm:row-start-1 max-sm:row-span-2 max-sm:mb-0 max-sm:w-11 max-sm:h-11 max-sm:rounded-2xl">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M5 17h14v-5l-2-5H7L5 12v5z" /><circle cx="7.5" cy="17.5" r="1.5" /><circle cx="16.5" cy="17.5" r="1.5" /></svg>
                      </div>
                      <h3 className="font-extrabold text-[15px] text-[var(--text)] max-sm:col-start-2 max-sm:row-start-1 max-sm:self-end max-sm:min-w-0 max-sm:text-[13.5px] max-sm:leading-6 max-sm:whitespace-nowrap"><span className="max-sm:hidden">برند و مدل</span><span className="hidden max-sm:inline">بر اساس برند و مدل</span></h3>
                      <p className="text-[12.5px] text-[var(--muted)] mt-1.5 leading-5 max-sm:col-start-2 max-sm:row-start-2 max-sm:mt-0 max-sm:self-start max-sm:min-w-0 max-sm:text-[12px] max-sm:leading-5">
                        <span className="max-sm:hidden">مدل مشخصی در ذهن داری؛ برند و مدل را وارد کن.</span>
                        <span className="hidden max-sm:inline">مدل مشخصی دارید؟ برند و مدل را وارد کنید.</span>
                      </p>
                      <span className="hidden max-sm:flex col-start-3 row-start-1 row-span-2 items-center justify-center w-7 h-7 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[var(--muted)]">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderIntent("budget");
                        setStep(1);
                        setErrors({});
                        pushOrderParams({ ointent: "budget" });
                      }}
                      className="group text-right bg-[var(--paper)] hover:bg-[var(--brass-pale)] border-2 border-[var(--line)] hover:border-[var(--brass)]/50 rounded-2xl p-5 transition-all max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:grid-rows-[auto_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-1 max-sm:bg-white max-sm:border max-sm:border-[var(--brass)]/35 max-sm:p-4 max-sm:shadow-[0_8px_24px_rgba(20,23,28,0.07)] max-sm:active:scale-[0.99]"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--brass)] text-white flex items-center justify-center mb-3 group-hover:scale-105 transition-transform max-sm:col-start-1 max-sm:row-start-1 max-sm:row-span-2 max-sm:mb-0 max-sm:w-11 max-sm:h-11 max-sm:rounded-2xl">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5L21.5 12 12 21.5 2.5 12 12 2.5z" /></svg>
                      </div>
                      <h3 className="font-extrabold text-[15px] text-[var(--text)] max-sm:col-start-2 max-sm:row-start-1 max-sm:self-end max-sm:min-w-0 max-sm:text-[13.5px] max-sm:leading-6 max-sm:whitespace-nowrap">بر اساس بودجه</h3>
                      <p className="text-[12.5px] text-[var(--muted)] mt-1.5 leading-5 max-sm:col-start-2 max-sm:row-start-2 max-sm:mt-0 max-sm:self-start max-sm:min-w-0 max-sm:text-[12px] max-sm:leading-5">
                        <span className="max-sm:hidden">بودجه‌ات را بگو؛ می‌توانی چند برند هم انتخاب کنی.</span>
                        <span className="hidden max-sm:inline">بودجه را بگویید تا گزینه‌های مناسب را پیشنهاد بدهیم.</span>
                      </p>
                      <span className="hidden max-sm:flex col-start-3 row-start-1 row-span-2 items-center justify-center w-7 h-7 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[var(--muted)]">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                      </span>
                    </button>
                  </div>
                ) : (
                <>
                  {step < 2 && (
                  <>
                    {/* برند — تک‌انتخابی برای مدل، چندانتخابی برای بودجه */}
                    {orderIntent === "budget" && !budgetLimit ? (
                    <div className="relative">
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        برندهای موردعلاقه
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderBudgetBrandOpen((v) => !v);
                          if (orderBudgetBrandOpen) setOrderBudgetBrandSearch("");
                        }}
                        className={`w-full flex items-center justify-between border rounded-xl max-sm:rounded-2xl px-3.5 max-sm:px-4 py-2.5 max-sm:py-3.5 text-[14px] font-semibold outline-none transition-colors focus:ring-2 focus:ring-offset-0 text-right ${
                          "border-[var(--line)] bg-[var(--paper)] focus:border-[var(--green)] focus:bg-white focus:ring-[var(--green)]/15"
                        }`}
                      >
                        <span className={orderBudgetBrands.length ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                          {orderBudgetBrandLabel}
                        </span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-50 transition-transform ${orderBudgetBrandOpen ? "rotate-180" : ""}`}>
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </button>
                      {orderBudgetBrandOpen && (
                        <>
                          <div className="fixed inset-0 z-40 max-sm:z-[115] max-sm:bg-black/40" onClick={() => { setOrderBudgetBrandOpen(false); setOrderBudgetBrandSearch(""); }} />
                          <div className="absolute top-full start-0 end-0 mt-1.5 z-50 bg-white border border-[var(--line)] rounded-xl shadow-[0_12px_32px_rgba(20,23,28,0.12)] overflow-hidden flex flex-col max-h-[280px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                            <div className="hidden max-sm:flex items-center justify-between px-5 pt-5 pb-2 shrink-0">
                              <span className="text-[16px] font-extrabold text-[var(--text)]">انتخاب برندها</span>
                              <button
                                type="button"
                                onClick={() => { setOrderBudgetBrandOpen(false); setOrderBudgetBrandSearch(""); }}
                                className="h-9 w-9 flex items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none"
                                aria-label="بستن"
                              >
                                ×
                              </button>
                            </div>
                            <div className="p-2 border-b border-[var(--line)] shrink-0 max-sm:px-4 max-sm:pt-1 max-sm:pb-3">
                              <input
                                type="text"
                                value={orderBudgetBrandSearch}
                                onChange={(e) => setOrderBudgetBrandSearch(e.target.value)}
                                placeholder="جستجوی برند..."
                                className="w-full bg-[var(--paper)] border border-[var(--line)] rounded-lg max-sm:rounded-xl px-3 max-sm:px-3.5 py-2 max-sm:py-3 text-[13px] text-right outline-none focus:border-[var(--green)]"
                                autoFocus={!isMobileViewport()}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setOrderBudgetBrands([])}
                              className={`max-sm:hidden w-full shrink-0 flex items-center gap-2 text-right px-3.5 py-2.5 max-sm:px-5 max-sm:py-3.5 max-sm:text-[15px] text-[13.5px] font-semibold hover:bg-[var(--paper)] ${
                                orderBudgetBrands.length === 0 ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"
                              }`}
                            >
                              <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
                                orderBudgetBrands.length === 0 ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
                              }`}>
                                {orderBudgetBrands.length === 0 && (
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L19 7" /></svg>
                                )}
                              </span>
                              همه برندها
                            </button>
                            <div className="overflow-y-auto py-1 max-sm:min-h-0 max-sm:flex-1 max-sm:py-0">
                              {/* فقط موبایل: همراه لیست اسکرول می‌شود */}
                              <button
                                type="button"
                                onClick={() => setOrderBudgetBrands([])}
                                className={`hidden max-sm:flex w-full items-center gap-2 text-right px-5 py-3.5 text-[15px] font-semibold ${
                                  orderBudgetBrands.length === 0 ? "text-[var(--green)] bg-[var(--green-pale)]" : "text-[var(--text)]"
                                }`}
                              >
                                <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
                                  orderBudgetBrands.length === 0 ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
                                }`}>
                                  {orderBudgetBrands.length === 0 && (
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L19 7" /></svg>
                                  )}
                                </span>
                                همه برندها
                              </button>
                              {filteredOrderBudgetBrandOptions.map((b) => {
                                const on = orderBudgetBrands.includes(b);
                                return (
                                  <button
                                    key={b}
                                    type="button"
                                    onClick={() => toggleOrderBudgetBrand(b)}
                                    className={`w-full flex items-center gap-2 text-right px-3.5 py-2.5 max-sm:px-5 max-sm:py-3.5 max-sm:text-[15px] text-[13.5px] hover:bg-[var(--paper)] ${
                                      on ? "text-[var(--green)] font-bold" : "text-[var(--text)]"
                                    }`}
                                  >
                                    <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 ${
                                      on ? "bg-[var(--green)] border-[var(--green)] text-white" : "border-[var(--line)] bg-white"
                                    }`}>
                                      {on && (
                                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L19 7" /></svg>
                                      )}
                                    </span>
                                    {b}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="hidden max-sm:block shrink-0 border-t border-[var(--line)] bg-white p-3">
                              <button
                                type="button"
                                onClick={() => { setOrderBudgetBrandOpen(false); setOrderBudgetBrandSearch(""); }}
                                className="w-full rounded-xl bg-[var(--ink)] py-3 text-[14px] font-extrabold text-white active:scale-[0.99]"
                              >
                                {orderBudgetBrands.length > 0
                                  ? `تأیید (${toPersianDigits(orderBudgetBrands.length)} برند)`
                                  : "بستن"}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                      {orderBudgetBrands.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {orderBudgetBrands.map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => toggleOrderBudgetBrand(b)}
                              className="inline-flex items-center gap-1 text-[12px] font-semibold bg-[var(--green-pale)] text-[var(--green)] border border-[var(--green)]/25 rounded-full px-2.5 py-1"
                            >
                              {b}
                              <span className="opacity-60">×</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-5">
                      {/* برند */}
                      <div className="relative">
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                          برند {orderIntent === "model" && <span className="text-[var(--red-text)]">*</span>}
                        </label>
                        {budgetLimit ? (
                          <input
                            type="text"
                            value={form.brand}
                            readOnly
                            className={`${inputCls()} bg-[var(--paper)] cursor-default`}
                          />
                        ) : (
                          <MobileSearchSheet
                            title="انتخاب برند"
                            customLabel="برند"
                            value={form.brand}
                            options={WIZARD_BRAND_NAMES}
                            placeholder="انتخاب کنید"
                            searchPlaceholder="جستجو یا تایپ دستی برند..."
                            clearLabel="بدون انتخاب"
                            error={!!errors.brand}
                            onChange={(v) => {
                              if (form.brand !== v) {
                                update("model", "");
                                update("trim", "");
                              }
                              update("brand", v.slice(0, 20));
                            }}
                          />
                        )}
                        {errors.brand && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.brand}</p>}
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">مدل</label>
                        <MobileSearchSheet
                          title="انتخاب مدل"
                          customLabel="مدل"
                          value={form.model}
                          options={WIZARD_BRAND_MODELS.find((x) => x.name === form.brand)?.models ?? []}
                          placeholder={form.brand ? "انتخاب مدل" : "ابتدا برند را انتخاب کنید"}
                          searchPlaceholder="جستجو یا تایپ دستی مدل..."
                          disabled={!!budgetLimit || !form.brand}
                          clearLabel="بدون انتخاب"
                          onChange={(v) => {
                            update("model", v.slice(0, 40));
                            update("trim", "");
                          }}
                        />
                      </div>
                    </div>
                    )}

                    {/* تریم + نوع بدنه */}
                    <div className={`grid grid-cols-1 gap-3 max-sm:gap-5 ${orderIntent === "model" || budgetLimit ? "sm:grid-cols-2" : ""}`}>
                      {(orderIntent === "model" || !!budgetLimit) && (
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">تریم</label>
                        <MobileSearchSheet
                          title="انتخاب تریم"
                          customLabel="تریم"
                          value={form.trim}
                          options={resolveWizardTrims(form.brand, form.model)}
                          placeholder={form.model ? "انتخاب تریم" : "ابتدا مدل را انتخاب کنید"}
                          searchPlaceholder="جستجو یا تایپ دستی تریم..."
                          disabled={!!budgetLimit || !form.model}
                          clearLabel="بدون انتخاب"
                          onChange={(v) => update("trim", v.slice(0, 40))}
                        />
                      </div>
                      )}
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">نوع بدنه</label>
                        <MobileSearchSheet
                          title="نوع بدنه"
                          value={form.body}
                          options={bodyTypes}
                          placeholder="فرقی ندارد"
                          searchPlaceholder="جستجوی نوع بدنه..."
                          clearLabel="فرقی ندارد"
                          allowCustom={false}
                          onChange={(v) => update("body", v)}
                        />
                      </div>
                    </div>

                    {/* مشخصات منطقه‌ای + نوع سوخت */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-5">
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">مشخصات منطقه‌ای</label>
                        <MobileSearchSheet
                          title="مشخصات منطقه‌ای"
                          value={form.regional}
                          options={["GCC", "American", "European", "Korean", "Japanese", "Chinese", "Other"]}
                          labels={{ GCC: "خلیجی (GCC)", American: "آمریکایی", European: "اروپایی", Korean: "کره‌ای", Japanese: "ژاپنی", Chinese: "چینی", Other: "سایر" }}
                          placeholder="همه"
                          searchPlaceholder="جستجوی مشخصات منطقه‌ای..."
                          clearLabel="همه"
                          allowCustom={false}
                          onChange={(v) => update("regional", v)}
                        />
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">نوع سوخت</label>
                        <MobileSearchSheet
                          title="نوع سوخت"
                          value={form.fuel}
                          options={["بنزین", "دیزل", "هیبرید", "پلاگین هیبرید", "برقی", "گازسوز"]}
                          placeholder="همه"
                          searchPlaceholder="جستجوی نوع سوخت..."
                          clearLabel="همه"
                          allowCustom={false}
                          onChange={(v) => update("fuel", v)}
                        />
                      </div>
                    </div>

                    {/* سال ساخت */}
                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        سال ساخت <span className="text-[var(--red-text)]">*</span>
                      </label>
                      {budgetLimit ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={4}
                          value={isMobile ? toPersianDigits(form.yearFrom) : form.yearFrom}
                          readOnly
                          className={`${inputCls(errors.yearFrom)} text-left bg-[var(--paper)] cursor-default`}
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            type="text" inputMode="numeric" dir="ltr" maxLength={4}
                            value={isMobile ? toPersianDigits(form.yearFrom) : form.yearFrom}
                            onChange={(e) => update("yearFrom", sanitizeYearInput(e.target.value))}
                            onBlur={() => update("yearFrom", clampYearValue(form.yearFrom))}
                            placeholder={`مثلاً ${toPersianDigits(String(MIN_YEAR))}`}
                            className={`${inputCls(errors.yearFrom)} text-left flex-1`}
                          />
                          <span className="text-[var(--muted)] text-[13px] font-medium shrink-0">تا</span>
                          <input
                            type="text" inputMode="numeric" dir="ltr" maxLength={4}
                            value={isMobile ? toPersianDigits(form.yearTo) : form.yearTo}
                            onChange={(e) => update("yearTo", sanitizeYearInput(e.target.value))}
                            onBlur={() => update("yearTo", clampYearValue(form.yearTo))}
                            placeholder={`مثلاً ${toPersianDigits(String(MAX_YEAR))}`}
                            className={`${inputCls(errors.yearTo)} text-left flex-1`}
                          />
                        </div>
                      )}
                      {(errors.yearFrom || errors.yearTo) && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">
                          {errors.yearFrom || errors.yearTo}
                        </p>
                      )}
                    </div>

                    {/* رنگ + حداکثر کارکرد */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-5">
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">رنگ ترجیحی</label>
                        <input
                          type="text"
                          value={form.color}
                          onChange={(e) =>
                            update(
                              "color",
                              e.target.value
                                .replace(/[^\u0600-\u06FFa-zA-Z\s‌،,]/g, "")
                                .slice(0, 25)
                            )
                          }
                          placeholder="مشکی، سفید، نقره‌ای..."
                          maxLength={25}
                          className={inputCls()}
                        />
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                          حداکثر کارکرد (کیلومتر)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={form.km ? toPersianDigits(Number(form.km).toLocaleString("en-US")) : ""}
                          onChange={(e) => update("km", sanitizeKmInput(e.target.value))}
                          onBlur={() => update("km", clampKmValue(form.km))}
                          placeholder="مثلاً ۵۰,۰۰۰"
                          maxLength={9}
                          className={`${inputCls(errors.km)} text-left`}
                        />
                        {errors.km && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.km}</p>}
                      </div>
                    </div>

                    {/* بودجه */}
                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        بودجه تقریبی (تومان){" "}
                        {orderIntent === "budget" || budgetLimit ? (
                          <span className="text-[var(--red-text)]">*</span>
                        ) : (
                          <span className="text-[var(--muted)] font-medium"> (اختیاری)</span>
                        )}
                      </label>
                      {budgetLimit && (
                        <p className="text-[12px] text-[var(--muted)] mb-1.5 leading-6">
                          بازه تقریبی قیمت بازار این مدل:{" "}
                          <span className="font-semibold text-[var(--text)]">
                            {fmt(budgetLimit.min)} – {fmt(budgetLimit.max)} تومان
                          </span>
                        </p>
                      )}
                      <div className="relative">
                        <div className="hidden max-sm:block">
                          <MobileBudgetInput
                            value={form.budget}
                            onCommit={(v) => update("budget", v)}
                            placeholder={
                              budgetLimit
                                ? `${fmt(budgetLimit.min)} – ${fmt(budgetLimit.max)}`
                                : "مثلاً ۵ میلیارد"
                            }
                            className={`${inputCls(errors.budget)} text-left`}
                          />
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={formatPriceInput(form.budget)}
                          onChange={(e) => {
                            const raw = sanitizePriceInput(e.target.value);
                            update("budget", raw);
                            setOrderPriceFocus(true);
                          }}
                          onFocus={() => setOrderPriceFocus(true)}
                          onBlur={() => {
                            update("budget", clampPriceValue(form.budget));
                            setTimeout(() => setOrderPriceFocus(false), 180);
                          }}
                          placeholder={
                            budgetLimit
                              ? `${fmt(budgetLimit.min)} – ${fmt(budgetLimit.max)}`
                              : "مثلاً ۵ میلیارد"
                          }
                          maxLength={18}
                          className={`${inputCls(errors.budget)} text-left max-sm:hidden`}
                        />
                        {form.budget && Number(parsePriceInput(form.budget)) > 0 && (
                          <p className="text-[12.5px] font-semibold text-[var(--text)] mt-1.5 text-right max-sm:hidden">
                            ({toPersianDigits(tomanToAed(Number(parsePriceInput(form.budget)), aedRate).toLocaleString("en-US"))} درهم)
                          </p>
                        )}
                        {budgetLimit && !errors.budget && form.budget && (() => {
                          const b = Number(parsePriceInput(form.budget));
                          if (!Number.isFinite(b) || b <= 0) return null;
                          if (b >= budgetLimit.min && b <= budgetLimit.max) return null;
                          return (
                            <p className="text-[12px] text-[var(--brass)] mt-1.5 leading-6">
                              این مبلغ خارج از بازه معمول این مدل است؛ ممکن است گزینه‌ی مناسبی پیدا نشود، اما می‌توانید ثبت کنید.
                            </p>
                          );
                        })()}
                        {orderPriceFocus &&
                          getPriceSuggestions(form.budget).length > 0 && (
                          <div className="absolute top-full start-0 end-0 mt-1.5 z-30 bg-white border border-[var(--line)] rounded-xl shadow-[0_12px_32px_rgba(20,23,28,0.14)] py-1 overflow-hidden">
                            {getPriceSuggestions(form.budget)
                              .map((s) => (
                              <button
                                key={s.value + s.label}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  update("budget", s.value);
                                  setOrderPriceFocus(false);
                                }}
                                className="w-full text-right px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors"
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {!budgetLimit && (
                        <div className="hidden max-sm:flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 mt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {[2, 4, 6, 8, 10, 15, 25, 50].map((b) => {
                            const v = String(b * 1_000_000_000);
                            const on = form.budget === v;
                            return (
                              <button
                                key={b}
                                type="button"
                                onClick={() => update("budget", v)}
                                className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2.5 text-[13px] font-bold transition-colors ${
                                  on
                                    ? "bg-[var(--green)] border-[var(--green)] text-white"
                                    : "bg-white border-[var(--line)] text-[var(--text)]"
                                }`}
                              >
                                {toPersianDigits(b)} میلیارد
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {errors.budget && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.budget}</p>}
                    </div>

                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        منطقه آزاد <span className="text-[var(--red-text)]">*</span>
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setZoneOpen((v) => !v)}
                          className={`${inputCls(errors.zone)} w-full flex items-center justify-between pe-3 cursor-pointer text-right`}
                        >
                          <span className={form.zone ? "text-[var(--text)]" : "text-[var(--muted)]"}>
                            {form.zone || "انتخاب کنید"}
                          </span>
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={`opacity-50 shrink-0 transition-transform ${zoneOpen ? "rotate-180" : ""}`}
                            aria-hidden
                          >
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                        {zoneOpen && (
                          <>
                            <div className="fixed inset-0 z-40 max-sm:z-[115] max-sm:bg-black/40" onClick={() => setZoneOpen(false)} />
                            <div className="absolute top-full start-0 end-0 mt-1.5 z-50 bg-white border border-[var(--line)] rounded-xl shadow-[0_16px_40px_rgba(20,23,28,0.14)] overflow-hidden max-h-[240px] flex flex-col max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:z-[120] max-sm:w-full max-sm:min-w-0 max-sm:max-h-[72vh] max-sm:rounded-b-none max-sm:rounded-t-[26px] max-sm:border-b-0 max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.28)] max-sm:pb-[env(safe-area-inset-bottom)] max-sm:animate-[fzSheetUp_.22s_ease-out]">
                              <div className="hidden max-sm:flex items-center justify-between px-5 pt-5 pb-2 shrink-0">
                              <span className="text-[16px] font-extrabold text-[var(--text)]">منطقه آزاد</span>
                              <button type="button" onClick={() => setZoneOpen(false)} className="h-9 w-9 flex items-center justify-center rounded-full bg-[var(--paper)] text-[20px] leading-none" aria-label="بستن">×</button>
                            </div>
                            <div className="overflow-y-auto py-1">
                                {freeZones.map((z) => (
                                  <button
                                    key={z}
                                    type="button"
                                    onClick={() => {
                                      update("zone", z);
                                      if (z !== "سایر مناطق") update("zoneOther", "");
                                      setZoneOpen(false);
                                    }}
                                    className={`w-full text-right px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors max-sm:flex max-sm:items-center max-sm:justify-between max-sm:px-5 max-sm:py-3.5 max-sm:text-[15px] ${
                                      form.zone === z
                                        ? "bg-[var(--paper)] text-[var(--text)] max-sm:bg-[var(--green-pale)] max-sm:text-[var(--green)]"
                                        : "text-[var(--text)] hover:bg-[var(--paper)]"
                                    }`}
                                  >
                                    {z}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                      {errors.zone && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.zone}</p>}
                      {form.zone === "سایر مناطق" && (
                        <div className="mt-3">
                          <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                            نام منطقه آزاد خود را بنویسید <span className="text-[var(--red-text)]">*</span>
                          </label>
                          <input
                            type="text"
                            value={form.zoneOther}
                            onChange={(e) =>
                              update(
                                "zoneOther",
                                e.target.value
                                  .replace(/[^\u0600-\u06FFa-zA-Z0-9\s‌\-]/g, "")
                                  .slice(0, 40)
                              )
                            }
                            placeholder="قصرشیرین و ..."
                            maxLength={40}
                            className={inputCls(errors.zoneOther)}
                          />
                          {errors.zoneOther && (
                            <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.zoneOther}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        توضیحات و امکانات مورد نظر
                      </label>
                      <textarea
                        value={form.notes}
                        onChange={(e) =>
                          update(
                            "notes",
                            e.target.value
                              .replace(/[^\u0600-\u06FFa-zA-Z0-9\s‌،,.!؟?\-()]/g, "")
                              .slice(0, 200)
                          )
                        }
                        rows={3}
                        maxLength={200}
                        placeholder="فول آپشن، کارکرد کم، شرایط خاص و..."
                        className={`${inputCls()} resize-none`}
                      />
                      <div className="mt-1 text-[11.5px] text-[var(--muted)] text-left">
                        <span className="max-sm:hidden">(۲۰۰/{toPersianDigits(String(form.notes.length))})</span>
                        <span className="hidden max-sm:inline" dir="ltr">۲۰۰ / {toPersianDigits(String(form.notes.length))}</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] px-4 py-3 text-[12px] text-[var(--muted)] leading-6 max-sm:text-[13px] max-sm:leading-7 max-sm:text-justify">
                      <b className="text-[var(--text)]">شفافیت هزینه:</b> هزینه‌های حمل، گمرک، ترخیص و پلاک منطقه آزاد پس از تأیید اولیه خودروی پیشنهادی توسط شما، جداگانه و شفاف اعلام می‌شود.
                    </div>
                  </>
                  )}

                  {/* ——— صفحه ۲: خلاصه + نام و موبایل ——— */}
                  {step >= 2 && (
                  <>
                    <div className="bg-[var(--paper)] rounded-xl px-4 py-4 border border-[var(--line)] space-y-2.5">
                      <div className="text-[12.5px] font-bold text-[var(--muted)]">خلاصه سفارش</div>
                      <div className="font-extrabold text-[15.5px] text-[var(--text)]">
                        {orderIntent === "budget"
                          ? (orderBudgetBrands.length
                              ? orderBudgetBrands.join("، ")
                              : form.brand || "بر اساس بودجه")
                          : `${form.brand || "—"} ${form.model || ""}`.trim()}
                      </div>
                      <div className="text-[13px] text-[var(--muted)] leading-6 space-y-1">
                        {form.budget && (
                          <div>
                            بودجه:{" "}
                            <b className="text-[var(--text)]">
                              {Number(form.budget) >= 1_000_000_000
                                ? `${toPersianDigits((Number(form.budget) / 1_000_000_000).toLocaleString("en-US"))} میلیارد تومان`
                                : `${fmt(Number(form.budget))} تومان`}
                            </b>
                          </div>
                        )}
                        {(form.yearFrom || form.yearTo) && (
                          <div>
                            سال:{" "}
                            <b className="text-[var(--text)]">
                              {form.yearFrom || "—"}
                              {form.yearTo && form.yearTo !== form.yearFrom ? ` تا ${form.yearTo}` : ""}
                            </b>
                          </div>
                        )}
                        {form.body && (
                          <div>
                            بدنه: <b className="text-[var(--text)]">{form.body}</b>
                          </div>
                        )}
                        {form.km && (
                          <div>
                            حداکثر کارکرد:{" "}
                            <b className="text-[var(--text)]">
                              {toPersianDigits(Number(form.km).toLocaleString("en-US"))} کیلومتر
                            </b>
                          </div>
                        )}
                        {form.zone && (
                          <div>
                            منطقه آزاد:{" "}
                            <b className="text-[var(--text)]">
                              {form.zone === "سایر مناطق" ? form.zoneOther || form.zone : form.zone}
                            </b>
                          </div>
                        )}
                        {orderIntent === "budget" && (
                          <div className="text-[12px] text-[var(--green)] font-semibold pt-0.5">نوع: بر اساس بودجه</div>
                        )}
                        {orderIntent === "model" && (
                          <div className="text-[12px] text-[var(--green)] font-semibold pt-0.5">نوع: برند و مدل</div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-sm:gap-5">
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                          نام و نام خانوادگی <span className="text-[var(--red-text)]">*</span>
                        </label>
                        <div className="hidden max-sm:block">
                          <MobileTextInput
                            value={form.name}
                            onCommit={(v) => update("name", v)}
                            sanitize={(v) => v.replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "").slice(0, 30)}
                            placeholder="علی محمدی"
                            maxLength={30}
                            className={inputCls(errors.name)}
                          />
                        </div>
                        <input
                          type="text"
                          value={form.name}
                          onChange={(e) =>
                            update(
                              "name",
                              e.target.value
                                .replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "")
                                .slice(0, 30)
                            )
                          }
                          placeholder="علی محمدی"
                          maxLength={30}
                          className={`${inputCls(errors.name)} max-sm:hidden`}
                        />
                        {errors.name && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.name}</p>}
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                          موبایل <span className="text-[var(--red-text)]">*</span>
                        </label>
                        {(() => {
                          const accountPhone = mounted ? userPhone || getStoredPhone() || "" : "";
                          const phoneLocked = !!accountPhone;
                          const displayPhone = phoneLocked
                            ? normalizeIranPhone(accountPhone)
                            : form.phone;
                          return (
                            <>
                              <input
                                type="tel"
                                dir="ltr"
                                value={displayPhone}
                                onChange={(e) => {
                                  if (phoneLocked) return;
                                  const digits = toEnglishDigits(e.target.value)
                                    .replace(/\D/g, "")
                                    .slice(0, 11);
                                  update("phone", digits);
                                }}
                                readOnly={phoneLocked}
                                placeholder="09123456789"
                                maxLength={11}
                                className={`${inputCls(errors.phone)} text-left ${
                                  phoneLocked
                                    ? "!bg-gray-200 !text-gray-700 !border-gray-300 cursor-default"
                                    : ""
                                }`}
                              />
                              <p className="text-[11.5px] text-[var(--muted)] mt-1.5 leading-5">
                                {phoneLocked
                                  ? "شماره حساب پنل شماست و قابل تغییر نیست؛ سفارش به همین حساب وصل می‌شود."
                                  : "پس از ثبت، کد تأیید به این شماره ارسال می‌شود و سفارش به همان وصل می‌شود."}
                              </p>
                            </>
                          );
                        })()}
                        {errors.phone && <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.phone}</p>}
                      </div>
                    </div>
                  </>
                  )}
                  </>
                )}

                {(orderIntent || budgetLimit) && (
                <div className="flex gap-2.5 pt-2 max-sm:gap-2 max-sm:pt-1">
                  {step >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isMobileViewport() && stepPushedRef.current) {
                          instantTopBurst();
                          router.back();
                          return;
                        }
                        setErrors({});
                        setStep(1);
                        scrollFormTop();
                      }}
                      className="shrink-0 px-5 py-3.5 max-sm:px-4 max-sm:py-2.5 max-sm:min-h-[44px] max-sm:text-[13.5px] max-sm:whitespace-nowrap rounded-xl border border-[var(--line)] bg-white text-[var(--text)] font-bold text-[14px] hover:bg-[var(--paper)] transition-colors"
                    >
                      بازگشت
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (step < 2) {
                        // اعتبارسنجی صفحه ۱ (بدون نام و موبایل)
                        const all = getErrors();
                        const page1Fields: (keyof OrderForm)[] = [
                          ...(orderIntent === "model" ? (["brand"] as (keyof OrderForm)[]) : []),
                          ...(orderIntent === "budget" || budgetLimit
                            ? (["budget"] as (keyof OrderForm)[])
                            : []),
                          "yearFrom",
                          "yearTo",
                          "zone",
                          ...(form.zone === "سایر مناطق" ? (["zoneOther"] as (keyof OrderForm)[]) : []),
                        ];
                        const stepErrors: Partial<Record<keyof OrderForm, string>> = {};
                        for (const f of page1Fields) {
                          if (all[f]) stepErrors[f] = all[f];
                        }
                        setErrors(stepErrors);
                        if (Object.keys(stepErrors).length > 0) return;
                        setErrors({});
                        setStep(2);
                        pushOrderParams({ ostep: "2" });
                        scrollFormTop();
                        return;
                      }
                      handleSubmit();
                    }}
                    disabled={loading}
                    className="flex-1 bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[15px] py-3.5 max-sm:py-2.5 max-sm:min-h-[44px] max-sm:text-[14px] max-sm:leading-6 max-sm:whitespace-nowrap rounded-xl transition-colors disabled:opacity-60"
                  >
                    {step < 2
                      ? "ادامه"
                      : loading
                        ? "در حال ثبت..."
                        : orderIntent === "budget"
                          ? "ثبت سفارش بر اساس بودجه"
                          : "ثبت سفارش اختصاصی"}
                  </button>
                </div>
                )}

                {(orderIntent || budgetLimit) && (
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    بدون هزینه تا یافتن خودرو
                  </span>
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    پاسخ تا ۴۸ ساعت
                  </span>
                </div>
                )}
                {!orderIntent && !budgetLimit && (
                <div className="hidden max-sm:flex flex-wrap justify-center gap-2 pt-2 pb-6">
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    بدون هزینه تا یافتن خودرو
                  </span>
                  <span className="bg-[var(--green-pale)] text-[var(--green)] text-[11.5px] font-bold px-3.5 py-1.5 rounded-full">
                    پاسخ تا ۴۸ ساعت
                  </span>
                </div>
                )}
              </div>
            </div>
            )
          ) : (
            <div className="bg-white border border-[var(--line)] rounded-2xl p-8 text-center shadow-sm">
              <div className="relative w-16 h-16 mx-auto mb-5">
                <div className="absolute inset-0 rounded-full bg-[var(--green)]/20 animate-ping" />
                <div className="relative w-16 h-16 rounded-full bg-[var(--green)] text-white flex items-center justify-center">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
              </div>
              <h3 className="text-[19px] font-extrabold text-[var(--text)] mb-2">درخواست ثبت شد</h3>
              <p className="text-[14px] text-[var(--muted)] max-w-[360px] mx-auto leading-7">
                درخواست شما ثبت شد. تیم فری‌زل جستجو را شروع می‌کند و حداکثر تا ۴۸ ساعت از طریق تماس یا پیام گزینه‌ها را با شما هماهنگ می‌کند.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 mt-7">
                <button
                  onClick={() => openView("home")}
                  className="flex-1 bg-[var(--ink)] hover:bg-black text-white font-extrabold text-[14px] py-3 rounded-xl transition-colors"
                >
                  صفحه اصلی
                </button>
                <button
                  onClick={() => openView("myorders")}
                  className="flex-1 border border-[var(--line)] bg-white text-[var(--text)] font-semibold text-[14px] py-3 rounded-xl hover:border-[var(--muted)] transition-colors"
                >
                  سفارش‌های من
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== MY ORDERS ========== */}
      {view === "myorders" && (
        <div className="max-w-[720px] mx-auto px-6 max-sm:px-4 py-8 max-sm:pt-5 pb-16">
          <button
            onClick={goBackNav}
            className="max-sm:hidden inline-flex items-center gap-2 px-4 py-2 max-sm:px-3.5 max-sm:py-1.5 max-sm:gap-1.5 rounded-full bg-white border border-[var(--line)] text-[13.5px] max-sm:text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] active:scale-[0.98] transition-all duration-200 shadow-sm mb-6 max-sm:mb-4"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
            بازگشت
          </button>

          <h2 className="text-[22px] font-extrabold text-[var(--text)] text-center mb-2">
            {(() => {
              try {
                const d = getStoredDealer();
                if (d && d.status === "approved") return "سفارش‌های نمایشگاه";
              } catch {
                /* ignore */
              }
              return "سفارش‌های من";
            })()}
          </h2>
          <p className="text-center text-[13px] text-[var(--muted)] leading-7 mb-6 max-w-[460px] mx-auto max-sm:[text-wrap:balance]">
            {(() => {
              try {
                const d = getStoredDealer();
                if (d && d.status === "approved") {
                  return `سفارش‌های ثبت‌شده به نام «${d.exhibitionName || d.username}».`;
                }
              } catch {
                /* ignore */
              }
              return userPhone
                ? `سفارش‌های ثبت‌شده با شماره ${toPersianDigits(userPhone)}`
                : "برای دیدن سفارش‌ها، با کد تأیید وارد شوید.";
            })()}
          </p>

          {!userPhone ? (
            <div className="bg-white border border-[var(--line)] rounded-2xl p-12 text-center">
              <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[var(--paper)] flex items-center justify-center text-[var(--muted)]">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <p className="text-[var(--text)] text-[15px] font-bold mb-2">ورود با کد تأیید</p>
              <p className="text-[var(--muted)] text-[13.5px] mb-5 leading-7 max-w-[320px] mx-auto">
                فقط یک‌بار شماره موبایل و کد پیامک را وارد کنید. بعد از آن سفارش‌ها در پنل و اینجا نمایش داده می‌شوند.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAuthPurpose("myorders");
                  setAuthOpen(true);
                }}
                className="inline-flex items-center gap-2 bg-[var(--ink)] text-white font-bold text-[13.5px] px-6 py-3 rounded-xl hover:bg-black transition-colors"
              >
                دریافت کد تأیید
              </button>
            </div>
          ) : (
            <>
              <UaeOrdersList
                phone={userPhone}
                onBrowse={() => openView("browse")}
                onNewOrder={startFreshOrder}
                onViewCar={(car, listingId) => {
                  const real = listingId
                    ? approvedGulfCars.find((l) => l.id === listingId)
                    : undefined;
                  // موقعیت فعلی لیست را نگه دار تا با «بازگشت» همان‌جا برگردد
                  try {
                    sessionStorage.setItem(
                      UO_SCROLL_KEY,
                      JSON.stringify({ y: window.scrollY, t: Date.now() })
                    );
                  } catch {
                    /* ignore */
                  }
                  setSelectedCar(real || (car as UaeCar));
                  setDetailFrom("none");
                  openView("detail");
                }}
              />
            </>
          )}
        </div>
      )}

      {/* مودال درخواست مشاوره کوتاه */}
      {consultOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0"
          onClick={() => {
            if (!consultLoading) setConsultOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden max-h-[92vh] flex flex-col overflow-hidden shadow-xl max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:max-w-none max-sm:animate-[fzSheetUp_.22s_ease-out] max-sm:pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[var(--brass)] text-white px-6 py-5 text-center relative shrink-0 max-sm:rounded-t-[28px]">
              <h2 className="text-xl font-bold">درخواست مشاوره</h2>
              <p className="text-sm opacity-90 mt-1">
                کارشناس فری‌زل با شما تماس می‌گیرد
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!consultLoading) setConsultOpen(false);
                }}
                className="absolute right-4 top-4 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
              >
                ×
              </button>
            </div>

            <div className="p-6 max-sm:p-5 overflow-y-auto overscroll-contain min-h-0 max-sm:pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {consultDone ? (
                <div className="text-center py-4">
                  <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[var(--green-pale)] text-[var(--green)] flex items-center justify-center">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <p className="text-[16px] font-extrabold text-[var(--text)] mb-2">
                    درخواست شما ثبت شد
                  </p>
                  <p className="text-[13.5px] text-[var(--muted)] leading-7 mb-6">
                    کارشناس فری‌زل در کوتاه‌ترین زمان با شماره شما تماس می‌گیرد.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConsultOpen(false)}
                    className="w-full py-3 rounded-xl bg-[var(--brass)] hover:bg-[var(--brass-light)] text-white font-extrabold text-[14px] transition-colors"
                  >
                    بستن
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        نام
                      </label>
                      <input
                        type="text"
                        value={consultFirstName}
                        onChange={(e) => setConsultFirstName(e.target.value.replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "").slice(0, 30))}
                        maxLength={30}
                        className={`w-full border rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[var(--brass)] ${
                          consultErrors.firstName ? "border-[var(--red-text)]" : "border-[var(--line)]"
                        }`}
                        placeholder="نام"
                      />
                      {consultErrors.firstName && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">{consultErrors.firstName}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                        نام خانوادگی
                      </label>
                      <input
                        type="text"
                        value={consultLastName}
                        onChange={(e) => setConsultLastName(e.target.value.replace(/[^\u0600-\u06FFa-zA-Z\s‌]/g, "").slice(0, 30))}
                        maxLength={30}
                        className={`w-full border rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[var(--brass)] ${
                          consultErrors.lastName ? "border-[var(--red-text)]" : "border-[var(--line)]"
                        }`}
                        placeholder="نام خانوادگی"
                      />
                      {consultErrors.lastName && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">{consultErrors.lastName}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                      شماره تماس
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      dir="ltr"
                      value={consultPhone}
                      onChange={(e) =>
                        setConsultPhone(toEnglishDigits(e.target.value).replace(/\D/g, "").slice(0, 11))
                      }
                      maxLength={11}
                      className={`w-full border rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[var(--brass)] text-left ${
                        consultErrors.phone ? "border-[var(--red-text)]" : "border-[var(--line)]"
                      }`}
                      placeholder="0912xxxxxxx"
                    />
                    {consultErrors.phone && (
                      <p className="text-[12px] text-[var(--red-text)] mt-1">{consultErrors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                      منطقه آزاد مقصد <span className="text-[var(--muted)] font-normal">(اختیاری)</span>
                    </label>
                    <input
                      type="text"
                      value={consultZone}
                      onChange={(e) =>
                        setConsultZone(
                          e.target.value
                            .replace(/[^\u0600-\u06FFa-zA-Z0-9\s‌\-]/g, "")
                            .slice(0, 40)
                        )
                      }
                      maxLength={40}
                      autoComplete="off"
                      className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[var(--brass)]"
                      placeholder="مثلاً کیش"
                    />
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-bold text-[var(--text)] mb-1.5 max-sm:text-[13.5px] max-sm:mb-2">
                      توضیح کوتاه <span className="text-[var(--muted)] font-normal">(اختیاری)</span>
                    </label>
                    <textarea
                      value={consultNote}
                      onChange={(e) => setConsultNote(e.target.value.slice(0, 300))}
                      maxLength={300}
                      rows={3}
                      className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[var(--brass)] resize-none"
                      placeholder="مثلاً بودجه، برند مورد علاقه یا هر نکته‌ای..."
                    />
                  </div>

                  <button
                    type="button"
                    disabled={consultLoading}
                    onClick={submitConsult}
                    className="w-full py-3.5 rounded-xl bg-[var(--brass)] hover:bg-[var(--brass-light)] text-white font-extrabold text-[14.5px] transition-colors disabled:opacity-60"
                  >
                    {consultLoading ? "در حال ثبت..." : "ثبت و درخواست تماس"}
                  </button>
                  <p className="text-[12px] text-[var(--muted)] text-center leading-6">
                    اطلاعات شما فقط برای تماس کارشناس استفاده می‌شود.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setAuthPurpose(null);
          pendingOrderRef.current = null;
        }}
        onSuccess={onAuthSuccess}
        preventRedirect
      />

      <div className={view === "order" && !submitted ? "max-sm:-mt-10" : "contents"}>
        <Footer />
      </div>
    </div>
  );
}

export default function OrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-[var(--muted)] text-sm">
          در حال بارگذاری...
        </div>
      }
    >
      <OrderPageInner />
    </Suspense>
  );
}
