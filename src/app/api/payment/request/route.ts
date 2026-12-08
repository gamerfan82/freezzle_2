/**
 * درخواست ایجاد تراکنش درگاه پرداخت
 *
 * این Route را بعد از گرفتن مرچنت‌کد (زرین‌پال / آیدی‌پی / ...) فعال کنید.
 * فعلاً پاسخ خطا می‌دهد تا فرانت به حالت mock برگردد.
 *
 * env پیشنهادی:
 *   PAYMENT_GATEWAY=zarinpal
 *   PAYMENT_MERCHANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
 *   PAYMENT_SANDBOX=true
 *   NEXT_PUBLIC_SITE_URL=https://yourdomain.ir
 */

import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderId,
      amount,
      description,
      callbackUrl,
      gateway = process.env.PAYMENT_GATEWAY || "zarinpal",
      merchantId = process.env.PAYMENT_MERCHANT_ID || "",
      sandbox = process.env.PAYMENT_SANDBOX !== "false",
    } = body as {
      orderId: string;
      amount: number;
      description: string;
      callbackUrl: string;
      phone?: string;
      gateway?: string;
      merchantId?: string;
      sandbox?: boolean;
    };

    if (!orderId || !amount || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "مبلغ یا شناسه سفارش نامعتبر است" },
        { status: 400 }
      );
    }

    if (!merchantId) {
      return NextResponse.json(
        {
          success: false,
          message:
            "مرچنت‌کد تنظیم نشده. PAYMENT_MERCHANT_ID را در env قرار دهید.",
        },
        { status: 503 }
      );
    }

    // ——— زرین‌پال ———
    if (gateway === "zarinpal") {
      const base = sandbox
        ? "https://sandbox.zarinpal.com/pg/v4/payment/request.json"
        : "https://api.zarinpal.com/pg/v4/payment/request.json";
      const startPay = sandbox
        ? "https://sandbox.zarinpal.com/pg/StartPay/"
        : "https://www.zarinpal.com/pg/StartPay/";

      const zpRes = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: merchantId,
          amount, // تومان
          description: description || `سفارش ${orderId}`,
          callback_url: callbackUrl,
          metadata: { order_id: orderId },
        }),
      });
      const zpData = await zpRes.json();
      const authority = zpData?.data?.authority;
      const code = zpData?.data?.code;
      if (code !== 100 || !authority) {
        return NextResponse.json(
          {
            success: false,
            message:
              zpData?.errors?.message ||
              `خطای زرین‌پال (کد ${code ?? "نامشخص"})`,
          },
          { status: 502 }
        );
      }
      return NextResponse.json({
        success: true,
        authority,
        redirectUrl: `${startPay}${authority}`,
      });
    }

    // ——— آیدی‌پی ———
    if (gateway === "idpay") {
      const base = sandbox
        ? "https://api.idpay.ir/v1.1/payment"
        : "https://api.idpay.ir/v1.1/payment";
      const idRes = await fetch(base, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": merchantId,
          "X-SANDBOX": sandbox ? "1" : "0",
        },
        body: JSON.stringify({
          order_id: orderId,
          amount: amount * 10, // ریال
          callback: callbackUrl,
          desc: description,
        }),
      });
      const idData = await idRes.json();
      if (!idData?.link || !idData?.id) {
        return NextResponse.json(
          {
            success: false,
            message: idData?.error_message || "خطای آیدی‌پی",
          },
          { status: 502 }
        );
      }
      return NextResponse.json({
        success: true,
        authority: idData.id,
        redirectUrl: idData.link,
      });
    }

    return NextResponse.json(
      { success: false, message: `درگاه ${gateway} پشتیبانی نشده` },
      { status: 400 }
    );
  } catch (e) {
    console.error("payment request error", e);
    return NextResponse.json(
      { success: false, message: "خطای داخلی سرور پرداخت" },
      { status: 500 }
    );
  }
}
