/**
 * پلن‌های اشتراک نمایشگاه — استاندارد B2B (مثل باما / Dubizzle)
 *
 * دوره رایگان: ۴۰ روز برای هر نمایشگاه جدید (فقط یک‌بار)
 *   — آگهی نامحدود + هر آگهی ۶۰ روز اعتبار از تاریخ ثبت
 *   — ۱۵ ارتقای ویژه + ۱۰ ارتقای VIP در دوره رایگان
 *   — پلن‌های پولی در این ۴۰ روز قفل‌اند
 * بعد از trial: معمولی / حرفه‌ای / پرمیوم (پرداختی) با سقف مشخص
 * مدت انتشار آگهی: معمولی ۳۰ / حرفه‌ای ۴۵ / پرمیوم ۶۰ روز
 * دوره‌ها: ۱، ۳، ۶، ۱۲ ماهه با تخفیف
 *
 * پلن انتشار تکی (silver/gold/diamond) فقط برای کاربر عادی است؛
 * نمایشگاه آگهی را داخل سهمیه اشتراک ثبت می‌کند و با اعتبار ارتقا می‌دهد.
 */

export type DealerPlanId = "basic" | "pro" | "premium";
export type BillingPeriod = 1 | 3 | 6 | 12;

export type DealerPlan = {
  id: DealerPlanId;
  name: string;
  /** قیمت پایه ماهانه (تومان) */
  monthlyPrice: number;
  /** سقف آگهی فعال — null = نامحدود */
  maxActiveListings: number | null;
  /** مدت انتشار هر آگهی (روز) */
  listingDurationDays: number;
  /** اعتبار ویژه (gold) در هر ماه */
  featuredCreditsPerMonth: number;
  /** اعتبار VIP (diamond) در هر ماه */
  vipCreditsPerMonth: number;
  features: string[];
  color: string;
  popular?: boolean;
};

/** پلن‌های اصلی اشتراک نمایشگاه (سقف آگهی جدا از پلن انتشار تک‌آگهی است) */
export const DEALER_PLANS: DealerPlan[] = [
  {
    id: "basic",
    name: "معمولی",
    monthlyPrice: 4_500_000,
    maxActiveListings: 12,
    listingDurationDays: 30,
    featuredCreditsPerMonth: 3,
    vipCreditsPerMonth: 0,
    color: "#64748b",
    features: [
      "۴۰ روز اول رایگان + آگهی نامحدود",
      "از پایان دوره رایگان: تا ۱۲ آگهی فعال",
      "مدت انتشار هر آگهی: ۳۰ روز",
      "۳ ارتقای ویژه در ماه",
      "صفحه اختصاصی نمایشگاه",
      "برچسب نمایشگاه تأییدشده",
      "۲ کارمند",
    ],
  },
  {
    id: "pro",
    name: "حرفه‌ای",
    monthlyPrice: 9_000_000,
    maxActiveListings: 28,
    listingDurationDays: 45,
    featuredCreditsPerMonth: 10,
    vipCreditsPerMonth: 2,
    color: "#d4a84b",
    popular: true,
    features: [
      "تا ۲۸ آگهی فعال",
      "مدت انتشار هر آگهی: ۴۵ روز",
      "۱۰ ارتقای ویژه در ماه",
      "۲ ارتقای VIP در ماه",
      "اولویت در لیست نمایشگاه‌ها",
      "آمار پیشرفته",
      "۲ کارمند",
    ],
  },
  {
    id: "premium",
    name: "پرمیوم",
    monthlyPrice: 16_000_000,
    maxActiveListings: 50,
    listingDurationDays: 60,
    featuredCreditsPerMonth: 20,
    vipCreditsPerMonth: 5,
    color: "#5b9bb8",
    features: [
      "تا ۵۰ آگهی فعال",
      "مدت انتشار هر آگهی: ۶۰ روز",
      "۲۰ ارتقای ویژه در ماه",
      "۵ ارتقای VIP در ماه",
      "جایگاه برتر لیست نمایشگاه‌ها",
      "پشتیبانی اختصاصی",
      "۲ کارمند",
    ],
  },
];

/** ترتیب سطح پلن برای محاسبه ارتقا */
export function planLevel(id: DealerPlanId): number {
  if (id === "premium") return 2;
  if (id === "pro") return 1;
  return 0;
}

/**
 * مبلغ قابل پرداخت هنگام خرید/تمدید/تعویض پلن.
 * اگر اشتراک پولی فعال باشد و پلن بالاتر انتخاب شود → فقط اختلاف قیمت همان دوره.
 * تمدید همان پلن یا پلن پایین‌تر → مبلغ کامل پلن جدید.
 */
export function calcPlanChangePrice(
  current: DealerSubscription | null | undefined,
  newPlanId: DealerPlanId,
  period: BillingPeriod
): {
  mode: "new" | "renew" | "upgrade" | "downgrade";
  fullPrice: number;
  creditFromCurrent: number;
  amountDue: number;
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
} {
  const full = calcSubscriptionPrice(newPlanId, period);
  if (!current || !isSubscriptionActive(current) || current.status === "trial") {
    return {
      mode: "new",
      fullPrice: full.total,
      creditFromCurrent: 0,
      amountDue: full.total,
      discountPercent: full.discountPercent,
      subtotal: full.subtotal,
      discountAmount: full.discountAmount,
    };
  }
  const curLevel = planLevel(current.planId);
  const nextLevel = planLevel(newPlanId);
  if (nextLevel > curLevel) {
    // ارتقا: اختلاف قیمت پلن جدید و فعلی برای همان دوره
    const curFull = calcSubscriptionPrice(current.planId, period);
    const credit = Math.min(curFull.total, full.total);
    const amountDue = Math.max(0, full.total - credit);
    return {
      mode: "upgrade",
      fullPrice: full.total,
      creditFromCurrent: credit,
      amountDue,
      discountPercent: full.discountPercent,
      subtotal: full.subtotal,
      discountAmount: full.discountAmount,
    };
  }
  if (nextLevel < curLevel) {
    return {
      mode: "downgrade",
      fullPrice: full.total,
      creditFromCurrent: 0,
      amountDue: full.total,
      discountPercent: full.discountPercent,
      subtotal: full.subtotal,
      discountAmount: full.discountAmount,
    };
  }
  return {
    mode: "renew",
    fullPrice: full.total,
    creditFromCurrent: 0,
    amountDue: full.total,
    discountPercent: full.discountPercent,
    subtotal: full.subtotal,
    discountAmount: full.discountAmount,
  };
}

/** تخفیف دوره‌ای */
export const PERIOD_DISCOUNTS: Record<
  BillingPeriod,
  { label: string; discountPercent: number }
> = {
  1: { label: "۱ ماهه", discountPercent: 0 },
  3: { label: "۳ ماهه", discountPercent: 10 },
  6: { label: "۶ ماهه", discountPercent: 18 },
  12: { label: "۱ ساله", discountPercent: 25 },
};

export function getDealerPlan(id: DealerPlanId): DealerPlan {
  return DEALER_PLANS.find((p) => p.id === id) || DEALER_PLANS[0];
}

/** محاسبه مبلغ قابل پرداخت برای یک پلن و دوره */
export function calcSubscriptionPrice(
  planId: DealerPlanId,
  period: BillingPeriod
): {
  monthlyPrice: number;
  months: number;
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
  total: number;
  effectiveMonthly: number;
} {
  const plan = getDealerPlan(planId);
  const { discountPercent } = PERIOD_DISCOUNTS[period];
  const subtotal = plan.monthlyPrice * period;
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const total = subtotal - discountAmount;
  return {
    monthlyPrice: plan.monthlyPrice,
    months: period,
    discountPercent,
    subtotal,
    discountAmount,
    total,
    effectiveMonthly: Math.round(total / period),
  };
}

export type DealerSubscription = {
  planId: DealerPlanId;
  /** trial | active | expired | cancelled */
  status: "trial" | "active" | "expired" | "cancelled";
  /** شروع اشتراک فعلی */
  startedAt: string;
  /** پایان اعتبار (بعد از آن باید تمدید شود) */
  expiresAt: string;
  /** دوره خریداری‌شده (ماه) */
  periodMonths: number;
  /** مبلغ آخرین پرداخت */
  lastPaidAmount?: number;
  /** اعتبار باقی‌مانده ویژه این دوره */
  featuredCreditsLeft: number;
  /** اعتبار باقی‌مانده VIP این دوره */
  vipCreditsLeft: number;
  /** آیا دوره رایگان استفاده شده */
  trialUsed: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** مدت دوره رایگان نمایشگاه جدید (روز) */
export const TRIAL_DAYS = 40;
/** اعتبار ویژه در دوره رایگان */
export const TRIAL_FEATURED_CREDITS = 15;
/** اعتبار VIP در دوره رایگان */
export const TRIAL_VIP_CREDITS = 10;
/** مدت انتشار هر آگهی در دوره رایگان (روز) */
export const TRIAL_LISTING_DURATION_DAYS = 60;

/**
 * ساخت اشتراک trial — رایگان برای هر نمایشگاه جدید (فقط یک‌بار).
 * آگهی نامحدود؛ هر آگهی ۶۰ روز؛ ۱۵ ویژه + ۱۰ VIP.
 */
export function createTrialSubscription(fromDate = new Date()): DealerSubscription {
  const startedAt = fromDate.toISOString();
  const expiresAt = new Date(fromDate.getTime() + TRIAL_DAYS * DAY_MS).toISOString();
  return {
    planId: "basic",
    status: "trial",
    startedAt,
    expiresAt,
    periodMonths: 1,
    featuredCreditsLeft: TRIAL_FEATURED_CREDITS,
    vipCreditsLeft: TRIAL_VIP_CREDITS,
    trialUsed: true,
  };
}

/** آیا هنوز در دوره رایگان هستیم؟ */
export function isOnTrial(sub?: DealerSubscription | null): boolean {
  return !!sub && sub.status === "trial" && isSubscriptionActive(sub);
}

export function isSubscriptionActive(sub?: DealerSubscription | null): boolean {
  if (!sub) return false;
  if (sub.status !== "trial" && sub.status !== "active") return false;
  const exp = new Date(sub.expiresAt).getTime();
  return Number.isFinite(exp) && exp > Date.now();
}

/** سقف آگهی فعال بر اساس اشتراک (trial = نامحدود) */
export function getMaxActiveListings(sub?: DealerSubscription | null): number | null {
  if (!sub || !isSubscriptionActive(sub)) {
    // بدون اشتراک فعال → ۰ تا تمدید کند
    return 0;
  }
  // دوره رایگان: تعداد آگهی نامحدود
  if (sub.status === "trial") return null;
  return getDealerPlan(sub.planId).maxActiveListings;
}

/** مدت انتشار آگهی بر اساس اشتراک فعلی (trial = ۶۰ روز) */
export function getListingDurationDays(sub?: DealerSubscription | null): number {
  if (!sub || !isSubscriptionActive(sub)) return 0;
  if (sub.status === "trial") return TRIAL_LISTING_DURATION_DAYS;
  return getDealerPlan(sub.planId).listingDurationDays;
}

export function canDealerPostListing(
  sub: DealerSubscription | null | undefined,
  currentActiveCount: number
): { ok: boolean; reason?: string; max: number | null } {
  if (!isSubscriptionActive(sub)) {
    return {
      ok: false,
      reason: "اشتراک نمایشگاه منقضی شده است. لطفاً پلن خود را تمدید کنید.",
      max: 0,
    };
  }
  const max = getMaxActiveListings(sub);
  if (max === null) return { ok: true, max: null };
  if (currentActiveCount >= max) {
    return {
      ok: false,
      reason: `سقف ${max} آگهی فعال پلن شما پر شده است. آگهی قدیمی را حذف/منقضی کنید یا پلن را ارتقا دهید.`,
      max,
    };
  }
  return { ok: true, max };
}

/** روزهای باقی‌مانده اشتراک */
export function daysLeft(sub?: DealerSubscription | null): number {
  if (!sub) return 0;
  const exp = new Date(sub.expiresAt).getTime();
  if (!Number.isFinite(exp)) return 0;
  return Math.max(0, Math.ceil((exp - Date.now()) / DAY_MS));
}

export function formatToman(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** نوع ارتقا از اعتبار اشتراک */
export type UpgradeCreditType = "featured" | "vip";

/**
 * آیا اشتراک اعتبار لازم برای ارتقا دارد؟
 * featured = ویژه (gold) ، vip = پرمیوم (diamond)
 */
export function hasUpgradeCredit(
  sub: DealerSubscription | null | undefined,
  kind: UpgradeCreditType
): boolean {
  if (!isSubscriptionActive(sub) || !sub) return false;
  if (kind === "vip") return (sub.vipCreditsLeft || 0) >= 1;
  return (sub.featuredCreditsLeft || 0) >= 1;
}

export function getCreditBalance(sub?: DealerSubscription | null): {
  featured: number;
  vip: number;
} {
  if (!sub || !isSubscriptionActive(sub)) return { featured: 0, vip: 0 };
  return {
    featured: Math.max(0, sub.featuredCreditsLeft || 0),
    vip: Math.max(0, sub.vipCreditsLeft || 0),
  };
}

/**
 * یک واحد اعتبار را کم می‌کند و subscription جدید برمی‌گرداند.
 * اگر اعتبار کافی نباشد null.
 */
export function consumeUpgradeCredit(
  sub: DealerSubscription,
  kind: UpgradeCreditType
): DealerSubscription | null {
  if (!isSubscriptionActive(sub)) return null;
  if (kind === "vip") {
    if ((sub.vipCreditsLeft || 0) < 1) return null;
    return { ...sub, vipCreditsLeft: sub.vipCreditsLeft - 1 };
  }
  if ((sub.featuredCreditsLeft || 0) < 1) return null;
  return { ...sub, featuredCreditsLeft: sub.featuredCreditsLeft - 1 };
}
