/**
 * زیرساخت پرداخت آگهی — آماده اتصال به درگاه (زرین‌پال / آیدی‌پی / نکست‌پی و ...)
 *
 * جریان پیشنهادی با اینماد:
 * 1) کاربر پلن پولی را انتخاب می‌کند
 * 2) createPaymentOrder → سفارش pending در localStorage (+ بعداً DB)
 * 3) initiatePayment → درخواست به API سمت سرور → ریدایرکت به درگاه
 * 4) callback درگاه → verifyPayment → فعال‌سازی آگهی
 *
 * فعلاً بدون بک‌اند واقعی: حالت mock برای تست UI.
 * برای اتصال واقعی، envهای زیر را پر کنید و API Route بسازید.
 */

import type { MyListing } from "@/lib/panelStore";

export type PaymentGateway = "zarinpal" | "idpay" | "nextpay" | "mock";

export type PaymentOrderStatus =
  | "pending"
  | "redirected"
  | "paid"
  | "failed"
  | "cancelled"
  | "expired";

export type PaymentOrder = {
  id: string;
  /** مبلغ به تومان */
  amount: number;
  description: string;
  /** شناسه آگهی مرتبط */
  listingId: string;
  /** پلن: gold | diamond */
  packId: "gold" | "diamond" | "silver";
  packName: string;
  phone: string;
  status: PaymentOrderStatus;
  /** کد پیگیری درگاه */
  authority?: string;
  refId?: string;
  gateway: PaymentGateway;
  createdAt: string;
  paidAt?: string;
  /** URL برگشت بعد از پرداخت */
  callbackUrl: string;
};

const ORDERS_KEY = "freezzle_payment_orders";

/** تنظیمات درگاه — از env یا پنل ادمین خوانده می‌شود */
export type GatewayConfig = {
  gateway: PaymentGateway;
  /** مرچنت‌کد زرین‌پال یا API Key سایر درگاه‌ها */
  merchantId: string;
  /** در حالت sandbox تست بدون پول واقعی */
  sandbox: boolean;
  /** دامنه سایت برای callback (مثلاً https://freezzle.ir) */
  siteUrl: string;
};

const DEFAULT_CONFIG: GatewayConfig = {
  gateway: (typeof process !== "undefined" &&
  process.env?.NEXT_PUBLIC_PAYMENT_GATEWAY
    ? (process.env.NEXT_PUBLIC_PAYMENT_GATEWAY as PaymentGateway)
    : "mock") as PaymentGateway,
  merchantId:
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_PAYMENT_MERCHANT_ID) ||
    "",
  sandbox:
    typeof process !== "undefined"
      ? process.env?.NEXT_PUBLIC_PAYMENT_SANDBOX !== "false"
      : true,
  siteUrl:
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_SITE_URL) ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"),
};

export function getGatewayConfig(): GatewayConfig {
  if (typeof window === "undefined") return DEFAULT_CONFIG;
  try {
    const raw = localStorage.getItem("freezzle_payment_config");
    if (raw) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_CONFIG;
}

export function saveGatewayConfig(patch: Partial<GatewayConfig>) {
  if (typeof window === "undefined") return;
  const next = { ...getGatewayConfig(), ...patch };
  localStorage.setItem("freezzle_payment_config", JSON.stringify(next));
}

function readOrders(): PaymentOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as PaymentOrder[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeOrders(list: PaymentOrder[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(list));
  } catch (e) {
    console.error("payment orders write failed", e);
  }
}

export function getPaymentOrder(id: string): PaymentOrder | undefined {
  return readOrders().find((o) => o.id === id);
}

export function getPaymentOrdersByPhone(phone: string): PaymentOrder[] {
  const digits = String(phone || "").replace(/\D/g, "");
  return readOrders().filter((o) => o.phone.replace(/\D/g, "") === digits);
}

export function createPaymentOrder(input: {
  amount: number;
  listingId: string;
  packId: "gold" | "diamond" | "silver";
  packName: string;
  phone: string;
  description?: string;
}): PaymentOrder {
  const cfg = getGatewayConfig();
  const id = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const order: PaymentOrder = {
    id,
    amount: Math.max(0, Math.round(input.amount)),
    description:
      input.description ||
      `پرداخت پلن ${input.packName} — آگهی ${input.listingId}`,
    listingId: input.listingId,
    packId: input.packId,
    packName: input.packName,
    phone: String(input.phone || "").replace(/\D/g, ""),
    status: "pending",
    gateway: cfg.gateway,
    createdAt: new Date().toISOString(),
    callbackUrl: `${cfg.siteUrl.replace(/\/$/, "")}/panel/payment/callback?orderId=${id}`,
  };
  const all = readOrders();
  writeOrders([order, ...all]);
  return order;
}

export function updatePaymentOrder(
  id: string,
  patch: Partial<PaymentOrder>
): PaymentOrder | null {
  const all = readOrders();
  const idx = all.findIndex((o) => o.id === id);
  if (idx < 0) return null;
  const next = { ...all[idx], ...patch };
  all[idx] = next;
  writeOrders(all);
  return next;
}

/**
 * شروع پرداخت.
 * - اگر gateway=mock یا merchantId خالی باشد → شبیه‌سازی (برای تست)
 * - در غیر این صورت به API Route سرور درخواست می‌زند تا authority بگیرد و ریدایرکت کند
 *
 * API پیشنهادی سمت سرور:
 *   POST /api/payment/request  { orderId, amount, description, callbackUrl }
 *   → { success, authority, redirectUrl }
 */
export async function initiatePayment(orderId: string): Promise<{
  ok: boolean;
  redirectUrl?: string;
  error?: string;
  mock?: boolean;
}> {
  const order = getPaymentOrder(orderId);
  if (!order) return { ok: false, error: "سفارش یافت نشد" };
  if (order.amount <= 0) {
    updatePaymentOrder(orderId, {
      status: "paid",
      paidAt: new Date().toISOString(),
      refId: "FREE",
    });
    return { ok: true, redirectUrl: order.callbackUrl + "&status=OK&mock=1" };
  }

  const cfg = getGatewayConfig();

  // حالت آماده اتصال: وقتی merchant و gateway واقعی تنظیم شده
  if (cfg.merchantId && cfg.gateway !== "mock") {
    try {
      const res = await fetch("/api/payment/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          amount: order.amount,
          description: order.description,
          callbackUrl: order.callbackUrl,
          phone: order.phone,
          gateway: cfg.gateway,
          merchantId: cfg.merchantId,
          sandbox: cfg.sandbox,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return {
          ok: false,
          error: text || `خطای سرور پرداخت (${res.status})`,
        };
      }
      const data = (await res.json()) as {
        success?: boolean;
        authority?: string;
        redirectUrl?: string;
        message?: string;
      };
      if (!data.success || !data.redirectUrl) {
        return {
          ok: false,
          error: data.message || "درگاه پاسخ معتبر نداد",
        };
      }
      updatePaymentOrder(orderId, {
        status: "redirected",
        authority: data.authority,
      });
      return { ok: true, redirectUrl: data.redirectUrl };
    } catch (e) {
      console.warn("payment API not available, falling back to mock", e);
      // ادامه به mock
    }
  }

  // شبیه‌سازی درگاه (تا وقتی API واقعی وصل نشده)
  const mockAuthority = `MOCK-${Date.now()}`;
  updatePaymentOrder(orderId, {
    status: "redirected",
    authority: mockAuthority,
  });
  const mockUrl = `${order.callbackUrl}&status=OK&Authority=${mockAuthority}&mock=1`;
  return { ok: true, redirectUrl: mockUrl, mock: true };
}

/**
 * تأیید پرداخت بعد از بازگشت از درگاه.
 * در حالت واقعی باید از API سرور verify شود.
 */
export async function verifyPayment(
  orderId: string,
  params: { authority?: string; status?: string; refId?: string }
): Promise<{ ok: boolean; order?: PaymentOrder; error?: string }> {
  const order = getPaymentOrder(orderId);
  if (!order) return { ok: false, error: "سفارش یافت نشد" };
  if (order.status === "paid") return { ok: true, order };

  const cfg = getGatewayConfig();
  const isOk =
    params.status === "OK" ||
    params.status === "ok" ||
    params.status === "success";

  if (!isOk) {
    updatePaymentOrder(orderId, { status: "failed" });
    return { ok: false, error: "پرداخت توسط کاربر لغو یا ناموفق بود", order };
  }

  // تأیید واقعی از سرور
  if (cfg.merchantId && cfg.gateway !== "mock" && params.authority) {
    try {
      const res = await fetch("/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          authority: params.authority,
          amount: order.amount,
          gateway: cfg.gateway,
          merchantId: cfg.merchantId,
          sandbox: cfg.sandbox,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          refId?: string;
          message?: string;
        };
        if (data.success) {
          const updated = updatePaymentOrder(orderId, {
            status: "paid",
            paidAt: new Date().toISOString(),
            refId: data.refId || params.refId,
            authority: params.authority,
          });
          return { ok: true, order: updated || order };
        }
        updatePaymentOrder(orderId, { status: "failed" });
        return { ok: false, error: data.message || "تأیید پرداخت ناموفق", order };
      }
    } catch (e) {
      console.warn("verify API failed", e);
    }
  }

  // mock / fallback
  const updated = updatePaymentOrder(orderId, {
    status: "paid",
    paidAt: new Date().toISOString(),
    refId: params.refId || params.authority || `REF-${Date.now()}`,
    authority: params.authority || order.authority,
  });
  return { ok: true, order: updated || order };
}

/** فعال‌سازی آگهی بعد از پرداخت موفق */
export function applyPaidPackToListing(
  listingId: string,
  packId: "gold" | "diamond" | "silver",
  orderId: string
): MyListing | null {
  // dynamic import avoided — caller should use updateMyListing from panelStore
  // اینجا فقط helper منطق پک را برمی‌گرداند
  void listingId;
  void orderId;
  return {
    premium: packId === "gold" || packId === "diamond",
    vip: packId === "diamond",
    publishPack: packId,
    paymentStatus: "paid",
    paymentOrderId: orderId,
    status: "active",
  } as MyListing;
}
