"use client";

import {
  useState,
  useRef,
  useMemo,
  useCallback,
  useEffect,
  type ChangeEvent,
  type DragEvent,
  type CSSProperties,
} from "react";
import {
  createListing,
  updateListing,
  budgetToAedText,
  type GulfSeller,
  type GulfDemand,
  type GulfListing,
  type ListingInput,
  type FoundCarPayload,
} from "@/lib/gulfStore";
import {
  getAllSpecBrands,
  getModelsForBrand,
  getTrimsForModel,
  getAutoFillFromDb,
} from "@/lib/carSpecs";

type Lang = "fa" | "en" | "ar";

/** برندهای کامل از دیتابیس مشخصات (مثل فیلتر سایت) */
const BRANDS = getAllSpecBrands();

const BODY_TYPES = [
  "شاسی‌بلند (SUV)",
  "سدان",
  "کوپه",
  "کراس‌اوور",
  "وانت",
  "هاچ‌بک",
  "ون",
];

const BODY_CONDITIONS = [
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

const FUELS = ["بنزین", "دیزل", "هیبرید", "پلاگین هیبرید", "برقی", "گازسوز"];
const TRANSMISSIONS = ["اتوماتیک", "دستی", "CVT", "DCT / دوکلاچه"];
const DRIVES = ["دیفرانسیل جلو", "دیفرانسیل عقب", "چهارچرخ محرک (4WD)", "AWD"];

const COLORS = [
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

const REGIONAL_SPECS = [
  "خلیجی (GCC)",
  "آمریکایی",
  "اروپایی",
  "ژاپنی",
  "کره‌ای",
  "چینی",
];

const KM_MAX = 999_999;
const KM_MAX_DIGITS = 6;

/** استایل سلکت با فلش پایین درست — min-h ثابت تا باکس خالی کوچک نشود */
const selectCls =
  "w-full min-h-[46px] appearance-none border border-[var(--line)] rounded-xl px-3.5 py-2.5 pe-10 text-[14px] leading-[1.4] outline-none bg-white focus:border-[var(--green)] cursor-pointer";
const selectArrowStyle: CSSProperties = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat",
  backgroundPosition: "left 0.85rem center",
};

/** برای RTL فلش سمت چپ، برای LTR سمت راست */
function arrowPos(dir: "rtl" | "ltr"): CSSProperties {
  return {
    ...selectArrowStyle,
    backgroundPosition: dir === "rtl" ? "left 0.85rem center" : "right 0.85rem center",
  };
}

/** سلکت سفارشی — همیشه به پایین باز می‌شود */
function GulfSelect({
  value,
  onChange,
  options,
  dir,
  extraOption,
  onExtra,
  formatLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  dir: "rtl" | "ltr";
  extraOption?: string;
  onExtra?: () => void;
  formatLabel?: (v: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const active = listRef.current.querySelector("[data-active='1']") as HTMLElement | null;
    active?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const label = (v: string) => (formatLabel ? formatLabel(v) : v);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={`${selectCls} text-start`}
        style={arrowPos(dir)}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        {value ? label(value) : "\u00A0"}
      </button>
      {open && (
        <ul
          ref={listRef}
          className="absolute z-50 top-full mt-1 inset-x-0 max-h-52 overflow-y-auto rounded-xl border border-[var(--line)] bg-white shadow-lg py-1"
          role="listbox"
        >
          {value && !options.includes(value) && (
            <li>
              <button
                type="button"
                data-active="1"
                className="w-full px-3.5 py-2 text-[14px] text-start bg-[var(--brass-pale)] font-semibold"
                onClick={() => {
                  onChange(value);
                  setOpen(false);
                }}
              >
                {label(value)}
              </button>
            </li>
          )}
          {options.map((opt) => (
            <li key={opt}>
              <button
                type="button"
                data-active={opt === value ? "1" : undefined}
                className={`w-full px-3.5 py-2 text-[14px] text-start hover:bg-[var(--paper)] ${
                  opt === value ? "bg-[var(--brass-pale)] font-semibold" : ""
                }`}
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
              >
                {label(opt)}
              </button>
            </li>
          ))}
          {extraOption && (
            <li>
              <button
                type="button"
                className="w-full px-3.5 py-2 text-[14px] text-start text-[var(--muted)] hover:bg-[var(--paper)] border-t border-[var(--line)]"
                onClick={() => {
                  onExtra?.();
                  setOpen(false);
                }}
              >
                {extraOption}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

const FEATURE_PACK_SEMI = [
  "ایربگ (جلو + جانبی)",
  "کنترل پایداری ESP",
  "کنترل تهویه اتوماتیک",
  "رینگ آلومینیومی",
  "دوربین دنده عقب",
  "سنسور پارک جلو و عقب",
  "کلید هوشمند و استارت دکمه‌ای",
  "کروز کنترل",
  "صندلی چرم",
  "Android Auto / CarPlay",
  "آینه برقی تاشو",
  "گیربکس اتوماتیک",
  "صفحه نمایش لمسی",
  "سنسور باران / نور",
  "سانروف",
];
const FEATURE_PACK_FULL = [
  ...FEATURE_PACK_SEMI,
  "سانروف پانوراما",
  "صندلی حافظه‌دار",
  "گرم‌کن صندلی",
  "تهویه صندلی",
  "سردکن صندلی",
  "سیستم صوتی پریمیوم",
  "کروز کنترل تطبیقی",
  "هشدار نقطه کور",
  "دوربین ۳۶۰ درجه",
  "شارژر وایرلس",
  "هدآپ دیسپلی",
  "ترمز اضطراری خودکار",
  "رادار بین خطوط",
  "تشخیص عابر پیاده",
  "صندوق عقب برقی",
];
const FEATURE_OPTIONS = [...FEATURE_PACK_FULL];

function detectFeaturePack(features: string[]): "semi" | "full" | "custom" {
  const sorted = [...features].sort().join("|");
  if (sorted === [...FEATURE_PACK_FULL].sort().join("|")) return "full";
  if (sorted === [...FEATURE_PACK_SEMI].sort().join("|")) return "semi";
  return "custom";
}

const toFaNum = (n: number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const COUNTRIES = [
  { name: "امارات", nameEn: "UAE", nameAr: "الإمارات", flag: "🇦🇪" },
  { name: "قطر", nameEn: "Qatar", nameAr: "قطر", flag: "🇶🇦" },
  { name: "عمان", nameEn: "Oman", nameAr: "عُمان", flag: "🇴🇲" },
  { name: "کویت", nameEn: "Kuwait", nameAr: "الكويت", flag: "🇰🇼" },
  { name: "بحرین", nameEn: "Bahrain", nameAr: "البحرين", flag: "🇧🇭" },
  { name: "عربستان", nameEn: "Saudi", nameAr: "السعودية", flag: "🇸🇦" },
  { name: "عراق", nameEn: "Iraq", nameAr: "العراق", flag: "🇮🇶" },
  { name: "آذربایجان", nameEn: "Azerbaijan", nameAr: "أذربيجان", flag: "🇦🇿" },
  { name: "ارمنستان", nameEn: "Armenia", nameAr: "أرمينيا", flag: "🇦🇲" },
  { name: "گرجستان", nameEn: "Georgia", nameAr: "جورجيا", flag: "🇬🇪" },
  { name: "سایر", nameEn: "Other", nameAr: "أخرى", flag: "🌍" },
];

const MAX_YEAR = new Date().getFullYear() + 1; // شامل سال بعد (مثلاً ۲۰۲۷)
const YEARS = Array.from(
  { length: MAX_YEAR - 1999 },
  (_, i) => MAX_YEAR - i
);

const LABELS: Record<Lang, Record<string, string>> = {
  fa: {
    stepPhotos: "عکس‌ها",
    stepCar: "مشخصات خودرو",
    stepSpecs: "فنی و امکانات",
    stepPrice: "قیمت و مکان",
    stepReview: "بازبینی",
    photos: "عکس‌های خودرو",
    photosHint: "حداقل ۱ و حداکثر ۱۲ عکس. اولین عکس به‌عنوان تصویر اصلی آگهی نمایش داده می‌شود.",
    photosFormat: "فرمت JPG / PNG – حداکثر ۵ مگابایت برای هر عکس",
    photosRequired: "حداقل یک عکس الزامی است",
    photosTooBig: "حجم بعضی عکس‌ها بیش از ۵ مگابایت است",
    photosBadType: "فقط فرمت JPG و PNG مجاز است",
    brand: "برند",
    model: "مدل",
    trim: "تریم / نسخه",
    regional: "مشخصات منطقه‌ای",
    year: "سال ساخت",
    km: "کارکرد (کیلومتر)",
    body: "نوع بدنه",
    bodyCondition: "وضعیت بدنه",
    color: "رنگ",
    fuel: "سوخت",
    transmission: "گیربکس",
    drive: "سیستم رانش",
    engineVolume: "حجم موتور (لیتر)",
    cylinders: "تعداد سیلندر",
    enginePower: "قدرت موتور (اسب بخار)",
    enginePowerOptional: "اختیاری",
    engineVolumeHint: "مثلاً ۲.۵ یا ۴",
    cylindersHint: "مثلاً ۴ یا ۸",
    enginePowerHint: "مثلاً ۲۵۰",
    features: "امکانات",
    featuresHint: "به‌صورت خودکار پر می‌شود — قابل ویرایش",
    featuresHint2: "نیمه‌فول یا فول را بزنید، یا هر مورد را جدا انتخاب کنید — دوباره بزنید تا برداشته شود",
    packSemi: "نیمه‌فول",
    packFull: "فول آپشن",
    packSemiDesc: "مورد رایج",
    packFullDesc: "مورد کامل",
    customFeaturePh: "امکانات دیگر را بنویسید...",
    addFeature: "افزودن",
    description: "توضیحات فروشنده",
    descriptionPh: "وضعیت خودرو، سرویس‌ها، دلیل فروش...",
    country: "کشور",
    city: "شهر",
    price: "قیمت",
    aed: "درهم",
    usd: "دلار",
    priceHintAed: "حداقل ۵٬۰۰۰ و حداکثر ۵٬۰۰۰٬۰۰۰ درهم",
    priceHintUsd: "حداقل ۱٬۵۰۰ و حداکثر ۱٬۵۰۰٬۰۰۰ دلار",
    priceTooLow: "قیمت کمتر از حد مجاز است",
    priceTooHigh: "قیمت بیشتر از حد مجاز است",
    approxAed: "تقریباً",
    required: "الزامی",
    next: "مرحله بعد",
    back: "بازگشت",
    save: "ثبت آگهی",
    saveProposal: "ارسال پیشنهاد",
    saving: "در حال ثبت...",
    reviewTitle: "بازبینی نهایی",
    reviewHint: "قبل از ثبت، همه موارد را چک کنید.",
    proposalTitle: "ارسال پیشنهاد برای درخواست",
    cover: "کاور",
    dragDrop: "عکس‌ها را اینجا رها کنید یا کلیک کنید",
    otherModel: "دستی / نوشتن",
    typeHere: "اینجا بنویسید…",
    confirmManual: "تأیید",
    kmHint: "حداکثر ۹۹۹٬۹۹۹ کیلومتر",
    kmTooHigh: "کارکرد بیش از حد مجاز است",
    success: "آگهی ثبت شد و در انتظار تأیید است",
  },
  en: {
    stepPhotos: "Photos",
    stepCar: "Car details",
    stepSpecs: "Specs & features",
    stepPrice: "Price & location",
    stepReview: "Review",
    photos: "Car photos",
    photosHint: "Min 1, max 12 photos. The first photo is used as the main listing image.",
    photosFormat: "JPG / PNG – max 5 MB per photo",
    photosRequired: "At least one photo is required",
    photosTooBig: "Some photos exceed 5 MB",
    photosBadType: "Only JPG and PNG are allowed",
    brand: "Brand",
    model: "Model",
    trim: "Trim",
    regional: "Regional spec",
    year: "Year",
    km: "Mileage (km)",
    body: "Body type",
    bodyCondition: "Body condition",
    color: "Color",
    fuel: "Fuel",
    transmission: "Transmission",
    drive: "Drivetrain",
    engineVolume: "Engine size (L)",
    cylinders: "Cylinders",
    enginePower: "Horsepower",
    enginePowerOptional: "optional",
    engineVolumeHint: "e.g. 2.5 or 4",
    cylindersHint: "e.g. 4 or 8",
    enginePowerHint: "e.g. 250",
    features: "Features",
    featuresHint: "Auto-filled — editable",
    featuresHint2: "Tap Mid or Full, or select items one by one — tap again to remove",
    packSemi: "Mid option",
    packFull: "Full option",
    packSemiDesc: "common items",
    packFullDesc: "complete items",
    customFeaturePh: "Add other features...",
    addFeature: "Add",
    description: "Seller description",
    descriptionPh: "Condition, service history, reason for sale...",
    country: "Country",
    city: "City",
    price: "Price",
    aed: "AED",
    usd: "USD",
    priceHintAed: "Min 5,000 – max 5,000,000 AED",
    priceHintUsd: "Min 1,500 – max 1,500,000 USD",
    priceTooLow: "Price is below the minimum",
    priceTooHigh: "Price exceeds the maximum",
    approxAed: "Approx.",
    required: "Required",
    next: "Next",
    back: "Back",
    save: "Publish listing",
    saveProposal: "Send proposal",
    saving: "Saving...",
    reviewTitle: "Final review",
    reviewHint: "Check everything before submitting.",
    proposalTitle: "Send proposal for request",
    cover: "Cover",
    dragDrop: "Drop photos here or click to upload",
    otherModel: "Custom / type",
    typeHere: "Type here…",
    confirmManual: "Confirm",
    kmHint: "Max 999,999 km",
    kmTooHigh: "Mileage exceeds the limit",
    success: "Listing saved — pending approval",
  },
  ar: {
    stepPhotos: "الصور",
    stepCar: "بيانات السيارة",
    stepSpecs: "المواصفات",
    stepPrice: "السعر والموقع",
    stepReview: "مراجعة",
    photos: "صور السيارة",
    photosHint: "من ١ إلى ١٢ صورة. الصورة الأولى تُعرض كصورة رئيسية للإعلان.",
    photosFormat: "JPG / PNG – بحد أقصى ٥ ميجابايت لكل صورة",
    photosRequired: "صورة واحدة على الأقل مطلوبة",
    photosTooBig: "بعض الصور تتجاوز ٥ ميجابايت",
    photosBadType: "يُسمح فقط بـ JPG و PNG",
    brand: "العلامة",
    model: "الموديل",
    trim: "الفئة",
    regional: "المواصفات الإقليمية",
    year: "السنة",
    km: "المسافة (كم)",
    body: "نوع الهيكل",
    bodyCondition: "حالة الهيكل",
    color: "اللون",
    fuel: "الوقود",
    transmission: "ناقل الحركة",
    drive: "نظام الدفع",
    engineVolume: "سعة المحرك (لتر)",
    cylinders: "عدد الأسطوانات",
    enginePower: "القوة (حصان)",
    enginePowerOptional: "اختياري",
    engineVolumeHint: "مثال: ٢.٥ أو ٤",
    cylindersHint: "مثال: ٤ أو ٨",
    enginePowerHint: "مثال: ٢٥٠",
    features: "التجهيزات",
    featuresHint: "يُملأ تلقائيًا — قابل للتعديل",
    featuresHint2: "اختر نصف كامل أو كامل، أو حدد العناصر واحدًا واحدًا",
    packSemi: "نصف كامل",
    packFull: "كامل",
    packSemiDesc: "عناصر شائعة",
    packFullDesc: "عناصر كاملة",
    customFeaturePh: "أضف تجهيزات أخرى...",
    addFeature: "إضافة",
    description: "وصف البائع",
    descriptionPh: "الحالة، الصيانة...",
    country: "البلد",
    city: "المدينة",
    price: "السعر",
    aed: "درهم",
    usd: "دولار",
    priceHintAed: "الحد الأدنى ٥٬٠٠٠ والأقصى ٥٬٠٠٠٬٠٠٠ درهم",
    priceHintUsd: "الحد الأدنى ١٬٥٠٠ والأقصى ١٬٥٠٠٬٠٠٠ دولار",
    priceTooLow: "السعر أقل من الحد المسموح",
    priceTooHigh: "السعر أعلى من الحد المسموح",
    approxAed: "تقريبًا",
    required: "مطلوب",
    next: "التالي",
    back: "رجوع",
    save: "نشر الإعلان",
    saveProposal: "إرسال العرض",
    saving: "جاري الحفظ...",
    reviewTitle: "مراجعة نهائية",
    reviewHint: "تحقق قبل الإرسال.",
    proposalTitle: "إرسال عرض للطلب",
    cover: "غلاف",
    dragDrop: "أسقط الصور هنا أو انقر للرفع",
    otherModel: "يدوي / كتابة",
    typeHere: "اكتب هنا…",
    confirmManual: "تأكيد",
    kmHint: "الحد الأقصى ٩٩٩٬٩٩٩ كم",
    kmTooHigh: "المسافة تتجاوز الحد المسموح",
    success: "تم الحفظ — بانتظار الموافقة",
  },
};

type FormState = {
  images: string[];
  brand: string;
  model: string;
  modelCustom: string;
  trim: string;
  regional: string;
  year: string;
  km: string;
  body: string;
  bodyCondition: string;
  color: string;
  fuel: string;
  transmission: string;
  drive: string;
  engineVolume: string;
  cylinders: string;
  enginePower: string;
  features: string[];
  technical: string;
  description: string;
  country: string;
  city: string;
  currency: "AED" | "USD";
  priceAed: string;
  priceUsd: string;
};

const emptyForm = (): FormState => ({
  images: [],
  brand: "",
  model: "",
  modelCustom: "",
  trim: "",
  regional: "خلیجی (GCC)",
  year: "",
  km: "",
  body: "",
  bodyCondition: "سالم و بدون رنگ",
  color: "",
  fuel: "",
  transmission: "",
  drive: "",
  engineVolume: "",
  cylinders: "",
  enginePower: "",
  features: [...FEATURE_PACK_SEMI],
  technical: "",
  description: "",
  country: "امارات",
  city: "",
  currency: "AED",
  priceAed: "",
  priceUsd: "",
});

function toEnDigits(s: string) {
  return String(s)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

function onlyDigits(s: string) {
  return toEnDigits(s).replace(/[^\d]/g, "");
}

/** استخراج عدد حجم موتور از متن مثل «۳.۸ لیتر V6» → «3.8» */
function extractEngineVolume(engine?: string): string {
  if (!engine) return "";
  const en = toEnDigits(engine);
  const m =
    en.match(/(\d+(?:\.\d+)?)\s*(?:لیت|لتر|L\b|lit)/i) ||
    en.match(/(\d+(?:\.\d+)?)/);
  if (!m) return "";
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0 || n > 15) return "";
  return String(n);
}

function toFa(n: string | number) {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
}

function toFaGrouped(n: number) {
  return toFa(Math.round(n).toLocaleString("en-US"));
}

/** جداکننده سه‌رقمی برای ورودی قیمت */
function formatGroupedDigits(raw: string, maxDigits = 9): string {
  const d = onlyDigits(raw).slice(0, maxDigits);
  if (!d) return "";
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const PRICE_LIMITS = {
  AED: { min: 5_000, max: 5_000_000, maxDigits: 7 },
  USD: { min: 1_500, max: 1_500_000, maxDigits: 7 },
} as const;

/** محدودیت فیلدها */
const FIELD_LIMITS = {
  engineVolumeMin: 0.5,
  engineVolumeMax: 15,
  engineVolumeMaxLen: 5, // مثلاً 12.5
  cylindersMin: 2,
  cylindersMax: 16,
  enginePowerMax: 2000,
  enginePowerMaxDigits: 4,
  descriptionMax: 800,
  cityMax: 40,
  colorMax: 30,
  trimMax: 40,
  technicalMax: 300,
} as const;

function compressImage(file: File, maxW = 1400, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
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
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load"));
    };
    img.src = url;
  });
}

type Props = {
  seller: GulfSeller;
  lang: Lang;
  onDone: () => void;
  onCancel: () => void;
  /** proposal = ارسال پیشنهاد برای درخواست خریدار */
  mode?: "listing" | "proposal";
  demand?: GulfDemand | null;
  onPropose?: (payload: FoundCarPayload, message?: string) => void;
  /** ویرایش آگهی موجود */
  editListing?: GulfListing | null;
};

const STEPS = 5;

function formFromDemand(d?: GulfDemand | null): FormState {
  const base = emptyForm();
  if (!d) return base;
  const year =
    d.year != null
      ? String(d.year)
      : d.yearTo || d.yearFrom || "";
  return {
    ...base,
    brand: d.brand || "",
    model: d.model || "",
    year,
    km: d.maxKm || "",
    color: d.color || "",
    body: d.body || "",
    country: d.sourceCountry || base.country,
  };
}

function formFromListing(l: GulfListing): FormState {
  const base = emptyForm();
  return {
    ...base,
    images: Array.isArray(l.images) ? [...l.images] : [],
    brand: l.brand || "",
    model: l.model || "",
    modelCustom: "",
    trim: l.trim || "",
    regional: l.regional || base.regional,
    year: l.year ? String(l.year) : "",
    km: l.km != null ? String(l.km) : "",
    body: l.body || "",
    bodyCondition: l.bodyCondition || base.bodyCondition,
    color: l.color || "",
    fuel: l.fuel || "",
    transmission: l.transmission || "",
    drive: l.drive || "",
    engineVolume: l.engineVolume || "",
    cylinders: l.cylinders || "",
    enginePower: l.enginePower || "",
    features: Array.isArray(l.features) && l.features.length ? [...l.features] : base.features,
    technical: l.technical || "",
    description: l.description || "",
    country: l.country || base.country,
    city: l.city || "",
    currency: l.currency === "USD" ? "USD" : "AED",
    priceAed: l.priceAed ? String(l.priceAed) : "",
    priceUsd: l.priceUsd ? String(l.priceUsd) : "",
  };
}

export default function GulfListingWizard({
  seller,
  lang,
  onDone,
  onCancel,
  mode = "listing",
  demand = null,
  onPropose,
  editListing = null,
}: Props) {
  const t = (k: string) => LABELS[lang][k] || k;
  const isProposal = mode === "proposal";
  const isEdit = Boolean(editListing?.id);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(() => {
    if (editListing) return formFromListing(editListing);
    if (isProposal) return formFromDemand(demand);
    return emptyForm();
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [customFeature, setCustomFeature] = useState("");
  /** فیلدهایی که حالت دستی دارند */
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const dir = lang === "en" ? "ltr" : "rtl";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErr((p) => {
      const n = { ...p };
      delete n[k as string];
      return n;
    });
  };

  const catalogModels = useMemo(() => {
    if (!form.brand) return [];
    try {
      return getModelsForBrand(form.brand) || [];
    } catch {
      return [];
    }
  }, [form.brand]);

  const trims = useMemo(() => {
    const model = form.model === "__custom__" ? form.modelCustom : form.model;
    if (!form.brand || !model) return [];
    try {
      return getTrimsForModel(form.brand, model, form.year ? Number(form.year) : undefined) || [];
    } catch {
      return [];
    }
  }, [form.brand, form.model, form.modelCustom, form.year]);

  const resolvedModel =
    form.model === "__custom__" ? form.modelCustom.trim() : form.model.trim();

  /** پر کردن خودکار حجم موتور، سیلندر، قدرت و … از دیتابیس مشخصات */
  useEffect(() => {
    if (!form.brand || !resolvedModel) return;
    try {
      const yearNum = form.year ? Number(form.year) : undefined;
      const auto = getAutoFillFromDb(
        form.brand,
        resolvedModel,
        form.trim.trim() || undefined,
        yearNum
      );
      if (!auto || (!auto.hp && !auto.engine && !auto.cylinders)) return;

      setForm((prev) => {
        const next = { ...prev };
        let changed = false;

        const vol = extractEngineVolume(auto.engine);
        if (vol && prev.engineVolume !== vol) {
          next.engineVolume = vol;
          changed = true;
        }

        if (auto.cylinders) {
          const cyl = onlyDigits(auto.cylinders).slice(0, 2);
          if (cyl && prev.cylinders !== cyl) {
            next.cylinders = cyl;
            changed = true;
          }
        }

        if (auto.hp) {
          const hp = onlyDigits(auto.hp).slice(0, 4);
          if (hp && prev.enginePower !== hp) {
            next.enginePower = hp;
            changed = true;
          }
        }

        // سوخت / گیربکس / رانش فقط اگر خالی باشد (تا انتخاب دستی کاربر حفظ شود)
        if (auto.fuel && !prev.fuel) {
          next.fuel = auto.fuel;
          changed = true;
        }
        if (auto.gear && !prev.transmission) {
          const g = auto.gear;
          next.transmission =
            /دوکلاچه|dct|dual/i.test(g)
              ? "DCT / دوکلاچه"
              : /cvt/i.test(g)
                ? "CVT"
                : /دستی|manual/i.test(g)
                  ? "دستی"
                  : "اتوماتیک";
          changed = true;
        }
        if (auto.drive && !prev.drive) {
          const d = auto.drive;
          next.drive =
            /awd/i.test(d)
              ? "AWD"
              : /چهار|4wd|all.?wheel/i.test(d)
                ? "چهارچرخ محرک (4WD)"
                : /عقب|rwd|rear/i.test(d)
                  ? "دیفرانسیل عقب"
                  : /جلو|fwd|front/i.test(d)
                    ? "دیفرانسیل جلو"
                    : d;
          changed = true;
        }
        if (auto.bodyType && !prev.body) {
          const bt = String(auto.bodyType).toLowerCase();
          const bodyMap: Record<string, string> = {
            sedan: "سدان",
            suv: "شاسی‌بلند",
            crossover: "کراس‌اور",
            coupe: "کوپه",
            hatchback: "هاچ‌بک",
            pickup: "پیکاپ",
            convertible: "کروک",
            van: "ون",
          };
          if (bodyMap[bt]) {
            next.body = bodyMap[bt];
            changed = true;
          }
        }

        return changed ? next : prev;
      });
    } catch {
      /* ignore */
    }
  }, [form.brand, resolvedModel, form.trim, form.year]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const MAX_BYTES = 5 * 1024 * 1024;
    const allowed = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
    const all = Array.from(files);
    const badType = all.some(
      (f) => !allowed.has(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)
    );
    const tooBig = all.some((f) => f.size > MAX_BYTES);
    if (badType) {
      setErr((p) => ({ ...p, images: t("photosBadType") }));
    }
    if (tooBig) {
      setErr((p) => ({ ...p, images: t("photosTooBig") }));
    }
    const list = all.filter(
      (f) =>
        (allowed.has(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name)) &&
        f.size <= MAX_BYTES
    );
    const room = 12 - form.images.length;
    const slice = list.slice(0, room);
    const out: string[] = [];
    for (const f of slice) {
      try {
        out.push(await compressImage(f));
      } catch {
        /* skip */
      }
    }
    if (out.length) {
      set("images", [...form.images, ...out]);
      setErr((p) => {
        const n = { ...p };
        delete n.images;
        return n;
      });
    }
  }, [form.images, lang]);

  const onFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) await addFiles(e.target.files);
    if (fileRef.current) fileRef.current.value = "";
  };

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) await addFiles(e.dataTransfer.files);
  };

  const reorder = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    const next = [...form.images];
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    set("images", next);
  };

  const validateStep = (s: number): boolean => {
    const e: Record<string, string> = {};
    if (s === 1) {
      if (form.images.length < 1) e.images = t("photosRequired");
    }
    if (s === 2) {
      if (!form.brand) e.brand = t("required");
      if (!resolvedModel) e.model = t("required");
      if (!form.year) e.year = t("required");
      const kmDigits = onlyDigits(form.km);
      if (!kmDigits) e.km = t("required");
      else if (Number(kmDigits) > KM_MAX) e.km = t("kmTooHigh");
      if (!form.trim.trim()) e.trim = t("required");
      if (!form.regional.trim()) e.regional = t("required");
      if (!form.body.trim()) e.body = t("required");
      if (!form.bodyCondition.trim()) e.bodyCondition = t("required");
      if (!form.color.trim()) e.color = t("required");
      if (!form.fuel.trim()) e.fuel = t("required");
      if (!form.transmission.trim()) e.transmission = t("required");
      if (!form.drive.trim()) e.drive = t("required");
      if (!form.engineVolume.trim()) {
        e.engineVolume = t("required");
      } else {
        const vol = Number(form.engineVolume.replace(",", "."));
        if (!Number.isFinite(vol) || vol < FIELD_LIMITS.engineVolumeMin || vol > FIELD_LIMITS.engineVolumeMax) {
          e.engineVolume =
            lang === "fa"
              ? `حجم موتور باید بین ${FIELD_LIMITS.engineVolumeMin} تا ${FIELD_LIMITS.engineVolumeMax} لیتر باشد`
              : lang === "ar"
                ? `سعة المحرك بين ${FIELD_LIMITS.engineVolumeMin} و ${FIELD_LIMITS.engineVolumeMax}`
                : `Engine size must be ${FIELD_LIMITS.engineVolumeMin}–${FIELD_LIMITS.engineVolumeMax} L`;
        }
      }
      if (!form.cylinders.trim()) {
        e.cylinders = t("required");
      } else {
        const cyl = Number(form.cylinders);
        if (!Number.isFinite(cyl) || cyl < FIELD_LIMITS.cylindersMin || cyl > FIELD_LIMITS.cylindersMax) {
          e.cylinders =
            lang === "fa"
              ? `تعداد سیلندر باید بین ${FIELD_LIMITS.cylindersMin} تا ${FIELD_LIMITS.cylindersMax} باشد`
              : lang === "ar"
                ? `عدد الأسطوانات بين ${FIELD_LIMITS.cylindersMin} و ${FIELD_LIMITS.cylindersMax}`
                : `Cylinders must be ${FIELD_LIMITS.cylindersMin}–${FIELD_LIMITS.cylindersMax}`;
        }
      }
      if (form.enginePower.trim()) {
        const hp = Number(form.enginePower);
        if (!Number.isFinite(hp) || hp < 1 || hp > FIELD_LIMITS.enginePowerMax) {
          e.enginePower =
            lang === "fa"
              ? `قدرت موتور حداکثر ${FIELD_LIMITS.enginePowerMax} اسب بخار`
              : lang === "ar"
                ? `الحد الأقصى ${FIELD_LIMITS.enginePowerMax} حصان`
                : `Max ${FIELD_LIMITS.enginePowerMax} hp`;
        }
      }
    }
    if (s === 4) {
      const lim = PRICE_LIMITS[form.currency];
      const priceVal =
        form.currency === "USD"
          ? Number(onlyDigits(form.priceUsd))
          : Number(onlyDigits(form.priceAed));
      if (!priceVal) e.price = t("required");
      else if (priceVal < lim.min) e.price = t("priceTooLow");
      else if (priceVal > lim.max) e.price = t("priceTooHigh");
      if (!form.country) e.country = t("required");
    }
    setErr(e);
    return Object.keys(e).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(s + 1, STEPS));
  };

  const goBack = () => setStep((s) => Math.max(s - 1, 1));

  const submit = async () => {
    if (!validateStep(1) || !validateStep(2) || !validateStep(4)) {
      if (form.images.length < 1) setStep(1);
      else if (!form.brand || !resolvedModel || !form.year) setStep(2);
      else setStep(4);
      return;
    }
    const priceAed =
      form.currency === "USD"
        ? Math.round(Number(onlyDigits(form.priceUsd)) * 3.67)
        : Number(onlyDigits(form.priceAed));
    const priceUsd =
      form.currency === "USD"
        ? Number(onlyDigits(form.priceUsd))
        : Math.round(Number(onlyDigits(form.priceAed)) / 3.67);

    const input: ListingInput = {
      brand: form.brand,
      model: resolvedModel,
      year: Number(form.year),
      km: Number(onlyDigits(form.km)) || 0,
      priceAed,
      priceUsd,
      currency: form.currency,
      body: form.body || "سایر",
      bodyCondition: form.bodyCondition || "سالم و بدون رنگ",
      color: form.color.trim(),
      country: form.country,
      city: form.city.trim(),
      description: form.description.trim(),
      features: form.features,
      technical: form.technical.trim(),
      trim: form.trim.trim() || undefined,
      regional: form.regional.trim() || undefined,
      engineVolume: form.engineVolume.trim() || undefined,
      cylinders: form.cylinders.trim() || undefined,
      enginePower: form.enginePower.trim() || undefined,
      fuel: form.fuel || undefined,
      transmission: form.transmission || undefined,
      drive: form.drive || undefined,
      images: form.images,
    };

    setBusy(true);
    try {
      if (isProposal && onPropose) {
        const priceAedFinal =
          form.currency === "USD"
            ? Math.round(Number(onlyDigits(form.priceUsd)) * 3.67)
            : Number(onlyDigits(form.priceAed));
        const payload: FoundCarPayload = {
          brand: form.brand,
          model: resolvedModel,
          year: Number(form.year) || new Date().getFullYear(),
          km: Number(onlyDigits(form.km)) || 0,
          priceAed: priceAedFinal,
          body: form.body || undefined,
          color: form.color.trim() || undefined,
          country: form.country,
          city: form.city.trim(),
          description: form.description.trim() || undefined,
          images: form.images,
        };
        onPropose(payload, form.description.trim() || undefined);
      } else if (isEdit && editListing) {
        updateListing(editListing.id, seller.id, input);
      } else {
        createListing(seller.id, input);
      }
      setForm(emptyForm());
      setStep(1);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full min-h-[46px] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[14px] leading-[1.4] outline-none bg-white focus:border-[var(--green)]";
  const labelCls = "block text-[12px] font-semibold text-[var(--muted)] mb-1";
  const stepLabels = [
    t("stepPhotos"),
    t("stepCar"),
    t("stepSpecs"),
    t("stepPrice"),
    t("stepReview"),
  ];

  return (
    <div>
      {isProposal && demand && (
        <div className="mb-4 rounded-2xl border border-[var(--green)]/30 bg-[var(--green-pale)]/40 px-4 py-3">
          <p className="text-[13px] font-bold text-[var(--green-text)]">
            {t("proposalTitle")}
          </p>
          <p className="mt-1 text-[14px] font-extrabold text-[var(--text)]">
            {demand.brand} {demand.model}
          </p>
          {demand.budget && (
            <p className="mt-1 text-[16px] font-extrabold text-[var(--green)]">
              {budgetToAedText(demand.budget, lang, demand.priceAedHint)}
            </p>
          )}
        </div>
      )}
      {/* progress */}
      <div className="mb-5 flex items-center gap-1">
        {stepLabels.map((label, i) => {
          const n = i + 1;
          const active = step >= n;
          return (
            <div key={n} className="flex flex-1 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (n < step) setStep(n);
                }}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                  active
                    ? "bg-[var(--ink)] text-white"
                    : "bg-[var(--line)] text-[var(--muted)]"
                }`}
              >
                {n}
              </button>
              <span
                className={`hidden text-[11px] font-semibold sm:inline ${
                  active ? "text-[var(--text)]" : "text-[var(--muted)]"
                }`}
              >
                {label}
              </span>
              {n < STEPS && (
                <div
                  className={`mx-1 h-0.5 flex-1 ${
                    step > n ? "bg-[var(--ink)]" : "bg-[var(--line)]"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* STEP 1 — Photos */}
      {step === 1 && (
        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-5 md:p-6">
          <div>
            <h2 className="text-[16px] font-extrabold text-[var(--text)]">
              {t("photos")} <span className="text-[var(--red-text)]">*</span>
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--muted)]">
              {t("photosHint")}
            </p>
          </div>
          {err.images && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-[var(--red-text)]">
              {err.images}
            </p>
          )}

          {/* Drop zone — matches design: white, dashed, icon, two text lines */}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 transition-all sm:py-12 ${
              dragOver
                ? "border-teal-400 bg-teal-50/50 shadow-inner"
                : "border-[#d9dde3] bg-white hover:border-teal-300 hover:bg-[#fafbfc]"
            }`}
          >
            <span
              className={`mb-3 flex h-11 w-11 items-center justify-center rounded-full ${
                dragOver ? "bg-teal-100 text-teal-700" : "bg-[#f0f2f5] text-[#6b7280]"
              }`}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M12 16V6" />
                <path d="M8 10l4-4 4 4" />
                <path d="M4 18h16" />
                <path d="M6 18v2h12v-2" />
              </svg>
            </span>
            <span className="text-[14.5px] font-bold text-[var(--text)]">
              {t("dragDrop")}
            </span>
            <span className="mt-1.5 text-[12.5px] text-[var(--muted)]">
              {t("photosFormat")}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              multiple
              className="hidden"
              onChange={onFileInput}
            />
          </button>

          {form.images.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {form.images.map((src, i) => (
                <div
                  key={`${i}-${src.slice(0, 24)}`}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx != null) reorder(dragIdx, i);
                    setDragIdx(null);
                  }}
                  className={`relative h-[96px] w-[96px] overflow-hidden rounded-xl border bg-[var(--paper)] shadow-sm ${
                    i === 0
                      ? "border-[var(--brass)] ring-1 ring-[var(--brass)]/30"
                      : "border-[var(--line)]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  {i === 0 && (
                    <span className="absolute bottom-1 start-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      {t("cover")}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        "images",
                        form.images.filter((_, j) => j !== i)
                      )
                    }
                    className="absolute top-1 end-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-[13px] leading-none text-white hover:bg-black/75"
                    aria-label="Remove"
                  >
                    ×
                  </button>
                </div>
              ))}
              {form.images.length < 12 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-[96px] w-[96px] items-center justify-center rounded-xl border-2 border-dashed border-[#d9dde3] bg-white text-[28px] text-[var(--muted)] transition hover:border-teal-400 hover:bg-teal-50/40 hover:text-teal-700"
                >
                  +
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-xl border border-[var(--line)] bg-white py-3.5 text-[14px] font-semibold hover:bg-[var(--paper)]"
            >
              {t("back")}
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex-1 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-bold text-white hover:bg-[var(--green-light)]"
            >
              {t("next")}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 — Car */}
      {step === 2 && (
        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-5 md:p-6">
          <h2 className="text-[16px] font-extrabold text-[var(--text)]">{t("stepCar")}</h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* Brand */}
            <div>
              <label className={labelCls}>
                {t("brand")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.brand ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.brand}
                    onChange={(e) => set("brand", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.brand.trim()) return;
                      setManual((m) => ({ ...m, brand: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.brand}
                  options={BRANDS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, brand: true }));
                    set("brand", "");
                  }}
                  onChange={(v) => {
                    set("brand", v);
                    set("model", "");
                    set("modelCustom", "");
                    set("trim", "");
                    setManual((m) => ({ ...m, model: false }));
                  }}
                />
              )}
              {err.brand && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.brand}</p>
              )}
            </div>

            {/* Model */}
            <div>
              <label className={labelCls}>
                {t("model")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.model || catalogModels.length === 0 ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.model === "__custom__" ? form.modelCustom : form.model}
                    onChange={(e) => {
                      set("model", e.target.value);
                      set("modelCustom", e.target.value);
                    }}
                  />
                  {manual.model && (
                    <button
                      type="button"
                      onClick={() => {
                        const v = (form.model === "__custom__" ? form.modelCustom : form.model).trim();
                        if (!v) return;
                        set("model", v);
                        set("modelCustom", v);
                        setManual((m) => ({ ...m, model: false }));
                      }}
                      className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                    >
                      {t("confirmManual")}
                    </button>
                  )}
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.model === "__custom__" ? "" : form.model}
                  options={catalogModels}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, model: true }));
                    set("model", "");
                    set("modelCustom", "");
                  }}
                  onChange={(v) => {
                    set("model", v);
                    set("trim", "");
                  }}
                />
              )}
              {err.model && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.model}</p>
              )}
            </div>

            {/* Trim */}
            <div>
              <label className={labelCls}>
                {t("trim")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {trims.length > 0 && !manual.trim ? (
                <GulfSelect
                  dir={dir}
                  value={form.trim}
                  options={trims}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, trim: true }));
                    set("trim", "");
                  }}
                  onChange={(v) => set("trim", v)}
                />
              ) : (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.trim}
                    onChange={(e) => set("trim", e.target.value)}
                  />
                  {manual.trim && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!form.trim.trim()) return;
                        setManual((m) => ({ ...m, trim: false }));
                      }}
                      className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                    >
                      {t("confirmManual")}
                    </button>
                  )}
                </div>
              )}
              {err.trim && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.trim}</p>
              )}
            </div>

            {/* Regional */}
            <div>
              <label className={labelCls}>
                {t("regional")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.regional ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.regional}
                    onChange={(e) => set("regional", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.regional.trim()) return;
                      setManual((m) => ({ ...m, regional: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.regional}
                  options={REGIONAL_SPECS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, regional: true }));
                    set("regional", "");
                  }}
                  onChange={(v) => set("regional", v)}
                />
              )}
              {err.regional && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">
                  {err.regional}
                </p>
              )}
            </div>

            {/* Year */}
            <div>
              <label className={labelCls}>
                {t("year")} <span className="text-[var(--red-text)]">*</span>
              </label>
              <GulfSelect
                dir={dir}
                value={form.year}
                options={YEARS.map(String)}
                formatLabel={(v) => (lang === "fa" ? toFa(v) : v)}
                onChange={(v) => set("year", v)}
              />
              {err.year && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.year}</p>
              )}
            </div>

            {/* KM */}
            <div>
              <label className={labelCls}>
                {t("km")} <span className="text-[var(--red-text)]">*</span>
              </label>
              <input
                className={`${inputCls} ${err.km ? "border-[var(--red-text)]" : ""}`}
                value={form.km}
                onChange={(e) =>
                  set("km", formatGroupedDigits(e.target.value, KM_MAX_DIGITS))
                }
                inputMode="numeric"
                dir="ltr"
                placeholder="45,000"
              />
              {err.km && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.km}</p>
              )}
            </div>

            {/* Body type */}
            <div>
              <label className={labelCls}>
                {t("body")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.body ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.body}
                    onChange={(e) => set("body", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.body.trim()) return;
                      setManual((m) => ({ ...m, body: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.body}
                  options={BODY_TYPES}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, body: true }));
                    set("body", "");
                  }}
                  onChange={(v) => set("body", v)}
                />
              )}
              {err.body && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.body}</p>
              )}
            </div>

            {/* Body condition */}
            <div>
              <label className={labelCls}>
                {t("bodyCondition")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.bodyCondition ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.bodyCondition}
                    onChange={(e) => set("bodyCondition", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.bodyCondition.trim()) return;
                      setManual((m) => ({ ...m, bodyCondition: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.bodyCondition}
                  options={BODY_CONDITIONS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, bodyCondition: true }));
                    set("bodyCondition", "");
                  }}
                  onChange={(v) => set("bodyCondition", v)}
                />
              )}
              {err.bodyCondition && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">
                  {err.bodyCondition}
                </p>
              )}
            </div>

            {/* Color */}
            <div>
              <label className={labelCls}>
                {t("color")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.color ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.color}
                    onChange={(e) => set("color", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.color.trim()) return;
                      setManual((m) => ({ ...m, color: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.color}
                  options={COLORS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, color: true }));
                    set("color", "");
                  }}
                  onChange={(v) => set("color", v)}
                />
              )}
              {err.color && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.color}</p>
              )}
            </div>

            {/* Fuel */}
            <div>
              <label className={labelCls}>
                {t("fuel")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.fuel ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.fuel}
                    onChange={(e) => set("fuel", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.fuel.trim()) return;
                      setManual((m) => ({ ...m, fuel: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.fuel}
                  options={FUELS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, fuel: true }));
                    set("fuel", "");
                  }}
                  onChange={(v) => set("fuel", v)}
                />
              )}
              {err.fuel && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.fuel}</p>
              )}
            </div>

            {/* Transmission */}
            <div>
              <label className={labelCls}>
                {t("transmission")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.transmission ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.transmission}
                    onChange={(e) => set("transmission", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.transmission.trim()) return;
                      setManual((m) => ({ ...m, transmission: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.transmission}
                  options={TRANSMISSIONS}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, transmission: true }));
                    set("transmission", "");
                  }}
                  onChange={(v) => set("transmission", v)}
                />
              )}
              {err.transmission && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">
                  {err.transmission}
                </p>
              )}
            </div>

            {/* Drive */}
            <div>
              <label className={labelCls}>
                {t("drive")} <span className="text-[var(--red-text)]">*</span>
              </label>
              {manual.drive ? (
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.drive}
                    onChange={(e) => set("drive", e.target.value)}
                    placeholder={t("typeHere")}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.drive.trim()) return;
                      setManual((m) => ({ ...m, drive: false }));
                    }}
                    className="shrink-0 rounded-xl bg-[var(--green)] px-3.5 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
                  >
                    {t("confirmManual")}
                  </button>
                </div>
              ) : (
                <GulfSelect
                  dir={dir}
                  value={form.drive}
                  options={DRIVES}
                  extraOption={t("otherModel")}
                  onExtra={() => {
                    setManual((m) => ({ ...m, drive: true }));
                    set("drive", "");
                  }}
                  onChange={(v) => set("drive", v)}
                />
              )}
              {err.drive && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.drive}</p>
              )}
            </div>

            {/* حجم موتور — اجباری */}
            <div>
              <label className={labelCls}>
                {t("engineVolume")} <span className="text-[var(--red-text)]">*</span>
              </label>
              <input
                className={`${inputCls} ${err.engineVolume ? "border-[var(--red-text)]" : ""}`}
                value={form.engineVolume}
                onChange={(e) => {
                  let v = e.target.value.replace(/[^\d.]/g, "");
                  const parts = v.split(".");
                  if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
                  if (parts[1]?.length > 1) v = parts[0] + "." + parts[1].slice(0, 1);
                  v = v.slice(0, FIELD_LIMITS.engineVolumeMaxLen);
                  set("engineVolume", v);
                }}
                placeholder={t("engineVolumeHint")}
                inputMode="decimal"
                dir="ltr"
                maxLength={FIELD_LIMITS.engineVolumeMaxLen}
              />
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">
                {lang === "fa"
                  ? `حداکثر ${FIELD_LIMITS.engineVolumeMax} لیتر`
                  : `Max ${FIELD_LIMITS.engineVolumeMax} L`}
              </p>
              {err.engineVolume && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.engineVolume}</p>
              )}
            </div>

            {/* تعداد سیلندر — اجباری */}
            <div>
              <label className={labelCls}>
                {t("cylinders")} <span className="text-[var(--red-text)]">*</span>
              </label>
              <input
                className={`${inputCls} ${err.cylinders ? "border-[var(--red-text)]" : ""}`}
                value={form.cylinders}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                  set("cylinders", v);
                }}
                placeholder={t("cylindersHint")}
                inputMode="numeric"
                dir="ltr"
                maxLength={2}
              />
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">
                {lang === "fa"
                  ? `${FIELD_LIMITS.cylindersMin} تا ${FIELD_LIMITS.cylindersMax}`
                  : `${FIELD_LIMITS.cylindersMin}–${FIELD_LIMITS.cylindersMax}`}
              </p>
              {err.cylinders && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.cylinders}</p>
              )}
            </div>

            {/* قدرت موتور — اختیاری */}
            <div>
              <label className={labelCls}>
                {t("enginePower")}{" "}
                <span className="text-[12px] font-medium text-[var(--muted)]">
                  ({t("enginePowerOptional")})
                </span>
              </label>
              <input
                className={`${inputCls} ${err.enginePower ? "border-[var(--red-text)]" : ""}`}
                value={form.enginePower}
                onChange={(e) => {
                  const v = e.target.value
                    .replace(/\D/g, "")
                    .slice(0, FIELD_LIMITS.enginePowerMaxDigits);
                  set("enginePower", v);
                }}
                placeholder={t("enginePowerHint")}
                inputMode="numeric"
                dir="ltr"
                maxLength={FIELD_LIMITS.enginePowerMaxDigits}
              />
              {err.enginePower && (
                <p className="mt-1 text-[12px] font-semibold text-[var(--red-text)]">{err.enginePower}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={goBack}
              className="flex-1 rounded-xl border border-[var(--line)] bg-white py-3.5 text-[14px] font-semibold hover:bg-[var(--paper)]"
            >
              {t("back")}
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex-1 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-bold text-white hover:bg-[var(--green-light)]"
            >
              {t("next")}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — Features & description */}
      {step === 3 && (
        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-5">
          <h2 className="text-[16px] font-extrabold">{t("stepSpecs")}</h2>

          {/* امکانات — نیمه‌فول / فول آپشن */}
          <div>
            <div className="mb-1">
              <h3 className="text-[15px] font-extrabold text-[var(--text)]">
                {t("features")}{" "}
                <span className="text-[12.5px] font-semibold text-[var(--muted)]">
                  ({lang === "fa" ? "اختیاری" : lang === "ar" ? "اختياري" : "optional"})
                </span>
              </h3>
              <p className="mt-1 text-[12.5px] font-medium text-[var(--green-text)]">
                {t("featuresHint")}
              </p>
              <p className="mt-1 text-[12.5px] text-[var(--muted)]">{t("featuresHint2")}</p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: "semi" as const,
                    label: t("packSemi"),
                    desc: `${lang === "fa" ? toFaNum(FEATURE_PACK_SEMI.length) : FEATURE_PACK_SEMI.length} ${t("packSemiDesc")}`,
                    features: FEATURE_PACK_SEMI,
                  },
                  {
                    id: "full" as const,
                    label: t("packFull"),
                    desc: `${lang === "fa" ? toFaNum(FEATURE_PACK_FULL.length) : FEATURE_PACK_FULL.length} ${t("packFullDesc")}`,
                    features: FEATURE_PACK_FULL,
                  },
                ] as const
              ).map((pack) => {
                const active = detectFeaturePack(form.features) === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() =>
                      set("features", active ? [] : [...pack.features])
                    }
                    className={`rounded-2xl border px-4 py-3.5 text-start transition-all ${
                      active
                        ? "border-[var(--green)] bg-[var(--green-pale)] shadow-sm"
                        : "border-[var(--line)] bg-white hover:border-[var(--muted)]"
                    }`}
                  >
                    <div
                      className={`text-[14.5px] font-extrabold ${
                        active ? "text-[var(--green)]" : "text-[var(--text)]"
                      }`}
                    >
                      {pack.label}
                    </div>
                    <div className="mt-1 text-[12px] text-[var(--muted)]">{pack.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {FEATURE_OPTIONS.map((f) => {
                const on = form.features.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() =>
                      set(
                        "features",
                        on
                          ? form.features.filter((x) => x !== f)
                          : [...form.features, f]
                      )
                    }
                    className={`rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors ${
                      on
                        ? "border-[var(--green)] bg-[var(--green-pale)] font-bold text-[var(--green)]"
                        : "border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--muted)]"
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex gap-2">
              <input
                value={customFeature}
                onChange={(e) => setCustomFeature(e.target.value.slice(0, 30))}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  const v = customFeature.trim().slice(0, 30);
                  if (!v) return;
                  if (!form.features.includes(v)) set("features", [...form.features, v]);
                  setCustomFeature("");
                }}
                placeholder={t("customFeaturePh")}
                maxLength={30}
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => {
                  const v = customFeature.trim().slice(0, 30);
                  if (!v) return;
                  if (!form.features.includes(v)) set("features", [...form.features, v]);
                  setCustomFeature("");
                }}
                className="shrink-0 rounded-[10px] bg-[var(--green)] px-4 text-[13px] font-bold text-white hover:bg-[var(--green-light)]"
              >
                {t("addFeature")}
              </button>
            </div>

            {form.features.some((f) => !FEATURE_OPTIONS.includes(f)) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {form.features
                  .filter((f) => !FEATURE_OPTIONS.includes(f))
                  .map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() =>
                        set(
                          "features",
                          form.features.filter((x) => x !== f)
                        )
                      }
                      className="rounded-full border border-[var(--green)] bg-[var(--green-pale)] px-3 py-1.5 text-[12.5px] font-bold text-[var(--green)]"
                    >
                      {f} ×
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>{t("description")}</label>
            <textarea
              className={`${inputCls} min-h-[160px] text-[14.5px] leading-7`}
              value={form.description}
              onChange={(e) =>
                set("description", e.target.value.slice(0, FIELD_LIMITS.descriptionMax))
              }
              placeholder={t("descriptionPh")}
              rows={7}
              maxLength={FIELD_LIMITS.descriptionMax}
            />
            <p className="mt-1 text-end text-[11.5px] text-[var(--muted)] tabular-nums">
              {lang === "fa"
                ? `${toFaNum(form.description.length)} / ${toFaNum(FIELD_LIMITS.descriptionMax)}`
                : `${form.description.length} / ${FIELD_LIMITS.descriptionMax}`}
            </p>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={goBack}
              className="flex-1 rounded-xl border border-[var(--line)] py-3 font-semibold"
            >
              {t("back")}
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex-1 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-bold text-white hover:bg-[var(--green-light)]"
            >
              {t("next")}
            </button>
          </div>
        </div>
      )}

      {/* STEP 4 — Price */}
      {step === 4 && (() => {
        const lim = PRICE_LIMITS[form.currency];
        return (
          <div className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-5 md:p-6">
            <div>
              <h2 className="text-[16px] font-extrabold text-[var(--text)]">
                {t("stepPrice")}
              </h2>
              <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                {form.currency === "AED" ? t("priceHintAed") : t("priceHintUsd")}
              </p>
            </div>

            {/* Currency toggle — فقط متن فارسی/محلی بدون حروف انگلیسی */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--paper)] p-1.5">
              {(["AED", "USD"] as const).map((c) => {
                const on = form.currency === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      set("currency", c);
                      setErr((p) => {
                        const n = { ...p };
                        delete n.price;
                        return n;
                      });
                    }}
                    className={`rounded-xl py-3 text-[13.5px] font-bold transition-all ${
                      on
                        ? "bg-white text-[var(--green)] shadow-sm ring-1 ring-[var(--green)]/25"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {c === "AED" ? t("aed") : t("usd")}
                  </button>
                );
              })}
            </div>

            {/* Price input */}
            <div>
              <label className={labelCls}>
                {form.currency === "AED" ? t("aed") : t("usd")}{" "}
                <span className="text-[var(--red-text)]">*</span>
              </label>
              <input
                className={`${inputCls} text-[15px] font-normal placeholder:text-[var(--muted)] placeholder:font-normal placeholder:opacity-50 ${
                  err.price ? "border-[var(--red-text)] focus:border-[var(--red-text)]" : ""
                }`}
                value={
                  form.currency === "AED" ? form.priceAed : form.priceUsd
                }
                onChange={(e) => {
                  const formatted = formatGroupedDigits(
                    e.target.value,
                    lim.maxDigits
                  );
                  if (form.currency === "AED") set("priceAed", formatted);
                  else set("priceUsd", formatted);
                }}
                inputMode="numeric"
                dir="ltr"
                placeholder=""
                aria-invalid={!!err.price}
              />
              {err.price && (
                <p className="mt-1.5 text-[12.5px] font-semibold text-[var(--red-text)]">
                  {err.price}
                </p>
              )}
            </div>

            {/* Country */}
            <div>
              <label className={labelCls}>
                {t("country")} <span className="text-[var(--red-text)]">*</span>
              </label>
              <GulfSelect
                dir={dir}
                value={form.country}
                options={COUNTRIES.map((c) => c.name)}
                formatLabel={(v) => {
                  const c = COUNTRIES.find((x) => x.name === v);
                  if (!c) return v;
                  return lang === "en" ? c.nameEn : lang === "ar" ? c.nameAr : c.name;
                }}
                onChange={(v) => set("country", v)}
              />
              {err.country && (
                <p className="mt-1.5 text-[12.5px] font-semibold text-[var(--red-text)]">
                  {err.country}
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={goBack}
                className="flex-1 rounded-xl border border-[var(--line)] bg-white py-3.5 text-[14px] font-semibold text-[var(--text)] hover:bg-[var(--paper)]"
              >
                {t("back")}
              </button>
              <button
                type="button"
                onClick={goNext}
                className="flex-1 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-bold text-white shadow-sm hover:bg-[var(--green-light)]"
              >
                {t("next")}
              </button>
            </div>
          </div>
        );
      })()}

      {/* STEP 5 — Review (شبیه صفحه جزئیات سفارش) */}
      {step === 5 && (
        <ReviewStep
          form={form}
          resolvedModel={resolvedModel}
          lang={lang}
          dir={dir}
          t={t}
          busy={busy}
          isProposal={isProposal}
          onBack={goBack}
          onSubmit={submit}
        />
      )}
    </div>
  );
}

/* ─── مرحله بازبینی — ظاهر شبیه صفحه جزئیات سفارش ─── */
function ReviewStep({
  form,
  resolvedModel,
  lang,
  dir,
  t,
  busy,
  isProposal,
  onBack,
  onSubmit,
}: {
  form: FormState;
  resolvedModel: string;
  lang: Lang;
  dir: "rtl" | "ltr";
  t: (k: string) => string;
  busy: boolean;
  isProposal: boolean;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const [imgIdx, setImgIdx] = useState(0);
  const [featExpanded, setFeatExpanded] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  const AED_RATE = 53_000;
  const USD_RATE = 195_000;
  const priceAed =
    form.currency === "USD"
      ? Math.round(Number(onlyDigits(form.priceUsd)) * 3.67) || 0
      : Number(onlyDigits(form.priceAed)) || 0;
  const priceUsdNum =
    form.currency === "USD"
      ? Number(onlyDigits(form.priceUsd)) || 0
      : Math.round(priceAed / 3.67);
  const priceToman =
    form.currency === "USD" && priceUsdNum > 0
      ? Math.round(priceUsdNum * USD_RATE)
      : priceAed * AED_RATE;
  const kmNum = Number(onlyDigits(form.km)) || 0;
  const images = form.images;
  const safeIdx = images.length ? Math.min(imgIdx, images.length - 1) : 0;

  const yearLabel = lang === "fa" ? toFa(form.year) : form.year;
  const kmLabel =
    lang === "fa"
      ? kmNum === 0
        ? "صفر کیلومتر"
        : `${toFaGrouped(kmNum)} کیلومتر`
      : lang === "ar"
        ? kmNum === 0
          ? "صفر كم"
          : `${kmNum.toLocaleString("en-US")} كم`
        : kmNum === 0
          ? "Zero km"
          : `${kmNum.toLocaleString("en-US")} km`;
  const tomanLabel =
    lang === "fa" ? toFaGrouped(priceToman) : priceToman.toLocaleString("en-US");
  const foreignPriceLabel =
    form.currency === "USD"
      ? lang === "fa"
        ? `${toFaGrouped(priceUsdNum)} دلار`
        : lang === "ar"
          ? `${priceUsdNum.toLocaleString("en-US")} دولار`
          : `${priceUsdNum.toLocaleString("en-US")} USD`
      : lang === "fa"
        ? `${toFaGrouped(priceAed)} درهم`
        : lang === "ar"
          ? `${priceAed.toLocaleString("en-US")} درهم`
          : `${priceAed.toLocaleString("en-US")} AED`;

  const title = `${form.brand} ${resolvedModel}${form.trim ? ` ${form.trim}` : ""}`;

  const summaryCards = [
    {
      label: lang === "fa" ? "سال ساخت" : lang === "ar" ? "السنة" : "Year",
      value: yearLabel,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 11h18" />
        </svg>
      ),
    },
    {
      label: lang === "fa" ? "کارکرد" : lang === "ar" ? "المسافة" : "Mileage",
      value: kmLabel,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19a9 9 0 1114 0" />
          <path d="M12 15l3-5" />
          <circle cx="12" cy="15" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    {
      label: t("bodyCondition"),
      value: form.bodyCondition || "",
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
      label: lang === "fa" ? "سفارش" : lang === "ar" ? "الطلب" : "Order",
      value: lang === "fa" ? "سفارش خلیج" : lang === "ar" ? "طلب الخليج" : "Gulf order",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a14 14 0 010 18" />
          <path d="M12 3a14 14 0 000 18" />
        </svg>
      ),
    },
  ];

  const engineVolDisplay = (() => {
    const vol = form.engineVolume.trim();
    if (!vol) return "";
    const cyl = form.cylinders.trim();
    if (lang === "fa") {
      return cyl ? `${vol} لیتر (${cyl} سیلندر)` : `${vol} لیتر`;
    }
    if (lang === "ar") {
      return cyl ? `${vol} لتر (${cyl} أسطوانة)` : `${vol} لتر`;
    }
    return cyl ? `${vol} L (${cyl} cyl)` : `${vol} L`;
  })();

  const techRows: { k: string; v: string }[] = [
    { k: t("brand"), v: form.brand },
    { k: t("model"), v: resolvedModel },
    { k: t("trim"), v: form.trim },
    { k: t("color"), v: form.color },
    ...(engineVolDisplay ? [{ k: t("engineVolume"), v: engineVolDisplay }] : []),
    ...(form.transmission ? [{ k: t("transmission"), v: form.transmission }] : []),
    ...(form.body ? [{ k: t("body"), v: form.body }] : []),
    ...(form.enginePower.trim()
      ? [
          {
            k: t("enginePower"),
            v:
              lang === "fa"
                ? `${form.enginePower.trim()} اسب بخار`
                : lang === "ar"
                  ? `${form.enginePower.trim()} حصان`
                  : `${form.enginePower.trim()} hp`,
          },
        ]
      : []),
    ...(form.drive ? [{ k: t("drive"), v: form.drive }] : []),
    ...(form.fuel ? [{ k: t("fuel"), v: form.fuel }] : []),
  ].filter((row) => row.v && String(row.v).trim());

  const features = form.features;
  const visibleFeatures = featExpanded ? features : features.slice(0, 6);

  /** فقط توضیحات واردشده در فرم ثبت آگهی — بدون متن پیش‌فرض */
  const desc = form.description.trim();
  const descShort = desc.length > 180 ? desc.slice(0, 180) + "…" : desc;

  return (
    <div className="space-y-0 rounded-2xl border border-[var(--line)] bg-white overflow-hidden" dir={dir}>
      {/* هدر بازبینی */}
      <div className="px-5 pt-5 pb-3 md:px-6">
        <h2 className="text-[16px] font-extrabold text-[var(--text)]">{t("reviewTitle")}</h2>
        <p className="mt-1 text-[12.5px] text-[var(--muted)]">{t("reviewHint")}</p>
      </div>

      {/* گالری */}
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
                  onClick={() => setImgIdx((i) => (i - 1 + images.length) % images.length)}
                  className="absolute top-1/2 start-3 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
                  aria-label="prev"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <polyline points={dir === "rtl" ? "9 18 15 12 9 6" : "15 18 9 12 15 6"} />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setImgIdx((i) => (i + 1) % images.length)}
                  className="absolute top-1/2 end-3 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
                  aria-label="next"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <polyline points={dir === "rtl" ? "15 18 9 12 15 6" : "9 18 15 12 9 6"} />
                  </svg>
                </button>
                <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
                  {images.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setImgIdx(i)}
                      className={`h-1.5 rounded-full transition-all ${
                        i === safeIdx ? "w-4 bg-white" : "w-1.5 bg-white/50"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="px-5 py-5 md:px-6 space-y-6">
        {/* عنوان */}
        <div>
          <h3 className="text-[20px] font-extrabold text-[var(--text)] leading-snug">{title}</h3>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{form.country}{form.city ? ` · ${form.city}` : ""}</p>
        </div>

        {/* قیمت — تومان + ارز اصلی فروشنده (دلار یا درهم) */}
        <div className="rounded-2xl bg-[var(--paper)] px-5 py-4">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[26px] md:text-[30px] font-extrabold text-[var(--ink)] tracking-tight tabular-nums">
              {tomanLabel}
            </span>
            <span className="text-[14px] text-[var(--muted)] font-medium">
              {lang === "fa" ? "تومان" : lang === "ar" ? "تومان" : "Toman"}
            </span>
          </div>
          <p className="mt-1 text-[13.5px] text-[var(--muted)]">
            ({foreignPriceLabel})
          </p>
        </div>

        {/* کارت‌های خلاصه با آیکون */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {summaryCards.map((item) => (
            <div key={item.label} className="bg-[var(--paper)] rounded-xl px-3.5 py-3.5 text-center">
              <div className="flex justify-center text-[var(--muted)] mb-1.5 opacity-70">{item.icon}</div>
              <div className="text-[11.5px] text-[var(--muted)] mb-1">{item.label}</div>
              <div className="text-[14px] font-bold text-[var(--text)]">{item.value}</div>
            </div>
          ))}
        </div>

        {/* توضیحات — فقط اگر در فرم پر شده باشد */}
        {desc && (
          <div>
            <h4 className="text-[16px] font-extrabold text-[var(--text)] mb-3">{t("description")}</h4>
            <p className="text-[13.5px] text-[var(--muted)] leading-7 whitespace-pre-line">
              {descExpanded ? desc : descShort}
            </p>
            {desc.length > 180 && (
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-2 text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c] transition-colors"
              >
                {descExpanded
                  ? lang === "fa"
                    ? "نمایش کمتر"
                    : lang === "ar"
                      ? "عرض أقل"
                      : "Show less"
                  : lang === "fa"
                    ? "نمایش بیشتر"
                    : lang === "ar"
                      ? "عرض المزيد"
                      : "Show more"}
              </button>
            )}
          </div>
        )}

        {/* امکانات */}
        {features.length > 0 && (
          <div>
            <h4 className="text-[16px] font-extrabold text-[var(--text)] mb-3">{t("features")}</h4>
            <div className="bg-[var(--paper)] rounded-2xl p-5">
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
                className="mt-2 text-[13.5px] font-bold text-[#2D6FC4] hover:text-[#1a4f9c] transition-colors"
              >
                {featExpanded
                  ? lang === "fa"
                    ? "نمایش کمتر"
                    : lang === "ar"
                      ? "عرض أقل"
                      : "Show less"
                  : lang === "fa"
                    ? "نمایش بیشتر"
                    : lang === "ar"
                      ? "عرض المزيد"
                      : "Show more"}
              </button>
            )}
          </div>
        )}

        {/* مشخصات فنی */}
        <div>
          <h4 className="text-[16px] font-extrabold text-[var(--text)] mb-3">
            {lang === "fa" ? "مشخصات فنی" : lang === "ar" ? "المواصفات الفنية" : "Specifications"}
          </h4>
          <div className="border border-[var(--line)] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2">
              {techRows.map((row) => (
                <div
                  key={row.k}
                  className="flex items-center justify-between px-5 py-3.5 text-[13.5px] border-b border-[var(--line)] bg-[var(--paper)]"
                >
                  <span className="text-[var(--muted)] font-medium">{row.k}</span>
                  <span className="font-bold text-[var(--text)]">{row.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* دکمه‌ها */}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={onBack}
            className="flex-1 rounded-xl border border-[var(--line)] bg-white py-3.5 text-[14px] font-semibold hover:bg-[var(--paper)]"
          >
            {t("back")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSubmit}
            className="flex-1 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-bold text-white shadow-sm hover:bg-[var(--green-light)] disabled:opacity-50"
          >
            {busy ? t("saving") : isProposal ? t("saveProposal") : t("save")}
          </button>
        </div>
      </div>
    </div>
  );
}
