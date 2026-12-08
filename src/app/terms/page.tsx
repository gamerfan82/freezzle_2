"use client";

import Link from "next/link";
import { useGoBack } from "@/lib/goBack";

export default function TermsPage() {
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
            <h1 className="text-xl md:text-2xl font-bold">شرایط استفاده</h1>
            <p className="text-xs md:text-sm mt-2 opacity-80">
              آخرین به‌روزرسانی: مرداد ۱۴۰۵
            </p>
          </div>

          <div className="px-4 py-5 md:px-8 md:py-8 space-y-6 md:space-y-8 text-[14px] md:text-[15px] leading-7 md:leading-8 text-[var(--text)]">
            {/* مقدمه */}
            <section>
              <p>
                به پلتفرم <strong>فری‌زل</strong> خوش آمدید. فری‌زل یک سامانه تخصصی
                خرید و فروش خودروهای پلاک مناطق آزاد ایران است. استفاده از خدمات
                این پلتفرم به معنای پذیرش کامل شرایط و قوانین زیر است. لطفاً قبل
                از ثبت‌نام یا ثبت آگهی، این متن را با دقت مطالعه کنید.
              </p>
            </section>

            {/* ۱ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۱. تعاریف
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  <strong>فری‌زل / پلتفرم:</strong> وب‌سایت و خدمات مرتبط با دامنه
                  و اپلیکیشن فری‌زل.
                </li>
                <li>
                  <strong>کاربر:</strong> هر شخص حقیقی که در پلتفرم ثبت‌نام کرده
                  یا از خدمات آن استفاده می‌کند.
                </li>
                <li>
                  <strong>نمایشگاه‌دار:</strong> شخص حقیقی یا حقوقی که پس از احراز
                  هویت، مجاز به ثبت آگهی حرفه‌ای خودرو در مناطق آزاد است.
                </li>
                <li>
                  <strong>آگهی:</strong> اطلاعات خودرویی که توسط کاربر یا
                  نمایشگاه‌دار برای فروش منتشر می‌شود.
                </li>
              </ul>
            </section>

            {/* ۲ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۲. شرایط ثبت‌نام و احراز هویت
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  ثبت‌نام کاربران عادی با شماره موبایل معتبر ایرانی انجام می‌شود.
                </li>
                <li>
                  نمایشگاه‌داران موظف به ارائه اطلاعات هویتی صحیح (از جمله کد
                  ملی، نام مدیر، منطقه آزاد فعالیت و در صورت امکان پروانه کسب)
                  هستند.
                </li>
                <li>
                  فری‌زل حق بررسی، تأیید یا رد درخواست عضویت نمایشگاه را تا ۴۸
                  ساعت کاری محفوظ می‌دارد.
                </li>
                <li>
                  ارائه اطلاعات نادرست یا جعلی می‌تواند منجر به تعلیق یا حذف حساب
                  کاربری شود.
                </li>
              </ul>
            </section>

            {/* ۳ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۳. ثبت و انتشار آگهی
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  آگهی‌ها باید مربوط به خودروهای دارای پلاک مناطق آزاد ایران
                  باشند.
                </li>
                <li>
                  اطلاعات آگهی (مشخصات فنی، قیمت، وضعیت، تصاویر) باید واقعی و
                  دقیق باشد.
                </li>
                <li>
                  انتشار آگهی خودروهای مسروقه، دارای مشکل حقوقی، یا بدون مجوز
                  قانونی ممنوع است.
                </li>
                <li>
                  فری‌زل حق حذف یا ویرایش آگهی‌های مغایر با قوانین یا ناقض حقوق
                  دیگران را دارد.
                </li>
                <li>
                  نمایشگاه‌داران تأییدشده می‌توانند تعداد بیشتری آگهی نسبت به
                  کاربران عادی ثبت کنند.
                </li>
              </ul>
            </section>

            {/* ۴ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۴. مسئولیت‌های کاربران و نمایشگاه‌داران
              </h2>
              <ul className="list-disc pr-5 md:pr-6 space-y-2">
                <li>
                  کاربر مسئول صحت اطلاعات حساب کاربری و آگهی‌های خود است.
                </li>
                <li>
                  معامله نهایی بین خریدار و فروشنده انجام می‌شود و فری‌زل طرف
                  معامله نیست.
                </li>
                <li>
                  کاربران موظف‌اند قبل از هرگونه پرداخت یا انتقال خودرو، از صحت
                  مدارک و وضعیت حقوقی خودرو اطمینان حاصل کنند.
                </li>
                <li>
                  هرگونه سوءاستفاده، کلاهبرداری، یا انتشار محتوای غیرقانونی
                  ممنوع بوده و پیگرد قانونی خواهد داشت.
                </li>
              </ul>
            </section>

            {/* ۵ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۵. محدودیت مسئولیت فری‌زل
              </h2>
              <p>
                فری‌زل صرفاً یک پلتفرم واسطه‌گری است و هیچ‌گونه مسئولیتی در قبال
                صحت اطلاعات آگهی‌ها، کیفیت خودرو، انجام معامله، یا اختلافات بین
                کاربران ندارد. کاربران با استفاده از پلتفرم، این محدودیت مسئولیت
                را می‌پذیرند.
              </p>
            </section>

            {/* ۶ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۶. مالکیت فکری
              </h2>
              <p>
                تمام حقوق مربوط به نام تجاری، لوگو، طراحی، محتوا و نرم‌افزار
                فری‌زل متعلق به صاحبان پلتفرم است. کپی‌برداری یا استفاده تجاری
                بدون مجوز کتبی ممنوع است.
              </p>
            </section>

            {/* ۷ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۷. تغییرات شرایط
              </h2>
              <p>
                فری‌زل می‌تواند این شرایط را در هر زمان به‌روزرسانی کند. نسخه
                جدید از طریق همین صفحه منتشر می‌شود و ادامه استفاده از خدمات به
                معنای پذیرش شرایط جدید است.
              </p>
            </section>

            {/* ۸ */}
            <section>
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                ۸. قانون حاکم و حل اختلاف
              </h2>
              <p>
                این شرایط تابع قوانین جمهوری اسلامی ایران است. در صورت بروز
                اختلاف، ابتدا از طریق مذاکره و در صورت عدم توافق، از طریق مراجع
                صالح قضایی ایران رسیدگی خواهد شد.
              </p>
            </section>

            {/* تماس */}
            <section className="pt-4 border-t border-[var(--line)]">
              <h2 className="text-base md:text-lg font-bold mb-3 text-[var(--ink)]">
                تماس با ما
              </h2>
              <p>
                در صورت وجود سؤال درباره شرایط استفاده، می‌توانید از طریق پشتیبانی
                فری‌زل با ما در ارتباط باشید.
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
