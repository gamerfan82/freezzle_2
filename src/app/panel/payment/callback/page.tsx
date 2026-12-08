"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { verifyPayment } from "@/lib/payment";
import { updateMyListing, getMyListingById } from "@/lib/panelStore";
import { initialPackFields } from "@/lib/listingRank";

function PaymentCallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "fail">("loading");
  const [message, setMessage] = useState("در حال تأیید پرداخت...");
  const [listingId, setListingId] = useState<string | null>(null);

  useEffect(() => {
    const orderId = params.get("orderId") || "";
    const status = params.get("status") || params.get("Status") || "";
    const authority = params.get("Authority") || params.get("authority") || "";
    const refId = params.get("RefID") || params.get("refId") || "";

    if (!orderId) {
      setState("fail");
      setMessage("شناسه سفارش نامعتبر است.");
      return;
    }

    (async () => {
      const result = await verifyPayment(orderId, {
        status: status || "OK",
        authority: authority || undefined,
        refId: refId || undefined,
      });

      if (!result.ok || !result.order) {
        setState("fail");
        setMessage(result.error || "پرداخت تأیید نشد.");
        if (result.order?.listingId) {
          updateMyListing(result.order.listingId, {
            paymentStatus: "failed",
            status: "pending",
          });
        }
        return;
      }

      const order = result.order;
      const listing = getMyListingById(order.listingId);
      if (listing) {
        const packId =
          order.packId === "gold" || order.packId === "diamond"
            ? order.packId
            : "silver";
        const packFields = initialPackFields(packId);
        const ttlDays = packId === "diamond" ? 60 : packId === "gold" ? 45 : 30;
        updateMyListing(order.listingId, {
          status: "active",
          paymentStatus: "paid",
          paymentOrderId: order.id,
          ...packFields,
          publishPackName: order.packName,
          postedAt: packFields.packStartedAt,
          expiresAt: new Date(
            Date.now() + ttlDays * 24 * 60 * 60 * 1000
          ).toISOString(),
        });
        setListingId(order.listingId);
      }

      setState("ok");
      // P4-10.4.2-D — a local listing is never published by a payment result.
      setMessage(
        order.amount > 0
          ? `پرداخت ${order.amount.toLocaleString("fa-IR")} تومان با موفقیت انجام شد. پلن روی آگهی محلی شما ثبت شد؛ این آگهی در سایت منتشر نمی‌شود.`
          : "پرداخت تأیید شد. این آگهی محلی است و در سایت منتشر نمی‌شود."
      );
    })();
  }, [params]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-lg p-8 text-center">
        {state === "loading" && (
          <>
            <div className="mx-auto mb-4 h-12 w-12 rounded-full border-4 border-slate-200 border-t-[var(--green,#0d5c4b)] animate-spin" />
            <p className="text-slate-600 text-[15px]">{message}</p>
          </>
        )}
        {state === "ok" && (
          <>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 mb-2">پرداخت موفق</h1>
            <p className="text-slate-600 text-[14px] leading-relaxed mb-6">{message}</p>
            <div className="flex flex-col gap-2">
              <Link
                href="/panel"
                className="rounded-xl bg-[var(--green,#0d5c4b)] text-white py-3 text-[14px] font-bold hover:opacity-90"
              >
                بازگشت به پنل
              </Link>
              {listingId && (
                <Link
                  href="/panel?tab=listings"
                  className="rounded-xl border border-slate-200 py-3 text-[14px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  مشاهده آگهی در پنل
                </Link>
              )}
            </div>
          </>
        )}
        {state === "fail" && (
          <>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 mb-2">پرداخت ناموفق</h1>
            <p className="text-slate-600 text-[14px] leading-relaxed mb-6">{message}</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => router.push("/panel/new")}
                className="rounded-xl bg-[var(--green,#0d5c4b)] text-white py-3 text-[14px] font-bold hover:opacity-90"
              >
                تلاش مجدد
              </button>
              <Link
                href="/panel"
                className="rounded-xl border border-slate-200 py-3 text-[14px] font-bold text-slate-700 hover:bg-slate-50"
              >
                بازگشت به پنل
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-slate-500">
          در حال بارگذاری...
        </div>
      }
    >
      <PaymentCallbackInner />
    </Suspense>
  );
}
