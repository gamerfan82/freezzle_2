"use client";

import { useMemo, useState } from "react";
import { getBrandsWithCounts, type Listing } from "@/lib/listings";

const COLLAPSED_COUNT = 6;

/** همه برندهای پشتیبانی‌شده (از SearchBar) */
const ALL_BRANDS: { id: string; name: string }[] = [
  { id: "audi", name: "آئودی" },
  { id: "acura", name: "آکورا" },
  { id: "opel", name: "اپل" },
  { id: "skoda", name: "اشکودا" },
  { id: "astonmartin", name: "استون مارتین" },
  { id: "infiniti", name: "اینفینیتی" },
  { id: "isuzu", name: "ایسوزو" },
  { id: "bmw", name: "بی‌ام‌و" },
  { id: "byd", name: "بی‌وای‌دی" },
  { id: "bentley", name: "بنتلی" },
  { id: "porsche", name: "پورشه" },
  { id: "peugeot", name: "پژو" },
  { id: "tesla", name: "تسلا" },
  { id: "toyota", name: "تویوتا" },
  { id: "jac", name: "جک" },
  { id: "jaguar", name: "جگوار" },
  { id: "jeep", name: "جیپ" },
  { id: "geely", name: "جیلی" },
  { id: "gmc", name: "جی‌ام‌سی" },
  { id: "genesis", name: "جنسیس" },
  { id: "changan", name: "چانگان" },
  { id: "chery", name: "چری" },
  { id: "dodge", name: "دوج" },
  { id: "renault", name: "رنو" },
  { id: "rollsroyce", name: "رولز رویس" },
  { id: "ssangyong", name: "سانگ‌یانگ" },
  { id: "subaru", name: "سوبارو" },
  { id: "suzuki", name: "سوزوکی" },
  { id: "citroen", name: "سیتروئن" },
  { id: "chevrolet", name: "شورولت" },
  { id: "ferrari", name: "فراری" },
  { id: "fiat", name: "فیات" },
  { id: "ford", name: "فورد" },
  { id: "volkswagen", name: "فولکس‌واگن" },
  { id: "cadillac", name: "کادیلاک" },
  { id: "kia", name: "کیا" },
  { id: "greatwall", name: "گریت‌وال" },
  { id: "lamborghini", name: "لامبورگینی" },
  { id: "lexus", name: "لکسوس" },
  { id: "landrover", name: "لندروور" },
  { id: "lincoln", name: "لینکلن" },
  { id: "maserati", name: "مازراتی" },
  { id: "maybach", name: "میباخ" },
  { id: "mercedes", name: "مرسدس بنز" },
  { id: "mazda", name: "مزدا" },
  { id: "mclaren", name: "مک‌لارن" },
  { id: "mg", name: "ام‌جی" },
  { id: "mitsubishi", name: "میتسوبیشی" },
  { id: "mini", name: "مینی" },
  { id: "nissan", name: "نیسان" },
  { id: "haval", name: "هاوال" },
  { id: "honda", name: "هوندا" },
  { id: "hyundai", name: "هیوندای" },
  { id: "volvo", name: "ولوو" },
].sort((a, b) => a.name.localeCompare(b.name, "fa"));

type BrandPillsProps = {
  selectedBrand?: string;
  onBrandChange?: (brandId: string, brandName: string) => void;
  listings?: Listing[];
  /**
   * Authoritative brand list (the API taxonomy makes). When supplied, the
   * legacy `ALL_BRANDS` constant is not used and counts are hidden unless a
   * `listings` prop is also passed.
   */
  brands?: { id: string; name: string }[];
};

export default function BrandPills({
  selectedBrand = "all",
  onBrandChange,
  listings,
  brands: suppliedBrands,
}: BrandPillsProps) {
  const [expanded, setExpanded] = useState(false);

  // برندهایی که در listings وجود دارند + تعدادشان
  const brandsWithCounts = useMemo(
    () => getBrandsWithCounts(listings),
    [listings]
  );

  // فقط برندهایی که حداقل یک آگهی دارند (برندهای صفر نمایش داده نمی‌شوند)
  const brands = useMemo(() => {
    const countMap = new Map(
      brandsWithCounts.map((b) => [b.id, b.count])
    );

    if (suppliedBrands) {
      return suppliedBrands
        .map((b) => ({
          id: b.id,
          name: b.name,
          count: countMap.get(b.id),
        }))
        .filter((b) => b.count === undefined || b.count > 0)
        .sort((a, b) => a.name.localeCompare(b.name, "fa"));
    }

    return ALL_BRANDS
      .map((b) => ({
        id: b.id,
        name: b.name,
        count: countMap.get(b.id) ?? 0,
      }))
      .filter((b) => b.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fa"));
  }, [brandsWithCounts, suppliedBrands]);

  // مجموع کل آگهی‌ها (فقط برندهایی که واقعاً آگهی دارند)
  const totalCount = useMemo(
    () => brandsWithCounts.reduce((sum, b) => sum + b.count, 0),
    [brandsWithCounts]
  );

  const handleSelect = (id: string, name: string) => {
    // کلیک دوباره روی برند فعال → برگشت به همه برندها
    if (id !== "all" && selectedBrand === id) {
      onBrandChange?.("all", "همه برندها");
      return;
    }
    onBrandChange?.(id, name);
  };

  const pillClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13.5px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
      active
        ? "bg-[var(--green)] border-[var(--green)] text-white"
        : "bg-white border-[var(--line)] text-[var(--text)] hover:border-[var(--green)]"
    }`;

  return (
    <div className="max-w-[1180px] mx-auto px-4 md:px-6 pt-2 pb-3">
      <div className="flex flex-nowrap md:flex-wrap items-center gap-2.5 overflow-x-auto md:overflow-x-visible -mx-4 px-4 md:mx-0 md:px-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <button
          onClick={() => handleSelect("all", "همه برندها")}
          className={pillClass(selectedBrand === "all")}
        >
          <span className="font-semibold">همه برندها</span>
          {totalCount > 0 && (
            <span
              className={`font-normal ${
                selectedBrand === "all" ? "text-white/80" : "text-[var(--muted)]"
              }`}
            >
              ({totalCount.toLocaleString("fa-IR")})
            </span>
          )}
        </button>

        {brands.map((b, index) => {
          const active = selectedBrand === b.id;
          const isExtra = index >= COLLAPSED_COUNT;
          // موبایل: همیشه همه برندها | دسکتاپ: فقط وقتی expanded یا جزو ۶ تای اول
          const hideOnDesktopWhenCollapsed =
            isExtra && !expanded ? "md:hidden" : "";
          return (
            <button
              key={b.id}
              onClick={() => handleSelect(b.id, b.name)}
              className={`${pillClass(active)} ${hideOnDesktopWhenCollapsed}`}
            >
              <span className="font-semibold">{b.name}</span>
              {typeof b.count === "number" && (
                <span
                  className={`font-normal ${
                    active ? "text-white/80" : "text-[var(--muted)]"
                  }`}
                >
                  ({b.count.toLocaleString("fa-IR")})
                </span>
              )}
            </button>
          );
        })}

        {!suppliedBrands && brands.length > COLLAPSED_COUNT && (
          <button
            onClick={() => setExpanded((p) => !p)}
            className="hidden md:inline-flex text-[13.5px] font-semibold text-[var(--green)] hover:underline px-1 py-2 shrink-0"
          >
            {expanded ? "نمایش کمتر" : "نمایش بیشتر"}
          </button>
        )}
      </div>
    </div>
  );
}
