export interface Listing extends PublicListingFields {
  id: string;
  /** عنوان آگهی که کاربر هنگام ثبت وارد می‌کند (در ثبت آگهی اجباری است) */
  title?: string;
  brand: string;
  brandId: string;
  model: string;
  year: number;
  price: number;
  /** ارز اصلی که کاربر هنگام ثبت انتخاب کرده */
  priceCurrency?: "toman" | "usd" | "aed" | "negotiable";
  /** مبلغ اصلی که کاربر وارد کرده (قبل از تبدیل به تومان) */
  priceOriginal?: number;
  km: number;
  city: string;
  cityLabel: string;
  bodyType: string;
  premium?: boolean;
  vip?: boolean;
  /** پلن انتشار */
  publishPack?: "silver" | "gold" | "diamond";
  /** آخرین bump برای رتبه‌بندی */
  lastBumpAt?: string;
  postedAt?: string;
  createdAt?: string;
  /** احراز هویت فروشنده */
  verified?: boolean;
  /** عکس‌های واقعی آگهی (فقط برای آگهی‌های ثبت‌شده کاربر) */
  images?: string[];
  /** توضیحات فروشنده (فقط اگر کاربر نوشته باشد) */
  description?: string;
  /** شماره/نام پلاک */
  plateNo?: string;
  /** نوع پلاک */
  plateType?: "permanent" | "temporary" | "none";
  /** مشخصات منطقه‌ای (خلیجی و ...) */
  regional?: string;
  /** وضعیت بدنه */
  bodyCondition?: string;
  /** امکانات */
  features?: string[];
  /** آدرس */
  address?: string;
  /** سوخت */
  fuel?: string;
  /** رنگ بدنه */
  color?: string;
  /** تعداد سیلندر */
  cylinders?: string;
  /** قدرت موتور */
  hp?: string;
  /** گشتاور */
  torque?: string;
  /** حجم موتور */
  engine?: string;
  /** گیربکس */
  transmission?: string;
  /** سیستم رانش */
  drive?: string;
  /** تعداد درب */
  doors?: string;
  /** تعداد سرنشین */
  seating?: string;
  /** تریم */
  trim?: string;
  /**
   * چت داخل‌سایت با خریدار — false = غیرفعال (پیش‌فرض: فعال)
   * نام whatsapp برای این مفهوم استفاده نمی‌شود تا با شماره واتساپ واقعی تداخل نداشته باشد.
   */
  chatEnabled?: boolean;
  /** آگهی ثبت‌شده توسط نمایشگاه */
  isDealer?: boolean;
  /** نام کاربری نمایشگاه */
  dealerUsername?: string;
  /** نام نمایشگاه */
  dealerName?: string;
}

/**
 * Optional fields used by the public API feed (P4-05.3).
 *
 * They are optional so every existing local listing keeps its exact shape:
 * `priceAtomic`/`priceLabel` carry backend money as strings (never a float),
 * `kmKnown === false` means the backend supplied no mileage (so the card must
 * not render "0 km"), and `detailHref === null` means the card must not
 * navigate to a local detail route.
 */
export interface PublicListingFields {
  /** Exact atomic-unit price string as returned by the API. */
  priceAtomic?: string;
  /** Grouped display amount built from `priceAtomic` (no float arithmetic). */
  priceLabel?: string;
  /** Currency code and its Persian label for `priceLabel`. */
  priceCurrencyCode?: "IRR" | "TOMAN" | "USD" | "AED";
  priceCurrencyLabel?: string;
  /** True when the API returned a price that cannot be displayed exactly. */
  priceUnavailable?: boolean;
  /** `false` when the API returned `mileageKm: null`. */
  kmKnown?: boolean;
  /**
   * Public route identifier of an API listing; its detail page is
   * `/car/<slug>` (see `detailRoute.ts`). Never a local `/car/<id>` id.
   */
  publicSlug?: string;
  /**
   * Overrides the computed detail href. `null` means "this row has no page";
   * local listings leave it undefined.
   */
  detailHref?: string | null;
  /** Keeps API results and local user-owned listings distinguishable. */
  source?: "local" | "api";
}

export const brandCatalog: { id: string; name: string }[] = [
  { id: "mercedes", name: "مرسدس‌بنز" },
  { id: "toyota", name: "تویوتا" },
  { id: "nissan", name: "نیسان" },
  { id: "bmw", name: "بی‌ام‌و" },
  { id: "hyundai", name: "هیوندای" },
  { id: "kia", name: "کیا" },
  { id: "peugeot", name: "پژو" },
  { id: "lexus", name: "لکسوس" },
  { id: "honda", name: "هوندا" },
  { id: "suzuki", name: "سوزوکی" },
  { id: "volkswagen", name: "فولکس‌واگن" },
  { id: "audi", name: "آئودی" },
  { id: "chery", name: "چری" },
  { id: "porsche", name: "پورشه" },
  { id: "mg", name: "ام‌جی" },
  { id: "renault", name: "رنو" },
  { id: "mazda", name: "مزدا" },
  { id: "mitsubishi", name: "میتسوبیشی" },
  { id: "ford", name: "فورد" },
  { id: "jeep", name: "جیپ" },
  { id: "haval", name: "هاوال" },
  { id: "landrover", name: "لندروور" },
  { id: "geely", name: "جیلی" },
  { id: "chevrolet", name: "شورولت" },
  { id: "byd", name: "بی‌وای‌دی" },
  { id: "volvo", name: "ولوو" },
  { id: "genesis", name: "جنسیس" },
  { id: "changan", name: "چانگان" },
  { id: "infiniti", name: "اینفینیتی" },
  { id: "jac", name: "جک" },
  { id: "fiat", name: "فیات" },
  { id: "skoda", name: "اشکودا" },
  { id: "subaru", name: "سوبارو" },
  { id: "citroen", name: "سیتروئن" },
  { id: "greatwall", name: "گریت‌وال" },
  { id: "mini", name: "مینی" },
  { id: "jaguar", name: "جگوار" },
  { id: "opel", name: "اپل" },
  { id: "dodge", name: "دوج" },
  { id: "ssangyong", name: "سانگ‌یانگ" },
  { id: "tesla", name: "تسلا" },
  { id: "cadillac", name: "کادیلاک" },
  { id: "lincoln", name: "لینکلن" },
  { id: "acura", name: "آکورا" },
  // برندهای اضافه‌شده از SearchBar
  { id: "astonmartin", name: "استون مارتین" },
  { id: "isuzu", name: "ایسوزو" },
  { id: "bentley", name: "بنتلی" },
  { id: "gmc", name: "جی‌ام‌سی" },
  { id: "rollsroyce", name: "رولز رویس" },
  { id: "ferrari", name: "فراری" },
  { id: "lamborghini", name: "لامبورگینی" },
  { id: "maserati", name: "مازراتی" },
  { id: "maybach", name: "میباخ" },
  { id: "mclaren", name: "مک‌لارن" },
];

export const listings: Listing[] = [];

export function getBrandCounts(items: Listing[] = listings): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.brandId] = (counts[item.brandId] || 0) + 1;
  }
  return counts;
}

export function getBrandsWithCounts(items: Listing[] = listings) {
  const counts = getBrandCounts(items);
  return brandCatalog
    .map((b) => ({
      id: b.id,
      name: b.name,
      count: counts[b.id] || 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fa"));
}

export function getListingById(id: string): Listing | undefined {
  return listings.find((l) => l.id === id);
}