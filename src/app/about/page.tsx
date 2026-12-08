"use client";

import Link from "next/link";
import { useGoBack } from "@/lib/goBack";

export default function AboutPage() {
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
            <h1 className="text-xl md:text-2xl font-bold">درباره فری‌زل</h1>
            <p className="text-xs md:text-sm mt-1.5 md:mt-2 opacity-80 leading-6 md:leading-normal">بازار تخصصی خودرو در مناطق آزاد ایران</p>
          </div>

          <div className="px-5 py-6 md:px-8 md:py-8 space-y-6 md:space-y-8 text-sm md:text-[15px] leading-7 md:leading-8 text-[var(--text)] text-justify md:text-start">
            <section>
              <p>
                <strong>فری‌زل</strong> یک پلتفرم آنلاین تخصصی برای خرید و فروش خودرو در
                مناطق آزاد ایران است. برخلاف بازارهای عمومی خودرو، در فری‌زل فقط خودروهایی
                معامله می‌شوند که پلاک مناطق آزاد (قشم، کیش، ارس، اروند، ماکو، انزلی، چابهار
                و سایر مناطق) دارند.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)] text-start">هدف سایت</h2>
              <p>
                هدف فری‌زل ایجاد یک فضای شفاف و متمرکز برای کسانی است که در مناطق آزاد خودرو
                می‌خرند یا می‌فروشند. کاربران می‌توانند آگهی‌ها را بر اساس منطقه، برند، مدل
                و مشخصات فنی فیلتر کنند، خودروها را با هم مقایسه کنند و در صورت نیاز، خودرو
                را از بازار خلیج فارس (به‌ویژه امارات) سفارش دهند.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)] text-start">چه کارهایی در فری‌زل می‌توانید انجام دهید؟</h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  <strong>جستجو و خرید:</strong> مشاهده آگهی‌های خودرو با پلاک مناطق آزاد و
                  فیلتر بر اساس شهر، برند، قیمت و مشخصات
                </li>
                <li>
                  <strong>فروش:</strong> ثبت آگهی فروش برای خودروی خود در منطقه آزاد
                </li>
                <li>
                  <strong>مقایسه:</strong> مقایسه مشخصات فنی مدل‌های مختلف کنار هم
                </li>
                <li>
                  <strong>سفارش از امارات:</strong> مشاهده نمونه‌های موجود در بازار امارات و
                  ثبت سفارش برای تأمین و تحویل در منطقه آزاد مورد نظر
                </li>
                <li>
                  <strong>نمایشگاه‌داران:</strong> پنل اختصاصی برای نمایشگاه‌ها و فروشندگان
                  حرفه‌ای
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)] text-start">نقش فری‌زل در معامله</h2>
              <p>
                فری‌زل یک <strong>واسطه</strong> میان خریدار و فروشنده است. آگهی‌ها توسط
                کاربران و نمایشگاه‌داران ثبت می‌شوند و مسئولیت صحت اطلاعات، قیمت و وضعیت
                خودرو بر عهده ثبت‌کننده آگهی است. فری‌زل بستری برای نمایش، جستجو و ارتباط
                فراهم می‌کند و در سفارش‌های از امارات، هماهنگی تأمین و تحویل را تسهیل
                می‌نماید.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)] text-start">مناطق تحت پوشش</h2>
              <p>
                قشم، کیش، ارس، اروند، ماکو، انزلی، چابهار، مازندران و سایر مناطق آزاد —
                به‌علاوه امکان مشاهده و سفارش خودرو از بازار امارات و کشورهای حاشیه خلیج
                فارس.
              </p>
            </section>

            <section>
              <h2 className="text-base md:text-lg font-bold mb-2 md:mb-3 text-[var(--ink)] text-start">ارتباط با ما</h2>
              <p>
                برای پشتیبانی، پیشنهاد یا همکاری می‌توانید از صفحه{" "}
                <Link href="/contact" className="text-[var(--brass)] font-semibold hover:underline">
                  تماس با ما
                </Link>{" "}
                استفاده کنید. ساعات پاسخگویی: شنبه تا چهارشنبه، ۹ تا ۱۴.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
