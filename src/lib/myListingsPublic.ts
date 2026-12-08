/**
 * تبدیل آگهی‌های ثبت‌شده کاربر به فرمت قابل‌نمایش در صفحه اصلی / جستجو
 * این فایل را در src/lib/myListingsPublic.ts قرار دهید.
 *
 * با پنل جدا per-شماره/نمایشگاه، آگهی‌ها در کلیدهای
 * freezzle_my_listings__u_09... و freezzle_my_listings__dealer_...
 * ذخیره می‌شوند — اینجا همه scopeها خوانده می‌شوند.
 */

import type { Listing } from "@/lib/listings";
import { compareForFeed } from "@/lib/listingRank";

const MY_LISTINGS_KEY = "freezzle_my_listings";

type MyListingRaw = {
  id: string;
  status: string;
  title?: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  priceCurrency?: string;
  priceOriginal?: number;
  km: number;
  cityLabel: string;
  zoneId?: string;
  bodyType?: string;
  premium?: boolean;
  vip?: boolean;
  verified?: boolean;
  images?: string[];
  description?: string;
  plateNo?: string;
  plateType?: "permanent" | "temporary" | "none";
  regional?: string;
  bodyCondition?: string;
  features?: string[];
  address?: string;
  /** شماره تماس فروشنده (اجباری هنگام ثبت) */
  phone?: string;
  mobile?: string;
  sellerPhone?: string;
  contactPhone?: string;
  /** زمان ثبت / انتشار آگهی */
  createdAt?: string;
  postedAt?: string;
  savedAt?: string;
  publishedAt?: string;
  publishPack?: "silver" | "gold" | "diamond";
  lastBumpAt?: string;
  bumpCount?: number;
  packStartedAt?: string;
  /** مشخصات ثبت‌شده توسط کاربر */
  fuel?: string;
  gear?: string;
  color?: string;
  trim?: string;
  engine?: string;
  cylinders?: string;
  hp?: string;
  torque?: string;
  drive?: string;
  doors?: string;
  seating?: string;
  /** چت داخل‌سایت با خریدار — false = غیرفعال */
  chatEnabled?: boolean;
  /** @deprecated سازگاری با دادهٔ قدیمی */
  whatsapp?: boolean;
};

/** ساخت brandId ساده از نام برند فارسی */
function brandToId(brand: string): string {
  const map: Record<string, string> = {
    "مرسدس بنز": "mercedes",
    "مرسدس‌بنز": "mercedes",
    "بی‌ام‌و": "bmw",
    "تویوتا": "toyota",
    "نیسان": "nissan",
    "هیوندای": "hyundai",
    "کیا": "kia",
    "پژو": "peugeot",
    "لکسوس": "lexus",
    "هوندا": "honda",
    "سوزوکی": "suzuki",
    "فولکس‌واگن": "volkswagen",
    "آئودی": "audi",
    "چری": "chery",
    "پورشه": "porsche",
    "ام‌جی": "mg",
    "رنو": "renault",
    "مزدا": "mazda",
    "میتسوبیشی": "mitsubishi",
    "فورد": "ford",
    "جیپ": "jeep",
    "هاوال": "haval",
    "لندروور": "landrover",
    "جیلی": "geely",
    "شورولت": "chevrolet",
    "بی‌وای‌دی": "byd",
    "ولوو": "volvo",
    "جنسیس": "genesis",
    "چانگان": "changan",
    "اینفینیتی": "infiniti",
    "جک": "jac",
    "فیات": "fiat",
    "اشکودا": "skoda",
    "سوبارو": "subaru",
    "سیتروئن": "citroen",
    "گریت‌وال": "greatwall",
    "مینی": "mini",
    "جگوار": "jaguar",
    "اپل": "opel",
    "دوج": "dodge",
    "سانگ‌یانگ": "ssangyong",
    "تسلا": "tesla",
    "کادیلاک": "cadillac",
    "لینکلن": "lincoln",
    "آکورا": "acura",
    "فراری": "ferrari",
    "لامبورگینی": "lamborghini",
    "بنتلی": "bentley",
    "رولز رویس": "rollsroyce",
    "رولزرویس": "rollsroyce",
    "مازراتی": "maserati",
    "میباخ": "maybach",
    "مک‌لارن": "mclaren",
    "مکلارن": "mclaren",
    "استون مارتین": "astonmartin",
    "جی‌ام‌سی": "gmc",
    "جی ام سی": "gmc",
    "ایسوزو": "isuzu",
  };
  if (map[brand]) return map[brand];
  return brand.replace(/\s+/g, "").toLowerCase() || "other";
}

function zoneToCitySlug(zoneId?: string, cityLabel?: string): string {
  if (zoneId && zoneId !== "other") return zoneId;
  const label = (cityLabel || "").trim();
  const map: Record<string, string> = {
    قشم: "qeshm",
    کیش: "kish",
    اروند: "arvand",
    ماکو: "maku",
    ارس: "aras",
    انزلی: "anzali",
    چابهار: "chabahar",
    مازندران: "mazandaran",
    اینچه‌برون: "incheborun",
    بوشهر: "bushehr",
    "قصر شیرین": "qasreshirin",
  };
  return map[label] || label || "other";
}

type MyListingRawWithMeta = MyListingRaw & {
  _isDealer?: boolean;
  _dealerUsername?: string;
};

/** خواندن همهٔ آگهی‌ها از همه scopeها + کلید قدیمی */
function readAllMyListingRaws(): MyListingRawWithMeta[] {
  if (typeof window === "undefined") return [];
  const byId = new Map<string, MyListingRawWithMeta>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key !== MY_LISTINGS_KEY && !key.startsWith(MY_LISTINGS_KEY + "__")) {
        continue;
      }
      const isDealerKey = key.includes("__dealer_");
      let dealerUsername: string | undefined;
      if (isDealerKey) {
        dealerUsername = key.split("__dealer_")[1] || undefined;
      }
      try {
        const list = JSON.parse(localStorage.getItem(key) || "[]") as MyListingRaw[];
        if (!Array.isArray(list)) continue;
        for (const l of list) {
          if (!l || !l.id) continue;
          const prev = byId.get(l.id);
          byId.set(l.id, {
            ...l,
            _isDealer: Boolean(prev?._isDealer || isDealerKey),
            _dealerUsername:
              prev?._dealerUsername || dealerUsername || undefined,
          });
        }
      } catch {
        /* ignore one key */
      }
    }
  } catch {
    return [];
  }
  return Array.from(byId.values());
}


function resolveDealerName(username?: string): string | undefined {
  if (!username || typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem("freezzle_dealers_db");
    if (!raw) return undefined;
    const list = JSON.parse(raw) as { username?: string; exhibitionName?: string }[];
    if (!Array.isArray(list)) return undefined;
    const u = username.toLowerCase();
    const found = list.find(
      (d) => String(d.username || "").toLowerCase() === u
    );
    return found?.exhibitionName?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function toPublicListing(l: MyListingRawWithMeta): Listing & {
  phone?: string;
  mobile?: string;
  postedAt?: string;
  createdAt?: string;
  lastBumpAt?: string;
  publishPack?: "silver" | "gold" | "diamond";
} {
  const city = zoneToCitySlug(l.zoneId, l.cityLabel);
  const phone =
    l.phone || l.mobile || l.sellerPhone || l.contactPhone || undefined;
  const postedAt =
    l.postedAt || l.createdAt || l.publishedAt || l.savedAt || undefined;
  const vip = !!l.vip || l.publishPack === "diamond";
  const premium = vip || !!l.premium || l.publishPack === "gold";
  return {
    id: l.id,
    title: l.title,
    brand: l.brand,
    brandId: brandToId(l.brand),
    model: l.model,
    year: Number(l.year) || 0,
    price: l.priceCurrency === "negotiable" ? 0 : Number(l.price) || 0,
    priceCurrency: (l.priceCurrency as Listing["priceCurrency"]) || "toman",
    priceOriginal: l.priceOriginal,
    km: Number(l.km) || 0,
    city,
    cityLabel: l.cityLabel || "",
    bodyType: l.bodyType || "other",
    premium,
    vip,
    publishPack: l.publishPack || (vip ? "diamond" : premium ? "gold" : "silver"),
    lastBumpAt: l.lastBumpAt || postedAt || undefined,
    images: Array.isArray(l.images) ? l.images : [],
    description: l.description || undefined,
    plateNo: l.plateNo || undefined,
    plateType: l.plateType || undefined,
    regional: l.regional || undefined,
    bodyCondition: l.bodyCondition || undefined,
    features: Array.isArray(l.features) ? l.features : undefined,
    address: l.address || undefined,
    fuel: l.fuel || undefined,
    color: l.color || undefined,
    cylinders: l.cylinders || undefined,
    hp: l.hp || undefined,
    torque: l.torque || undefined,
    engine: l.engine || undefined,
    transmission: l.gear || undefined,
    drive: l.drive || undefined,
    doors: l.doors || undefined,
    seating: l.seating || undefined,
    trim: l.trim || undefined,
    /** false فقط وقتی صریحاً غیرفعال؛ دادهٔ قدیمی whatsapp هم پشتیبانی می‌شود */
    chatEnabled:
      l.chatEnabled === false || l.whatsapp === false ? false : true,
    phone: phone || undefined,
    mobile: phone || undefined,
    postedAt: postedAt || undefined,
    createdAt: postedAt || undefined,
    isDealer: !!l._isDealer,
    dealerUsername: l._dealerUsername || undefined,
    dealerName: l._isDealer
      ? resolveDealerName(l._dealerUsername) || "نمایشگاه"
      : undefined,
  };
}

/**
 * P4-10.4.2-D — localStorage is not a public listing source.
 *
 * The function is kept so every old caller keeps compiling, but it no longer
 * projects local records: only backend-served listings may appear as publicly
 * published. Legacy records stay readable inside the panel (`getMyListings`)
 * and are never deleted or migrated here.
 */
export function getActiveMyListingsAsPublic(): Listing[] {
  return [];
}

/**
 * P4-10.4.2-E — a local dealer record is not a public listing source either.
 *
 * Dealer listings may only appear once the backend serves them. Legacy
 * `freezzle_dealers_db` and `freezzle_my_listings__dealer_*` records stay
 * untouched and readable inside the panel.
 */
export function getActiveListingsForDealer(_username: string): Listing[] {
  return [];
}

/** ادغام آگهی‌های کاربر با لیست استاتیک — اولویت پلن سپس زمان bump */
export function mergeWithStaticListings(staticListings: Listing[]): Listing[] {
  const mine = getActiveMyListingsAsPublic();
  const ids = new Set(mine.map((m) => m.id));
  const merged = [
    ...mine,
    ...staticListings.filter((s) => !ids.has(s.id)),
  ];
  return [...merged].sort(compareForFeed);
}

/** پیدا کردن یک آگهی (استاتیک یا ثبت‌شده کاربر) بر اساس id */
export function getPublicListingById(
  id: string,
  staticListings: Listing[],
): Listing | undefined {
  const fromStatic = staticListings.find((l) => l.id === id);
  if (fromStatic) return fromStatic;
  return getActiveMyListingsAsPublic().find((l) => l.id === id);
}
