/**
 * P4-10.4.2-E — dealer panel access.
 *
 * Dealer identity has no backend yet. A legacy local record (`freezzle_dealer`)
 * or a dealer phone number is data, not a login, so nothing derived from
 * localStorage may open the dealer panel. The gate is centralised here so the
 * route, the shell and the tests share one answer; the later dealer backend
 * phase replaces the rule, not the call sites.
 */
export type DealerPanelAccess =
  | { allowed: true }
  | { allowed: false; reason: "dealer-backend-unavailable" };

/** Whether this build may render the dealer panel for the current visitor. */
export function resolveDealerPanelAccess(): DealerPanelAccess {
  return { allowed: false, reason: "dealer-backend-unavailable" };
}

export const DEALER_PANEL_UNAVAILABLE_TITLE = "پنل نمایشگاه در دسترس نیست";

export const DEALER_PANEL_UNAVAILABLE_BODY =
  "حساب نمایشگاه هنوز به سامانه جدید منتقل نشده است. تا آن زمان ورود، ثبت‌نام و پنل نمایشگاه غیرفعال است و هیچ هویتی از این مسیر ساخته نمی‌شود.";
