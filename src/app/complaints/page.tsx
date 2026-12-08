"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useGoBack } from "@/lib/goBack";

const complaintTypes = [
  { value: "wrong_info", label: "اطلاعات نادرست یا گمراه‌کننده در آگهی" },
  { value: "fraud", label: "سوءظن به کلاهبرداری یا تخلف فروشنده" },
  { value: "inappropriate", label: "آگهی نامناسب یا خلاف قوانین" },
  { value: "contact_abuse", label: "سوءاستفاده از شماره تماس یا اطلاعات شخصی" },
  { value: "duplicate", label: "آگهی تکراری یا اسپم" },
  { value: "other", label: "سایر موارد" },
];

export default function ComplaintsPage() {
  const goBack = useGoBack();
  const [type, setType] = useState("");
  const [listingUrl, setListingUrl] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // دراپ‌داون سفارشی «نوع شکایت»
  const [typeOpen, setTypeOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const typeRef = useRef<HTMLDivElement>(null);
  const selectedType = complaintTypes.find((t) => t.value === type);

  useEffect(() => {
    if (!typeOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (typeRef.current && !typeRef.current.contains(e.target as Node)) {
        setTypeOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [typeOpen]);

  function chooseType(value: string) {
    setType(value);
    setTypeOpen(false);
  }

  function onTypeKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      setTypeOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!typeOpen) {
        setTypeOpen(true);
        setActiveIdx(Math.max(0, complaintTypes.findIndex((t) => t.value === type)));
        return;
      }
      setActiveIdx((i) =>
        e.key === "ArrowDown"
          ? Math.min(i + 1, complaintTypes.length - 1)
          : Math.max(i - 1, 0)
      );
    } else if (e.key === "Enter" && typeOpen && activeIdx >= 0) {
      e.preventDefault();
      chooseType(complaintTypes[activeIdx].value);
    }
  }

  function validate() {
    const next: Record<string, string> = {};
    if (!type) next.type = "نوع شکایت را انتخاب کنید";
    if (!name.trim()) next.name = "نام را وارد کنید";
    if (!phone.trim()) next.phone = "شماره موبایل را وارد کنید";
    else {
      const normalized = phone
        .replace(/\s/g, "")
        .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString());
      if (!/^09\d{9}$/.test(normalized))
        next.phone = "شماره موبایل معتبر نیست (مثال: ۰۹۱۲۱۲۳۴۵۶۷)";
    }
    if (!message.trim() || message.trim().length < 20)
      next.message = "شرح شکایت را حداقل ۲۰ کاراکتر بنویسید";
    else if (message.length > 2000)
      next.message = "شرح شکایت نباید بیشتر از ۲۰۰۰ کاراکتر باشد";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    // در نسخه فعلی فقط در فرانت ذخیره/نمایش می‌شود؛ بعداً می‌توان به API وصل کرد
    setSubmitted(true);
  }

  // موبایل: فونت ۱۶px (جلوگیری از زوم خودکار iOS)؛ دسکتاپ (md به بالا) دقیقاً مثل قبل
  const inputCls = (err?: string) =>
    `w-full rounded-xl border px-3.5 py-2.5 md:px-4 text-base md:text-[14px] outline-none transition-colors bg-white ${
      err
        ? "border-[var(--red-text)] focus:border-[var(--red-text)]"
        : "border-[var(--line)] focus:border-[var(--brass)]"
    }`;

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
            <h1 className="text-xl md:text-2xl font-bold">ثبت شکایات</h1>
            <p className="text-xs md:text-sm mt-1.5 md:mt-2 opacity-80 leading-6 md:leading-normal">گزارش تخلف آگهی یا فروشنده</p>
          </div>

          <div className="px-5 py-6 md:px-8 md:py-8">
            {submitted ? (
              <div className="text-center py-6 md:py-10 space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-[var(--green-pale)] flex items-center justify-center">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--green-text)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
                <h2 className="text-base md:text-lg font-bold text-[var(--ink)]">شکایت شما ثبت شد</h2>
                <p className="text-[13.5px] md:text-[14px] text-[var(--muted)] leading-7 max-w-md mx-auto">
                  تیم پشتیبانی فری‌زل در ساعات کاری (شنبه تا چهارشنبه، ۹ تا ۱۴) موضوع را
                  بررسی می‌کند. در صورت نیاز با شماره اعلام‌شده با شما تماس گرفته می‌شود.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setType("");
                    setListingUrl("");
                    setName("");
                    setPhone("");
                    setMessage("");
                    setErrors({});
                  }}
                  className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--line)] text-sm font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--text)] transition-colors"
                >
                  ثبت شکایت دیگر
                </button>
              </div>
            ) : (
              <>
                <p className="text-[14px] md:text-[14.5px] leading-7 text-[var(--text)] mb-5 md:mb-6 text-justify md:text-start">
                  در صورت مشاهده اطلاعات نادرست در آگهی، سوءظن به تخلف یا مشکل در معامله،
                  فرم زیر را تکمیل کنید. فری‌زل واسطه میان خریدار و فروشنده است و گزارش‌ها
                  برای بررسی و اقدام در حدود امکانات پلتفرم دریافت می‌شوند.
                </p>

                <form onSubmit={handleSubmit} className="space-y-4 md:space-y-5" noValidate>
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[var(--ink)] mb-1.5">
                      نوع شکایت <span className="text-[var(--red-text)]">*</span>
                    </label>
                    <div className="relative" ref={typeRef} onKeyDown={onTypeKeyDown}>
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={typeOpen}
                        onClick={() => {
                          setTypeOpen((o) => !o);
                          setActiveIdx(complaintTypes.findIndex((t) => t.value === type));
                        }}
                        className={`${inputCls(errors.type)} block text-start pl-10 md:pl-10 cursor-pointer ${
                          typeOpen ? "!border-[var(--brass)]" : ""
                        }`}
                      >
                        <span
                          className={`block truncate ${
                            selectedType ? "text-[var(--text)]" : "text-[var(--muted)]"
                          }`}
                        >
                          {selectedType ? selectedType.label : "انتخاب کنید..."}
                        </span>
                      </button>
                      <span
                        className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--muted)] transition-transform ${
                          typeOpen ? "rotate-180" : ""
                        }`}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </span>

                      {typeOpen && (
                        <ul
                          role="listbox"
                          className="absolute z-30 top-full mt-1.5 inset-x-0 max-h-64 overflow-auto rounded-xl border border-[var(--line)] bg-white shadow-lg py-1.5"
                        >
                          {complaintTypes.map((t, i) => {
                            const isSelected = t.value === type;
                            return (
                              <li
                                key={t.value}
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => chooseType(t.value)}
                                onMouseEnter={() => setActiveIdx(i)}
                                className={`flex items-center justify-between gap-3 mx-1.5 px-3 py-2.5 rounded-lg cursor-pointer text-[14px] leading-6 text-[var(--text)] ${
                                  isSelected
                                    ? "bg-[var(--brass-pale)] font-semibold"
                                    : i === activeIdx
                                    ? "bg-[var(--paper)]"
                                    : ""
                                }`}
                              >
                                <span>{t.label}</span>
                                {isSelected && (
                                  <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brass)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M20 6L9 17l-5-5" />
                                  </svg>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                    {errors.type && (
                      <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.type}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[13.5px] font-semibold text-[var(--ink)] mb-1.5">
                      لینک آگهی <span className="text-[var(--muted)] font-normal">(اختیاری)</span>
                    </label>
                    <input
                      type="url"
                      value={listingUrl}
                      onChange={(e) => setListingUrl(e.target.value)}
                      placeholder="مثال: https://freezzle.ir/car/..."
                      className={inputCls()}
                      dir="ltr"
                    />
                    <p className="text-[12px] text-[var(--muted)] mt-1">
                      اگر شکایت مربوط به آگهی خاصی است، لینک آن را وارد کنید.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[13.5px] font-semibold text-[var(--ink)] mb-1.5">
                        نام و نام خانوادگی <span className="text-[var(--red-text)]">*</span>
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="نام شما"
                        className={inputCls(errors.name)}
                      />
                      {errors.name && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.name}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[13.5px] font-semibold text-[var(--ink)] mb-1.5">
                        شماره موبایل <span className="text-[var(--red-text)]">*</span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                        className={inputCls(errors.phone)}
                        dir="ltr"
                      />
                      {errors.phone && (
                        <p className="text-[12px] text-[var(--red-text)] mt-1">{errors.phone}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13.5px] font-semibold text-[var(--ink)] mb-1.5">
                      شرح شکایت <span className="text-[var(--red-text)]">*</span>
                    </label>
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="جزئیات موضوع را بنویسید (حداقل ۲۰ کاراکتر)..."
                      rows={5}
                      maxLength={2000}
                      className={`${inputCls(errors.message)} resize-y min-h-[120px]`}
                    />
                    <div className="flex items-start gap-3 mt-1">
                      {errors.message && (
                        <p className="text-[12px] text-[var(--red-text)]">{errors.message}</p>
                      )}
                      <span
                        className={`ms-auto shrink-0 text-[12px] ${
                          message.length >= 2000 ? "text-[var(--red-text)]" : "text-[var(--muted)]"
                        }`}
                      >
                        {message.length.toLocaleString("fa-IR", { useGrouping: false })} / ۲۰۰۰
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] px-3.5 py-3 md:px-4 text-[12.5px] md:text-[13px] text-[var(--muted)] leading-6 text-justify md:text-start">
                    اطلاعات شما فقط برای پیگیری همین گزارش استفاده می‌شود. فری‌زل مسئول صحت
                    آگهی‌های ثبت‌شده توسط کاربران نیست؛ در اختلافات مالی یا حقوقی بین خریدار
                    و فروشنده، طرفین باید از مسیر قانونی اقدام کنند.
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="w-full sm:w-auto min-w-[160px] px-6 py-3 rounded-xl bg-[var(--ink)] text-white text-[14.5px] font-semibold hover:bg-[var(--steel)] transition-colors"
                    >
                      ارسال شکایت
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
