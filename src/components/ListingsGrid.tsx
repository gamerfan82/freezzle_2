"use client";

import { useMemo, useEffect, useLayoutEffect, useRef, useCallback, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import type { Listing } from "@/lib/listings";
import type { Banner } from "@/lib/adminConfig";
import { getActiveBanners, SYSTEM_FALLBACK_BANNERS } from "@/lib/adminConfig";
import ListingCard from "@/components/ListingCard";
import AdBanner from "@/components/AdBanner";
import Pagination from "@/components/Pagination";
import ComparisonSection from "@/components/ComparisonSection";

const PAGE_SIZE = 25;
export const LIST_SCROLL_KEY = "freezzle_list_scroll";
const RESTORING_FLAG = "freezzle_restoring_scroll";

type ListingsGridProps = {
  listings: Listing[];
  /** شناسه منطقه فیلتر (qeshm, kish, All, ...) */
  cityZone?: string;
};

export type FeedItem =
  | { kind: "listing"; data: Listing }
  | { kind: "ad"; variant: 0 | 1 | 2; key: string; banner?: Banner };

type ScrollData = {
  path?: string;
  listingId?: string | null;
  page?: number;
  y?: number;
  /** فاصله کارت از بالای ویوپورت در لحظه کلیک */
  topInView?: number | null;
  t?: number;
};

function readScroll(): ScrollData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(LIST_SCROLL_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as ScrollData;
    if (!data.path || data.path !== window.location.pathname) return null;
    if (data.t && Date.now() - data.t > 15 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function clearScroll() {
  try {
    sessionStorage.removeItem(LIST_SCROLL_KEY);
  } catch {
    /* ignore */
  }
}

function setRestoringFlag(on: boolean) {
  try {
    if (on) sessionStorage.setItem(RESTORING_FLAG, "1");
    else sessionStorage.removeItem(RESTORING_FLAG);
  } catch {
    /* ignore */
  }
}

/** تعداد اسلات بنر فقط بر اساس تعداد آگهی همان صفحه (مستقل از تعداد بنر ادمین) */
function getAdCount(n: number): number {
  if (n < 5) return 0;
  if (n < 10) return 1;
  if (n < 18) return 2;
  return 3;
}

/** حداقل فاصله بین دو بنر (تعداد آگهی بین آن‌ها) */
const MIN_AD_GAP = 3;

/**
 * موقعیت‌های یکتا برای درج بنر بین آگهی‌ها (۱-based: بعد از چندمین آگهی).
 * حداقل فاصله MIN_AD_GAP بین بنرها رعایت می‌شود تا دو بنر پشت‌سرهم نیایند.
 */
function buildAdSlots(n: number, adCount: number): number[] {
  if (adCount <= 0 || n < 2) return [];

  const ideal: number[] = [];
  for (let a = 1; a <= adCount; a++) {
    let pos = Math.floor((n * a) / (adCount + 1));
    pos = Math.max(1, Math.min(n - 1, pos));
    ideal.push(pos);
  }

  const slots: number[] = [];
  for (const raw of ideal) {
    let pos = raw;
    // دور کردن از بنر قبلی تا حداقل فاصله برقرار شود
    if (slots.length > 0) {
      const prev = slots[slots.length - 1];
      if (pos - prev < MIN_AD_GAP) {
        pos = prev + MIN_AD_GAP;
      }
    }
    pos = Math.max(1, Math.min(n - 1, pos));
    if (slots.includes(pos)) {
      // جستجوی نزدیک‌ترین جای آزاد با رعایت فاصله
      let found = -1;
      for (let d = 1; d < n; d++) {
        for (const cand of [pos + d, pos - d]) {
          if (cand < 1 || cand > n - 1) continue;
          if (slots.includes(cand)) continue;
          const okGap = slots.every((s) => Math.abs(s - cand) >= MIN_AD_GAP);
          if (okGap) {
            found = cand;
            break;
          }
        }
        if (found !== -1) break;
      }
      if (found === -1) continue;
      pos = found;
    }
    slots.push(pos);
  }

  return slots.sort((a, b) => a - b);
}

/**
 * جایگاه سهم بنر کشوری بر اساس شماره صفحه (۰-based index در اسلات‌ها):
 * صفحه ۱ → اسلات ۲ (index 1)
 * صفحه ۲ → اسلات ۱ (index 0)
 * صفحه ۳ → اسلات ۳ (index 2)
 * سپس تکرار
 */
function nationalSlotIndex(page: number, adCount: number): number {
  if (adCount <= 0) return 0;
  const cycle = [1, 0, 2];
  const preferred = cycle[(Math.max(1, page) - 1) % 3];
  return Math.min(preferred, adCount - 1);
}

/**
 * بنر سیستمی: مقایسه / سفارش امارات / نمایشگاه‌داران
 * با page و index اسلات می‌چرخد تا در یک صفحه تکراری نباشد.
 */
function systemBannerAt(page: number, slotIndex: number): Banner {
  const idx =
    (Math.max(1, page) - 1 + slotIndex) % SYSTEM_FALLBACK_BANNERS.length;
  return SYSTEM_FALLBACK_BANNERS[idx];
}

/**
 * انتخاب بنر برای اسلات‌ها.
 *
 * — بنر ادمین بدون تکرار
 * — اسلات خالی → بنر سیستمی (مقایسه / سفارش / نمایشگاه‌داران)
 * — فیلتر منطقه: تا ۲ محلی + ۱ کشوری (جایگاه و بنر کشوری با صفحه می‌چرخد)
 */
function pickBannersForSlots(
  page: number,
  adCount: number,
  zoneKey: string,
  localBanners: Banner[],
  nationalBanners: Banner[]
): Banner[] {
  if (adCount <= 0) return [];

  const slots: (Banner | undefined)[] = Array(adCount).fill(undefined);
  const usedIds = new Set<string>();

  // ——— فیلتر سراسری: بنرهای All بدون تکرار ———
  if (zoneKey === "All") {
    const start =
      nationalBanners.length > 0
        ? (Math.max(1, page) - 1) % nationalBanners.length
        : 0;
    let placed = 0;
    for (let i = 0; i < adCount && placed < nationalBanners.length; i++) {
      const cand = nationalBanners[(start + placed) % nationalBanners.length];
      if (!usedIds.has(cand.id)) {
        slots[i] = cand;
        usedIds.add(cand.id);
        placed++;
      }
    }
  } else {
    // ——— منطقه خاص: ۲ محلی + ۱ کشوری ———
    const natIdx = nationalSlotIndex(page, adCount);

    if (nationalBanners.length > 0) {
      const natBanner =
        nationalBanners[(Math.max(1, page) - 1) % nationalBanners.length];
      slots[natIdx] = natBanner;
      usedIds.add(natBanner.id);
    }

    const locals = localBanners.filter((b) => !usedIds.has(b.id)).slice(0, 2);
    let localPtr = 0;
    for (let i = 0; i < adCount; i++) {
      if (slots[i]) continue;
      if (localPtr < locals.length) {
        slots[i] = locals[localPtr];
        usedIds.add(locals[localPtr].id);
        localPtr++;
      }
    }

    // All اضافه بدون تکرار
    if (nationalBanners.length > 0) {
      let extraPtr = 0;
      for (let i = 0; i < adCount; i++) {
        if (slots[i]) continue;
        const base = (Math.max(1, page) - 1) % nationalBanners.length;
        let tries = 0;
        while (tries < nationalBanners.length) {
          const cand =
            nationalBanners[(base + 1 + extraPtr) % nationalBanners.length];
          extraPtr++;
          tries++;
          if (!usedIds.has(cand.id)) {
            slots[i] = cand;
            usedIds.add(cand.id);
            break;
          }
        }
      }
    }
  }

  // اسلات خالی → سیستمی (بدون تکرار همان id سیستمی در صفحه)
  const usedSys = new Set<string>();
  for (let i = 0; i < adCount; i++) {
    if (slots[i]) continue;
    let b = systemBannerAt(page, i);
    let guard = 0;
    while (usedSys.has(b.id) && guard < SYSTEM_FALLBACK_BANNERS.length) {
      guard++;
      b = systemBannerAt(page, i + guard);
    }
    slots[i] = b;
    usedSys.add(b.id);
  }

  return slots as Banner[];
}

/**
 * بنرها را بین آگهی‌های همان صفحه درج می‌کند.
 *
 * — بدون بنر ادمین: حداکثر ۱ بنر سیستمی در صفحه
 * — با بنر ادمین: تا ۳ اسلات؛ خالی‌ها با سیستمی پر می‌شوند
 */
export function buildFeed(
  pageListings: Listing[],
  page: number,
  zoneKey: string,
  localBanners: Banner[],
  nationalBanners: Banner[]
): FeedItem[] {
  const feed: FeedItem[] = [];
  const n = pageListings.length;
  if (n === 0) return feed;

  const hasAdmin =
    zoneKey === "All"
      ? nationalBanners.length > 0
      : localBanners.length > 0 || nationalBanners.length > 0;

  let adCount = getAdCount(n);
  let banners: Banner[] = [];

  if (!hasAdmin) {
    // کمتر از ۵ آگهی: بنر نمی‌خواهیم، ولی خود آگهی‌ها باید نمایش داده شوند
    // (قبلاً اشتباهی return feed خالی می‌شد و لیست خالی دیده می‌شد)
    if (adCount > 0) {
      adCount = 1;
      banners = [systemBannerAt(page, 0)];
    }
  } else {
    banners = pickBannersForSlots(
      page,
      adCount,
      zoneKey,
      localBanners,
      nationalBanners
    );
  }

  const positions = buildAdSlots(n, adCount);
  const adSlots = new Set(positions);

  let adIdx = 0;
  pageListings.forEach((item, i) => {
    feed.push({ kind: "listing", data: item });
    if (adSlots.has(i + 1) && adIdx < adCount) {
      const banner = banners[adIdx];
      if (banner) {
        feed.push({
          kind: "ad",
          variant: (adIdx % 3) as 0 | 1 | 2,
          key: `ad-${banner.id}-${page}-${adIdx}`,
          banner,
        });
      }
      adIdx++;
    }
  });

  return feed;
}

function resolveTargetY(data: ScrollData): number | null {
  // دقیق‌ترین حالت: کارت را همان فاصله از بالای صفحه بگذار که موقع کلیک بود
  if (data.listingId && typeof data.topInView === "number") {
    const safe = String(data.listingId)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"');
    const el = document.querySelector(
      `[data-listing-id="${safe}"]`
    ) as HTMLElement | null;
    if (el) {
      const delta = el.getBoundingClientRect().top - data.topInView;
      return Math.max(0, window.scrollY + delta);
    }
  }
  // fallback: همان scrollY ذخیره‌شده
  if (typeof data.y === "number" && data.y >= 0) {
    return data.y;
  }
  return null;
}

/**
 * اسکرول آنی (بدون انیمیشن) + جلوگیری از اسکرول‌به‌بالای Next تا چند صد ms
 * صفحه تا لحظهٔ رسیدن به موقعیت درست مخفی می‌ماند تا «اسکرول از بالا» دیده نشود.
 */
function jumpToY(targetY: number) {
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";

  // مخفی کردن لحظه‌ای تا پرش از بالا دیده نشود
  html.style.opacity = "0";

  const apply = () => {
    window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
    // fallback مرورگرهای قدیمی
    window.scrollTo(0, targetY);
  };
  apply();

  const onScroll = () => {
    if (Math.abs(window.scrollY - targetY) > 50) apply();
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  // بعد از یک فریم نشان بده (موقعیت درست شده)
  requestAnimationFrame(() => {
    apply();
    html.style.opacity = "";
  });

  const t = window.setTimeout(() => {
    window.removeEventListener("scroll", onScroll);
    apply();
    html.style.opacity = "";
    html.style.scrollBehavior = prevBehavior;
    setRestoringFlag(false);
  }, 400);

  return () => {
    window.clearTimeout(t);
    window.removeEventListener("scroll", onScroll);
    html.style.opacity = "";
    html.style.scrollBehavior = prevBehavior;
    setRestoringFlag(false);
  };
}

export default function ListingsGrid({
  listings,
  cityZone = "All",
}: ListingsGridProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const restoredRef = useRef(false);
  const unlockRef = useRef<(() => void) | null>(null);
  /** وقتی کاربر صفحه را عوض می‌کند، بعد از آپدیت محتوا و قبل از paint اسکرول می‌کنیم */
  const pageChangeRef = useRef(false);

  const zone = cityZone && cityZone !== "" ? cityZone : "All";

  /** بنرهای محلی منطقه + بنرهای کشوری (All) */
  const [localBanners, setLocalBanners] = useState<Banner[]>([]);
  const [nationalBanners, setNationalBanners] = useState<Banner[]>([]);

  useEffect(() => {
    function load() {
      try {
        const national = getActiveBanners("listing_list", "All");
        setNationalBanners(national);
        if (zone === "All") {
          setLocalBanners([]);
        } else {
          setLocalBanners(getActiveBanners("listing_list", zone));
        }
      } catch {
        setLocalBanners([]);
        setNationalBanners([]);
      }
    }
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "freezzle_ad_banners") load();
    };
    window.addEventListener("storage", onStorage);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [zone]);

  const allListings = listings;
  const totalPages = Math.max(1, Math.ceil(allListings.length / PAGE_SIZE));

  const pageFromUrl = Math.max(1, Number(searchParams.get("page")) || 1);
  const page = Math.min(pageFromUrl, totalPages);

  useEffect(() => {
    if (pageFromUrl > totalPages && totalPages >= 1) {
      const params = new URLSearchParams(searchParams.toString());
      if (totalPages <= 1) params.delete("page");
      else params.set("page", String(totalPages));
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    }
  }, [pageFromUrl, totalPages, searchParams, router, pathname]);

  const pageListings = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return allListings.slice(start, start + PAGE_SIZE);
  }, [allListings, page]);

  const feed = useMemo(
    () =>
      buildFeed(pageListings, page, zone, localBanners, nationalBanners),
    [pageListings, page, zone, localBanners, nationalBanners]
  );

  const handlePageChange = useCallback(
    (p: number) => {
      pageChangeRef.current = true;
      const params = new URLSearchParams(searchParams.toString());
      if (p <= 1) params.delete("page");
      else params.set("page", String(p));
      const q = params.toString();
      router.push(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [searchParams, router, pathname]
  );

  // بعد از تعویض صفحه و قبل از paint: اسکرول آنی به بخش جستجو
  // تا نه فوتر دیده شود و نه صفحه قبلی لحظه‌ای در بالا
  useLayoutEffect(() => {
    if (!pageChangeRef.current) return;
    pageChangeRef.current = false;
    const el = document.getElementById("search-section");
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" as ScrollBehavior });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [page]);

  // قبل از paint: پرش آنی به آگهی (بدون اسکرول دیده‌شده از بالا)
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    if (restoredRef.current) return;
    if (allListings.length === 0) return;

    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    const data = readScroll();
    if (!data) return;

    setRestoringFlag(true);

    const tryRestore = (): boolean => {
      const targetY = resolveTargetY(data);
      if (targetY == null) return false;
      restoredRef.current = true;
      clearScroll();
      if (unlockRef.current) unlockRef.current();
      unlockRef.current = jumpToY(targetY);
      return true;
    };

    if (tryRestore()) {
      return () => {
        if (unlockRef.current) {
          unlockRef.current();
          unlockRef.current = null;
        }
      };
    }

    // کارت هنوز در DOM نیست — مخفی بمان تا پیدا شود
    document.documentElement.style.opacity = "0";
    let frames = 0;
    let raf = 0;
    const tick = () => {
      frames++;
      if (tryRestore() || frames > 45) {
        document.documentElement.style.opacity = "";
        setRestoringFlag(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.style.opacity = "";
      if (unlockRef.current) {
        unlockRef.current();
        unlockRef.current = null;
      }
      setRestoringFlag(false);
    };
  }, [allListings, page]);

  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      restoredRef.current = false;
      const data = readScroll();
      if (!data) return;
      setRestoringFlag(true);
      const targetY = resolveTargetY(data);
      if (targetY == null) {
        setRestoringFlag(false);
        return;
      }
      restoredRef.current = true;
      clearScroll();
      if (unlockRef.current) unlockRef.current();
      unlockRef.current = jumpToY(targetY);
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pageshow", onShow);
      if (unlockRef.current) {
        unlockRef.current();
        unlockRef.current = null;
      }
    };
  }, []);

  if (allListings.length === 0) {
    return (
      <div className="max-w-[1180px] mx-auto px-6 pb-16 max-sm:px-3">
        <div className="py-16 text-center text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-[14px] text-[14px]">
          آگهی‌ای با این فیلترها پیدا نشد
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1180px] mx-auto px-6 pb-16 max-sm:px-3">
      <div className="flex flex-col gap-4 max-sm:gap-3">
        {feed.map((item) =>
          item.kind === "listing" ? (
            <ListingCard
              key={item.data.id}
              listing={item.data}
              listPage={page}
            />
          ) : (
            <AdBanner
              key={item.key}
              variant={item.variant}
              banner={item.banner}
            />
          )
        )}
      </div>

      <div className="mt-8 pt-4">
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={handlePageChange}
        />
      </div>

      <ComparisonSection />
    </div>
  );
}
