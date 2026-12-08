/**
 * تأیید تراکنش بعد از بازگشت کاربر از درگاه
 */

import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderId,
      authority,
      amount,
      gateway = process.env.PAYMENT_GATEWAY || "zarinpal",
      merchantId = process.env.PAYMENT_MERCHANT_ID || "",
      sandbox = process.env.PAYMENT_SANDBOX !== "false",
    } = body as {
      orderId: string;
      authority: string;
      amount: number;
      gateway?: string;
      merchantId?: string;
      sandbox?: boolean;
    };

    if (!orderId || !authority || !amount) {
      return NextResponse.json(
        { success: false, message: "پارامترهای تأیید ناقص است" },
        { status: 400 }
      );
    }

    if (!merchantId) {
      return NextResponse.json(
        { success: false, message: "مرچنت‌کد تنظیم نشده" },
        { status: 503 }
      );
    }

    // ——— زرین‌پال ———
    if (gateway === "zarinpal") {
      const base = sandbox
        ? "https://sandbox.zarinpal.com/pg/v4/payment/verify.json"
        : "https://api.zarinpal.com/pg/v4/payment/verify.json";

      const zpRes = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: merchantId,
          amount,
          authority,
        }),
      });
      const zpData = await zpRes.json();
      const code = zpData?.data?.code;
      // 100 = موفق اولین بار، 101 = قبلاً تأیید شده
      if (code === 100 || code === 101) {
        return NextResponse.json({
          success: true,
          refId: String(zpData?.data?.ref_id ?? ""),
        });
      }
      return NextResponse.json(
        {
          success: false,
          message:
            zpData?.errors?.message ||
            `تأیید ناموفق زرین‌پال (کد ${code ?? "نامشخص"})`,
        },
        { status: 400 }
      );
    }

    // ——— آیدی‌پی ———
    if (gateway === "idpay") {
      const base = "https://api.idpay.ir/v1.1/payment/verify";
      const idRes = await fetch(base, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": merchantId,
          "X-SANDBOX": sandbox ? "1" : "0",
        },
        body: JSON.stringify({
          id: authority,
          order_id: orderId,
        }),
      });
      const idData = await idRes.json();
      if (idData?.status === 100 || idData?.status === 101) {
        return NextResponse.json({
          success: true,
          refId: String(idData?.track_id ?? idData?.payment?.track_id ?? ""),
        });
      }
      return NextResponse.json(
        {
          success: false,
          message: idData?.error_message || "تأیید ناموفق آیدی‌پی",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, message: `درگاه ${gateway} پشتیبانی نشده` },
      { status: 400 }
    );
  } catch (e) {
    console.error("payment verify error", e);
    return NextResponse.json(
      { success: false, message: "خطای داخلی تأیید پرداخت" },
      { status: 500 }
    );
  }
}
