"use client";

import Link from "next/link";
import { useGoBack } from "@/lib/goBack";

export default function PrivacyPage() {
  const goBack = useGoBack();

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      {/* Header ساده */}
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
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        </div>
      </header>

      <main className="max-w-[800px] mx-auto px-3 py-4 md:px-6 md:py-10">
        <div className="bg-white rounded-xl md:rounded-2xl border border-[var(--line)] shadow-sm overflow-hidden">
          {/* عنوان */}
          <div className="bg-[var(--ink)] text-white px-4 py-5 md:px-8 md:py-7 text-center">
            <h1 className="text-xl md:text-2xl font-bold">حریم خصوصی</h1>
            <p className="text-xs md:text-sm mt-2 opacity-80">
              آخرین به‌روزرسانی: مرداد ۱۴۰۵
            </p>
          </div>

          <div className="px-4 py-5 md:px-8 md:py-8 space-y-6 md:space-y-8 text-[14px] md:text-[15px] leading-7 md:leading-8 text-[var(--text)]">
            {/* مقدمه */}
            <section>
              <p>
                پلتفرم <strong>فری‌زل</strong> به حریم خصوصی کاربران خود احترام
                می‌گذارد. این سند توضیح می‌دهد که چه اطلاعاتی از شما جمع‌آوری
                می‌شود، چگونه استفاده می‌گردد و چه حقوقی در این زمینه دارید.
              </p>
            </section>

            {/* ۱ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۱. اطلاعاتی که جمع‌آوری می‌کنیم
              </h2>
              <p className="mb-3">ممکن است اطلاعات زیر را از شما دریافت کنیم:</p>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  <strong>اطلاعات هویتی:</strong> شماره موبایل، نام و نام
                  خانوادگی، کد ملی (اختیاری)، ایمیل.
                </li>
                <li>
                  <strong>اطلاعات نمایشگاه:</strong> نام نمایشگاه، منطقه آزاد
                  فعالیت، آدرس.
                </li>
                <li>
                  <strong>اطلاعات آگهی:</strong> مشخصات خودرو، قیمت، تصاویر و
                  توضیحات مربوط به آگهی.
                </li>
                <li>
                  <strong>اطلاعات فنی:</strong> آدرس IP، نوع مرورگر، دستگاه و
                  داده‌های مربوط به استفاده از سایت (از طریق کوکی‌ها و ابزارهای
                  تحلیلی).
                </li>
              </ul>
            </section>

            {/* ۲ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۲. نحوه استفاده از اطلاعات
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>ارائه و بهبود خدمات پلتفرم فری‌زل</li>
                <li>احراز هویت کاربران و نمایشگاه‌داران</li>
                <li>ارتباط با شما در مورد وضعیت حساب، آگهی‌ها یا پشتیبانی</li>
                <li>جلوگیری از کلاهبرداری و سوءاستفاده</li>
                <li>تحلیل آماری برای بهبود تجربه کاربری (به‌صورت ناشناس)</li>
                <li>رعایت الزامات قانونی</li>
              </ul>
            </section>

            {/* ۳ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۳. اشتراک‌گذاری اطلاعات
              </h2>
              <p className="mb-3">
                فری‌زل اطلاعات شخصی شما را به اشخاص ثالث نمی‌فروشد. اطلاعات تنها
                در موارد زیر ممکن است به اشتراک گذاشته شود:
              </p>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  با ارائه‌دهندگان خدمات فنی (مثل میزبانی سرور یا سرویس پیامک)
                  که متعهد به حفظ محرمانگی هستند.
                </li>
                <li>
                  در صورت الزام قانونی یا درخواست مراجع قضایی و انتظامی صالح.
                </li>
                <li>
                  برای حفاظت از حقوق، امنیت و اموال فری‌زل یا کاربران دیگر.
                </li>
              </ul>
            </section>

            {/* ۴ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۴. امنیت اطلاعات
              </h2>
              <p>
                ما از اقدامات فنی و سازمانی مناسب برای حفاظت از اطلاعات شما در
                برابر دسترسی غیرمجاز، از دست رفتن یا افشا استفاده می‌کنیم. با این
                حال، هیچ روش انتقال یا ذخیره‌سازی الکترونیکی کاملاً امن نیست و
                نمی‌توانیم امنیت مطلق را تضمین کنیم.
              </p>
            </section>

            {/* ۵ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۵. کوکی‌ها و فناوری‌های مشابه
              </h2>
              <p>
                فری‌زل ممکن است از کوکی‌ها و فناوری‌های مشابه برای بهبود عملکرد
                سایت، به‌خاطر سپردن تنظیمات شما و تحلیل ترافیک استفاده کند. شما
                می‌توانید از طریق تنظیمات مرورگر خود، کوکی‌ها را مدیریت یا غیرفعال
                کنید. غیرفعال کردن کوکی‌ها ممکن است برخی قابلیت‌های سایت را محدود
                کند.
              </p>
            </section>

            {/* ۶ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۶. حقوق شما
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>دسترسی به اطلاعات شخصی خود و درخواست اصلاح آن‌ها</li>
                <li>درخواست حذف حساب کاربری (با رعایت الزامات قانونی)</li>
                <li>مخالفت با پردازش برخی داده‌ها در موارد مجاز</li>
                <li>دریافت اطلاعات درباره نحوه استفاده از داده‌هایتان</li>
              </ul>
              <p className="mt-3">
                برای اعمال این حقوق می‌توانید از طریق پشتیبانی فری‌زل با ما تماس
                بگیرید.
              </p>
            </section>

            {/* ۷ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۷. نگهداری اطلاعات
              </h2>
              <p>
                اطلاعات شما تا زمانی که حساب کاربری فعال باشد یا برای ارائه
                خدمات و رعایت الزامات قانونی لازم باشد، نگهداری می‌شود. پس از حذف
                حساب، اطلاعات در بازه زمانی معقول و مطابق با قوانین مربوطه حذف یا
                ناشناس‌سازی خواهند شد.
              </p>
            </section>

            {/* ۸ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۸. تغییرات این سیاست
              </h2>
              <p>
                ممکن است این سند حریم خصوصی را به‌روزرسانی کنیم. تغییرات مهم از
                طریق همین صفحه اعلام می‌شود. ادامه استفاده از خدمات پس از اعمال
                تغییرات، به معنای پذیرش نسخه جدید است.
              </p>
            </section>

            {/* ۹ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۹. قانون حاکم
              </h2>
              <p>
                این سیاست حریم خصوصی تابع قوانین جمهوری اسلامی ایران، از جمله
                قانون تجارت الکترونیکی و مقررات مربوط به حفاظت از داده‌های شخصی
                است.
              </p>
            </section>

            {/* تماس */}
            <section className="pt-4 border-t border-[var(--line)]">
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                تماس با ما
              </h2>
              <p>
                اگر سؤالی درباره حریم خصوصی یا نحوه پردازش اطلاعات خود دارید، از
                طریق پشتیبانی فری‌زل با ما در ارتباط باشید.
              </p>
            </section>
          </div>
        </div>

        <div className="text-center mt-5 md:mt-8">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--green)] hover:underline"
          >
            <span>
              بازگشت<span className="hidden md:inline"> به صفحه اصلی</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        </div>
      </main>
    </div>
  );
}
