"use client";

import {
  useMemo,
  useState,
  useRef,
  useCallback,
  useEffect,
  type ImgHTMLAttributes,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AdBanner from "@/components/AdBanner";
import { brandCatalog } from "@/lib/listings";
import {
  getCarSpec,
  getAutoFillFromDb,
  getTrimsForModel,
  getModelsForBrand,
  type CarSpec,
} from "@/lib/carSpecs";
import { getActiveBanners, type Banner } from "@/lib/adminConfig";

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

/**
 * برندهای اصلی برای مقایسه — پرتقاضا در بازار ایران / خلیج
 * (برندهای کم‌تقاضا عمداً حذف شده‌اند تا لانچ سریع‌تر شود)
 */
const FAMOUS_BRAND_IDS = new Set([
  "toyota",
  "nissan",
  "mercedes",
  "bmw",
  "lexus",
  "porsche",
  "hyundai",
  "kia",
  "honda",
  "mitsubishi",
  "landrover",
  "audi",
  "volkswagen",
  "mazda",
  "infiniti",
  "volvo",
  "jeep",
  "ford",
  "chevrolet",
  "genesis",
  "mg",
  "byd",
  "cadillac",
]);

const FAMOUS_BRANDS = brandCatalog.filter((b) => FAMOUS_BRAND_IDS.has(b.id));

/**
 * مدل‌های پرتقاضا برای هر برند — فقط همین‌ها در انتخابگر مقایسه
 * اولویت: SUV / شاسی‌بلند و سدان‌های پرفروش بازار آزاد
 */
const FALLBACK_MODELS: Record<string, string[]> = {
  تویوتا: [
    "لندکروزر",
    "پرادو",
    "هایلوکس",
    "فورچونر",
    "راو۴",
    "هایلندر",
    "کمری",
    "کرولا",
    "آلفارد",
    "C-HR",
  ],
  نیسان: [
    "پاترول",
    "آرمادا",
    "ایکس‌تریل",
    "پت‌فایندر",
    "ماکسیما",
    "ناوارا",
    "قاشقای",
    "کیکس",
    "آلتیما",
  ],
  "مرسدس‌بنز": [
    "G کلاس",
    "GLE",
    "GLS",
    "GLC",
    "S کلاس",
    "E کلاس",
    "C کلاس",
    "CLA",
    "A کلاس",
    "مایباخ S کلاس",
  ],
  "بی‌ام‌و": [
    "X5",
    "X7",
    "X6",
    "X3",
    "X1",
    "سری ۷",
    "سری ۵",
    "سری ۳",
    "سری ۴",
    "XM",
  ],
  لکسوس: ["LX", "GX", "RX", "NX", "ES", "LS", "UX", "IS"],
  پورشه: ["کایین", "ماکان", "پانامرا", "۹۱۱", "تایکان", "باکستر"],
  هیوندای: [
    "سانتافه",
    "توسان",
    "پالیسید",
    "کرِتا",
    "سوناتا",
    "النترا",
    "آزرا",
    "آیونیک ۵",
    "کونا",
  ],
  کیا: [
    "سورنتو",
    "اسپورتیج",
    "تلوراید",
    "موهاوی",
    "کارنیوال",
    "K5",
    "سلتوس",
    "K8",
    "ریو",
  ],
  هوندا: ["CR-V", "پایلوت", "HR-V", "آکورد", "سیویک", "سیتی", "ZR-V"],
  میتسوبیشی: [
    "پاجرو",
    "مونترو اسپورت",
    "اوتلندر",
    "L200",
    "ASX",
    "اکلیپس کراس",
  ],
  لندروور: [
    "رنج‌روور",
    "رنج‌روور اسپورت",
    "دیفندر",
    "دیسکاوری",
    "ولار",
    "ایووک",
    "دیسکاوری اسپورت",
  ],
  آئودی: ["Q7", "Q8", "Q5", "Q3", "A8", "A6", "A4", "A3", "RS Q8", "e-tron"],
  "فولکس‌واگن": [
    "تیگوان",
    "توارگ",
    "آطلس",
    "تی‌راک",
    "گلف",
    "پاسات",
    "پولو",
    "ID.4",
  ],
  مزدا: ["CX-5", "CX-9", "CX-60", "CX-50", "CX-30", "مزدا ۳", "مزدا ۶"],
  اینفینیتی: ["QX80", "QX60", "QX55", "QX50", "Q50", "Q60"],
  ولوو: ["XC90", "XC60", "XC40", "S90", "S60", "V90"],
  جیپ: [
    "گرند چروکی",
    "رانگلر",
    "گرند واگنیر",
    "چروکی",
    "کمپس",
    "رنیگید",
    "گلادیاتور",
  ],
  فورد: [
    "اف-۱۵۰",
    "اکسپلورر",
    "برونکو",
    "اج",
    "اکسپدیشن",
    "رنجر",
    "موستانگ",
    "اسکیپ",
  ],
  شورولت: [
    "تاهو",
    "سابوربن",
    "سیلورآدو",
    "تراورس",
    "اکوئینوکس",
    "بلیزر",
    "کامارو",
    "مالیبو",
  ],
  جنسیس: ["GV80", "GV70", "GV60", "G90", "G80", "G70"],
  "ام‌جی": ["HS", "RX5", "ZS", "GT", "۵", "۶"],
  "بی‌وای‌دی": [
    "سیل",
    "هان",
    "تانگ",
    "آتو ۳",
    "سونگ پلاس",
    "دولفین",
    "یوان پلاس",
  ],
  کادیلاک: ["اسکالید", "XT6", "XT5", "XT4", "CT5", "CT4", "لیریک"],
};

const FALLBACK_TRIMS = [
  "پایه",
  "میانه",
  "فول",
  "فول آپشن",
  "Sport",
  "Luxury",
  "Premium",
];

type PopularPair = {
  id: string;
  left: { brand: string; model: string; color: string };
  right: { brand: string; model: string; color: string };
  bodyType: string;
};

const POPULAR_PAIRS: PopularPair[] = [
  {
    id: "p1",
    left: { brand: "تویوتا", model: "لندکروزر", color: "#2B313B" },
    right: { brand: "نیسان", model: "پاترول", color: "#1B3A32" },
    bodyType: "suv",
  },
  {
    id: "p2",
    left: { brand: "بی‌ام‌و", model: "X5", color: "#3A3228" },
    right: { brand: "مرسدس‌بنز", model: "GLE", color: "#2A3340" },
    bodyType: "suv",
  },
  {
    id: "p3",
    left: { brand: "لکسوس", model: "LX", color: "#3B2B2B" },
    right: { brand: "لندروور", model: "رنج‌روور", color: "#243040" },
    bodyType: "suv",
  },
  {
    id: "p4",
    left: { brand: "هیوندای", model: "سانتافه", color: "#1B2027" },
    right: { brand: "کیا", model: "سورنتو", color: "#0E4034" },
    bodyType: "suv",
  },
  {
    id: "p5",
    left: { brand: "پورشه", model: "کایین", color: "#2B313B" },
    right: { brand: "آئودی", model: "Q7", color: "#175E4C" },
    bodyType: "suv",
  },
  {
    id: "p6",
    left: { brand: "تویوتا", model: "پرادو", color: "#1B3A32" },
    right: { brand: "میتسوبیشی", model: "پاجرو", color: "#2A3340" },
    bodyType: "suv",
  },
  {
    id: "p7",
    left: { brand: "نیسان", model: "ایکس‌تریل", color: "#3A3228" },
    right: { brand: "هوندا", model: "CR-V", color: "#243040" },
    bodyType: "suv",
  },
  {
    id: "p8",
    left: { brand: "مزدا", model: "CX-5", color: "#2B313B" },
    right: { brand: "فولکس‌واگن", model: "تیگوان", color: "#0E4034" },
    bodyType: "suv",
  },
  {
    id: "p9",
    left: { brand: "اینفینیتی", model: "QX80", color: "#3B2B2B" },
    right: { brand: "نیسان", model: "پاترول", color: "#1B3A32" },
    bodyType: "suv",
  },
  {
    id: "p10",
    left: { brand: "کیا", model: "اسپورتیج", color: "#2A3340" },
    right: { brand: "هیوندای", model: "توسان", color: "#243040" },
    bodyType: "suv",
  },
  {
    id: "pk1",
    left: { brand: "تویوتا", model: "هایلوکس", color: "#2B313B" },
    right: { brand: "نیسان", model: "ناوارا", color: "#1B3A32" },
    bodyType: "pickup",
  },
  {
    id: "s1",
    left: { brand: "مرسدس‌بنز", model: "E کلاس", color: "#2B313B" },
    right: { brand: "بی‌ام‌و", model: "سری ۵", color: "#3A3228" },
    bodyType: "sedan",
  },
  {
    id: "s2",
    left: { brand: "تویوتا", model: "کمری", color: "#1B3A32" },
    right: { brand: "هیوندای", model: "سوناتا", color: "#0E4034" },
    bodyType: "sedan",
  },
  {
    id: "s3",
    left: { brand: "مرسدس‌بنز", model: "C کلاس", color: "#2A3340" },
    right: { brand: "بی‌ام‌و", model: "سری ۳", color: "#243040" },
    bodyType: "sedan",
  },
  {
    id: "h1",
    left: { brand: "فولکس‌واگن", model: "گلف", color: "#2B313B" },
    right: { brand: "مرسدس‌بنز", model: "A کلاس", color: "#1B3A32" },
    bodyType: "hatchback",
  },
  {
    id: "c1",
    left: { brand: "فورد", model: "موستانگ", color: "#3B2B2B" },
    right: { brand: "پورشه", model: "۹۱۱", color: "#2A3340" },
    bodyType: "coupe",
  },
];

const FEATURED = POPULAR_PAIRS.filter((p) =>
  ["p5", "p9", "p10", "pk1", "s2", "s3", "h1", "c1"].includes(p.id)
);

type SlotCar = {
  brand: string;
  model: string;
  year: string;
  trim?: string;
};

const EMPTY: SlotCar = { brand: "", model: "", year: "", trim: "" };
const CURRENT_YEAR = new Date().getFullYear();
/** حداکثر سال = امسال + ۱ (مثلاً ۲۰۲۷) */
const MAX_YEAR = CURRENT_YEAR + 1;
/** سال ثابت برای مقایسه */
const COMPARE_YEAR = "2026";
const YEARS = Array.from({ length: 13 }, (_, i) => String(MAX_YEAR - i));


/** نگاشت برند فارسی → انگلیسی برای سرویس تصویر خودرو */
const BRAND_EN: Record<string, string> = {
  تویوتا: "toyota",
  نیسان: "nissan",
  "مرسدس‌بنز": "mercedes",
  "بی‌ام‌و": "bmw",
  لکسوس: "lexus",
  پورشه: "porsche",
  هیوندای: "hyundai",
  کیا: "kia",
  هوندا: "honda",
  میتسوبیشی: "mitsubishi",
  لندروور: "land-rover",
  آئودی: "audi",
  "فولکس‌واگن": "volkswagen",
  مزدا: "mazda",
  اینفینیتی: "infiniti",
  ولوو: "volvo",
  جیپ: "jeep",
  فورد: "ford",
  شورولت: "chevrolet",
  رنو: "renault",
  پژو: "peugeot",
  سوزوکی: "suzuki",
  چری: "chery",
  "ام‌جی": "mg",
  هاوال: "haval",
  جیلی: "geely",
  "بی‌وای‌دی": "byd",
  جنسیس: "genesis",
  چانگان: "changan",
  جک: "jac",
  فیات: "fiat",
  اشکودا: "skoda",
  تسلا: "tesla",
  کادیلاک: "cadillac",
  لینکلن: "lincoln",
  آکورا: "acura",
  "سانگ‌یانگ": "ssangyong",
  "جی‌ام‌سی": "gmc",
};

/** نرمال‌سازی مدل برای URL تصویر */
function modelFamilyEn(model: string): string {
  // تبدیل ارقام فارسی به انگلیسی
  const faToEn = (s: string) =>
    s.replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)]);

  const normalized = faToEn(model)
    .replace(/کلاس/g, "class")
    .replace(/سری\s*/g, "")
    .replace(/‌/g, "-")
    .replace(/\s+/g, "-")
    .toLowerCase()
    .replace(/^-+|-+$/g, "");

  const map: Record<string, string> = {
    لندکروزر: "land-cruiser",
    "land-cruiser": "land-cruiser",
    پرادو: "land-cruiser-prado",
    prado: "land-cruiser-prado",
    هایلوکس: "hilux",
    کمری: "camry",
    راو۴: "rav4",
    "rav4": "rav4",
    کرولا: "corolla",
    پاترول: "patrol",
    "ایکس‌تریل": "x-trail",
    ماکسیما: "maxima",
    قاشقای: "qashqai",
    ناوارا: "navara",
    "e-کلاس": "e-class",
    "e-class": "e-class",
    "c-کلاس": "c-class",
    "c-class": "c-class",
    "s-کلاس": "s-class",
    "s-class": "s-class",
    "a-کلاس": "a-class",
    "a-class": "a-class",
    "e کلاس": "e-class",
    "c کلاس": "c-class",
    "s کلاس": "s-class",
    "a کلاس": "a-class",
    gle: "gle",
    glc: "glc",
    cls: "cls",
    x5: "x5",
    x3: "x3",
    x6: "x6",
    x7: "x7",
    "5": "5-series",
    "3": "3-series",
    "7": "7-series",
    "سری ۵": "5-series",
    "سری ۳": "3-series",
    "سری ۷": "7-series",
    lx: "lx",
    gx: "gx",
    rx: "rx",
    nx: "nx",
    کایین: "cayenne",
    ماکان: "macan",
    پانامرا: "panamera",
    "۹۱۱": "911",
    "911": "911",
    سانتافه: "santa-fe",
    توسان: "tucson",
    النترا: "elantra",
    سوناتا: "sonata",
    سورنتو: "sorento",
    اسپورتیج: "sportage",
    سلتوس: "seltos",
    "رنج‌روور": "range-rover",
    پاجرو: "pajero",
    "cr-v": "cr-v",
    "cx-5": "cx-5",
    تیگوان: "tiguan",
    گلف: "golf",
    موستانگ: "mustang",
    qx80: "qx80",
    q7: "q7",
    آلفارد: "alphard",
    alphard: "alphard",
    "۸۶": "86",
    "86": "86",
    هایلندر: "highlander",
    highlander: "highlander",
    فورچونر: "fortuner",
    fortuner: "fortuner",
    آرمادا: "armada",
    armada: "armada",
    "پت‌فایندر": "pathfinder",
    "پث‌فایندر": "pathfinder",
    pathfinder: "pathfinder",
    "gls": "gls",
    "g-کلاس": "g-class",
    "g کلاس": "g-class",
    "g-class": "g-class",
    "g-کلاس-amg": "g-class",
    "g کلاس amg": "g-class",
    xm: "xm",
    ls: "ls",
    پالیسید: "palisade",
    palisade: "palisade",
    کریتا: "creta",
    creta: "creta",
    "آیونیک ۵": "ioniq-5",
    "ioniq-5": "ioniq-5",
    تلوراید: "telluride",
    telluride: "telluride",
    کارنیوال: "carnival",
    carnival: "carnival",
    موهاوی: "mohave",
    mohave: "mohave",
    پایلت: "pilot",
    pilot: "pilot",
    l200: "l200",
    "مونترو اسپورت": "montero-sport",
    "montero-sport": "montero-sport",
    "رنج‌روور اسپورت": "range-rover-sport",
    "range-rover-sport": "range-rover-sport",
    دیفندر: "defender",
    defender: "defender",
    دیسکاوری: "discovery",
    discovery: "discovery",
    ولار: "velar",
    velar: "velar",
    ایووک: "evoque",
    evoque: "evoque",
    q8: "q8",
    q5: "q5",
    "rs-q8": "rs-q8",
    "rs q8": "rs-q8",
    توارگ: "touareg",
    touareg: "touareg",
    آطلس: "atlas",
    atlas: "atlas",
    "cx-9": "cx-9",
    "cx-60": "cx-60",
    "cx-50": "cx-50",
    "گرند چروکی": "grand-cherokee",
    "grand-cherokee": "grand-cherokee",
    رانگلر: "wrangler",
    wrangler: "wrangler",
    "گلن دیادیر": "grand-wagoneer",
    "گرند واگنیر": "grand-wagoneer",
    "گرند واگنییر": "grand-wagoneer",
    "grand-wagoneer": "grand-wagoneer",
    برانکو: "bronco",
    "برونکو": "bronco",
    پایلوت: "pilot",
    "کرِتا": "creta",
    کرتا: "creta",
    "مایباخ s کلاس": "s-class",
    "مایباخ S کلاس": "s-class",
    asx: "asx",
    ASX: "asx",
    "id.4": "id4",
    "ID.4": "id4",
    "c-hr": "c-hr",
    "C-HR": "c-hr",
    "اف-۱۵۰": "f-150",
    "f-150": "f-150",
    اکسپلورر: "explorer",
    explorer: "explorer",
    bronco: "bronco",
    رنجر: "ranger",
    ranger: "ranger",
    تاهو: "tahoe",
    tahoe: "tahoe",
    سابوربن: "suburban",
    suburban: "suburban",
    سیلورآدو: "silverado",
    silverado: "silverado",
    تراورس: "traverse",
    traverse: "traverse",
    gv80: "gv80",
    gv70: "gv70",
    g90: "g90",
    g80: "g80",
    یوکان: "yukon",
    yukon: "yukon",
    سیرا: "sierra",
    sierra: "sierra",
    اسکالید: "escalade",
    escalade: "escalade",
    سیل: "seal",
    seal: "seal",
    هان: "han",
    تانگ: "tang",
    "آتو ۳": "atto-3",
    "atto-3": "atto-3",
  };

  if (map[model]) return map[model];
  if (map[model.toLowerCase()]) return map[model.toLowerCase()];
  if (map[normalized]) return map[normalized];
  // بعد از حذف «سری» ممکن است فقط عدد بماند
  if (map[normalized.replace(/^-/, "")]) return map[normalized.replace(/^-/, "")];
  return normalized || "car";
}

/** نمایش مدل به انگلیسی (برای کارت نتیجه) */
function modelEnDisplay(model: string): string {
  const family = modelFamilyEn(model);
  const special: Record<string, string> = {
    "land-cruiser": "Land Cruiser",
    "land-cruiser-prado": "Prado",
    hilux: "Hilux",
    camry: "Camry",
    rav4: "RAV4",
    corolla: "Corolla",
    patrol: "Patrol",
    "x-trail": "X-Trail",
    maxima: "Maxima",
    qashqai: "Qashqai",
    navara: "Navara",
    "e-class": "E-Class",
    "c-class": "C-Class",
    "s-class": "S-Class",
    "a-class": "A-Class",
    gle: "GLE",
    glc: "GLC",
    cls: "CLS",
    x5: "X5",
    x3: "X3",
    "5-series": "5 Series",
    "3-series": "3 Series",
    lx: "LX",
    gx: "GX",
    rx: "RX",
    nx: "NX",
    cayenne: "Cayenne",
    macan: "Macan",
    panamera: "Panamera",
    "911": "911",
    "santa-fe": "Santa Fe",
    tucson: "Tucson",
    elantra: "Elantra",
    sonata: "Sonata",
    sorento: "Sorento",
    sportage: "Sportage",
    seltos: "Seltos",
    "range-rover": "Range Rover",
    pajero: "Pajero",
    "cr-v": "CR-V",
    "cx-5": "CX-5",
    tiguan: "Tiguan",
    golf: "Golf",
    mustang: "Mustang",
    qx80: "QX80",
    q7: "Q7",
  };
  if (special[family]) return special[family];
  // Title-Case dashed words
  return family
    .split("-")
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * فقط عکس لوکال — بدون API
 * public/compare-cars/{brand}/{model}/angle_{N}.png
 */
function getCarPhotoUrl(brand: string, model: string, angle = 23): string {
  const make = BRAND_EN[brand] || "toyota";
  const family = modelFamilyEn(model);
  return `/compare-cars/${encodeURIComponent(make)}/${encodeURIComponent(family)}/angle_${angle}.png`;
}

/** زوایای مختلف برای گالری */
const PHOTO_ANGLES = [29, 23, 13, 17, 9, 5, 1, 21];

/** عکس با ظاهر شدن نرم (fade-in) — فقط موبایل */
function SoftImg({ className = "", onLoad, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (ref.current?.complete) setLoaded(true);
  }, []);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      {...rest}
      alt={rest.alt ?? ""}
      className={`${className} max-sm:transition-opacity max-sm:duration-500 ${
        loaded ? "" : "max-sm:opacity-0"
      }`}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
    />
  );
}

/** یک اسلاید از اسلایدر موبایل — اگر عکس نبود سیلوئت نشان می‌دهد */
function SlideImage({
  src,
  alt,
  eager,
}: {
  src: string;
  alt: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ background: "linear-gradient(160deg, #2B313B 0%, #14171C 88%)" }}
      >
        <Silhouette className="w-[58%] max-w-[200px] opacity-90" />
      </div>
    );
  }
  return (
    <SoftImg
      src={src}
      alt={alt}
      className="h-full w-full object-contain object-center select-none"
      draggable={false}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function CarPhotoSimple({
  brand,
  model,
  className = "",
}: {
  brand: string;
  model: string;
  className?: string;
}) {
  const angle = 29;
  const src = getCarPhotoUrl(brand, model, angle);
  const [failed, setFailed] = useState(false);

  return (
    <div
      key={`photo-${brand}-${model}-${angle}`}
      className={`relative w-full overflow-hidden rounded-2xl bg-transparent ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <SoftImg
        src={src}
        alt={`${brand} ${model}`}
        className="w-full h-full object-contain object-center select-none pointer-events-none"
        style={{ display: failed ? "none" : "block" }}
        draggable={false}
        loading="eager"
        decoding="async"
        onLoad={() => setFailed(false)}
        onError={() => setFailed(true)}
      />
      {failed && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: "linear-gradient(160deg, #2B313B 0%, #14171C 88%)",
          }}
        >
          <Silhouette className="w-[58%] max-w-[200px] opacity-90" />
        </div>
      )}
    </div>
  );
}

function CarPhotoGallery({
  brand,
  model,
  className = "",
}: {
  brand: string;
  model: string;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [failed, setFailed] = useState(false);
  const total = PHOTO_ANGLES.length;
  const touchX = useRef<number | null>(null);
  const src = getCarPhotoUrl(brand, model, PHOTO_ANGLES[index]);
  const isMobile = useIsMobile();
  const trackRef = useRef<HTMLDivElement>(null);
  const lbTrackRef = useRef<HTMLDivElement>(null);

  // موبایل: اندیس را از موقعیت اسکرول اسلایدر بخوان
  const syncIndexFromScroll = (el: HTMLDivElement) => {
    const w = el.clientWidth;
    if (!w) return;
    const i = Math.round(Math.abs(el.scrollLeft) / w);
    if (i >= 0 && i < total) setIndex(i);
  };

  // موبایل: اسلایدر را با اندیس هماهنگ نگه دار (دایره‌ها / بستن لایت‌باکس)
  useEffect(() => {
    if (!isMobile) return;
    [trackRef.current, lbTrackRef.current].forEach((el) => {
      if (!el) return;
      const w = el.clientWidth;
      if (!w) return;
      if (Math.round(Math.abs(el.scrollLeft) / w) !== index) {
        el.scrollTo({
          left: -index * w,
          behavior: el === lbTrackRef.current || lightbox ? "auto" : "smooth",
        });
      }
    });
  }, [index, isMobile, lightbox]);

  // با تغییر زاویه، خطا ریست شود تا زاویه بعدی دوباره امتحان شود
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const prev = (e?: { stopPropagation: () => void }) => {
    e?.stopPropagation();
    setIndex((i) => (i - 1 + total) % total);
  };
  const next = (e?: { stopPropagation: () => void }) => {
    e?.stopPropagation();
    setIndex((i) => (i + 1) % total);
  };

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setLightbox(false);
      if (ev.key === "ArrowLeft") setIndex((i) => (i + 1) % total);
      if (ev.key === "ArrowRight") setIndex((i) => (i - 1 + total) % total);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, total]);

  return (
    <>
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-[#eef0f3] group cursor-zoom-in ${className}`}
        onClick={() => setLightbox(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setLightbox(true);
        }}
        aria-label="بزرگ‌نمایی تصویر"
      >
        {isMobile ? (
          <div
            ref={trackRef}
            dir="rtl"
            className="flex h-full w-full overflow-x-auto snap-x snap-mandatory scrollbar-hide"
            style={{ scrollbarWidth: "none" }}
            onScroll={(e) => syncIndexFromScroll(e.currentTarget)}
          >
            {PHOTO_ANGLES.map((ang, i) => (
              <div
                key={ang}
                className="h-full w-full shrink-0 snap-center snap-always"
              >
                <SlideImage
                  src={getCarPhotoUrl(brand, model, ang)}
                  alt={`${brand} ${model}`}
                  eager={i < 2}
                />
              </div>
            ))}
          </div>
        ) : (
          <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <SoftImg
          key={`${brand}-${model}-${PHOTO_ANGLES[index]}`}
          src={src}
          alt={`${brand} ${model}`}
          className="w-full h-full object-contain object-center select-none"
          style={{ display: failed ? "none" : "block" }}
          draggable={false}
          loading="eager"
          decoding="async"
          onLoad={() => setFailed(false)}
          onError={() => setFailed(true)}
        />
        {failed && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{
              background: "linear-gradient(160deg, #2B313B 0%, #14171C 88%)",
            }}
          >
            <Silhouette className="w-[58%] max-w-[200px] opacity-90" />
          </div>
        )}

          </>
        )}

        {/* فلش‌ها */}
        <button
          type="button"
          onClick={prev}
          className="absolute start-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[var(--line)] shadow-md text-[var(--text)] text-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white z-10 max-sm:hidden"
          aria-label="عکس قبلی"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={next}
          className="absolute end-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[var(--line)] shadow-md text-[var(--text)] text-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white z-10 max-sm:hidden"
          aria-label="عکس بعدی"
        >
          ›
        </button>

        {/* نقاط */}
        <div className="absolute bottom-2.5 max-sm:bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 max-sm:gap-1 z-10">
          {PHOTO_ANGLES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex(i);
              }}
              className={`h-1.5 max-sm:h-[5px] max-sm:w-[5px] rounded-full transition-all ${
                i === index ? "w-4 bg-[var(--ink)]" : "w-1.5 bg-[var(--ink)]/30 hover:bg-[var(--ink)]/50"
              }`}
              aria-label={`عکس ${i + 1}`}
            />
          ))}
        </div>

        {/* شمارنده */}
        <div className="absolute top-2.5 end-2.5 px-2 py-0.5 rounded-md bg-black/50 text-white text-[11px] font-medium z-10 max-sm:hidden">
          {toFa(index + 1)} / {toFa(total)}
        </div>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 max-sm:bg-black/70 max-sm:backdrop-blur-md flex items-center justify-center p-4 md:p-8"
          onClick={() => setLightbox(false)}
          onTouchStart={(e) => {
            if (isMobile) return;
            touchX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (isMobile || touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 50) {
              setIndex((i) => (dx < 0 ? (i + 1) % total : (i - 1 + total) % total));
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-label="گالری تصاویر"
        >
          <button
            type="button"
            onClick={() => setLightbox(false)}
            className="absolute top-4 start-4 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white text-2xl flex items-center justify-center z-20"
            aria-label="بستن"
          >
            ×
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            className="absolute start-3 md:start-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white text-2xl flex items-center justify-center z-20 max-sm:hidden"
            aria-label="عکس قبلی"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            className="absolute end-3 md:end-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white text-2xl flex items-center justify-center z-20 max-sm:hidden"
            aria-label="عکس بعدی"
          >
            ›
          </button>

          {isMobile ? (
            <div
              ref={lbTrackRef}
              dir="rtl"
              className="flex w-full overflow-x-auto snap-x snap-mandatory scrollbar-hide"
              style={{ scrollbarWidth: "none" }}
              onScroll={(e) => syncIndexFromScroll(e.currentTarget)}
            >
              {PHOTO_ANGLES.map((ang) => (
                <div
                  key={ang}
                  className="flex w-full shrink-0 snap-center snap-always items-center justify-center"
                >
                  <SoftImg
                    src={getCarPhotoUrl(brand, model, ang)}
                    alt={`${brand} ${model}`}
                    className="max-w-full max-h-[85vh] object-contain rounded-2xl drop-shadow-[0_10px_30px_rgba(0,0,0,0.35)] select-none"
                    onClick={(e) => e.stopPropagation()}
                    draggable={false}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <SoftImg
            key={`lb-${brand}-${model}-${PHOTO_ANGLES[index]}`}
            src={getCarPhotoUrl(brand, model, PHOTO_ANGLES[index])}
            alt={`${brand} ${model}`}
            className="max-w-full max-h-[85vh] object-contain rounded-lg max-sm:rounded-2xl max-sm:drop-shadow-[0_10px_30px_rgba(0,0,0,0.35)] select-none"
            onClick={(e) => e.stopPropagation()}
            draggable={false}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
            }}
          />
            </>
          )}

          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3">
            <div className="text-white/90 text-[14px] font-medium">
              {brand} {model}
              <span className="max-sm:hidden"> · {toFa(index + 1)} از {toFa(total)}</span>
            </div>
            <div className="flex items-center gap-2 max-sm:hidden">
              {PHOTO_ANGLES.map((ang, i) => (
                <button
                  key={ang}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(i);
                  }}
                  className={`overflow-hidden rounded-lg border-2 transition-all ${
                    i === index
                      ? "border-white scale-105"
                      : "border-transparent opacity-60 hover:opacity-90"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getCarPhotoUrl(brand, model, ang)}
                    alt=""
                    className="w-14 h-10 object-cover bg-[#eef0f3]"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
function modelsFor(brand: string): string[] {
  if (!brand) return [];
  // اولویت با لیست curated پرتقاضا — نه همه مدل‌های carSpecs
  const curated = FALLBACK_MODELS[brand];
  if (curated?.length) return curated;
  try {
    const fromDb = getModelsForBrand(brand);
    if (fromDb?.length) return fromDb;
  } catch {
    /* ignore */
  }
  return [];
}

function Silhouette({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 100"
      className={className}
      fill="none"
      stroke="#C08A3E"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 68h160" />
      <path d="M30 68V48l20-22h70l30 18 20 4v20" />
      <path d="M50 46h60l18 14H55z" />
      <circle cx="55" cy="70" r="12" />
      <circle cx="55" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
      <circle cx="145" cy="70" r="12" />
      <circle cx="145" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
    </svg>
  );
}

function CarThumb({
  brand,
  model,
  color,
}: {
  brand: string;
  model: string;
  color: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2.5 min-w-0 flex-1">
      <div
        className="w-full h-[120px] md:h-[132px] rounded-2xl flex items-center justify-center"
        style={{
          background: `linear-gradient(160deg, ${color} 0%, #14171C 88%)`,
        }}
      >
        <Silhouette className="w-[82%] max-w-[160px] opacity-90" />
      </div>
      <div className="text-center w-full px-1 min-w-0">
        <div className="text-[14px] font-bold text-[var(--text)] truncate">
          {brand}
        </div>
        <div className="text-[13px] text-[var(--muted)] truncate mt-0.5">
          {model}
        </div>
      </div>
    </div>
  );
}


function formatConsumption(v?: string | null): string {
  if (!v) return "—";
  const s = String(v).trim();
  if (s === "برقی" || /برقی|electric|ev|kwh/i.test(s)) return "برقی";
  return `${toFa(s)} لیتر / ۱۰۰ کیلومتر`;
}

function SpecTable({
  left,
  right,
  leftSpec,
  rightSpec,
}: {
  left: SlotCar;
  right: SlotCar;
  leftSpec: CarSpec | null;
  rightSpec: CarSpec | null;
}) {
  const rows: { label: string; a: string; b: string }[] = [
    { label: "برند", a: left.brand || "—", b: right.brand || "—" },
    { label: "مدل", a: left.model || "—", b: right.model || "—" },
    {
      label: "سال",
      a: left.year ? toFa(left.year) : "—",
      b: right.year ? toFa(right.year) : "—",
    },
    {
      label: "تریم",
      a: left.trim || leftSpec?.trims?.[0] || "—",
      b: right.trim || rightSpec?.trims?.[0] || "—",
    },
    {
      label: "حجم موتور",
      a: leftSpec?.engine || "—",
      b: rightSpec?.engine || "—",
    },
    {
      label: "تعداد سیلندر",
      a: leftSpec?.cylinders ? toFa(leftSpec.cylinders) : "—",
      b: rightSpec?.cylinders ? toFa(rightSpec.cylinders) : "—",
    },
    {
      label: "قدرت",
      a: leftSpec?.hp ? `${toFa(leftSpec.hp)} اسب` : "—",
      b: rightSpec?.hp ? `${toFa(rightSpec.hp)} اسب` : "—",
    },
    {
      label: "گشتاور",
      a: leftSpec?.torque ? `${toFa(leftSpec.torque)} نیوتن‌متر` : "—",
      b: rightSpec?.torque ? `${toFa(rightSpec.torque)} نیوتن‌متر` : "—",
    },
    {
      label: "نوع سوخت",
      a: leftSpec?.fuel || "—",
      b: rightSpec?.fuel || "—",
    },
    {
      label: "گیربکس",
      a: leftSpec?.gear || "—",
      b: rightSpec?.gear || "—",
    },
    {
      label: "سیستم رانش",
      a: leftSpec?.drive || "—",
      b: rightSpec?.drive || "—",
    },
    {
      label: "تعداد درب",
      a: leftSpec?.doors ? toFa(leftSpec.doors) : "—",
      b: rightSpec?.doors ? toFa(rightSpec.doors) : "—",
    },
    {
      label: "ظرفیت سرنشین",
      a: leftSpec?.seating ? toFa(leftSpec.seating) : "—",
      b: rightSpec?.seating ? toFa(rightSpec.seating) : "—",
    },
    {
      label: "ابعاد",
      a: leftSpec?.dimensions || "—",
      b: rightSpec?.dimensions || "—",
    },
    {
      label: "فاصله محوری",
      a: leftSpec?.wheelbase ? `${toFa(leftSpec.wheelbase)} میلی‌متر` : "—",
      b: rightSpec?.wheelbase ? `${toFa(rightSpec.wheelbase)} میلی‌متر` : "—",
    },
    {
      label: "وزن تقریبی",
      a: leftSpec?.weight ? `${toFa(leftSpec.weight)} کیلوگرم` : "—",
      b: rightSpec?.weight ? `${toFa(rightSpec.weight)} کیلوگرم` : "—",
    },
    {
      label: "حجم صندوق",
      a: leftSpec?.trunk ? `${toFa(leftSpec.trunk)} لیتر` : "—",
      b: rightSpec?.trunk ? `${toFa(rightSpec.trunk)} لیتر` : "—",
    },
    {
      label: "مصرف ترکیبی",
      a: formatConsumption(leftSpec?.consumption),
      b: formatConsumption(rightSpec?.consumption),
    },
  ];

  const leftFeatures = leftSpec?.features?.slice(0, 8) || [];
  const rightFeatures = rightSpec?.features?.slice(0, 8) || [];

  return (
    <div className="space-y-10">
      <div>
        <h3 className="text-[20px] font-extrabold text-[var(--text)] mb-5 tracking-tight">
          مقایسه مشخصات فنی
        </h3>
        <div className="max-sm:hidden border border-[var(--line)] rounded-2xl overflow-hidden bg-white shadow-[0_4px_24px_rgba(20,23,28,0.04)]">
          <div className="grid grid-cols-3 max-sm:grid-cols-[72px_1fr_1fr] max-sm:text-[12px] bg-gradient-to-l from-[var(--ink)] to-[#2B313B] text-white text-[13.5px] font-bold">
            <div className="px-5 py-4 max-sm:px-1.5 max-sm:py-3 text-center">مشخصات</div>
            <div className="px-5 py-4 max-sm:px-1.5 max-sm:py-3 text-center border-s border-white/10">
              {left.brand} {left.model}
            </div>
            <div className="px-5 py-4 max-sm:px-1.5 max-sm:py-3 text-center border-s border-white/10">
              {right.brand} {right.model}
            </div>
          </div>
          {rows.map((r, i) => (
            <div
              key={r.label}
              className={`grid grid-cols-3 max-sm:grid-cols-[72px_1fr_1fr] max-sm:text-[12.5px] text-[14px] ${
                i % 2 === 0 ? "bg-white" : "bg-[var(--paper)]/70"
              } border-b border-[var(--line)] last:border-0 hover:bg-[var(--green-pale)]/40 transition-colors`}
            >
              <div className="px-5 py-3.5 max-sm:px-1.5 max-sm:py-2.5 text-center text-[var(--muted)] font-medium">
                {r.label}
              </div>
              <div className="px-5 py-3.5 max-sm:px-1.5 max-sm:py-2.5 max-sm:break-words text-center font-semibold text-[var(--text)] border-s border-[var(--line)]">
                {r.a}
              </div>
              <div className="px-5 py-3.5 max-sm:px-1.5 max-sm:py-2.5 max-sm:break-words text-center font-semibold text-[var(--text)] border-s border-[var(--line)]">
                {r.b}
              </div>
            </div>
          ))}
        </div>

        {/* ===== فقط موبایل: عنوان مشخصه بالا، دو مقدار کنار هم ===== */}
        <div className="sm:hidden border border-[var(--line)] rounded-2xl overflow-hidden bg-white shadow-[0_4px_24px_rgba(20,23,28,0.04)]">
          <div className="grid grid-cols-2 bg-gradient-to-l from-[var(--ink)] to-[#2B313B] text-white">
            {[left, right].map((c, i) => (
              <div
                key={i}
                className={`px-2 py-3 text-center min-w-0 ${
                  i === 1 ? "border-s border-white/10" : ""
                }`}
              >
                <div className="text-[11px] text-white/60 truncate">{c.brand}</div>
                <div className="text-[13.5px] font-extrabold leading-snug break-words mt-0.5">
                  {c.model}
                </div>
              </div>
            ))}
          </div>
          {rows.map((r, i) => (
            <div
              key={r.label}
              className={`relative border-b border-[var(--line)] last:border-0 ${
                i % 2 === 0 ? "bg-white" : "bg-[var(--paper)]/70"
              }`}
            >
              <div className="pt-2.5 text-center text-[11.5px] font-medium text-[var(--muted)]">
                {r.label}
              </div>
              <div className="grid grid-cols-2">
                <div className="px-2 pt-1 pb-3 text-center text-[13.5px] font-bold leading-6 text-[var(--text)] break-words min-w-0">
                  {r.a}
                </div>
                <div className="px-2 pt-1 pb-3 text-center text-[13.5px] font-bold leading-6 text-[var(--text)] break-words min-w-0">
                  {r.b}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {(leftFeatures.length > 0 || rightFeatures.length > 0) && (
        <div>
          <h3 className="text-[20px] font-extrabold text-[var(--text)] mb-5">
            امکانات رایج
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-sm:grid-cols-2 max-sm:gap-2.5">
            <div className="border border-[var(--line)] rounded-2xl p-6 max-sm:p-3 bg-white shadow-[0_4px_20px_rgba(20,23,28,0.04)]">
              <div className="text-[15px] max-sm:text-[12.5px] font-bold mb-4 max-sm:mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--green)]" />
                {left.brand} {left.model}
              </div>
              <ul className="space-y-2.5">
                {leftFeatures.length ? (
                  leftFeatures.map((f) => (
                    <li
                      key={f}
                      className="flex items-center gap-2.5 max-sm:gap-1.5 text-[13.5px] max-sm:text-[11.5px] text-[var(--text)]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] shrink-0" />
                      {f}
                    </li>
                  ))
                ) : (
                  <li className="text-[13px] text-[var(--muted)]">—</li>
                )}
              </ul>
            </div>
            <div className="border border-[var(--line)] rounded-2xl p-6 max-sm:p-3 bg-white shadow-[0_4px_20px_rgba(20,23,28,0.04)]">
              <div className="text-[15px] max-sm:text-[12.5px] font-bold mb-4 max-sm:mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--brass)]" />
                {right.brand} {right.model}
              </div>
              <ul className="space-y-2.5">
                {rightFeatures.length ? (
                  rightFeatures.map((f) => (
                    <li
                      key={f}
                      className="flex items-center gap-2.5 max-sm:gap-1.5 text-[13.5px] max-sm:text-[11.5px] text-[var(--text)]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--brass)] shrink-0" />
                      {f}
                    </li>
                  ))
                ) : (
                  <li className="text-[13px] text-[var(--muted)]">—</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** فقط برای تشخیص موبایل (زیر ۶۴۰px) — دسکتاپ را تغییر نمی‌دهد */
function useIsMobile(max = 639) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${max}px)`);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [max]);
  return m;
}

/** فلش با جهت مشخص (SVG) — کاراکترهای ‹ › در RTL آینه می‌شوند */
function ChevronIcon({
  dir,
  className = "",
}: {
  dir: "left" | "right";
  className?: string;
}) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path
        d={dir === "left" ? "M15 5.5L8.5 12L15 18.5" : "M9 5.5L15.5 12L9 18.5"}
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** لوگوها: public/brand-icons/{فایل} — کلید = id برند در brandCatalog */
const BRAND_LOGO_FILES: Record<string, string> = {
  audi: "audi-logo-2016.png",
  bmw: "bmw-logo-2020-1.png",
  byd: "byd-logo-2022.png",
  cadillac: "cadillac-logo-2021.png",
  chevrolet: "chevrolet-logo-2013.png",
  ford: "ford-logo-2017.png",
  genesis: "genesis-logo-2020.png",
  honda: "honda-logo-2000-3d.png",
  hyundai: "hyundai-logo-2011.png",
  infiniti: "infiniti-logo-2023.png",
  jeep: "jeep-logo-1993.png",
  kia: "kia-logo-2021.png",
  landrover: "landrover.png",
  lexus: "lexus-logo-1989.png",
  mazda: "mazda-logo-2018.v.png",
  mercedes: "mercedes-benz-logo-2011.png",
  mg: "mg-logo-2021.png",
  mitsubishi: "mitsubishi-logo-1985.png",
  nissan: "nissan-logo-2020.png",
  porsche: "porsche-logo-2014.png",
  toyota: "toyota-logo-2020.png",
  volkswagen: "volkswagen-logo-2019.png",
  volvo: "volvo-logo-2021.png",
};

function BrandLogo({
  brand,
  compact = false,
}: {
  brand: { id: string; name: string };
  compact?: boolean;
}) {
  const file = BRAND_LOGO_FILES[brand.id] || `${brand.id}.png`;
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${
        compact ? "h-7 w-7" : "h-10 w-10"
      }`}
    >
      {failed ? (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--paper)] text-[11px] font-bold text-[var(--muted)]">
          {brand.name.charAt(0)}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/brand-icons/${encodeURIComponent(file)}`}
          alt=""
          className="max-h-full max-w-full object-contain"
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

/** شیت تمام‌صفحه برای انتخاب برند ← مدل — فقط موبایل */
function MobilePickerSheet({
  label,
  onPick,
  onClose,
}: {
  label: string;
  onPick: (brand: string, model: string) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(false);
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
    };
  }, []);

  const close = () => {
    setShown(false);
    window.setTimeout(onClose, 250);
  };

  const needle = q.trim().toLowerCase();
  const match = (t: string) => !needle || t.toLowerCase().includes(needle);

  const brandList = FAMOUS_BRANDS.filter((b) => match(b.name));
  // در مرحله برند، جستجو روی مدل‌ها هم کار می‌کند
  const modelHits = needle && !brand
    ? FAMOUS_BRANDS.flatMap((b) =>
        modelsFor(b.name)
          .filter((m) => m.toLowerCase().includes(needle))
          .map((m) => ({ brand: b.name, model: m }))
      )
    : [];
  const modelList = brand ? modelsFor(brand).filter(match) : [];

  const goBack = () => {
    if (brand) {
      setBrand("");
      setQ("");
    } else {
      close();
    }
  };

  return (
    <div className="fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-label={label}>
      <div
        className={`absolute inset-0 flex flex-col bg-white transition-transform duration-300 ease-out ${
          shown ? "translate-y-0" : "translate-y-full"
        }`}
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {/* هدر: فلش برگشت (راست) · عنوان · بستن (چپ) */}
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--line)] px-4">
          <button
            type="button"
            onClick={goBack}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)] active:bg-[var(--paper)]"
            aria-label="بازگشت"
          >
            <ChevronIcon dir="right" />
          </button>
          <div className="min-w-0 flex-1 truncate text-[16px] font-extrabold text-[var(--text)]">
            {brand || "برند و مدل"}
          </div>
          <button
            type="button"
            onClick={close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[22px] leading-none text-[var(--muted)] active:bg-[var(--paper)]"
            aria-label="بستن"
          >
            ×
          </button>
        </div>

        {/* جستجو */}
        <div className="shrink-0 px-4 py-3">
          <div className="relative">
            <svg
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
            >
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={brand ? "جستجوی مدل..." : "جستجوی برند یا مدل..."}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] py-3 ps-10 pe-3.5 text-[14px] outline-none focus:border-[var(--green)]"
            />
          </div>
        </div>

        {/* لیست */}
        <div className="flex-1 overflow-y-auto overscroll-contain pb-3">
          {!brand ? (
            <>
              {brandList.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBrand(b.name);
                    setQ("");
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-right active:bg-[var(--green-pale)]"
                >
                  <BrandLogo brand={b} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--text)]">
                    {b.name}
                  </span>
                  <ChevronIcon dir="left" className="shrink-0 text-[var(--muted)]" />
                </button>
              ))}
              {modelHits.map((h) => (
                <button
                  key={`${h.brand}-${h.model}`}
                  type="button"
                  onClick={() => onPick(h.brand, h.model)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-right active:bg-[var(--green-pale)]"
                >
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--text)]">
                    <span className="font-medium text-[var(--muted)]">{h.brand}</span>
                    <span className="mx-1.5 opacity-40">·</span>
                    {h.model}
                  </span>
                  <ChevronIcon dir="left" className="shrink-0 text-[var(--muted)]" />
                </button>
              ))}
              {brandList.length === 0 && modelHits.length === 0 && (
                <p className="py-12 text-center text-[13px] text-[var(--muted)]">
                  نتیجه‌ای پیدا نشد
                </p>
              )}
            </>
          ) : modelList.length === 0 ? (
            <p className="py-12 text-center text-[13px] text-[var(--muted)]">
              مدلی پیدا نشد
            </p>
          ) : (
            modelList.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onPick(brand, m)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-right active:bg-[var(--green-pale)]"
              >
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--text)]">
                  {m}
                </span>
                <ChevronIcon dir="left" className="shrink-0 text-[var(--muted)]" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function AddSlot({
  car,
  onChange,
  onClear,
  label,
  side,
}: {
  car: SlotCar;
  onChange: (c: SlotCar) => void;
  onClear: () => void;
  label: string;
  side: "left" | "right";
}) {
  const [picking, setPicking] = useState(false);
  const [pickBrand, setPickBrand] = useState("");
  const [trimOpen, setTrimOpen] = useState(false);
  const isMobile = useIsMobile();
  const models = modelsFor(car.brand || pickBrand);
  const trimsRaw =
    car.brand && car.model ? getTrimsForModel(car.brand, car.model) : [];
  const trims = trimsRaw.length > 0 ? trimsRaw : FALLBACK_TRIMS;
  const filled = Boolean(car.brand && car.model);
  const accent = side === "left" ? "var(--green)" : "var(--brass)";
  const pickModels = modelsFor(pickBrand);

  const emptyCard = (
      <button
        type="button"
        onClick={() => setPicking(true)}
        className="group w-full min-h-[300px] md:min-h-[340px] rounded-[20px] border-2 border-dashed border-[var(--line)] bg-white hover:border-[var(--brass)] hover:bg-[var(--brass-pale)]/30 transition-all duration-300 flex flex-col items-center justify-center gap-5 px-6 max-sm:min-h-[190px] max-sm:gap-3 max-sm:px-2"
      >
        <div
          className="w-[72px] h-[72px] max-sm:w-14 max-sm:h-14 max-sm:text-[28px] rounded-full border-2 border-dashed flex items-center justify-center text-[36px] font-light transition-all duration-300 group-hover:scale-110 group-hover:border-solid"
          style={{ borderColor: accent, color: accent }}
        >
          +
        </div>
        <div className="text-center">
          <div className="text-[16px] max-sm:text-[14px] font-bold text-[var(--text)]">{label}</div>
          <div className="text-[13px] max-sm:text-[11.5px] text-[var(--muted)] mt-1.5">
            برند و مدل را انتخاب کنید
          </div>
        </div>
      </button>
  );

  if (!filled && picking && isMobile) {
    return (
      <>
        {emptyCard}
        <MobilePickerSheet
          label={label}
          onPick={(b, m) => {
            onChange({ brand: b, model: m, year: COMPARE_YEAR, trim: "" });
            setPicking(false);
            setPickBrand("");
          }}
          onClose={() => {
            setPicking(false);
            setPickBrand("");
          }}
        />
      </>
    );
  }

  if (!filled && picking) {
    return (
      <div className="relative w-full min-h-[300px] md:min-h-[340px] rounded-[20px] border border-[var(--line)] bg-white shadow-[0_8px_32px_rgba(20,23,28,0.06)] p-4 md:p-5 flex flex-col gap-3 max-sm:p-2.5 max-sm:min-h-[280px]">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[14px] font-bold text-[var(--text)]">{label}</div>
          <button
            type="button"
            onClick={() => {
              setPicking(false);
              setPickBrand("");
            }}
            className="w-8 h-8 rounded-full bg-[var(--paper)] text-[var(--muted)] hover:text-[var(--text)] text-lg leading-none"
            aria-label="بستن"
          >
            ×
          </button>
        </div>

        {!pickBrand ? (
          <div className="flex-1 overflow-y-auto max-h-[280px] space-y-1 pr-0.5">
            <div className="text-[12px] text-[var(--muted)] font-medium mb-2 px-1">
              انتخاب برند
            </div>
            {FAMOUS_BRANDS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setPickBrand(b.name)}
                className="w-full flex items-center gap-3 text-right px-3.5 py-2 rounded-xl text-[13.5px] max-sm:px-2.5 max-sm:text-[12.5px] font-semibold text-[var(--text)] hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors"
              >
                <BrandLogo brand={b} compact />
                <span>{b.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto max-h-[280px] space-y-1 pr-0.5">
            <button
              type="button"
              onClick={() => setPickBrand("")}
              className="text-[12.5px] font-semibold text-[var(--green)] hover:underline mb-2 px-1"
            >
              ‹ بازگشت به برندها · {pickBrand}
            </button>
            <div className="text-[12px] text-[var(--muted)] font-medium mb-2 px-1">
              انتخاب مدل
            </div>
            {pickModels.length === 0 ? (
              <p className="text-[13px] text-[var(--muted)] px-1 py-4">
                مدلی برای این برند ثبت نشده
              </p>
            ) : (
              pickModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onChange({
                      brand: pickBrand,
                      model: m,
                      year: COMPARE_YEAR,
                      trim: "",
                    });
                    setPicking(false);
                    setPickBrand("");
                  }}
                  className="w-full text-right px-3.5 py-2.5 rounded-xl text-[13.5px] max-sm:px-2.5 max-sm:text-[12.5px] font-semibold text-[var(--text)] hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors"
                >
                  <span className="text-[var(--muted)] font-medium max-sm:hidden">{pickBrand}</span>
                  <span className="mx-1.5 opacity-40 max-sm:hidden">·</span>
                  {m}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  if (!filled) return emptyCard;

  return (
    <div className="relative w-full min-h-[380px] md:min-h-[420px] max-sm:min-h-0 rounded-[22px] border border-[var(--line)] bg-white shadow-[0_10px_36px_rgba(20,23,28,0.08)] hover:shadow-[0_14px_44px_rgba(20,23,28,0.11)] transition-shadow duration-300 flex flex-col overflow-visible">
      <button
        type="button"
        onClick={onClear}
        className="absolute top-3.5 start-3.5 max-sm:top-2 max-sm:start-2 max-sm:w-7 max-sm:h-7 max-sm:text-base z-20 w-9 h-9 rounded-full bg-white/90 text-[var(--red-text)] border border-[var(--line)] hover:bg-[var(--red-pale)] text-lg leading-none transition-colors font-medium shadow-sm"
        aria-label="حذف"
      >
        ×
      </button>

      {/* قاب یکپارچه عکس + متن با گرادیان گرم هماهنگ با تم */}
      <div
        className="m-4 mb-5 max-sm:m-1.5 max-sm:mb-2 rounded-[18px] overflow-visible flex flex-col flex-1"
        style={{
          background:
            "linear-gradient(165deg, #e9efeb 0%, #f3f5f2 38%, #fafaf8 72%, #ffffff 100%)",
        }}
      >
        <div className="relative px-3 pt-5 pb-1 max-sm:px-0 max-sm:pt-7">
          <CarPhotoSimple
            key={`${car.brand}__${car.model}`}
            brand={car.brand}
            model={car.model}
            className="h-[210px] md:h-[240px] max-sm:h-[120px] bg-transparent"
          />
        </div>

        <div className="px-5 pb-5 pt-3 flex flex-col items-start gap-2.5 text-right mt-auto max-sm:px-2.5 max-sm:pb-3 max-sm:pt-2 max-sm:gap-2">
          <div className="text-[17px] md:text-[18px] max-sm:text-[13px] font-extrabold text-[var(--text)] leading-snug tracking-tight">
            <span>{car.brand}</span>{" "}
            <span className="tracking-wide" dir="ltr">
              {modelEnDisplay(car.model)}
            </span>
          </div>

          {/* چیپ تریم آبی */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setTrimOpen((o) => !o);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] hover:bg-[#dbeafe] hover:border-[#93c5fd] px-3 py-1.5 text-[12.5px] max-sm:px-2.5 max-sm:text-[11.5px] font-semibold text-[#1d4ed8] transition-colors shadow-[0_1px_2px_rgba(37,99,235,0.06)]"
            >
              <span>{car.trim || "انتخاب تریم"}</span>
              <span className="text-[9px] opacity-70 leading-none">
                {trimOpen ? "▴" : "▾"}
              </span>
            </button>
            {trimOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setTrimOpen(false)}
                />
                <div className="absolute top-full start-0 mt-2 z-[60] min-w-[180px] max-sm:min-w-0 max-sm:w-[calc((100vw-50px)/2-20px)] max-h-[230px] overflow-y-auto rounded-2xl border border-[var(--line)] bg-white shadow-[0_12px_32px_rgba(20,23,28,0.14)] py-1.5">
                  {trims.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-[12.5px] text-[var(--muted)]">
                      تریمی ثبت نشده
                    </div>
                  ) : (
                    trims.map((tr) => (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => {
                          onChange({
                            ...car,
                            year: COMPARE_YEAR,
                            trim: tr,
                          });
                          setTrimOpen(false);
                        }}
                        className={`w-full text-right px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                          car.trim === tr
                            ? "bg-[#eff6ff] text-[#1d4ed8]"
                            : "text-[var(--text)] hover:bg-[var(--paper)]"
                        }`}
                      >
                        {tr}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}





/** تصویر کوچک برای کارت‌های مقایسه‌های پیشنهادی */
function PairCarThumb({
  brand,
  model,
}: {
  brand: string;
  model: string;
}) {
  const src = getCarPhotoUrl(brand, model, 29);
  const [failed, setFailed] = useState(false);

  return (
    <div
      key={`thumb-${brand}-${model}`}
      className="relative h-[118px] md:h-[132px] max-sm:h-[96px] flex items-center justify-center overflow-hidden"
      style={{
        background: "linear-gradient(165deg, #F7F8FA 0%, #E8ECF0 100%)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`${brand} ${model}`}
        className="w-[88%] max-w-[150px] h-[88%] object-contain object-center select-none pointer-events-none transition-transform duration-300 group-hover:scale-105 drop-shadow-[0_4px_12px_rgba(0,0,0,0.18)]"
        style={{ display: failed ? "none" : "block" }}
        draggable={false}
        loading="lazy"
        decoding="async"
        onLoad={() => setFailed(false)}
        onError={() => setFailed(true)}
      />
      {failed && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: "linear-gradient(165deg, #2B313B 0%, #14171C 88%)",
          }}
        >
          <Silhouette className="w-[80%] max-w-[136px] opacity-95 transition-transform duration-300 group-hover:scale-105" />
        </div>
      )}
    </div>
  );
}

function PairCard({
  pair,
  onPick,
}: {
  pair: PopularPair;
  onPick: (p: PopularPair) => void;
}) {
  return (
    <article className="group snap-start shrink-0 w-[300px] md:w-[328px] max-sm:w-[calc(100vw-80px)] max-sm:max-w-[300px] bg-white border border-[var(--line)] rounded-[22px] p-4 max-sm:p-3 flex flex-col gap-3.5 max-sm:gap-3 shadow-[0_6px_24px_rgba(20,23,28,0.06)] hover:shadow-[0_18px_48px_rgba(20,23,28,0.14)] hover:-translate-y-1 transition-all duration-300">
      <div className="relative rounded-[18px] overflow-hidden">
        <div className="grid grid-cols-2">
          <PairCarThumb
            key={`L-${pair.left.brand}-${pair.left.model}`}
            brand={pair.left.brand}
            model={pair.left.model}
          />
          <div className="border-s border-black/8">
            <PairCarThumb
              key={`R-${pair.right.brand}-${pair.right.model}`}
              brand={pair.right.brand}
              model={pair.right.model}
            />
          </div>
        </div>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <span className="flex items-center justify-center w-10 h-10 max-sm:w-9 max-sm:h-9 rounded-full bg-white text-[11px] font-extrabold tracking-[0.14em] text-[var(--ink)] shadow-[0_4px_16px_rgba(0,0,0,0.22)] ring-2 ring-white/80">
            VS
          </span>
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-t from-black/10 via-transparent to-transparent" />
      </div>

      <div className="grid grid-cols-2 gap-2 px-1">
        <div className="text-center min-w-0">
          <div className="text-[12px] text-[var(--muted)] truncate">{pair.left.brand}</div>
          <div className="text-[14px] font-extrabold text-[var(--text)] truncate mt-0.5 leading-snug">
            {pair.left.model}
          </div>
        </div>
        <div className="text-center min-w-0">
          <div className="text-[12px] text-[var(--muted)] truncate">{pair.right.brand}</div>
          <div className="text-[14px] font-extrabold text-[var(--text)] truncate mt-0.5 leading-snug">
            {pair.right.model}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onPick(pair)}
        className="mt-auto block w-full text-center text-[13.5px] font-bold text-white bg-[var(--green)] rounded-full py-3 max-sm:py-2.5 shadow-[0_6px_18px_rgba(14,64,52,0.28)] hover:bg-[var(--green-light)] hover:shadow-[0_8px_22px_rgba(14,64,52,0.35)] transition-all"
      >
        مقایسه
      </button>
    </article>
  );
}

function CarouselRow({
  pairs,
  onPick,
}: {
  pairs: PopularPair[];
  onPick: (p: PopularPair) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({
      left: -Math.min(360, el.clientWidth * 0.85) * dir,
      behavior: "smooth",
    });
  };

  if (!pairs.length) {
    return (
      <p className="text-[14px] text-[var(--muted)] py-10 text-center">
        برای این دسته مقایسه‌ای ثبت نشده است
      </p>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => scrollBy(-1)}
        className="absolute start-0 top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-md text-[var(--muted)] hidden md:flex items-center justify-center hover:text-[var(--text)] hover:border-[var(--text)] text-xl transition-colors"
        aria-label="قبلی"
      >
        ‹
      </button>
      <button
        type="button"
        onClick={() => scrollBy(1)}
        className="absolute end-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-10 w-11 h-11 rounded-full bg-white border border-[var(--line)] shadow-md text-[var(--muted)] hidden md:flex items-center justify-center hover:text-[var(--text)] hover:border-[var(--text)] text-xl transition-colors"
        aria-label="بعدی"
      >
        ›
      </button>
      <div
        ref={ref}
        className="flex gap-5 max-sm:gap-3 overflow-x-auto pb-3 scrollbar-hide snap-x snap-mandatory max-sm:-mx-5 max-sm:px-5 max-sm:scroll-px-5"
        style={{ scrollbarWidth: "none" }}
      >
        {pairs.map((p) => (
          <PairCard key={p.id} pair={p} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

const COMPARE_DRAFT_KEY = "freezzle_compare_draft";
const COMPARE_PENDING_KEY = "freezzle_compare_pending";

function loadCompareDraft(): { a: SlotCar; b: SlotCar } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(COMPARE_DRAFT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { a?: SlotCar; b?: SlotCar };
    if (!data?.a || !data?.b) return null;
    return { a: data.a, b: data.b };
  } catch {
    return null;
  }
}

/** جفت از صفحه اصلی — یک‌بار مصرف تا history درست ساخته شود */
function consumePendingCompare(): {
  la: string;
  lm: string;
  ra: string;
  rm: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(COMPARE_PENDING_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(COMPARE_PENDING_KEY);
    const data = JSON.parse(raw) as {
      la?: string;
      lm?: string;
      ra?: string;
      rm?: string;
    };
    if (!data.la || !data.lm || !data.ra || !data.rm) return null;
    return {
      la: data.la,
      lm: data.lm,
      ra: data.ra,
      rm: data.rm,
    };
  } catch {
    return null;
  }
}

function saveCompareDraft(a: SlotCar, b: SlotCar) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(COMPARE_DRAFT_KEY, JSON.stringify({ a, b }));
  } catch {
    /* ignore */
  }
}

function clearCompareDraft() {
  try {
    sessionStorage.removeItem(COMPARE_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export default function ComparePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [slotA, setSlotA] = useState<SlotCar>({ ...EMPTY });
  const [slotB, setSlotB] = useState<SlotCar>({ ...EMPTY });
  const [showResult, setShowResult] = useState(false);
  const hydratedRef = useRef(false);
  const [compareBanners, setCompareBanners] = useState<Banner[]>([]);

  /** بنر جایگاه «صفحه مقایسه» از ادمین — منطقه همه مناطق */
  useEffect(() => {
    function load() {
      try {
        setCompareBanners(getActiveBanners("compare", "All"));
      } catch {
        setCompareBanners([]);
      }
    }
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "freezzle_ad_banners") load();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", load);
    };
  }, []);

  const laParam = searchParams.get("la");
  const lmParam = searchParams.get("lm");
  const raParam = searchParams.get("ra");
  const rmParam = searchParams.get("rm");

  // همگام با URL + pending از صفحه اصلی + draft بعد از Back
  // وابستگی‌ها همیشه ۴ رشته ثابت — نه searchParams object (جلوگیری از خطای size)
  useEffect(() => {
    const la = laParam;
    const lm = lmParam;
    const ra = raParam;
    const rm = rmParam;

    // از صفحه اصلی آمده: اول /compare بعد push نتیجه → Back به فرم مقایسه می‌ماند
    if (!la && !lm && !ra && !rm) {
      const pending = consumePendingCompare();
      if (pending) {
        const a = {
          brand: pending.la,
          model: pending.lm,
          year: COMPARE_YEAR,
          trim: "",
        };
        const b = {
          brand: pending.ra,
          model: pending.rm,
          year: COMPARE_YEAR,
          trim: "",
        };
        setSlotA(a);
        setSlotB(b);
        setShowResult(true);
        saveCompareDraft(a, b);
        const params = new URLSearchParams({
          la: pending.la,
          lm: pending.lm,
          ra: pending.ra,
          rm: pending.rm,
        });
        router.push(`/compare?${params.toString()}`, { scroll: false });
        hydratedRef.current = true;
        return;
      }
    }

    if (la && lm && ra && rm) {
      const a = {
        brand: la,
        model: lm,
        year: COMPARE_YEAR,
        trim: "",
      };
      const b = {
        brand: ra,
        model: rm,
        year: COMPARE_YEAR,
        trim: "",
      };
      setSlotA(a);
      setSlotB(b);
      setShowResult(true);
      saveCompareDraft(a, b);
    } else {
      // بدون پارامتر → فقط فرم؛ انتخاب‌ها از draft
      setShowResult(false);
      const draft = loadCompareDraft();
      if (draft) {
        setSlotA(draft.a);
        setSlotB(draft.b);
      } else if (!hydratedRef.current) {
        setSlotA({ ...EMPTY });
        setSlotB({ ...EMPTY });
      }
    }
    hydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- router پایدار است؛ فقط پارامترهای URL
  }, [laParam, lmParam, raParam, rmParam]);

  const pushCompareUrl = useCallback(
    (a: SlotCar, b: SlotCar) => {
      saveCompareDraft(a, b);
      if (!a.brand || !a.model || !b.brand || !b.model) {
        router.push("/compare", { scroll: false });
        return;
      }
      const params = new URLSearchParams();
      params.set("la", a.brand);
      params.set("lm", a.model);
      params.set("ra", b.brand);
      params.set("rm", b.model);
      router.push(`/compare?${params.toString()}`, { scroll: false });
    },
    [router]
  );

  // هر تغییر انتخاب را در draft نگه دار (برای Back بعد از mount مجدد)
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (slotA.brand || slotA.model || slotB.brand || slotB.model) {
      saveCompareDraft(slotA, slotB);
    }
  }, [slotA, slotB]);

  const canCompare = Boolean(
    slotA.brand && slotA.model && slotB.brand && slotB.model
  );

  const leftSpec = useMemo(() => {
    if (!slotA.brand || !slotA.model) return null;
    const yearNum = slotA.year ? parseInt(String(slotA.year), 10) : undefined;
    const year = yearNum && !Number.isNaN(yearNum) ? yearNum : undefined;
    // با تریم و سال → واریانت درست (مثلاً G80 3.5T = ۶ سیلندر)
    const filled = getAutoFillFromDb(slotA.brand, slotA.model, slotA.trim || undefined, year);
    if (filled && (filled.engine || filled.cylinders)) {
      return filled as CarSpec;
    }
    return getCarSpec(slotA.brand, slotA.model, year);
  }, [slotA.brand, slotA.model, slotA.trim, slotA.year]);

  const rightSpec = useMemo(() => {
    if (!slotB.brand || !slotB.model) return null;
    const yearNum = slotB.year ? parseInt(String(slotB.year), 10) : undefined;
    const year = yearNum && !Number.isNaN(yearNum) ? yearNum : undefined;
    const filled = getAutoFillFromDb(slotB.brand, slotB.model, slotB.trim || undefined, year);
    if (filled && (filled.engine || filled.cylinders)) {
      return filled as CarSpec;
    }
    return getCarSpec(slotB.brand, slotB.model, year);
  }, [slotB.brand, slotB.model, slotB.trim, slotB.year]);

  const applyPair = useCallback(
    (p: PopularPair) => {
      const a = {
        brand: p.left.brand,
        model: p.left.model,
        year: COMPARE_YEAR,
        trim: "",
      };
      const b = {
        brand: p.right.brand,
        model: p.right.model,
        year: COMPARE_YEAR,
        trim: "",
      };
      setSlotA(a);
      setSlotB(b);
      setShowResult(true);
      pushCompareUrl(a, b);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [pushCompareUrl]
  );

  const runCompare = () => {
    if (!canCompare) return;
    setShowResult(true);
    pushCompareUrl(slotA, slotB);
    requestAnimationFrame(() => {
      document
        .getElementById("compare-result")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <Header />

      <main className="max-w-[1120px] mx-auto px-5 md:px-8 pt-8 pb-20">
        {/* Breadcrumb */}
        <div className="flex items-center justify-start gap-1.5 text-[13px] text-[var(--muted)] mb-6 flex-wrap">
          <Link
            href="/"
            className="text-[var(--green)] font-medium hover:underline"
          >
            خانه
          </Link>
          <span className="opacity-40">›</span>
          <span className="text-[var(--text)] font-medium">مقایسه خودرو</span>
        </div>

        {/* Hero title */}
        <div className="text-center max-w-xl mx-auto mb-10">
          <h1 className="text-[28px] md:text-[34px] font-extrabold text-[var(--text)] tracking-tight leading-tight">
            مقایسه خودرو
          </h1>
          <p className="mt-3 text-[15px] text-[var(--muted)] leading-8">
            دو مدل از برندهای معروف را کنار هم بگذارید و مشخصات فنی را با هم
            مقایسه کنید.
          </p>
        </div>

        {/* Two slots + VS */}
        <section className="relative max-w-[880px] mx-auto">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:gap-6 items-stretch">
            <AddSlot
              car={slotA}
              onChange={setSlotA}
              onClear={() => {
                const nextA = { ...EMPTY };
                setSlotA(nextA);
                setShowResult(false);
                saveCompareDraft(nextA, slotB);
                if (!slotB.brand && !slotB.model) clearCompareDraft();
                router.push("/compare", { scroll: false });
              }}
              label="خودروی اول"
              side="left"
            />
            <AddSlot
              car={slotB}
              onChange={setSlotB}
              onClear={() => {
                const nextB = { ...EMPTY };
                setSlotB(nextB);
                setShowResult(false);
                saveCompareDraft(slotA, nextB);
                if (!slotA.brand && !slotA.model) clearCompareDraft();
                router.push("/compare", { scroll: false });
              }}
              label="خودروی دوم"
              side="right"
            />
          </div>

          <div className="mt-9 flex justify-center">
            <button
              type="button"
              disabled={!canCompare}
              onClick={runCompare}
              className={`min-w-[260px] px-12 py-4 rounded-2xl text-[16px] font-extrabold transition-all duration-300 ${
                canCompare
                  ? "bg-[var(--green)] text-white hover:bg-[var(--green-light)] shadow-[0_10px_28px_rgba(15,118,90,0.35)] hover:shadow-[0_14px_32px_rgba(15,118,90,0.4)] hover:-translate-y-0.5"
                  : "bg-[var(--line)] text-[var(--muted)] cursor-not-allowed"
              }`}
            >
              مقایسه خودروها
            </button>
          </div>
        </section>

        {/* Result */}
        {showResult && canCompare && (
          <section
            id="compare-result"
            className="mt-16 pt-12 border-t border-[var(--line)]"
          >
            <div className="text-center mb-10">
              <h2 className="text-[22px] md:text-[26px] max-sm:text-[16px] max-sm:leading-8 font-extrabold text-[var(--text)] tracking-tight">
                {slotA.brand}{" "}
                <span dir="ltr">{modelEnDisplay(slotA.model)}</span><span className="max-sm:hidden"> {toFa(COMPARE_YEAR)}</span>
                <span className="mx-3 max-sm:mx-1.5 text-[var(--muted)] font-bold text-[18px] max-sm:text-[13px]">
                  در برابر
                </span>
                {slotB.brand}{" "}
                <span dir="ltr">{modelEnDisplay(slotB.model)}</span><span className="max-sm:hidden"> {toFa(COMPARE_YEAR)}</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-12 max-w-[880px] mx-auto max-sm:grid-cols-2 max-sm:gap-2.5 max-sm:mb-8">
              {([slotA, slotB] as const).map((c, i) => (
                <div
                  key={i}
                  className="border border-[var(--line)] rounded-[20px] bg-white overflow-hidden shadow-[0_6px_24px_rgba(20,23,28,0.05)] flex flex-col"
                >
                  <div className="p-4 pb-2 bg-white max-sm:p-2">
                    <CarPhotoGallery
                      brand={c.brand}
                      model={c.model}
                      className="h-[200px] md:h-[240px] max-sm:h-[120px] bg-[#f4f5f7]"
                    />
                  </div>
                  <div className="px-5 pb-5 pt-1 flex flex-col items-center gap-1.5 text-center max-sm:px-2 max-sm:pb-3">
                    <div className="text-[17px] md:text-[18px] max-sm:text-[13px] font-extrabold text-[var(--text)] leading-snug">
                      <span>{c.brand}</span>{" "}
                      <span className="tracking-wide" dir="ltr">
                        {modelEnDisplay(c.model)}
                      </span>
                    </div>
                    <div className="text-[13px] text-[var(--muted)]">
                      مدل {toFa(COMPARE_YEAR)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <SpecTable
              left={slotA}
              right={slotB}
              leftSpec={leftSpec}
              rightSpec={rightSpec}
            />

            <div className="mt-10 max-w-[880px] mx-auto space-y-4">
              {compareBanners.length > 0 ? (
                compareBanners.map((b) => (
                  <AdBanner key={b.id} banner={b} variant={1} />
                ))
              ) : (
                <AdBanner
                  variant={1}
                  banner={{
                    id: "sys-fallback-1",
                    title: "سفارش خودرو از امارات",
                    subtitle:
                      "تحویل در مناطق آزاد با گارانتی و مشخصات خلیجی",
                    cta: "شروع سفارش",
                    image: "",
                    link: "/order",
                    placement: "compare",
                    zone: "All",
                    type: "text",
                    active: true,
                    order: 1,
                    clicks: 0,
                    impressions: 0,
                    isSystem: true,
                  }}
                />
              )}
            </div>
          </section>
        )}
        {/* Featured */}
        <section className="mt-14">
          <h2 className="text-[22px] font-extrabold text-[var(--text)] mb-6 tracking-tight">
            مقایسه‌های پیشنهادی
          </h2>
          <CarouselRow pairs={FEATURED} onPick={applyPair} />
        </section>
      </main>

      <Footer />
    </div>
  );
}
