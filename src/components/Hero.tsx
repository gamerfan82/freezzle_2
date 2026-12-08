"use client";

import { useRouter } from "next/navigation";

export default function Hero() {
  const router = useRouter();

  function goToOrder() {
    router.push("/order");
  }

  function goToBrowse() {
    router.push("/order?view=browse");
  }

  return (
    <section className="relative overflow-hidden text-white h-[430px] min-h-[430px]">
      {/* تصویر پس‌زمینه — طبیعی، بدون کشیدگی */}
      <img
        src="/hero-dubai-hero-natural.png"
        alt=""
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
        style={{ objectPosition: "center center", filter: "brightness(1.02) saturate(1.03)" }}
      />

      {/* گرادیان ملایم برای خوانایی متن */}
      <div className="absolute inset-0 bg-gradient-to-l from-black/30 via-black/10 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[var(--ink)]/35 via-transparent to-transparent" />

      <div className="relative max-w-[1180px] mx-auto px-6 py-8 md:py-12 h-[430px] min-h-[430px] flex items-center">
        <div className="max-w-[520px] text-right mr-auto relative z-10">
          <h1 className="font-extrabold text-[26px] sm:text-[32px] md:text-[36px] leading-[1.3] drop-shadow-lg">
            ماشین رویایت رو
            <br />
            <span className="text-[var(--brass-light)]">از امارات پیدا کن</span>
          </h1>

          <p className="mt-4 text-[#d4d0c8] text-[14px] md:text-[15px] leading-7 max-w-[440px]">
            فری زل پلی مطمئن بین تو و بازار خودروی امارات.
            خودروهای کارکرده و صفر، با مشخصات تأییدشده —
            مستقیم، شفاف و بدون ریسک.
          </p>

          {/* دکمه‌ها زیر متن — سمت راست */}
          <div className="mt-8 flex flex-wrap items-center gap-3 max-w-[440px]" dir="rtl">
            <button
              type="button"
              onClick={goToOrder}
              className="inline-flex items-center gap-2.5 font-bold text-[14.5px] md:text-[15px] px-6 py-3 rounded-xl
                bg-[var(--brass)] hover:bg-[var(--brass-light)]
                text-[var(--ink)]
                shadow-lg shadow-black/30 hover:shadow-xl hover:-translate-y-0.5
                transition-all duration-300 cursor-pointer"
            >
              سفارش ماشین از امارات
            </button>

            <button
              type="button"
              onClick={goToBrowse}
              className="inline-flex items-center gap-2 font-medium text-[14px] px-5 py-3 rounded-xl
                bg-white/10 hover:bg-white/18 backdrop-blur-sm
                border border-white/20 text-white
                transition-all duration-300 cursor-pointer"
            >
              خودروهای موجود در امارات 
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
