"use client";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  type HeroContent,
  type FooterContent,
  type SiteContact,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, TextArea, Card } from "../ui";
import { Save, RotateCcw } from "lucide-react";

type Section = "hero" | "footer" | "contact" | "price" | "comparisons";

/* ─── محتوای پیش‌فرض فری‌زل ─── */
const DEFAULT_HERO: HeroContent = {
  title: "بازار خودروهای پلاک مناطق آزاد",
  subtitle:
    "خرید و فروش خودرو با پلاک قشم، کیش، اروند و سایر مناطق آزاد — به‌همراه سفارش مستقیم از دبی و امارات",
  ctaText: "مشاهده آگهی‌ها",
  ctaLink: "/search",
  backgroundImage: "",
};

const DEFAULT_FOOTER: FooterContent = {
  about:
    "فری‌زل مارکت‌پلیس تخصصی خودروهای پلاک مناطق آزاد ایران است. از قشم و کیش تا اروند، آگهی‌های معتبر فروشندگان و نمایشگاه‌ها را یکجا ببینید. همچنین می‌توانید سفارش واردات از دبی و کشورهای حاشیه خلیج را ثبت کنید تا خودروی مورد نظرتان پیدا و به منطقه آزاد تحویل شود.",
  copyright: "© ۱۴۰۴ فری‌زل — تمامی حقوق محفوظ است",
  links: [
    { label: "آگهی‌ها", href: "/search" },
    { label: "سفارش امارات", href: "/order" },
    { label: "مقایسه خودرو", href: "/compare" },
    { label: "حریم خصوصی", href: "/privacy" },
    { label: "شرایط استفاده", href: "/terms" },
  ],
};

const DEFAULT_CONTACT: SiteContact = {
  whatsapp: "989123456789",
  phone: "02191000000",
  email: "info@freezzle.ir",
  instagram: "freezzle.ir",
  telegram: "freezzle",
  address: "ایران — پشتیبانی آنلاین مناطق آزاد (قشم، کیش، اروند)",
};

const DEFAULT_PRICE_GUIDE = `راهنمای تقریبی قیمت خودروهای پلاک آزاد (تومان)

■ شاسی‌بلند و کراس‌اوور
• تویوتا لندکروز سری ۳۰۰: از ۸ تا ۱۵ میلیارد
• تویوتا پرادو: از ۴ تا ۹ میلیارد
• لکسوس LX / GX: از ۹ تا ۱۸ میلیارد
• نیسان پاترول: از ۵ تا ۱۲ میلیارد
• هیوندای توسان / کیا اسپورتیج: از ۲ تا ۴.۵ میلیارد

■ سدان و اسپرت
• تویوتا کمری: از ۲ تا ۴ میلیارد
• هیوندای سوناتا / کیا K5: از ۱.۸ تا ۳.۵ میلیارد
• بی‌ام‌و سری ۵ / ۳: از ۳ تا ۱۰ میلیارد
• مرسدس E / C کلاس: از ۳ تا ۱۲ میلیارد

■ سفارش از دبی
قیمت نهایی = قیمت درهم خودرو + هزینه بازرسی + حمل + ترخیص منطقه آزاد + کارمزد.
نرخ درهم و دلار را از بخش «نرخ ارز» پنل به‌روز نگه دارید.

* اعداد تقریبی‌اند و بسته به سال، کارکرد، رنگ و آپشن تغییر می‌کنند.`;

const DEFAULT_COMPARISONS = [
  {
    id: "1",
    title: "لندکروز در برابر پاترول",
    left: { brand: "تویوتا", model: "لندکروز", year: "2023" },
    right: { brand: "نیسان", model: "پاترول", year: "2023" },
    active: true,
  },
  {
    id: "2",
    title: "پرادو در برابر فورچونر",
    left: { brand: "تویوتا", model: "پرادو", year: "2022" },
    right: { brand: "تویوتا", model: "فورچونر", year: "2022" },
    active: true,
  },
  {
    id: "3",
    title: "توسان در برابر اسپورتیج",
    left: { brand: "هیوندای", model: "توسان", year: "2023" },
    right: { brand: "کیا", model: "اسپورتیج", year: "2023" },
    active: true,
  },
];

export default function ContentTab() {
  const [section, setSection] = useState<Section>("hero");
  const [hero, setHero] = useState<HeroContent>(DEFAULT_HERO);
  const [footer, setFooter] = useState<FooterContent>(DEFAULT_FOOTER);
  const [contact, setContact] = useState<SiteContact>(DEFAULT_CONTACT);
  const [priceGuide, setPriceGuide] = useState(DEFAULT_PRICE_GUIDE);
  const [comparisons, setComparisons] = useState(DEFAULT_COMPARISONS);
  const [saved, setSaved] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkHref, setLinkHref] = useState("");

  useEffect(() => {
    const h = readAdminJson<HeroContent>("freezzle_hero_content");
    setHero(h && (h.title || h.subtitle) ? { ...DEFAULT_HERO, ...h } : DEFAULT_HERO);

    const f = readAdminJson<FooterContent>("freezzle_footer_content");
    setFooter(
      f && (f.about || f.copyright)
        ? {
            ...DEFAULT_FOOTER,
            ...f,
            links: f.links?.length ? f.links : DEFAULT_FOOTER.links,
          }
        : DEFAULT_FOOTER
    );

    const c = readAdminJson<SiteContact>("freezzle_site_contact");
    setContact(c ? { ...DEFAULT_CONTACT, ...c } : DEFAULT_CONTACT);

    const pg = readAdminJson<any>("freezzle_price_guide");
    if (typeof pg === "string" && pg.trim()) setPriceGuide(pg);
    else if (pg && typeof pg === "object")
      setPriceGuide(JSON.stringify(pg, null, 2));
    else setPriceGuide(DEFAULT_PRICE_GUIDE);

    const comp = readAdminJson<typeof DEFAULT_COMPARISONS>(
      "freezzle_featured_comparisons"
    );
    setComparisons(
      Array.isArray(comp) && comp.length ? comp : DEFAULT_COMPARISONS
    );
  }, []);

  function flash() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function saveHero() {
    writeAdminJson("freezzle_hero_content", hero);
    logAdminAction("content", "ذخیره هیرو");
    flash();
  }

  function saveFooter() {
    writeAdminJson("freezzle_footer_content", footer);
    logAdminAction("content", "ذخیره فوتر");
    flash();
  }

  function saveContact() {
    writeAdminJson("freezzle_site_contact", contact);
    logAdminAction("content", "ذخیره تماس");
    flash();
  }

  function savePrice() {
    writeAdminJson("freezzle_price_guide", priceGuide);
    logAdminAction("content", "ذخیره راهنمای قیمت");
    flash();
  }

  function saveComparisons() {
    writeAdminJson("freezzle_featured_comparisons", comparisons);
    logAdminAction("content", "ذخیره مقایسه‌های پیشنهادی");
    flash();
  }

  /** پر کردن همه بخش‌ها با پیش‌فرض فری‌زل و ذخیره */
  function fillAllDefaults() {
    if (
      !confirm(
        "همه بخش‌های محتوا با متن پیش‌فرض فری‌زل پر و ذخیره شوند؟ (محتوای قبلی جایگزین می‌شود)"
      )
    )
      return;
    setHero(DEFAULT_HERO);
    setFooter(DEFAULT_FOOTER);
    setContact(DEFAULT_CONTACT);
    setPriceGuide(DEFAULT_PRICE_GUIDE);
    setComparisons(DEFAULT_COMPARISONS);
    writeAdminJson("freezzle_hero_content", DEFAULT_HERO);
    writeAdminJson("freezzle_footer_content", DEFAULT_FOOTER);
    writeAdminJson("freezzle_site_contact", DEFAULT_CONTACT);
    writeAdminJson("freezzle_price_guide", DEFAULT_PRICE_GUIDE);
    writeAdminJson("freezzle_featured_comparisons", DEFAULT_COMPARISONS);
    logAdminAction("content", "پر کردن همه محتوا با پیش‌فرض فری‌زل");
    flash();
  }

  function addLink() {
    if (!linkLabel.trim() || !linkHref.trim()) return;
    setFooter({
      ...footer,
      links: [...(footer.links || []), { label: linkLabel.trim(), href: linkHref.trim() }],
    });
    setLinkLabel("");
    setLinkHref("");
  }

  function removeLink(i: number) {
    setFooter({
      ...footer,
      links: footer.links.filter((_, idx) => idx !== i),
    });
  }

  const tabs: { id: Section; label: string }[] = [
    { id: "hero", label: "هیرو" },
    { id: "footer", label: "فوتر" },
    { id: "contact", label: "تماس" },
    { id: "price", label: "راهنمای قیمت" },
    { id: "comparisons", label: "مقایسه پیشنهادی" },
  ];

  return (
    <div>
      <TabHeader
        title="محتوای سایت"
        description="هیرو، فوتر، تماس، راهنمای قیمت و مقایسه‌های پیشنهادی — بر اساس هویت فری‌زل."
        actions={
          <div className="flex gap-2">
            {saved && (
              <span className="self-center text-xs text-emerald-600">ذخیره شد ✓</span>
            )}
            <Btn variant="outline" onClick={fillAllDefaults}>
              <RotateCcw size={14} /> پر کردن پیش‌فرض فری‌زل
            </Btn>
          </div>
        }
      />

      <div className="mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSection(t.id)}
            className={`rounded-xl px-3 py-2 text-sm ${
              section === t.id
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-500 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* هیرو */}
      {section === "hero" && (
        <Card className="max-w-xl space-y-3 p-6">
          <Input
            label="عنوان اصلی"
            value={hero.title}
            onChange={(v) => setHero({ ...hero, title: v })}
          />
          <TextArea
            label="زیرعنوان"
            value={hero.subtitle}
            onChange={(v) => setHero({ ...hero, subtitle: v })}
            rows={3}
          />
          <Input
            label="متن دکمه CTA"
            value={hero.ctaText}
            onChange={(v) => setHero({ ...hero, ctaText: v })}
          />
          <Input
            label="لینک CTA"
            value={hero.ctaLink || ""}
            onChange={(v) => setHero({ ...hero, ctaLink: v })}
            placeholder="/search"
            dir="ltr"
          />
          <Input
            label="تصویر پس‌زمینه (URL)"
            value={hero.backgroundImage || ""}
            onChange={(v) => setHero({ ...hero, backgroundImage: v })}
            placeholder="https://..."
            dir="ltr"
          />
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-[11px] text-slate-500">پیش‌نمایش</p>
            <p className="mt-2 text-lg font-bold text-slate-800">{hero.title}</p>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              {hero.subtitle}
            </p>
            <span className="mt-3 inline-block rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950">
              {hero.ctaText}
            </span>
          </div>
          <Btn onClick={saveHero}>
            <Save size={14} /> ذخیره هیرو
          </Btn>
        </Card>
      )}

      {/* فوتر */}
      {section === "footer" && (
        <Card className="max-w-xl space-y-3 p-6">
          <TextArea
            label="درباره فری‌زل"
            value={footer.about}
            onChange={(v) => setFooter({ ...footer, about: v })}
            rows={5}
          />
          <Input
            label="کپی‌رایت"
            value={footer.copyright}
            onChange={(v) => setFooter({ ...footer, copyright: v })}
          />
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500">لینک‌های فوتر</p>
            <div className="mb-2 space-y-1">
              {(footer.links || []).map((l, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <span className="text-slate-800">
                    {l.label}{" "}
                    <span className="text-[11px] text-slate-500">{l.href}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLink(i)}
                    className="text-xs text-rose-600"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                value={linkLabel}
                onChange={setLinkLabel}
                placeholder="برچسب"
                className="min-w-[120px] flex-1"
              />
              <Input
                value={linkHref}
                onChange={setLinkHref}
                placeholder="/path"
                className="min-w-[120px] flex-1"
                dir="ltr"
              />
              <Btn variant="outline" onClick={addLink}>
                افزودن لینک
              </Btn>
            </div>
          </div>
          <Btn onClick={saveFooter}>
            <Save size={14} /> ذخیره فوتر
          </Btn>
        </Card>
      )}

      {/* تماس */}
      {section === "contact" && (
        <Card className="max-w-xl space-y-3 p-6">
          <Input
            label="واتساپ (با کد کشور، بدون +)"
            value={contact.whatsapp || ""}
            onChange={(v) => setContact({ ...contact, whatsapp: v })}
            placeholder="98912..."
            dir="ltr"
          />
          <Input
            label="تلفن"
            value={contact.phone || ""}
            onChange={(v) => setContact({ ...contact, phone: v })}
            dir="ltr"
          />
          <Input
            label="ایمیل"
            value={contact.email || ""}
            onChange={(v) => setContact({ ...contact, email: v })}
            dir="ltr"
          />
          <Input
            label="اینستاگرام (بدون @)"
            value={contact.instagram || ""}
            onChange={(v) => setContact({ ...contact, instagram: v })}
            dir="ltr"
          />
          <Input
            label="تلگرام (بدون @)"
            value={contact.telegram || ""}
            onChange={(v) => setContact({ ...contact, telegram: v })}
            dir="ltr"
          />
          <Input
            label="آدرس / محدوده فعالیت"
            value={contact.address || ""}
            onChange={(v) => setContact({ ...contact, address: v })}
          />
          <Btn onClick={saveContact}>
            <Save size={14} /> ذخیره تماس
          </Btn>
        </Card>
      )}

      {/* راهنمای قیمت */}
      {section === "price" && (
        <Card className="max-w-2xl space-y-3 p-6">
          <TextArea
            label="راهنمای قیمت (متن آزاد)"
            value={priceGuide}
            onChange={setPriceGuide}
            rows={16}
          />
          <Btn onClick={savePrice}>
            <Save size={14} /> ذخیره راهنمای قیمت
          </Btn>
        </Card>
      )}

      {/* مقایسه‌های پیشنهادی */}
      {section === "comparisons" && (
        <div className="space-y-4">
          {comparisons.map((c, i) => (
            <Card key={c.id || i} className="p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="عنوان مقایسه"
                  value={c.title}
                  onChange={(v) => {
                    const next = [...comparisons];
                    next[i] = { ...c, title: v };
                    setComparisons(next);
                  }}
                />
                <div className="flex items-end gap-2">
                  <label className="flex items-center gap-2 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={c.active !== false}
                      onChange={(e) => {
                        const next = [...comparisons];
                        next[i] = { ...c, active: e.target.checked };
                        setComparisons(next);
                      }}
                      className="accent-amber-500"
                    />
                    فعال
                  </label>
                  <Btn
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      setComparisons(comparisons.filter((_, j) => j !== i))
                    }
                  >
                    حذف
                  </Btn>
                </div>
                <Input
                  label="برند چپ"
                  value={c.left?.brand || ""}
                  onChange={(v) => {
                    const next = [...comparisons];
                    next[i] = {
                      ...c,
                      left: { ...c.left, brand: v, model: c.left?.model || "" },
                    };
                    setComparisons(next);
                  }}
                />
                <Input
                  label="مدل چپ"
                  value={c.left?.model || ""}
                  onChange={(v) => {
                    const next = [...comparisons];
                    next[i] = {
                      ...c,
                      left: { ...c.left, brand: c.left?.brand || "", model: v },
                    };
                    setComparisons(next);
                  }}
                />
                <Input
                  label="برند راست"
                  value={c.right?.brand || ""}
                  onChange={(v) => {
                    const next = [...comparisons];
                    next[i] = {
                      ...c,
                      right: {
                        ...c.right,
                        brand: v,
                        model: c.right?.model || "",
                      },
                    };
                    setComparisons(next);
                  }}
                />
                <Input
                  label="مدل راست"
                  value={c.right?.model || ""}
                  onChange={(v) => {
                    const next = [...comparisons];
                    next[i] = {
                      ...c,
                      right: {
                        ...c.right,
                        brand: c.right?.brand || "",
                        model: v,
                      },
                    };
                    setComparisons(next);
                  }}
                />
              </div>
            </Card>
          ))}
          <div className="flex gap-2">
            <Btn
              variant="outline"
              onClick={() =>
                setComparisons([
                  ...comparisons,
                  {
                    id: String(Date.now()),
                    title: "مقایسه جدید",
                    left: { brand: "", model: "", year: "" },
                    right: { brand: "", model: "", year: "" },
                    active: true,
                  },
                ])
              }
            >
              افزودن مقایسه
            </Btn>
            <Btn onClick={saveComparisons}>
              <Save size={14} /> ذخیره مقایسه‌ها
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
