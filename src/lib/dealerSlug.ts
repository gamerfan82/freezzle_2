/**
 * اسلاگ عمومی نمایشگاه برای URL صفحه اختصاصی
 * مسیر نهایی: /dealer/[slug]
 * نام کاربری (username) فقط برای ورود استفاده می‌شود.
 */

const DEALERS_DB_KEY = "freezzle_dealers_db";

/** تبدیل متن به اسلاگ URL-friendly (لاتین، خط تیره) */
export function slugify(input: string): string {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[\u0600-\u06FF]/g, "") // حذف فارسی
    .replace(/[^a-z0-9\s-_]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

/** اسلاگ ذخیره‌شده یا ساخته‌شده از نام لاتین / یوزرنیم */
export function resolveDealerSlug(dealer: {
  slug?: string;
  exhibitionNameLatin?: string;
  username?: string;
}): string {
  const fromField = slugify(dealer.slug || "");
  if (fromField) return fromField;
  const fromLatin = slugify(dealer.exhibitionNameLatin || "");
  if (fromLatin) return fromLatin;
  return slugify(dealer.username || "") || "dealer";
}

/** مسیر نسبی صفحه عمومی */
export function getDealerPublicPath(dealer: {
  slug?: string;
  exhibitionNameLatin?: string;
  username?: string;
}): string {
  const s = resolveDealerSlug(dealer);
  return s ? `/dealer/${encodeURIComponent(s)}` : "";
}

/** نرمال‌سازی برای مقایسه */
export function normalizeSlug(s: string): string {
  return slugify(s);
}

type DealerRow = {
  username?: string;
  slug?: string;
  exhibitionNameLatin?: string;
  mobile?: string;
  status?: string;
  [key: string]: unknown;
};

function readDealersDb(): DealerRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DEALERS_DB_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as DealerRow[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * پیدا کردن نمایشگاه با اسلاگ یا یوزرنیم (سازگاری با لینک‌های قدیمی)
 * فقط وضعیت approved برمی‌گردد مگر includeAnyStatus=true
 */
export function findDealerBySlugOrUsername(
  param: string,
  opts?: { includeAnyStatus?: boolean }
): DealerRow | null {
  const target = normalizeSlug(param);
  if (!target) return null;
  const list = readDealersDb();
  const found = list.find((d) => {
    if (!opts?.includeAnyStatus && d.status !== "approved") return false;
    const slug = normalizeSlug(String(d.slug || ""));
    const latin = normalizeSlug(String(d.exhibitionNameLatin || ""));
    const user = normalizeSlug(String(d.username || ""));
    return slug === target || latin === target || user === target;
  });
  return found ?? null;
}

/**
 * بررسی یکتایی اسلاگ (به‌جز خود نمایشگاه فعلی)
 * excludeUsername یا excludeMobile برای نادیده گرفتن رکورد جاری
 */
export function isSlugTaken(
  slug: string,
  exclude?: { username?: string; mobile?: string }
): boolean {
  const target = normalizeSlug(slug);
  if (!target) return false;
  const list = readDealersDb();
  return list.some((d) => {
    if (exclude?.username && String(d.username || "").toLowerCase() === exclude.username.toLowerCase()) {
      return false;
    }
    if (exclude?.mobile) {
      const a = String(d.mobile || "").replace(/\D/g, "");
      const b = String(exclude.mobile).replace(/\D/g, "");
      if (a && b && a === b) return false;
    }
    const s = normalizeSlug(String(d.slug || ""));
    const latin = normalizeSlug(String(d.exhibitionNameLatin || ""));
    const user = normalizeSlug(String(d.username || ""));
    return s === target || latin === target || user === target;
  });
}

/** پیشنهاد اسلاگ یکتا از روی نام لاتین یا یوزرنیم */
export function suggestUniqueSlug(
  base: string,
  exclude?: { username?: string; mobile?: string }
): string {
  let s = slugify(base) || "dealer";
  if (!isSlugTaken(s, exclude)) return s;
  for (let i = 2; i <= 99; i++) {
    const candidate = `${s}-${i}`;
    if (!isSlugTaken(candidate, exclude)) return candidate;
  }
  return `${s}-${Date.now().toString(36).slice(-4)}`;
}
