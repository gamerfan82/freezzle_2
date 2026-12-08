"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import AuthModal, {
  getStoredPhone,
  getStoredDealer,
} from "@/components/AuthModal";
import { useGoBack } from "@/lib/goBack";

export default function SellGuidePage() {
  const router = useRouter();
  const goBack = useGoBack();
  const [showAuth, setShowAuth] = useState(false);

  const handleStartSell = useCallback(() => {
    const phone = getStoredPhone();
    const dealer = getStoredDealer();
    const ok =
      !!phone || (!!dealer && dealer.status === "approved");
    if (ok) {
      router.push("/panel/new");
      return;
    }
    setShowAuth(true);
  }, [router]);

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <header className="sticky top-0 z-40 bg-[var(--card)] border-b border-[var(--line)]">
        <div className="max-w-[800px] mx-auto px-3 py-3 md:px-6 md:py-4 flex items-center justify-between gap-2 md:gap-0">
          <Link
            href="/"
            className="font-extrabold text-[18px] md:text-[22px] tracking-tight flex items-baseline gap-0.5"
          >
            فری‌زل
            <span className="text-[var(--brass)]">.</span>
          </Link>
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1 md:gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-full border border-[var(--line)] text-xs md:text-sm font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--text)] transition-colors whitespace-nowrap md:whitespace-normal"
          >
            <span>
              بازگشت<span className="hidden md:inline"> به صفحه اصلی</span>
            </span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        </div>
      </header>

      <main className="max-w-[800px] mx-auto px-3 py-4 md:px-6 md:py-10">
        <div className="bg-white rounded-xl md:rounded-2xl border border-[var(--line)] shadow-sm overflow-hidden">
          <div className="bg-[var(--ink)] text-white px-4 py-5 md:px-8 md:py-7 text-center">
            <h1 className="text-xl md:text-2xl font-bold">راهنمای فروش خودرو</h1>
            <p className="text-xs md:text-sm mt-2 opacity-80">
              چطور در فری‌زل آگهی بگذارید و سریع‌تر بفروشید
            </p>
          </div>

          <div className="px-4 py-5 md:px-8 md:py-8 space-y-6 md:space-y-8 text-[14px] md:text-[15px] leading-7 md:leading-8 text-[var(--text)]">
            <section>
              <p>
                فری‌زل فقط مخصوص خودروهای با{" "}
                <strong>پلاک مناطق آزاد</strong> است. با رعایت نکات زیر، آگهی شما
                واضح‌تر دیده می‌شود و احتمال تماس خریدار بیشتر می‌شود.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۱. ورود و ثبت آگهی
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  با شماره موبایل وارد شوید یا اگر نمایشگاه‌دار هستید، از حساب
                  نمایشگاه استفاده کنید.
                </li>
                <li>
                  از دکمه <strong>فروش خودرو</strong> یا لینک «ثبت آگهی فروش» وارد
                  فرم ثبت آگهی شوید.
                </li>
                <li>
                  برند، مدل، سال، کارکرد، قیمت و منطقه آزاد را دقیق وارد کنید.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۲. عکس‌های خوب
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>حداقل ۶ تا ۸ عکس واضح از زوایای مختلف خودرو بگیرید.</li>
                <li>
                  نمای جلو، عقب، بغل‌ها، داخل کابین، کیلومترشمار و موتور را نشان
                  دهید.
                </li>
                <li>
                  در نور روز و بدون فیلتر عکس بگیرید؛ عکس‌های تار یا خیلی تاریک
                  کمتر دیده می‌شوند.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۳. قیمت و توضیحات
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  قیمت را منصفانه و نزدیک به بازار مناطق آزاد بگذارید تا تماس
                  بیشتری بگیرید.
                </li>
                <li>
                  وضعیت فنی، تصادف، رنگ‌شدگی، تعویض قطعات و مدارک را شفاف بنویسید.
                </li>
                <li>
                  اگر خودرو در منطقه خاصی است (مثلاً قشم یا کیش)، حتماً ذکر کنید.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۴. بعد از ثبت آگهی
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  آگهی پس از بررسی ممکن است منتشر شود؛ وضعیت را از پنل خود دنبال
                  کنید.
                </li>
                <li>
                  به پیام‌ها و تماس‌های خریداران به‌موقع پاسخ دهید.
                </li>
                <li>
                  در صورت فروش یا تغییر قیمت، آگهی را از پنل به‌روزرسانی یا ببندید.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۵. نکات امنیتی
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  پیش از معامله، هویت طرف مقابل و مدارک خودرو را بررسی کنید.
                </li>
                <li>
                  از واریز یا دریافت وجه خارج از مسیر مطمئن و بدون قرارداد خودداری
                  کنید.
                </li>
                <li>
                  فری‌زل واسطه است و مسئولیت صحت آگهی با ثبت‌کننده آن است.
                </li>
              </ul>
            </section>

            <div className="pt-4 border-t border-[var(--line)] flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStartSell}
                className="w-full sm:w-auto bg-[var(--red-text)] text-white px-6 py-3 rounded-lg font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                ثبت آگهی فروش
              </button>
              <button
                type="button"
                onClick={goBack}
                className="w-full sm:w-auto text-center px-6 py-3 rounded-lg border border-[var(--line)] text-sm font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--text)] transition-colors"
              >
                بازگشت به صفحه اصلی
              </button>
            </div>
          </div>
        </div>
      </main>

      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
        variant="sell"
        redirectTo="/panel/new"
        onSuccess={() => {
          setShowAuth(false);
          router.push("/panel/new");
        }}
        onDealerSuccess={(d) => {
          setShowAuth(false);
          if (d.status === "approved") {
            router.push("/panel/new");
          } else {
            router.push("/panel/dealer");
          }
        }}
      />
    </div>
  );
}
