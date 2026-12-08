"use client";

import { useCallback, useLayoutEffect } from "react";
import { useRouter } from "next/navigation";

/** موقعیت اسکرول صفحه اصلی (توسط صفحه اصلی ذخیره می‌شود) */
export const HOME_SCROLL_KEY = "freezzle_home_scroll";

/** فلگ کوتاه‌مدت: «کاربر با دکمه بازگشت برگشته، اسکرول را بازگردان» */
export const RESTORE_SCROLL_FLAG = "freezzle_restore_scroll";

/**
 * قبل از بازگشت، فلگ بازیابی اسکرول را ست می‌کند.
 */
export function markRestoreScroll() {
  try {
    sessionStorage.setItem(RESTORE_SCROLL_FLAG, String(Date.now()));
  } catch {
    /* ignore */
  }
}

/**
 * صفحه مقصد را از بالای صفحه شروع می‌کند.
 * برای لینک‌های فوتر با scroll={false} لازم است تا پرش صفحه مبدأ دیده نشود.
 */
export function useScrollTopOnMount() {
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    html.style.scrollBehavior = prev;
  }, []);
}

/**
 * دکمه «بازگشت» صفحات درباره / تماس / شکایات / قوانین / حریم خصوصی.
 * اگر کاربر قبلاً صفحه اصلی را در همین نشست دیده باشد، به همان نقطه برمی‌گردد؛
 * در غیر این صورت (مثلاً ورود مستقیم با لینک) به صفحه اصلی می‌رود.
 */
export function useGoBack() {
  const router = useRouter();
  return useCallback(() => {
    let visitedHome = false;
    try {
      visitedHome = sessionStorage.getItem(HOME_SCROLL_KEY) !== null;
    } catch {
      /* ignore */
    }
    if (visitedHome && typeof window !== "undefined" && window.history.length > 1) {
      markRestoreScroll();
      router.back();
    } else {
      router.push("/");
    }
  }, [router]);
}
