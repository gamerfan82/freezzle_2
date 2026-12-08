"use client";

const toFa = (n: number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

type PaginationProps = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
};

export default function Pagination({ page, totalPages, onChange }: PaginationProps) {
  const total = Math.max(1, totalPages);

  // ساخت لیست صفحات با ...
  const getPages = () => {
    const pages: (number | "...")[] = [];

    if (total <= 7) {
      // اگر صفحات کم باشه، همه رو نشون بده
      for (let i = 1; i <= total; i++) pages.push(i);
      return pages;
    }

    // همیشه صفحه ۱
    pages.push(1);

    if (page > 3) {
      pages.push("...");
    }

    // صفحات اطراف صفحه فعلی
    const start = Math.max(2, page - 1);
    const end = Math.min(total - 1, page + 1);

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    if (page < total - 2) {
      pages.push("...");
    }

    // همیشه صفحه آخر
    if (total > 1) {
      pages.push(total);
    }

    return pages;
  };

  const pages = getPages();

  // فقط کلاس‌های max-sm (موبایل) تغییر کرده — دسکتاپ دست‌نخورده
  // صفحات کم → دکمه بزرگ ۴۴px و عدد ۱۷px؛ صفحات زیاد → فشرده ۳۶px و عدد ۱۵px
  const roomy = pages.length <= 5;
  // دقیقاً ۷ صفحه بدون «...» → ۷ عدد + ۲ فلش؛ کمی فشرده‌تر تا سرریز نکند
  const tight = pages.length === 7 && !pages.includes("...");
  const mSize = roomy
    ? "max-sm:w-10 max-sm:h-10 max-sm:text-[16px]"
    : tight
      ? "max-sm:w-8 max-sm:h-9 max-sm:text-[15px]"
      : "max-sm:w-9 max-sm:h-9 max-sm:text-[15px]";
  const mDots = roomy
    ? "max-sm:w-6 max-sm:h-10 max-sm:text-[16px]"
    : "max-sm:w-5 max-sm:h-9 max-sm:text-[15px]";

  const btn = `w-10 h-10 md:w-11 md:h-11 ${mSize} rounded-xl border border-[var(--line)] bg-white text-[14px] font-semibold text-[var(--text)] flex items-center justify-center hover:border-[var(--green)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[var(--line)]`;

  const active = `w-10 h-10 md:w-11 md:h-11 ${mSize} rounded-xl bg-[var(--ink)] text-white text-[14px] font-bold flex items-center justify-center`;

  const dots = `w-10 h-10 md:w-11 md:h-11 ${mDots} flex items-center justify-center text-[var(--text)] text-[14px] select-none`;

  return (
    <div
      className="flex items-center justify-between gap-3 py-2 max-w-md mx-auto w-full max-sm:gap-1"
      dir="rtl"
    >
      {/* قبلی‌ها */}
      <div className="flex items-center gap-1.5 max-sm:gap-1">
        <button
          className={`${btn} max-sm:hidden`}
          disabled={page <= 1}
          onClick={() => onChange(1)}
          aria-label="صفحه اول"
        >
          «
        </button>
        <button
          className={btn}
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="قبلی"
        >
          ‹
        </button>
      </div>

      {/* شماره صفحات — در RTL صفحه ۱ سمت راست است */}
      <div className="flex items-center gap-1.5 max-sm:gap-0.5">
        {pages.map((p, index) =>
          p === "..." ? (
            <span key={`dots-${index}`} className={dots}>
              ...
            </span>
          ) : (
            <button
              key={p}
              className={p === page ? active : btn}
              onClick={() => onChange(p)}
            >
              {toFa(p)}
            </button>
          )
        )}
      </div>

      {/* بعدی‌ها */}
      <div className="flex items-center gap-1.5 max-sm:gap-1">
        <button
          className={btn}
          disabled={page >= total}
          onClick={() => onChange(page + 1)}
          aria-label="بعدی"
        >
          ›
        </button>
        <button
          className={`${btn} max-sm:hidden`}
          disabled={page >= total}
          onClick={() => onChange(total)}
          aria-label="صفحه آخر"
        >
          »
        </button>
      </div>
    </div>
  );
}
