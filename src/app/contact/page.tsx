"use client";

import Link from "next/link";
import { useGoBack } from "@/lib/goBack";

export default function ContactPage() {
  const goBack = useGoBack();
  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <header className="sticky top-0 z-40 bg-[var(--card)] border-b border-[var(--line)]">
        <div className="max-w-[800px] mx-auto px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="font-extrabold text-[20px] md:text-[22px] tracking-tight flex items-baseline gap-0.5"
          >
            فری‌زل
            <span className="text-[var(--brass)]">.</span>
          </Link>
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-full border border-[var(--line)] text-xs md:text-sm font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="md:hidden">بازگشت</span>
            <span className="hidden md:inline">بازگشت به صفحه اصلی</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        </div>
      </header>

      <main className="max-w-[800px] mx-auto px-4 py-5 md:px-6 md:py-10">
        <div className="bg-white rounded-xl md:rounded-2xl border border-[var(--line)] shadow-sm overflow-hidden">
          <div className="bg-[var(--ink)] text-white px-5 py-6 md:px-8 md:py-7 text-center">
            <h1 className="text-xl md:text-2xl font-bold">تماس با ما</h1>
            <p className="text-xs md:text-sm mt-1.5 md:mt-2 opacity-80 leading-6 md:leading-normal">پشتیبانی و ارتباط با تیم فری‌زل</p>
          </div>

          <div className="px-5 py-6 md:px-8 md:py-8 space-y-6 md:space-y-8 text-sm md:text-[15px] leading-7 md:leading-8 text-[var(--text)]">
            <section>
              <p className="text-justify md:text-start">
                برای پرسش درباره آگهی‌ها، سفارش خودرو از امارات، همکاری نمایشگاه یا سایر
                موضوعات، از راه‌های زیر با ما در ارتباط باشید.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 md:mb-4 text-[var(--ink)]">راه‌های ارتباطی</h2>
              <ul className="space-y-3 md:space-y-4">
                <li className="flex items-start gap-3">
                  <span className="mt-1.5 w-8 h-8 rounded-full bg-[var(--brass-pale)] flex items-center justify-center shrink-0">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brass)" strokeWidth="2">
                      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--ink)]">تلفن پشتیبانی</p>
                    <a href="tel:+982191001234" className="text-[var(--brass)] font-medium hover:underline" dir="ltr">
                      ۰۲۱-۹۱۰۰۱۲۳۴
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-1.5 w-8 h-8 rounded-full bg-[var(--brass-pale)] flex items-center justify-center shrink-0">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brass)" strokeWidth="2">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <path d="M22 6l-10 7L2 6" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--ink)]">ایمیل</p>
                    <a href="mailto:info@freezzle.ir" className="text-[var(--brass)] font-medium hover:underline break-all" dir="ltr">
                      info@freezzle.ir
                    </a>
                  </div>
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)]">ساعات پاسخگویی</h2>
              <p className="inline-flex items-center gap-2 text-[13px] md:text-[14px] leading-6 md:leading-8 bg-[var(--paper)] border border-[var(--line)] rounded-lg px-3 py-2 md:px-4 md:py-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--brass)] shrink-0" />
                شنبه تا چهارشنبه، از ساعت ۹ الی ۱۴
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)]">ثبت شکایت</h2>
              <p className="text-justify md:text-start">
                در صورت بروز مشکل در معامله یا آگهی، می‌توانید از صفحه{" "}
                <Link href="/complaints" className="text-[var(--brass)] font-semibold hover:underline">
                  ثبت شکایات
                </Link>{" "}
                موضوع را پیگیری کنید.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
