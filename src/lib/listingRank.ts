/**
 * رتبه‌بندی و رفتار پلن‌های انتشار — مدل باما
 *
 * فید پیش‌فرض («جدیدترین»):
 *   فقط بر اساس زمان آخرین bump / انتشار — جدیدتر بالاتر.
 *   پلن به‌صورت مستقیم جایگاه را قفل نمی‌کند.
 *
 * اثر پلن پولی (شبیه بالابر باما):
 *   silver  → یک‌بار هنگام ثبت (مثل انتشار عادی)
 *   gold    → تا ۳ بار bump خودکار در ۷ روز اول (~هر ۵۶ ساعت) → دوباره صدر
 *   diamond → bump روزانه تا ۷ روز → بیشتر در بالا می‌ماند
 *
 * سورت کاربر (قیمت / سال / کارکرد):
 *   فقط همان معیار؛ بدون اولویت اجباری پلن.
 *
 * بج ویژه/VIP فقط برچسب ظاهری است؛ جایگاه از زمان bump می‌آید.
 */

import {
  getMyListings,
  updateMyListing,
  type MyListing,
} from "@/lib/panelStore";

export type PackId = "silver" | "gold" | "diamond";

const DAY_MS = 24 * 60 * 60 * 1000;

/** قوانین هر پلن انتشار آگهی */
export const PACK_RULES: Record<
  PackId,
  {
    maxBumps: number;
    windowDays: number;
    intervalMs: number;
    label: string;
    badge: "none" | "premium" | "vip";
    /** امتیاز پایه رتبه (هرچه بیشتر = بالاتر در لیست) */
    rankBase: number;
  }
> = {
  silver: {
    maxBumps: 1,
    windowDays: 30,
    intervalMs: 0,
    label: "استاندارد",
    badge: "none",
    rankBase: 1,
  },
  gold: {
    maxBumps: 3,
    windowDays: 7,
    intervalMs: Math.floor((7 * DAY_MS) / 3),
    label: "حرفه‌ای",
    badge: "premium",
    rankBase: 2,
  },
  diamond: {
    maxBumps: 7,
    windowDays: 7,
    intervalMs: DAY_MS,
    label: "پرمیوم",
    badge: "vip",
    rankBase: 3,
  },
};

export type RankableListing = {
  id?: string;
  publishPack?: string | null;
  vip?: boolean;
  premium?: boolean;
  lastBumpAt?: string | null;
  postedAt?: string | null;
  createdAt?: string | null;
  isDealer?: boolean;
  dealerUsername?: string;
};

export function resolvePackId(l: RankableListing): PackId {
  if (l.publishPack === "diamond" || l.vip) return "diamond";
  if (l.publishPack === "gold" || l.premium) return "gold";
  if (l.publishPack === "silver") return "silver";
  return "silver";
}

/** سطح پلن: 3=VIP ، 2=ویژه ، 1=عادی */
export function packTier(l: RankableListing): number {
  return PACK_RULES[resolvePackId(l)].rankBase;
}

export function effectiveBoostTime(l: RankableListing): number {
  const iso = l.lastBumpAt || l.postedAt || l.createdAt;
  if (iso) {
    const t = new Date(iso).getTime();
    if (Number.isFinite(t)) return t;
  }
  const n = Number(String(l.id || "").replace(/\D/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function isDealerListing(l: RankableListing): boolean {
  return !!(l.isDealer || l.dealerUsername);
}

/**
 * امتیاز فید = فقط تازگی (مدل باما).
 * پلن از مسیر bump خودکار روی lastBumpAt اثر می‌گذارد، نه ضریب جدا.
 */
export function feedScore(l: RankableListing): number {
  return effectiveBoostTime(l);
}

/**
 * مقایسه استاندارد فید (پیش‌فرض صفحه اصلی و جستجو) — جدیدتر بالاتر
 */
export function compareForFeed(a: RankableListing, b: RankableListing): number {
  const t = effectiveBoostTime(b) - effectiveBoostTime(a);
  if (t !== 0) return t;
  // تساوی زمانی نادر: نمایشگاه کمی جلوتر، بعد id پایدار
  const dealerDiff =
    (isDealerListing(b) ? 1 : 0) - (isDealerListing(a) ? 1 : 0);
  if (dealerDiff !== 0) return dealerDiff;
  return String(b.id || "").localeCompare(String(a.id || ""), "en");
}

/**
 * مرتب‌سازی با معیار کاربر (قیمت / سال / کارکرد) — مدل باما:
 * فقط secondary؛ پلن جایگاه را عوض نمی‌کند.
 * اگر secondary نباشد، همان ترتیب زمانی فید.
 */
export function sortWithPackPriority<T extends RankableListing>(
  items: T[],
  secondaryCompare?: (a: T, b: T) => number
): T[] {
  return [...items].sort((a, b) => {
    if (secondaryCompare) {
      const s = secondaryCompare(a, b);
      if (s !== 0) return s;
    }
    return compareForFeed(a, b);
  });
}

/**
 * اعمال bumpهای معوق برای یک آگهی
 */
export function computeBumpUpdate(
  l: Pick<
    MyListing,
    | "status"
    | "publishPack"
    | "vip"
    | "premium"
    | "postedAt"
    | "createdAt"
    | "lastBumpAt"
    | "bumpCount"
    | "packStartedAt"
  >
): { lastBumpAt: string; bumpCount: number } | null {
  if (l.status && l.status !== "active") return null;

  const pack = resolvePackId(l);
  const rules = PACK_RULES[pack];
  if (rules.maxBumps <= 1 || rules.intervalMs <= 0) return null;

  const startIso = l.packStartedAt || l.postedAt || l.createdAt;
  if (!startIso) return null;
  const start = new Date(startIso).getTime();
  if (!Number.isFinite(start)) return null;

  const now = Date.now();
  const windowEnd = start + rules.windowDays * DAY_MS;
  if (now > windowEnd) return null;

  const currentCount = Math.max(1, Number(l.bumpCount) || 1);
  if (currentCount >= rules.maxBumps) return null;

  const lastIso = l.lastBumpAt || startIso;
  const last = new Date(lastIso).getTime();
  if (!Number.isFinite(last)) return null;

  let count = currentCount;
  let lastTime = last;
  let changed = false;
  while (count < rules.maxBumps && lastTime + rules.intervalMs <= now) {
    lastTime = lastTime + rules.intervalMs;
    if (lastTime > windowEnd) break;
    count += 1;
    changed = true;
  }
  if (!changed) return null;

  return {
    lastBumpAt: new Date(lastTime).toISOString(),
    bumpCount: count,
  };
}

export function processBumpsForCurrentUser(): void {
  if (typeof window === "undefined") return;
  const list = getMyListings();
  for (const l of list) {
    const upd = computeBumpUpdate(l);
    if (upd) {
      updateMyListing(l.id, {
        lastBumpAt: upd.lastBumpAt,
        bumpCount: upd.bumpCount,
      });
    }
  }
}

export function processBumpsAcrossScopes(): void {
  if (typeof window === "undefined") return;
  const MY_KEY = "freezzle_my_listings";
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(MY_KEY)) continue;
      let list: MyListing[];
      try {
        list = JSON.parse(localStorage.getItem(key) || "[]");
      } catch {
        continue;
      }
      if (!Array.isArray(list)) continue;
      let changed = false;
      const next = list.map((l) => {
        const upd = computeBumpUpdate(l);
        if (!upd) return l;
        changed = true;
        return { ...l, ...upd };
      });
      if (changed) {
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* ignore quota */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** فیلدهای اولیه هنگام ثبت / ارتقا بر اساس پلن */
export function initialPackFields(packId: PackId): {
  premium: boolean;
  vip: boolean;
  publishPack: PackId;
  lastBumpAt: string;
  bumpCount: number;
  packStartedAt: string;
} {
  const now = new Date().toISOString();
  return {
    premium: packId === "gold" || packId === "diamond",
    vip: packId === "diamond",
    publishPack: packId,
    lastBumpAt: now,
    bumpCount: 1,
    packStartedAt: now,
  };
}

/** برچسب قابل‌نمایش پلن */
export function packBadgeLabel(l: RankableListing): "VIP" | "ویژه" | null {
  const id = resolvePackId(l);
  if (id === "diamond") return "VIP";
  if (id === "gold") return "ویژه";
  return null;
}
