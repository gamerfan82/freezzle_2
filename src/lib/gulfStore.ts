/**
 * لایه داده پرتال فروشندگان خلیج فارس (مقیمین خارج)
 * همه چیز در localStorage — کلیدهای freezzle_gulf_*
 */

export type GulfSellerStatus = "pending" | "approved" | "rejected";

export type GulfSeller = {
  id: string;
  name: string;
  whatsapp: string;
  /** شماره موبایل ایران */
  phone?: string;
  email?: string;
  country: string;
  city: string;
  inviteCode?: string;
  /** تأیید ادمین — تا approved نتواند وارد پنل شود */
  status: GulfSellerStatus;
  rejectedReason?: string;
  reviewedAt?: string;
  createdAt: string;
  /** رمز عبور (هش) — فروشنده با لینک فعال‌سازی می‌سازد */
  passwordHash?: string;
  passwordSalt?: string;
  /** توکن یک‌بارمصرف لینک فعال‌سازی که ادمین برای فروشنده می‌فرستد */
  activationToken?: string;
  activationExpiresAt?: string;
};

export type GulfListing = {
  id: string;
  sellerId: string;
  brand: string;
  model: string;
  year: number;
  km: number;
  priceAed: number;
  /** قیمت دلاری (اختیاری) */
  priceUsd?: number;
  currency?: "AED" | "USD";
  body: string;
  bodyCondition?: string;
  color: string;
  country: string;
  city: string;
  description: string;
  features?: string[];
  technical?: string;
  /** تریم / نسخه */
  trim?: string;
  /** مشخصات منطقه‌ای (خلیجی GCC، آمریکایی، اروپایی و …) */
  regional?: string;
  /** حجم موتور به لیتر — مثلاً "۴" یا "2.5" */
  engineVolume?: string;
  /** تعداد سیلندر — مثلاً "۸" */
  cylinders?: string;
  /** قدرت موتور به اسب بخار (اختیاری) — مثلاً "۵۸۵" */
  enginePower?: string;
  /** سوخت */
  fuel?: string;
  /** گیربکس */
  transmission?: string;
  /** سیستم رانش */
  drive?: string;
  images: string[];
  status: "pending" | "approved" | "rejected" | "sold";
  createdAt: string;
  updatedAt: string;
};

/** درخواست خریدار — بدون اطلاعات شخصی (نام/تلفن) */
export type GulfDemand = {
  id: string;
  source: "order" | "admin" | "manual";
  sourceOrderId?: string;
  brand: string;
  model: string;
  yearFrom?: string;
  yearTo?: string;
  year?: number;
  maxKm?: string;
  budget?: string;
  /** قیمت تقریبی درهم (از کاتالوگ) */
  priceAedHint?: number;
  color?: string;
  body?: string;
  trim?: string;
  regional?: string;
  fuel?: string;
  preferredCountries?: string[];
  sourceCountry?: string;
  /** منطقه آزاد تحویل — بدون آدرس شخصی */
  deliveryZone?: string;
  urgency?: string;
  notes?: string;
  tag?: string;
  /**
   * all = همه فروشندگان (فرم / بودجه / قابل‌سفارش)
   * seller = فقط فروشندهٔ صاحب آگهی موجود
   */
  visibility?: "all" | "seller";
  /** وقتی visibility=seller فقط این فروشنده می‌بیند */
  targetSellerId?: string;
  /** آگهی مبدأ (خودروی موجود) */
  sourceListingId?: string;
  status: "open" | "closed";
  createdAt: string;
  responses: GulfDemandResponse[];
};

export type FoundCarPayload = {
  brand: string;
  model: string;
  year: number;
  km: number;
  priceAed: number;
  body?: string;
  color?: string;
  country: string;
  city: string;
  description?: string;
  images: string[];
};

export type GulfDemandResponse = {
  id: string;
  demandId: string;
  sellerId: string;
  sellerName: string;
  sellerWhatsapp: string;
  /** searching = در حال پیدا کردن | found = پیدا کردم */
  action: "searching" | "found";
  message?: string;
  priceAed?: number;
  listingId?: string;
  foundCar?: FoundCarPayload;
  createdAt: string;
  moderationStatus?: "pending" | "approved" | "rejected";
  moderationNote?: string;
  moderatedAt?: string;
};

/** داده‌ای که برای خریدار نمایش داده می‌شود؛ بدون شناسه و اطلاعات تماس فروشنده */
export type BuyerVisibleGulfResponse = {
  id: string;
  action: "searching" | "found";
  message?: string;
  priceAed?: number;
  foundCar?: FoundCarPayload;
  createdAt: string;
};

export type GulfNotification = {
  id: string;
  sellerId: string;
  type: "demand" | "interest" | "system" | "response_seen";
  title: string;
  body: string;
  refId?: string;
  read: boolean;
  createdAt: string;
};

const K = {
  sellers: "freezzle_gulf_sellers",
  session: "freezzle_gulf_session",
  listings: "freezzle_gulf_seller_listings",
  demands: "freezzle_gulf_demands",
  notifs: "freezzle_gulf_notifications",
  inviteCodes: "freezzle_gulf_invite_codes",
} as const;

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** برمی‌گرداند false اگر ذخیره نشد (مثلاً حافظه مرورگر پر است) */
function write(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("freezzle-gulf-store"));
    return true;
  } catch (e) {
    console.error("gulfStore write failed:", key, e);
    return false;
  }
}

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function onlyDigits(s: string) {
  return String(s)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d]/g, "");
}

function normalizeWhatsapp(s: string) {
  const d = onlyDigits(s);
  if (d.startsWith("00")) return d.slice(2);
  return d;
}

/* ========== Password / Activation helpers ========== */

const ACTIVATION_DAYS = 7;

async function hashPassword(pw: string, salt: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${salt}:${pw}`)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function newToken(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function activationFields() {
  return {
    activationToken: newToken(),
    activationExpiresAt: new Date(
      Date.now() + ACTIVATION_DAYS * 86400000
    ).toISOString(),
  };
}

export function isActivationValid(s: GulfSeller | null | undefined): boolean {
  if (!s?.activationToken || !s.activationExpiresAt) return false;
  return new Date(s.activationExpiresAt).getTime() > Date.now();
}

/** لینک فعال‌سازی که ادمین از واتساپ برای فروشنده می‌فرستد */
export function gulfActivationLink(token: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/gulf?activate=${encodeURIComponent(token)}`;
}

/* ========== Session ========== */

export function getSessionSellerId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(K.session);
  } catch {
    return null;
  }
}

export function setSession(sellerId: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(K.session, sellerId);
  window.dispatchEvent(new Event("freezzle-gulf-store"));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(K.session);
  window.dispatchEvent(new Event("freezzle-gulf-store"));
}

/* ========== Sellers ========== */

export function getAllSellers(): GulfSeller[] {
  return read<GulfSeller[]>(K.sellers, []);
}

export function getSellerById(id: string): GulfSeller | null {
  return getAllSellers().find((s) => s.id === id) ?? null;
}

export function getCurrentSeller(): GulfSeller | null {
  const id = getSessionSellerId();
  if (!id) return null;
  const s = getSellerById(id);
  if (!s) {
    clearSession();
    return null;
  }
  // فروشندگان قدیمی بدون status را approved فرض کن
  if (!s.status) return { ...s, status: "approved" };
  // pending / rejected نباید وارد پنل شوند
  if (s.status !== "approved") {
    clearSession();
    return null;
  }
  return s;
}

/** لیست فروشندگان در انتظار تأیید ادمین */
export function getPendingGulfSellers(): GulfSeller[] {
  return getAllSellers()
    .map((s) => (!s.status ? { ...s, status: "approved" as const } : s))
    .filter((s) => s.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function getAllGulfSellersAdmin(): GulfSeller[] {
  return getAllSellers()
    .map((s) => (!s.status ? { ...s, status: "approved" as const } : s))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** تأیید / رد فروشنده توسط ادمین */
export function setGulfSellerStatus(
  sellerId: string,
  status: "approved" | "rejected",
  opts?: { reason?: string }
): GulfSeller | null {
  const list = getAllSellers();
  const idx = list.findIndex((s) => s.id === sellerId);
  if (idx < 0) return null;
  const prev = list[idx]!;
  const updated: GulfSeller = {
    ...prev,
    status,
    rejectedReason: status === "rejected" ? opts?.reason?.trim() || undefined : undefined,
    reviewedAt: new Date().toISOString(),
    ...(status === "approved" && !prev.passwordHash
      ? activationFields()
      : {}),
    ...(status === "rejected"
      ? { activationToken: undefined, activationExpiresAt: undefined }
      : {}),
  };
  list[idx] = updated;
  write(K.sellers, list);
  addNotification(sellerId, {
    type: "system",
    title: status === "approved" ? "حساب تأیید شد" : "حساب رد شد",
    body:
      status === "approved"
        ? "اکنون می‌توانید وارد پنل شوید و به درخواست‌ها پاسخ دهید."
        : opts?.reason?.trim() || "ثبت‌نام شما تأیید نشد. با پشتیبانی فری‌زل تماس بگیرید.",
  });
  return updated;
}

export function findSellerByWhatsapp(whatsapp: string): GulfSeller | null {
  const n = normalizeWhatsapp(whatsapp);
  if (!n || n.length < 8) return null;
  return getAllSellers().find((s) => normalizeWhatsapp(s.whatsapp) === n) ?? null;
}

export function getInviteCodes(): string[] {
  return read<string[]>(K.inviteCodes, []);
}

export function setInviteCodes(codes: string[]) {
  write(
    K.inviteCodes,
    codes.map((c) => c.trim().toUpperCase()).filter(Boolean)
  );
}

export function isInviteRequired(): boolean {
  return getInviteCodes().length > 0;
}

export function isValidInvite(code: string): boolean {
  const codes = getInviteCodes();
  if (codes.length === 0) return true;
  return codes.includes(code.trim().toUpperCase());
}

export type RegisterInput = {
  name: string;
  whatsapp: string;
  phone?: string;
  email?: string;
  country: string;
  city: string;
  inviteCode?: string;
};

export function registerSeller(
  input: RegisterInput
): { ok: true; seller: GulfSeller } | { ok: false; error: string } {
  const whatsapp = input.whatsapp.trim();
  if (!whatsapp || normalizeWhatsapp(whatsapp).length < 8) {
    return { ok: false, error: "INVALID_WHATSAPP" };
  }
  if (!input.name.trim()) return { ok: false, error: "NAME_REQUIRED" };
  if (!input.country) return { ok: false, error: "COUNTRY_REQUIRED" };
  if (isInviteRequired() && !isValidInvite(input.inviteCode || "")) {
    return { ok: false, error: "INVALID_INVITE" };
  }
  if (findSellerByWhatsapp(whatsapp)) {
    return { ok: false, error: "ALREADY_REGISTERED" };
  }

  const seller: GulfSeller = {
    id: uid("gs"),
    name: input.name.trim(),
    whatsapp,
    phone: input.phone?.trim() || undefined,
    email: input.email?.trim() || undefined,
    country: input.country,
    city: input.city.trim() || "",
    inviteCode: input.inviteCode?.trim().toUpperCase() || undefined,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const list = getAllSellers();
  list.push(seller);
  write(K.sellers, list);
  // سشن ست نمی‌شود تا ادمین تأیید کند
  addNotification(seller.id, {
    type: "system",
    title: "ثبت‌نام دریافت شد",
    body: "حساب شما پس از تأیید فری‌زل فعال می‌شود.",
  });

  return { ok: true, seller };
}

/** ادمین فروشنده را مستقیم می‌سازد (ثبت‌نام عمومی وجود ندارد) */
export function adminCreateSeller(input: {
  name: string;
  whatsapp: string;
  phone?: string;
  country: string;
  city?: string;
}): { ok: true; seller: GulfSeller } | { ok: false; error: string } {
  const whatsapp = input.whatsapp.trim();
  if (!whatsapp || normalizeWhatsapp(whatsapp).length < 8) {
    return { ok: false, error: "INVALID_WHATSAPP" };
  }
  if (!input.name.trim()) return { ok: false, error: "NAME_REQUIRED" };
  if (!input.country) return { ok: false, error: "COUNTRY_REQUIRED" };
  if (findSellerByWhatsapp(whatsapp)) {
    return { ok: false, error: "ALREADY_REGISTERED" };
  }
  const now = new Date().toISOString();
  const seller: GulfSeller = {
    id: uid("gs"),
    name: input.name.trim(),
    whatsapp,
    phone: input.phone?.trim() || undefined,
    country: input.country,
    city: input.city?.trim() || "",
    status: "approved",
    reviewedAt: now,
    createdAt: now,
    ...activationFields(),
  };
  const list = getAllSellers();
  list.push(seller);
  write(K.sellers, list);
  return { ok: true, seller };
}

/** لینک جدید؛ با resetPassword رمز قبلی هم پاک می‌شود (فراموشی رمز) */
export function issueSellerActivation(
  sellerId: string,
  resetPassword = false
): GulfSeller | null {
  const list = getAllSellers();
  const idx = list.findIndex((s) => s.id === sellerId);
  if (idx < 0) return null;
  const prev = list[idx]!;
  if (prev.status === "rejected") return null;
  const updated: GulfSeller = {
    ...prev,
    status: "approved",
    ...(resetPassword
      ? { passwordHash: undefined, passwordSalt: undefined }
      : {}),
    ...activationFields(),
  };
  list[idx] = updated;
  write(K.sellers, list);
  return updated;
}

export function getSellerByActivationToken(token: string): GulfSeller | null {
  if (!token) return null;
  const s = getAllSellers().find((x) => x.activationToken === token) ?? null;
  return isActivationValid(s) ? s : null;
}

/** اولین ورود: ساخت رمز با لینک فعال‌سازی (یک‌بارمصرف) */
export async function activateSeller(
  token: string,
  password: string
): Promise<{ ok: true; seller: GulfSeller } | { ok: false; error: string }> {
  const s = getSellerByActivationToken(token);
  if (!s) return { ok: false, error: "ACTIVATION_INVALID" };
  if (s.status !== "approved") return { ok: false, error: "REJECTED" };
  if (password.length < 6) return { ok: false, error: "PASSWORD_SHORT" };

  const salt = uid("salt");
  const passwordHash = await hashPassword(password, salt);
  const list = getAllSellers();
  const idx = list.findIndex((x) => x.id === s.id);
  if (idx < 0) return { ok: false, error: "ACTIVATION_INVALID" };
  const updated: GulfSeller = {
    ...list[idx]!,
    passwordHash,
    passwordSalt: salt,
    activationToken: undefined,
    activationExpiresAt: undefined,
  };
  list[idx] = updated;
  write(K.sellers, list);
  setSession(updated.id);
  return { ok: true, seller: updated };
}

export async function loginSeller(
  whatsapp: string,
  password?: string
): Promise<{ ok: true; seller: GulfSeller } | { ok: false; error: string }> {
  const raw = findSellerByWhatsapp(whatsapp);
  if (!raw) return { ok: false, error: "NOT_FOUND" };
  const seller: GulfSeller = !raw.status ? { ...raw, status: "approved" } : raw;
  if (seller.status === "pending") return { ok: false, error: "PENDING_APPROVAL" };
  if (seller.status === "rejected") return { ok: false, error: "REJECTED" };

  // هنوز رمز نساخته → فقط با لینک فعال‌سازی ادمین
  if (!seller.passwordHash) return { ok: false, error: "ACTIVATION_REQUIRED" };

  if (!password) return { ok: false, error: "PASSWORD_REQUIRED" };
  const h = await hashPassword(password, seller.passwordSalt || "");
  if (h !== seller.passwordHash) return { ok: false, error: "WRONG_PASSWORD" };

  setSession(seller.id);
  return { ok: true, seller };
}

/* ========== Listings ========== */

export function getAllGulfListings(): GulfListing[] {
  return read<GulfListing[]>(K.listings, []);
}

export function getListingsBySeller(sellerId: string): GulfListing[] {
  return getAllGulfListings()
    .filter((l) => l.sellerId === sellerId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export type ListingInput = {
  brand: string;
  model: string;
  year: number;
  km: number;
  priceAed: number;
  priceUsd?: number;
  currency?: "AED" | "USD";
  body: string;
  bodyCondition?: string;
  color: string;
  country: string;
  city: string;
  description: string;
  features?: string[];
  technical?: string;
  trim?: string;
  /** مشخصات منطقه‌ای (خلیجی GCC، آمریکایی، اروپایی و …) */
  regional?: string;
  /** حجم موتور به لیتر */
  engineVolume?: string;
  /** تعداد سیلندر */
  cylinders?: string;
  /** قدرت موتور (اختیاری) */
  enginePower?: string;
  fuel?: string;
  transmission?: string;
  drive?: string;
  images: string[];
};

export function createListing(sellerId: string, input: ListingInput): GulfListing {
  const listing: GulfListing = {
    id: uid("gl"),
    sellerId,
    ...input,
    /** تا تأیید ادمین منتشر نمی‌شود */
    status: "pending",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const list = getAllGulfListings();
  list.unshift(listing);
  write(K.listings, list.slice(0, 200));
  addNotification(sellerId, {
    type: "system",
    title: "آگهی در انتظار تأیید",
    body: `${input.brand} ${input.model} — پس از تأیید منتشر می‌شود`,
    refId: listing.id,
  });
  return listing;
}

/** فقط آگهی‌های تأییدشده — برای نمایش عمومی / پخش */
export function getApprovedGulfListings(): GulfListing[] {
  return getAllGulfListings()
    .filter((l) => l.status === "approved")
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function getPendingGulfListings(): GulfListing[] {
  return getAllGulfListings()
    .filter((l) => l.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function getGulfListingById(id: string): GulfListing | null {
  return getAllGulfListings().find((l) => l.id === id) ?? null;
}

/**
 * تأیید / رد / فروخته توسط ادمین
 * فقط status=approved به‌معنی انتشار است
 */
export function setGulfListingStatus(
  listingId: string,
  status: GulfListing["status"],
  opts?: { reason?: string }
): GulfListing | null {
  const list = getAllGulfListings();
  const idx = list.findIndex((l) => l.id === listingId);
  if (idx < 0) return null;
  const prev = list[idx]!;
  const updated: GulfListing = {
    ...prev,
    status,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  write(K.listings, list);

  const title =
    status === "approved"
      ? "آگهی تأیید و منتشر شد"
      : status === "rejected"
        ? "آگهی رد شد"
        : status === "sold"
          ? "آگهی فروخته‌شده"
          : "وضعیت آگهی تغییر کرد";
  const body =
    status === "rejected" && opts?.reason
      ? `${prev.brand} ${prev.model} — ${opts.reason}`
      : `${prev.brand} ${prev.model}`;

  addNotification(prev.sellerId, {
    type: "system",
    title,
    body,
    refId: listingId,
  });

  return updated;
}

export function deleteListing(listingId: string, sellerId: string) {
  write(
    K.listings,
    getAllGulfListings().filter((l) => !(l.id === listingId && l.sellerId === sellerId))
  );
}

/** ویرایش آگهی توسط فروشنده — پس از ویرایش دوباره به صف بررسی می‌رود */
export function updateListing(
  listingId: string,
  sellerId: string,
  input: ListingInput
): GulfListing | null {
  const list = getAllGulfListings();
  const idx = list.findIndex((l) => l.id === listingId && l.sellerId === sellerId);
  if (idx < 0) return null;
  const prev = list[idx]!;
  const updated: GulfListing = {
    ...prev,
    ...input,
    id: prev.id,
    sellerId: prev.sellerId,
    status: "pending",
    createdAt: prev.createdAt,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  write(K.listings, list);
  addNotification(sellerId, {
    type: "system",
    title: "آگهی ویرایش شد",
    body: `${input.brand} ${input.model} — پس از تأیید منتشر می‌شود`,
    refId: listingId,
  });
  return updated;
}

/** حذف توسط ادمین (هر فروشنده‌ای) */
export function adminDeleteGulfListing(listingId: string) {
  write(
    K.listings,
    getAllGulfListings().filter((l) => l.id !== listingId)
  );
}

/* ========== Demands ========== */

export function getAllDemands(): GulfDemand[] {
  return read<GulfDemand[]>(K.demands, []).sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1
  );
}

export function getOpenDemands(): GulfDemand[] {
  return getAllDemands().filter((d) => d.status === "open");
}

/**
 * درخواست‌هایی که این فروشنده باید ببیند:
 * - visibility خالی یا all → همه
 * - visibility=seller → فقط اگر targetSellerId === sellerId
 */
export function getDemandsForSeller(sellerId: string): GulfDemand[] {
  return getAllDemands().filter((d) => {
    if (d.visibility === "seller") {
      return d.targetSellerId === sellerId;
    }
    return true;
  });
}

export function getDemandById(id: string): GulfDemand | null {
  return getAllDemands().find((d) => d.id === id) ?? null;
}

export type DemandInput = {
  source?: GulfDemand["source"];
  sourceOrderId?: string;
  brand: string;
  model: string;
  yearFrom?: string;
  yearTo?: string;
  year?: number;
  maxKm?: string;
  budget?: string;
  priceAedHint?: number;
  color?: string;
  body?: string;
  trim?: string;
  regional?: string;
  fuel?: string;
  preferredCountries?: string[];
  sourceCountry?: string;
  deliveryZone?: string;
  urgency?: string;
  notes?: string;
  tag?: string;
  visibility?: "all" | "seller";
  targetSellerId?: string;
  sourceListingId?: string;
};

export function createDemand(input: DemandInput): GulfDemand {
  const visibility: "all" | "seller" =
    input.visibility === "seller" && input.targetSellerId ? "seller" : "all";
  const demand: GulfDemand = {
    id: uid("gd"),
    source: input.source || "manual",
    sourceOrderId: input.sourceOrderId,
    brand: input.brand,
    model: input.model,
    yearFrom: input.yearFrom,
    yearTo: input.yearTo,
    year: input.year,
    maxKm: input.maxKm,
    budget: input.budget,
    priceAedHint: input.priceAedHint,
    color: input.color,
    body: input.body,
    trim: input.trim,
    regional: input.regional,
    fuel: input.fuel,
    preferredCountries: input.preferredCountries,
    sourceCountry: input.sourceCountry,
    deliveryZone: input.deliveryZone,
    urgency: input.urgency,
    notes: input.notes,
    tag: input.tag,
    visibility,
    targetSellerId: visibility === "seller" ? input.targetSellerId : undefined,
    sourceListingId: input.sourceListingId,
    status: "open",
    createdAt: new Date().toISOString(),
    responses: [],
  };

  const list = getAllDemands();
  list.unshift(demand);
  write(K.demands, list.slice(0, 150));

  const yearLabel =
    input.yearFrom || input.yearTo
      ? ` ${input.yearFrom || "…"}–${input.yearTo || "…"}`
      : input.year
        ? ` ${input.year}`
        : "";
  const bodyText = [
    `${input.brand} ${input.model}${yearLabel}`.trim(),
    input.budget ? `بودجه: ${input.budget}` : "",
    input.sourceCountry ? `مبدأ: ${input.sourceCountry}` : "",
    input.deliveryZone ? `تحویل: ${input.deliveryZone}` : "",
    visibility === "seller" ? "مربوط به آگهی شما" : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const allSellers = getAllSellers();
  // فقط فروشندگان تأییدشده
  const approvedSellers = allSellers.filter(
    (s) => !s.status || s.status === "approved"
  );

  if (visibility === "seller" && input.targetSellerId) {
    addNotification(input.targetSellerId, {
      type: "demand",
      title: "درخواست روی آگهی شما",
      body: bodyText || `${input.brand} ${input.model}`,
      refId: demand.id,
    });
  } else {
    const countries = input.preferredCountries || [];
    let notified = 0;
    for (const s of approvedSellers) {
      if (countries.length > 0 && !countries.includes(s.country)) continue;
      addNotification(s.id, {
        type: "demand",
        title: "درخواست جدید خریدار",
        body: bodyText || `${input.brand} ${input.model}`,
        refId: demand.id,
      });
      notified++;
    }
    if (notified === 0 && approvedSellers.length > 0 && countries.length > 0) {
      for (const s of approvedSellers) {
        addNotification(s.id, {
          type: "demand",
          title: "درخواست جدید خریدار",
          body: bodyText || `${input.brand} ${input.model}`,
          refId: demand.id,
        });
      }
    }
  }

  return demand;
}

/**
 * ثبت درخواست از سفارش سایت — بدون اطلاعات شخصی خریدار
 * (نام/تلفن به فروشنده خلیج نشان داده نمی‌شود)
 */
export type OrderToDemandInput = {
  orderId: string;
  brand?: string;
  model?: string;
  title?: string;
  yearFrom?: string;
  yearTo?: string;
  year?: number;
  maxKm?: string;
  budget?: string;
  color?: string;
  body?: string;
  trim?: string;
  regional?: string;
  fuel?: string;
  sourceCountry?: string;
  deliveryZone?: string;
  urgency?: string;
  notes?: string;
  preferredCountries?: string[];
  priceAedHint?: number;
  /** existing = خودروی موجود فروشنده | custom/budget/orderable = همه */
  orderType?: string;
  carId?: string;
  /** اگر از آگهی گلف باشد */
  targetSellerId?: string;
  sourceListingId?: string;
};

export function createDemandFromOrder(
  input: OrderToDemandInput
): GulfDemand | null {
  if (typeof window === "undefined") return null;

  // جلوگیری از تکراری
  const existing = getAllDemands().find((d) => d.sourceOrderId === input.orderId);
  if (existing) return existing;

  let brand = (input.brand || "").trim();
  let model = (input.model || "").trim();
  if (!brand && input.title) {
    const parts = input.title.trim().split(/\s+/);
    brand = parts[0] || "—";
    model = parts.slice(1).join(" ") || "—";
  }
  if (!brand) brand = "—";
  if (!model) model = "—";

  // تعیین مخاطب: آگهی موجود فروشنده → فقط همان فروشنده؛ بقیه → همه
  let targetSellerId = input.targetSellerId?.trim() || undefined;
  let sourceListingId = input.sourceListingId?.trim() || input.carId?.trim() || undefined;

  if (!targetSellerId && sourceListingId) {
    const listing = getAllGulfListings().find((l) => l.id === sourceListingId);
    if (listing?.sellerId) targetSellerId = listing.sellerId;
  }

  const isSellerTargeted =
    Boolean(targetSellerId) &&
    (input.orderType === "existing" || Boolean(input.carId || input.sourceListingId));

  // اگر carId متعلق به آگهی گلف نباشد (مثلاً خودرو ادمین/قابل‌سفارش)، به همه
  if (isSellerTargeted && sourceListingId) {
    const listing = getAllGulfListings().find((l) => l.id === sourceListingId);
    if (!listing) {
      targetSellerId = undefined;
      sourceListingId = undefined;
    }
  }

  const visibility: "all" | "seller" =
    targetSellerId && (input.orderType === "existing" || Boolean(input.carId))
      ? "seller"
      : "all";

  // فقط وقتی واقعاً آگهی گلف است هدف‌گیری کن
  const finalSellerId =
    visibility === "seller" && targetSellerId && sourceListingId
      ? targetSellerId
      : undefined;
  const finalVisibility: "all" | "seller" = finalSellerId ? "seller" : "all";

  return createDemand({
    source: "order",
    sourceOrderId: input.orderId,
    brand,
    model,
    yearFrom: input.yearFrom,
    yearTo: input.yearTo,
    year: input.year,
    maxKm: input.maxKm,
    budget: input.budget,
    color: input.color,
    body: input.body,
    trim: input.trim,
    regional: input.regional,
    fuel: input.fuel,
    sourceCountry: input.sourceCountry,
    deliveryZone: input.deliveryZone,
    urgency: input.urgency,
    notes: input.notes,
    preferredCountries: input.preferredCountries,
    priceAedHint: input.priceAedHint,
    tag: finalVisibility === "seller" ? "درخواست آگهی موجود" : "سفارش سایت",
    visibility: finalVisibility,
    targetSellerId: finalSellerId,
    sourceListingId: finalSellerId ? sourceListingId : undefined,
  });
}

/** تعداد فروشندگان فعال (برای نمایش به ادمین/سایت) */
export function countGulfSellers(): number {
  return getAllSellers().length;
}

export function syncDemandsFromOrders() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem("freezzle_uae_orders");
    if (!raw) return;
    const orders = JSON.parse(raw) as {
      id: string;
      title: string;
      status: string;
      date: string;
      brand?: string;
      model?: string;
      yearFrom?: string;
      yearTo?: string;
      km?: string;
      budget?: string;
      color?: string;
      sourceCountry?: string;
      zone?: string;
      urgency?: string;
      notes?: string;
    }[];
    if (!Array.isArray(orders)) return;

    const existing = getAllDemands();
    const known = new Set(
      existing.filter((d) => d.sourceOrderId).map((d) => d.sourceOrderId!)
    );

    for (const o of orders) {
      // فقط سفارش‌هایی که ادمین تأیید کرده (searching / found) به شبکه فروشندگان بروند
      // سفارش‌های new هنوز در صف بررسی ادمین هستند
      if (known.has(o.id)) continue;
      if (o.status === "new" || o.status === "pending" || o.status === "rejected" || o.status === "cancelled") {
        continue;
      }
      createDemandFromOrder({
        orderId: o.id,
        title: o.title,
        brand: o.brand,
        model: o.model,
        yearFrom: o.yearFrom,
        yearTo: o.yearTo,
        maxKm: o.km,
        budget: o.budget,
        color: o.color,
        sourceCountry: o.sourceCountry,
        deliveryZone: o.zone,
        urgency: o.urgency,
        notes: o.notes,
      });
    }
  } catch {
    /* ignore */
  }
}

export function respondSearching(
  demandId: string,
  seller: GulfSeller,
  message?: string
): { ok: true } | { ok: false; error: string } {
  return upsertResponse(demandId, seller, {
    action: "searching",
    message: message?.trim() || "",
  });
}

export function respondFound(
  demandId: string,
  seller: GulfSeller,
  foundCar: FoundCarPayload,
  message?: string
): { ok: true } | { ok: false; error: string } {
  if (!foundCar.images?.length) return { ok: false, error: "PHOTOS_REQUIRED" };
  if (!foundCar.brand || !foundCar.model) return { ok: false, error: "CAR_REQUIRED" };
  if (!foundCar.priceAed || foundCar.priceAed <= 0) return { ok: false, error: "PRICE_REQUIRED" };
  return upsertResponse(demandId, seller, {
    action: "found",
    message: message?.trim() || "",
    priceAed: foundCar.priceAed,
    foundCar,
  });
}

/**
 * پیشنهادها:
 * - action=found  → همیشه یک ردیف جدید اضافه می‌شود (چند ماشین برای یک درخواست)
 * - action=searching → فقط یک وضعیت «در حال جستجو» برای فروشنده؛ اگر بود آپدیت، وگرنه اضافه
 *   پیشنهادهای found قبلی پاک نمی‌شوند.
 */
function upsertResponse(
  demandId: string,
  seller: GulfSeller,
  data: {
    action: "searching" | "found";
    message?: string;
    priceAed?: number;
    foundCar?: FoundCarPayload;
    listingId?: string;
  }
): { ok: true } | { ok: false; error: string } {
  const list = getAllDemands();
  const idx = list.findIndex((d) => d.id === demandId);
  if (idx < 0) return { ok: false, error: "NOT_FOUND" };
  if (list[idx].status !== "open") return { ok: false, error: "CLOSED" };
  const demand = list[idx]!;
  // درخواست مخصوص یک فروشنده — بقیه حق پاسخ ندارند
  if (
    demand.visibility === "seller" &&
    demand.targetSellerId &&
    demand.targetSellerId !== seller.id
  ) {
    return { ok: false, error: "NOT_ALLOWED" };
  }

  const payload: GulfDemandResponse = {
    id: uid("gr"),
    demandId,
    sellerId: seller.id,
    sellerName: seller.name,
    sellerWhatsapp: seller.whatsapp,
    action: data.action,
    message: data.message,
    priceAed: data.priceAed,
    listingId: data.listingId,
    foundCar: data.foundCar,
    createdAt: new Date().toISOString(),
    moderationStatus: "pending",
  };

  if (data.action === "found") {
    // چند پیشنهاد ماشین جدا برای یک فروشنده
    list[idx].responses.unshift(payload);
  } else {
    // فقط یک «در حال جستجو» — foundهای قبلی دست نخورده می‌مانند
    const rIdx = list[idx].responses.findIndex(
      (r) => r.sellerId === seller.id && r.action === "searching"
    );
    if (rIdx >= 0) {
      list[idx].responses[rIdx] = {
        ...list[idx].responses[rIdx],
        ...payload,
        id: list[idx].responses[rIdx].id,
        action: "searching",
      };
    } else {
      list[idx].responses.unshift(payload);
    }
  }

  if (!write(K.demands, list)) return { ok: false, error: "STORAGE_FULL" };

  addNotification(seller.id, {
    type: "system",
    title: data.action === "found" ? "پیشنهاد ثبت شد — در انتظار تأیید" : "وضعیت «در حال جستجو» ثبت شد",
    body: `${list[idx].brand} ${list[idx].model}`,
    refId: demandId,
  });

  return { ok: true };
}

/**
 * تغییر وضعیت بررسی پاسخ فروشنده توسط ادمین.
 * فقط پاسخ‌های approved از API نمایشی خریدار برگردانده می‌شوند.
 */
export function setDemandResponseStatus(
  demandId: string,
  responseId: string,
  status: "approved" | "rejected",
  note?: string
): boolean {
  const demands = getAllDemands();
  const demandIndex = demands.findIndex((d) => d.id === demandId);
  if (demandIndex < 0) return false;

  const demand = demands[demandIndex];
  const responseIndex = demand.responses.findIndex((r) => r.id === responseId);
  if (responseIndex < 0) return false;

  const previous = demand.responses[responseIndex];
  const nextResponse: GulfDemandResponse = {
    ...previous,
    moderationStatus: status,
    moderationNote: note?.trim() || undefined,
    moderatedAt: new Date().toISOString(),
  };
  const nextResponses = [...demand.responses];
  nextResponses[responseIndex] = nextResponse;
  demands[demandIndex] = { ...demand, responses: nextResponses };
  write(K.demands, demands);

  addNotification(previous.sellerId, {
    type: "response_seen",
    title: status === "approved" ? "پاسخ شما تأیید شد" : "پاسخ شما منتشر نشد",
    body: status === "approved"
      ? "پاسخ شما پس از بررسی فری‌زل برای خریدار قابل مشاهده شد."
      : note?.trim() || "پاسخ شما پس از بررسی فری‌زل تأیید نشد.",
    refId: demandId,
  });

  // وضعیت سفارش مشتری نیز فقط پس از تأیید ادمین جلو می‌رود.
  if (demand.sourceOrderId && typeof window !== "undefined") {
    try {
      const orderKey = "freezzle_uae_orders";
      const orders = JSON.parse(localStorage.getItem(orderKey) || "[]") as Array<Record<string, unknown>>;
      if (Array.isArray(orders)) {
        const approvedResponses = nextResponses.filter((r) => r.moderationStatus === "approved");
        const hasApprovedCar = approvedResponses.some((r) => r.action === "found");
        const hasApprovedSearch = approvedResponses.some((r) => r.action === "searching");
        const updatedOrders = orders.map((order) => order.id === demand.sourceOrderId
          ? { ...order, status: hasApprovedCar ? "found" : hasApprovedSearch ? "searching" : order.status }
          : order
        );
        localStorage.setItem(orderKey, JSON.stringify(updatedOrders));
        window.dispatchEvent(new Event("freezzle-orders-store"));
      }
    } catch {
      // سفارش اصلی در صورت داده خراب، دست‌نخورده می‌ماند.
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("freezzle-gulf-store"));
  }
  return true;
}

/** پاسخ‌های تأییدشدهٔ مربوط به یک سفارش؛ فیلدهای هویتی فروشنده عمداً حذف می‌شوند. */
export function getApprovedResponsesForOrder(orderId: string): BuyerVisibleGulfResponse[] {
  if (!orderId) return [];
  return getAllDemands()
    .filter((d) => d.sourceOrderId === orderId)
    .flatMap((d) => d.responses
      .filter((r) => r.moderationStatus === "approved")
      .map((r) => ({
        id: r.id,
        action: r.action,
        message: r.message,
        priceAed: r.priceAed,
        foundCar: r.foundCar,
        createdAt: r.createdAt,
      }))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** خریدار پس از تأیید اولیه پیشنهاد، درخواست اعلام هزینه‌های نهایی را ثبت می‌کند. */
export function acceptGulfOfferForOrder(orderId: string, responseId: string): boolean {
  if (typeof window === "undefined" || !orderId || !responseId) return false;
  const approved = getApprovedResponsesForOrder(orderId).some(
    (response) => response.id === responseId && response.action === "found"
  );
  if (!approved) return false;

  try {
    const orderKey = "freezzle_uae_orders";
    const orders = JSON.parse(localStorage.getItem(orderKey) || "[]") as Array<Record<string, unknown>>;
    if (!Array.isArray(orders)) return false;
    let found = false;
    const now = new Date().toISOString();
    // هر سفارش فقط یک پیشنهاد می‌تواند تأیید شود؛ تأیید دوم پذیرفته نمی‌شود
    const target = orders.find((order) => order.id === orderId);
    if (target && target.buyerAcceptedOfferId && target.buyerAcceptedOfferId !== responseId) {
      return false;
    }
    const updated = orders.map((order) => {
      if (order.id !== orderId) return order;
      found = true;
      return {
        ...order,
        buyerAcceptedOfferId: responseId,
        buyerAcceptedOfferAt: now,
        rejectedOfferIds: (Array.isArray(order.rejectedOfferIds) ? (order.rejectedOfferIds as string[]) : []).filter(
          (id) => id !== responseId
        ),
        status: "found",
      };
    });
    if (!found) return false;
    localStorage.setItem(orderKey, JSON.stringify(updated));
    window.dispatchEvent(new Event("freezzle-orders-store"));
    window.dispatchEvent(new Event("freezzle-gulf-store"));
    return true;
  } catch {
    return false;
  }
}

/** خریدار پیشنهادی را رد می‌کند (یا ردش را برمی‌گرداند)؛ ذخیره در خود سفارش تا ادمین هم ببیند. */
export function setGulfOfferRejectedForOrder(orderId: string, responseId: string, rejected: boolean): boolean {
  if (typeof window === "undefined" || !orderId || !responseId) return false;
  const exists = getApprovedResponsesForOrder(orderId).some(
    (response) => response.id === responseId && response.action === "found"
  );
  if (!exists) return false;
  try {
    const orderKey = "freezzle_uae_orders";
    const orders = JSON.parse(localStorage.getItem(orderKey) || "[]") as Array<Record<string, unknown>>;
    if (!Array.isArray(orders)) return false;
    const target = orders.find((order) => order.id === orderId);
    if (!target) return false;
    // پیشنهاد تأییدشده را نمی‌شود رد کرد
    if (rejected && target.buyerAcceptedOfferId === responseId) return false;
    const now = new Date().toISOString();
    const updated = orders.map((order) => {
      if (order.id !== orderId) return order;
      const cur = Array.isArray(order.rejectedOfferIds) ? (order.rejectedOfferIds as string[]) : [];
      const next = rejected ? Array.from(new Set([...cur, responseId])) : cur.filter((id) => id !== responseId);
      return { ...order, rejectedOfferIds: next, rejectedOffersUpdatedAt: now };
    });
    localStorage.setItem(orderKey, JSON.stringify(updated));
    window.dispatchEvent(new Event("freezzle-orders-store"));
    window.dispatchEvent(new Event("freezzle-gulf-store"));
    return true;
  } catch {
    return false;
  }
}

/** @deprecated — use respondSearching / respondFound */
export function respondToDemand(
  demandId: string,
  seller: GulfSeller,
  message: string,
  opts?: { listingId?: string; priceAed?: number }
) {
  return upsertResponse(demandId, seller, {
    action: "searching",
    message,
    priceAed: opts?.priceAed,
    listingId: opts?.listingId,
  });
}

export function closeDemand(demandId: string) {
  const list = getAllDemands();
  const idx = list.findIndex((d) => d.id === demandId);
  if (idx < 0) return;
  list[idx] = { ...list[idx], status: "closed" };
  write(K.demands, list);
}

/** بستن درخواست فروشندگان وقتی سفارش خریدار رد / پیدا / حذف می‌شود */
export function closeDemandByOrderId(orderId: string) {
  const list = getAllDemands();
  let changed = false;
  const next = list.map((d) => {
    if (d.sourceOrderId === orderId && d.status !== "closed") {
      changed = true;
      return { ...d, status: "closed" as const };
    }
    return d;
  });
  if (changed) write(K.demands, next);
}

/* ========== Notifications ========== */

export function getNotifications(sellerId: string): GulfNotification[] {
  return read<GulfNotification[]>(K.notifs, [])
    .filter((n) => n.sellerId === sellerId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function getUnreadCount(sellerId: string): number {
  return getNotifications(sellerId).filter((n) => !n.read).length;
}

export function addNotification(
  sellerId: string,
  data: {
    type: GulfNotification["type"];
    title: string;
    body: string;
    refId?: string;
  }
) {
  const all = read<GulfNotification[]>(K.notifs, []);
  all.unshift({
    id: uid("gn"),
    sellerId,
    type: data.type,
    title: data.title,
    body: data.body,
    refId: data.refId,
    read: false,
    createdAt: new Date().toISOString(),
  });
  write(K.notifs, all.slice(0, 300));
}

export function markNotifRead(notifId: string, sellerId: string) {
  const all = read<GulfNotification[]>(K.notifs, []);
  const idx = all.findIndex((n) => n.id === notifId && n.sellerId === sellerId);
  if (idx < 0) return;
  all[idx] = { ...all[idx], read: true };
  write(K.notifs, all);
}

export function markAllNotifsRead(sellerId: string) {
  const all = read<GulfNotification[]>(K.notifs, []);
  write(
    K.notifs,
    all.map((n) => (n.sellerId === sellerId ? { ...n, read: true } : n))
  );
}

/** درخواست نمونه برای پیش‌نمایش کارت (فقط یک‌بار اگر خالی باشد) */
export function seedDemoDemandIfEmpty() {
  if (typeof window === "undefined") return;
  try {
    const list = getAllDemands();
    if (list.some((d) => d.tag === "demo" || d.id === "gd_demo_1")) return;
    // اگر قبلاً درخواست واقعی هست، نمونه اضافه نکن مگر هیچ درخواستی نباشد
    if (list.length > 0) return;

    const demand: GulfDemand = {
      id: "gd_demo_1",
      source: "manual",
      brand: "تویوتا",
      model: "لندکروزر",
      yearFrom: "2022",
      yearTo: "2024",
      maxKm: "۵۰٬۰۰۰",
      color: "سفید مرواریدی",
      budget: "۲٫۸ تا ۳٫۲ میلیارد تومان",
      priceAedHint: 285000,
      body: "شاسی‌بلند",
      sourceCountry: "امارات",
      deliveryZone: "کیش",
      urgency: "1m",
      notes:
        "فول آپشن، بدون رنگ، سرویس‌های نمایندگی. ترجیحاً سفید یا مشکی. تحویل در منطقه آزاد کیش.",
      tag: "demo",
      status: "open",
      createdAt: new Date().toISOString(),
      responses: [],
    };
    write(K.demands, [demand]);
  } catch {
    /* ignore */
  }
}

/** همیشه درخواست‌های نمونه تازه برای تست UI (جایگزین قبلی دمو) */
export function forceSeedDemoDemand(): GulfDemand {
  const now = Date.now();
  const demos: GulfDemand[] = [
    {
      id: "gd_demo_1",
      source: "manual",
      brand: "تویوتا",
      model: "کامری",
      yearFrom: "2019",
      yearTo: "2022",
      maxKm: "۸۰٬۰۰۰",
      color: "سفید / مشکی / نقره‌ای",
      budget: "$18,000 – $22,000",
      priceAedHint: 75000,
      body: "سدان",
      sourceCountry: "امارات",
      deliveryZone: "قشم",
      urgency: "1w",
      notes:
        "Need a clean car with full service history and no accidents. Can pay on delivery and arrange inspection. Sunroof and leather seats are a plus but not required.",
      tag: "demo",
      status: "open",
      createdAt: new Date(now - 2 * 3600_000).toISOString(),
      responses: [],
    },
    {
      id: "gd_demo_2",
      source: "manual",
      brand: "نیسان",
      model: "پاترول",
      yearFrom: "2017",
      yearTo: "2020",
      maxKm: "۹۰٬۰۰۰",
      color: "مشکی",
      budget: "$30,000 – $41,000",
      priceAedHint: 142000,
      body: "شاسی‌بلند",
      sourceCountry: "امارات",
      deliveryZone: "انزلی",
      urgency: "1w",
      notes: "Platinum trim preferred, GCC specs only. Ready to buy this week.",
      tag: "demo",
      status: "open",
      createdAt: new Date(now - 5 * 3600_000).toISOString(),
      responses: [],
    },
    {
      id: "gd_demo_3",
      source: "manual",
      brand: "مزدا",
      model: "CX-5",
      yearFrom: "2019",
      yearTo: "",
      maxKm: "۶۰٬۰۰۰",
      color: "Any",
      budget: "$15,000 – $20,000",
      priceAedHint: 62000,
      body: "کراس‌اوور",
      sourceCountry: "امارات",
      deliveryZone: "ارس",
      urgency: "1m",
      notes: "Family use. A sunroof is a plus.",
      tag: "demo",
      status: "closed",
      createdAt: new Date(now - 2 * 86400_000).toISOString(),
      responses: [],
    },
    {
      id: "gd_demo_4",
      source: "manual",
      brand: "تویوتا",
      model: "لندکروزر",
      yearFrom: "2022",
      yearTo: "2024",
      maxKm: "۵۰٬۰۰۰",
      color: "سفید مرواریدی",
      budget: "۲٫۸ تا ۳٫۲ میلیارد تومان",
      priceAedHint: 285000,
      body: "شاسی‌بلند",
      sourceCountry: "امارات",
      deliveryZone: "کیش",
      urgency: "1m",
      notes:
        "فول آپشن، بدون رنگ، سرویس‌های نمایندگی. ترجیحاً سفید یا مشکی. تحویل در منطقه آزاد کیش.",
      tag: "demo",
      status: "open",
      createdAt: new Date(now - 8 * 3600_000).toISOString(),
      responses: [],
    },
    {
      id: "gd_demo_5",
      source: "manual",
      brand: "لکسوس",
      model: "LX",
      yearFrom: "2021",
      yearTo: "2023",
      maxKm: "۴۰٬۰۰۰",
      color: "مشکی",
      budget: "$70,000 – $85,000",
      priceAedHint: 280000,
      body: "شاسی‌بلند",
      sourceCountry: "امارات",
      deliveryZone: "چابهار",
      urgency: "1m",
      notes: "GCC specs, full option.",
      tag: "demo",
      status: "open",
      createdAt: new Date(now - 12 * 3600_000).toISOString(),
      responses: [],
    },
  ];
  // فقط در حالت توسعه؛ و فقط نمونه‌هایی که هنوز نیستند اضافه می‌شوند
  // (قبلاً هر بار نمونه‌ها پاک و دوباره ساخته می‌شدند و پیشنهادهای ثبت‌شده از بین می‌رفت)
  if (process.env.NODE_ENV === "production") return demos[0];
  const list = getAllDemands();
  const have = new Set(list.map((d) => d.id));
  const missing = demos.filter((d) => !have.has(d.id));
  if (missing.length) {
    list.unshift(...missing);
    write(K.demands, list.slice(0, 150));
  }
  return demos[0];
}

export function ensureDefaultInviteCodes() {
  if (getInviteCodes().length === 0) {
    setInviteCodes(["FREEZZLE-GULF"]);
  }
}


/* ========== بودجه خریدار → درهم ========== */

const RATES_KEY = "freezzle_exchange_rates_v2";

/** نرخ ارز→تومان که مدیر سایت تنظیم کرده (همان کلید صفحه سفارش) */
export function getExchangeRatesToman(): { aed: number; usd: number } {
  const fallback = { aed: 53_000, usd: 192_000 };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(RATES_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as { aed?: number; usd?: number };
    const aed = Number(p?.aed);
    const usd = Number(p?.usd);
    return {
      aed: Number.isFinite(aed) && aed > 0 ? aed : fallback.aed,
      usd: Number.isFinite(usd) && usd > 0 ? usd : fallback.usd,
    };
  } catch {
    return fallback;
  }
}

/**
 * بودجه خریدار (معمولاً عدد خام تومان؛ یا متن مثل «۲٫۸ تا ۳٫۲ میلیارد تومان» یا «$18,000 – $22,000»)
 * را به بازه درهم تبدیل می‌کند. اگر عددی پیدا نشود null برمی‌گرداند.
 */
export function budgetToAed(
  budget?: string,
  priceAedHint?: number
): { min: number; max: number } | null {
  const txt = String(budget || "").trim();
  if (txt) {
    const en = txt
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/٫/g, ".")
      .replace(/[٬,]/g, "");
    const nums = (en.match(/\d+(?:\.\d+)?/g) || []).slice(0, 2).map(Number).filter((n) => n > 0);
    if (nums.length) {
      const { aed, usd } = getExchangeRatesToman();
      let toAed: (n: number) => number;
      if (/\$|usd|دلار/i.test(en)) toAed = (n) => (n * usd) / aed;
      else if (/aed|درهم/i.test(en)) toAed = (n) => n;
      else if (/میلیارد/.test(en)) toAed = (n) => (n * 1e9) / aed;
      else if (/میلیون/.test(en)) toAed = (n) => (n * 1e6) / aed;
      else toAed = (n) => n / aed; // عدد خام = تومان
      const vals = nums.map(toAed).sort((a, b) => a - b);
      return { min: vals[0], max: vals[vals.length - 1] };
    }
  }
  if (priceAedHint && priceAedHint > 0) return { min: priceAedHint, max: priceAedHint };
  return null;
}

/** متن آماده نمایش بودجه به درهم — مثلاً «حدود ۱۰۷٬۵۰۰ درهم» */
export function budgetToAedText(
  budget: string | undefined,
  lang: "fa" | "en" | "ar",
  priceAedHint?: number
): string {
  const r = budgetToAed(budget, priceAedHint);
  if (!r) return String(budget || "").trim();
  const round = (n: number) => {
    const step = n >= 10_000 ? 100 : 10;
    return Math.max(step, Math.round(n / step) * step);
  };
  const fmtN = (n: number) => {
    const g = round(n).toLocaleString("en-US");
    return lang === "fa" ? g.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : g;
  };
  const lo = round(r.min);
  const hi = round(r.max);
  const body = lo === hi ? fmtN(lo) : `${fmtN(lo)} – ${fmtN(hi)}`;
  if (lang === "en") return `≈ ${body} AED`;
  if (lang === "ar") return `حوالي ${body} درهم`;
  return `حدود ${body} درهم`;
}


/* ========== Listing messages (ادمین ↔ فروشنده روی هر آگهی) ========== */

export const LISTING_MSG_KEY = "freezzle_gulf_listing_messages";
export const LISTING_MSG_EVENT = "freezzle-gulf-listing-messages";

export type ListingMsg = {
  id: string;
  listingId: string;
  sellerId: string;
  from: "admin" | "seller" | "system";
  text: string;
  createdAt: string;
  readBySeller: boolean;
  /** ادمین دیده است؟ (پیام‌های قدیمی بدون این فیلد، خوانده‌نشده حساب می‌شوند) */
  readByAdmin?: boolean;
};

function loadListingMsgs(): ListingMsg[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LISTING_MSG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** false یعنی ذخیره نشد (مثلاً حافظه پر است) */
function saveListingMsgs(list: ListingMsg[]): boolean {
  if (typeof window === "undefined") return false;
  for (const keep of [500, 150, 50]) {
    try {
      localStorage.setItem(LISTING_MSG_KEY, JSON.stringify(list.slice(-keep)));
      window.dispatchEvent(new Event(LISTING_MSG_EVENT));
      return true;
    } catch {
      /* try with fewer messages */
    }
  }
  return false;
}

export function getListingMessages(listingId: string, sellerId: string): ListingMsg[] {
  return loadListingMsgs()
    .filter((m) => m.listingId === listingId && m.sellerId === sellerId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function addListingMsg(
  listingId: string,
  sellerId: string,
  from: ListingMsg["from"],
  text: string
): boolean {
  const t = text.trim();
  if (!t || !listingId || !sellerId) return false;
  const msg: ListingMsg = {
    id: `lm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    listingId,
    sellerId,
    from,
    text: t,
    createdAt: new Date().toISOString(),
    readBySeller: from === "seller",
    readByAdmin: from !== "seller",
  };
  return saveListingMsgs([...loadListingMsgs(), msg]);
}

/* ── سمت فروشنده ── */
export function appendSellerListingMessage(listingId: string, sellerId: string, text: string): boolean {
  return addListingMsg(listingId, sellerId, "seller", text);
}

export function countUnreadListingMessages(listingId: string, sellerId: string): number {
  return getListingMessages(listingId, sellerId).filter(
    (m) => !m.readBySeller && m.from !== "seller"
  ).length;
}

export function markListingMessagesRead(listingId: string, sellerId: string) {
  const all = loadListingMsgs();
  let changed = false;
  const next = all.map((m) => {
    if (m.listingId === listingId && m.sellerId === sellerId && !m.readBySeller && m.from !== "seller") {
      changed = true;
      return { ...m, readBySeller: true };
    }
    return m;
  });
  if (changed) saveListingMsgs(next);
}

/* ── سمت ادمین ── */
export function appendAdminListingMessage(
  listingId: string,
  sellerId: string,
  text: string,
  from: "admin" | "system" = "admin"
): boolean {
  return addListingMsg(listingId, sellerId, from, text);
}

export function countUnreadForAdmin(listingId: string, sellerId: string): number {
  return getListingMessages(listingId, sellerId).filter(
    (m) => m.from === "seller" && m.readByAdmin !== true
  ).length;
}

export function markReadByAdmin(listingId: string, sellerId: string) {
  const all = loadListingMsgs();
  let changed = false;
  const next = all.map((m) => {
    if (m.listingId === listingId && m.sellerId === sellerId && m.from === "seller" && m.readByAdmin !== true) {
      changed = true;
      return { ...m, readByAdmin: true };
    }
    return m;
  });
  if (changed) saveListingMsgs(next);
}
