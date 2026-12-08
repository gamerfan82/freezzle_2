/**
 * لایه مشترک پنل مشتری ↔ سایت
 * همه داده‌ها در localStorage با کلیدهای freezzle_* ذخیره می‌شوند.
 *
 * قرارداد who در گفتگوهای آگهی (listing-*):
 *   "in"  = پیام خریدار  (ورودی برای فروشنده)
 *   "out" = پیام فروشنده (خروجی از طرف صاحب آگهی)
 */

export type StoredListing = {
  id: string;
  /** عنوان آگهی (در صورت وجود) */
  title?: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  /** ارز اصلی که کاربر هنگام ثبت انتخاب کرده */
  priceCurrency?: "toman" | "usd" | "aed" | "negotiable";
  /** مبلغ اصلی که کاربر وارد کرده (قبل از تبدیل به تومان) */
  priceOriginal?: number;
  km: number;
  cityLabel: string;
  bodyType?: string;
  premium?: boolean;
  vip?: boolean;
  verified?: boolean;
  images?: string[];
  status?: MyListing["status"];
  /** Public API favorites keep their exact price string and origin. */
  priceLabel?: string;
  priceCurrencyLabel?: string;
  publicSlug?: string;
  source?: "local" | "api";
  /** `false` when the API returned no mileage (never shown as 0 km). */
  kmKnown?: boolean;
};

export type ChatMsg = {
  who: "in" | "out";
  text: string;
  time: string;
  /** out/in: sent = یک تیک، read = دو تیک (مثل واتساپ) */
  status?: "sent" | "read";
};

export type Conversation = {
  id: string;
  listingId: string;
  name: string;
  car: string;
  last: string;
  time: string;
  unread: number;
  messages: ChatMsg[];
  /** شماره خریدار — برای جداسازی گفتگو بین شماره‌های مختلف */
  buyerPhone?: string;
  /** نام فروشنده — برای نمایش به خریدار */
  sellerName?: string;
};

export type PanelNotif = {
  id: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  kind?: "listing" | "message" | "system" | "order";
};

export type PanelProfile = {
  name: string;
  avatar: string | null;
  email: string;
  city: string;
  /** کد ملی برای احراز هویت */
  nationalId?: string;
  /** وضعیت احراز هویت */
  verified?: boolean;
  /** شماره‌ای که احراز هویت برای آن انجام شده */
  verifiedForPhone?: string;
};

const K = {
  favs: "freezzle_favorites",
  convos: "freezzle_conversations", // سراسری — فیلتر per-user در getConversationsForCurrentUser
  profile: "freezzle_profile",
  notifs: "freezzle_notifications",
  views: "freezzle_listing_views", // سراسری (بازدید عمومی آگهی)
  blocked: "freezzle_blocked",
  reports: "freezzle_reports",
} as const;

const DEALER_AUTH_KEY = "freezzle_dealer";
const AUTH_PHONE_KEY = "freezzle_user_phone";

/**
 * محدودهٔ ذخیره‌سازی پنل — هر شماره / هر نمایشگاه دادهٔ جدا
 * dealer_USERNAME | u_09xxxxxxxxx | guest
 */
export function currentStorageScope(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const raw = localStorage.getItem(DEALER_AUTH_KEY);
    if (raw) {
      const d = JSON.parse(raw) as { username?: string; mobile?: string };
      if (d?.username) {
        return `dealer_${String(d.username).toLowerCase().replace(/[^\w؀-ۿ]/g, "_")}`;
      }
      if (d?.mobile) {
        const m = String(d.mobile).replace(/\D/g, "");
        if (m) return `dealer_${m}`;
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const p = localStorage.getItem(AUTH_PHONE_KEY);
    if (p) {
      const digits = p.replace(/\D/g, "");
      if (/^09\d{9}$/.test(digits)) return `u_${digits}`;
    }
  } catch {
    /* ignore */
  }
  return "guest";
}

/** کلیدهای شخصی پنل را با scope می‌سازد (گفتگو و بازدید سراسری می‌مانند) */
function sk(base: string): string {
  return `${base}__${currentStorageScope()}`;
}

/** یک‌بار: انتقال آگهی‌های قدیمی — اعلان/علاقه/پروفایل منتقل نمی‌شود (مشترک نماند) */
function migrateKeyIfNeeded(base: string) {
  if (typeof window === "undefined") return;
  // اعلان و علاقه و پروفایل قدیمی را به همه شماره‌ها کپی نکن
  if (base === K.notifs || base === K.favs || base === K.profile || base === K.blocked) {
    return;
  }
  const scoped = sk(base);
  try {
    if (localStorage.getItem(scoped)) return;
    const legacy = localStorage.getItem(base);
    if (!legacy) return;
    if (currentStorageScope() === "guest") return;
    localStorage.setItem(scoped, legacy);
    // فقط نفر اول داده قدیمی را می‌گیرد
    localStorage.removeItem(base);
  } catch {
    /* ignore */
  }
}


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

/** true = موفق، false = خطا (مثلاً quota) */
function write(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("freezzle-store"));
    return true;
  } catch (e) {
    console.error("localStorage write failed:", key, e);
    return false;
  }
}

function nowTime(): string {
  const d = new Date();
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

function relativeFa(): string {
  return "الان";
}

/* ========== Favorites ========== */

export function getFavorites(): StoredListing[] {
  return read<StoredListing[]>(sk(K.favs), []);
}

export function isFavorite(id: string): boolean {
  return getFavorites().some((f) => f.id === id);
}

export function toggleFavorite(listing: StoredListing): boolean {
  const list = getFavorites();
  const exists = list.some((f) => f.id === listing.id);
  const next = exists
    ? list.filter((f) => f.id !== listing.id)
    : [listing, ...list];
  write(sk(K.favs), next);
  if (!exists) {
    addNotification({
      title: "به علاقه‌مندی‌ها اضافه شد",
      desc: listing.title?.trim() || `${listing.brand} ${listing.model}`,
    });
  }
  return !exists;
}

export function removeFavorite(id: string) {
  write(
    sk(K.favs),
    getFavorites().filter((f) => f.id !== id)
  );
}

/* ========== Conversations / Chat ========== */

export function getConversations(): Conversation[] {
  return read<Conversation[]>(K.convos, []);
}

export function getConversation(id: string): Conversation | undefined {
  return getConversations().find((c) => c.id === id);
}

/** شناسه یکتای گفتگو برای هر جفت (آگهی + خریدار) */
export function conversationIdFor(listingId: string, buyerPhone: string): string {
  const phone = (buyerPhone || "guest").replace(/\D/g, "") || "guest";
  return `listing-${listingId}-b-${phone}`;
}

export function upsertConversation(
  partial: Omit<Conversation, "messages" | "unread" | "last" | "time"> & {
    messages?: ChatMsg[];
    unread?: number;
  }
): Conversation {
  const all = getConversations();
  const idx = all.findIndex((c) => c.id === partial.id);
  if (idx >= 0) {
    const existing = all[idx];
    const updated: Conversation = {
      ...existing,
      ...partial,
      messages: partial.messages ?? existing.messages,
      unread: partial.unread ?? existing.unread,
      buyerPhone: partial.buyerPhone ?? existing.buyerPhone,
      last:
        (partial.messages && partial.messages.length
          ? partial.messages[partial.messages.length - 1].text
          : existing.last) || existing.last,
      time: nowTime(),
    };
    all[idx] = updated;
    write(K.convos, all);
    return updated;
  }
  const created: Conversation = {
    id: partial.id,
    listingId: partial.listingId,
    name: partial.name,
    car: partial.car,
    last: partial.messages?.length
      ? partial.messages[partial.messages.length - 1].text
      : "گفتگوی جدید",
    time: nowTime(),
    unread: partial.unread ?? 0,
    messages: partial.messages ?? [],
    buyerPhone: partial.buyerPhone,
    sellerName: partial.sellerName,
  };
  write(K.convos, [created, ...all]);
  return created;
}

/**
 * آیا این گفتگو مربوط به آگهی خود کاربر است؟ (نقش فروشنده)
 */
function isSellerSideConversation(c: { id: string; listingId: string }): boolean {
  // فقط اگر آگهی واقعاً در لیست کاربر فعلی باشد
  try {
    const mine = getMyListings();
    if (mine.some((l) => l.id === c.listingId)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * کاربر از صفحه آگهی پیام می‌فرستد.
 * هر شماره خریدار گفتگوی جدا برای همان آگهی دارد.
 */
export function sendBuyerMessage(
  listingId: string,
  carLabel: string,
  sellerName: string,
  text: string
): Conversation {
  const phone = getBuyerKey() || "guest";
  const id = conversationIdFor(listingId, phone);
  const existing = getConversation(id);
  const msg: ChatMsg = {
    who: "in", // خریدار → برای فروشنده ورودی است
    text,
    time: nowTime(),
    status: "sent",
  };
  const messages = [...(existing?.messages ?? []), msg];

  const buyerLabel =
    phone === "guest"
      ? "خریدار"
      : `خریدار ${phone.slice(-4)}`;

  const conv = upsertConversation({
    id,
    listingId,
    name: buyerLabel, // نام طرف مقابل از دید فروشنده = خریدار
    car: carLabel,
    messages,
    unread: (existing?.unread ?? 0) + 1,
    buyerPhone: phone,
    sellerName: sellerName || existing?.sellerName,
  });

  addNotification({
    title: `پیام جدید از ${buyerLabel}`,
    desc: text.slice(0, 80),
    kind: "message",
  });

  return conv;
}

/**
 * ارسال پیام از داخل پنل
 * - اگر صاحب آگهی باشیم → who: "out" (فروشنده)
 * - اگر خریدار باشیم → who: "in" (خریدار)
 */
export function sendConversationMessage(convId: string, text: string) {
  const all = getConversations().map((c) => {
    if (c.id !== convId) return c;
    const asSeller = isSellerSideConversation(c);
    const msg: ChatMsg = {
      who: asSeller ? "out" : "in",
      text,
      time: nowTime(),
      status: "sent",
    };
    const messages = [...c.messages, msg];
    return {
      ...c,
      messages,
      last: text,
      time: nowTime(),
      unread: 0,
    };
  });
  write(K.convos, all);
}

/**
 * فروشنده پیام‌های خریدار را خواند → دو تیک روی پیام‌های خریدار (in)
 */
export function markMessagesReadBySeller(conversationId: string) {
  const all = getConversations().map((c) => {
    if (c.id !== conversationId) return c;
    const messages = c.messages.map((m) =>
      m.who === "in" ? { ...m, status: "read" as const } : m
    );
    return {
      ...c,
      messages,
      last: messages[messages.length - 1]?.text || c.last,
      time: nowTime(),
      unread: 0,
    };
  });
  write(K.convos, all);
}

/**
 * گفتگوهای مرتبط با کاربر فعلی:
 * - به‌عنوان فروشنده: همه گفتگوهای آگهی‌های من
 * - به‌عنوان خریدار: فقط گفتگوهایی که با شماره فعلی ساخته شده
 */
export function getConversationsForCurrentUser(): Conversation[] {
  const phone = getBuyerKey();
  const scope = currentStorageScope();
  const isDealer = scope.startsWith("dealer_");
  const mineIds = new Set(getMyListings().map((l) => l.id));

  return getConversations().filter((c) => {
    // بدون شماره و بدون آگهی → چیزی نشان نده
    const isMyListing =
      mineIds.has(c.listingId) ||
      (c.listingId.startsWith("my-") && mineIds.has(c.listingId));

    // فروشنده / نمایشگاه: فقط گفتگوی آگهی‌های خودم
    if (isMyListing) return true;

    // شبیه‌سازی buyer-* فقط برای صاحب آگهی یا نمایشگاه
    if (c.id.startsWith("buyer-")) {
      return isMyListing || isDealer;
    }

    // خریدار: فقط گفتگوهایی که با همین شماره ساخته شده
    if (phone && c.buyerPhone && c.buyerPhone === phone) return true;

    // داده قدیمی بدون buyerPhone را به کسی نشان نده
    return false;
  });
}

/* ========== Block / Report ========== */

export function getBlockedIds(): string[] {
  return read<string[]>(sk(K.blocked), []);
}

export function isBlocked(conversationId: string): boolean {
  return getBlockedIds().includes(conversationId);
}

export function blockConversation(conversationId: string) {
  const ids = getBlockedIds();
  if (!ids.includes(conversationId)) {
    write(sk(K.blocked), [...ids, conversationId]);
  }
  openConversation(conversationId);
}

export function unblockConversation(conversationId: string) {
  write(
    sk(K.blocked),
    getBlockedIds().filter((id) => id !== conversationId)
  );
}

export function reportConversation(conversationId: string, reason: string) {
  const reports = read<{ id: string; reason: string; at: string }[]>(sk(K.reports), []);
  reports.unshift({
    id: conversationId,
    reason,
    at: new Date().toISOString(),
  });
  write(sk(K.reports), reports.slice(0, 50));
  addNotification({
    title: "گزارش ثبت شد",
    desc: "گزارش شما بررسی می‌شود. در صورت نیاز گفتگو را مسدود کنید.",
    kind: "system",
  });
}

export function getActiveConversations(): Conversation[] {
  const blocked = new Set(getBlockedIds());
  return getConversationsForCurrentUser().filter((c) => !blocked.has(c.id));
}

export function openConversation(id: string) {
  const all = getConversations().map((c) =>
    c.id === id ? { ...c, unread: 0 } : c
  );
  write(K.convos, all);
}

export function markAllConversationsRead() {
  write(
    K.convos,
    getConversations().map((c) => ({ ...c, unread: 0 }))
  );
}

export function totalUnreadMessages(): number {
  const blocked = new Set(getBlockedIds());
  return getConversationsForCurrentUser()
    .filter((c) => !blocked.has(c.id))
    .reduce((s, c) => s + (c.unread || 0), 0);
}

/** شبیه‌سازی پیام ورودی از خریدار (برای تست / دمو) — بدون پاسخ خودکار */
export function simulateIncomingMessage(
  listingId: string,
  carLabel: string,
  buyerName: string,
  text: string
) {
  const id = `buyer-${listingId}-${buyerName}`;
  const existing = getConversation(id);
  const msg: ChatMsg = { who: "in", text, time: nowTime(), status: "sent" };
  const messages = [...(existing?.messages ?? []), msg];
  upsertConversation({
    id,
    listingId,
    name: buyerName,
    car: carLabel,
    messages,
    unread: (existing?.unread ?? 0) + 1,
    buyerPhone: buyerName,
  });
  addNotification({
    title: `پیام جدید از ${buyerName}`,
    desc: text,
    kind: "message",
  });
}

/* ========== Auth phone (هم‌کلید با AuthModal) ========== */


export function getAuthPhone(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const p = localStorage.getItem(AUTH_PHONE_KEY);
    if (!p) return null;
    const digits = p.replace(/\D/g, "");
    return /^09\d{9}$/.test(digits) ? digits : null;
  } catch {
    return null;
  }
}

/**
 * شناسه «خریدار» برای گفتگو:
 * - نمایشگاه (مدیر/کارمند): موبایل مدیر نمایشگاه، تا همه اعضا یک گفتگو را ببینند
 * - کاربر عادی: شماره ورود
 */
export function getBuyerKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    if (currentStorageScope().startsWith("dealer_")) {
      const raw = localStorage.getItem(DEALER_AUTH_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { mobile?: string };
        const m = String(d?.mobile || "").replace(/\D/g, "");
        if (/^09\d{9}$/.test(m)) return m;
      }
    }
  } catch {
    /* ignore */
  }
  return getAuthPhone();
}

/* ========== Profile ========== */

const defaultProfile: PanelProfile = {
  name: "کاربر فری‌زل",
  avatar: null,
  email: "",
  city: "",
  nationalId: "",
  verified: false,
};

export function getProfile(): PanelProfile {
  const raw = { ...defaultProfile, ...read<Partial<PanelProfile>>(sk(K.profile), {}) };
  const phone = getAuthPhone();
  if (raw.verified && raw.verifiedForPhone && phone && raw.verifiedForPhone === phone) {
    return raw;
  }
  return {
    ...raw,
    verified: false,
    nationalId:
      raw.verifiedForPhone && phone && raw.verifiedForPhone === phone
        ? raw.nationalId
        : "",
  };
}

export function saveProfile(patch: Partial<PanelProfile>) {
  const stored = { ...defaultProfile, ...read<Partial<PanelProfile>>(sk(K.profile), {}) };
  const phone = getAuthPhone();
  const next: PanelProfile = { ...stored, ...patch };

  if (patch.verified === true && phone) {
    next.verified = true;
    next.verifiedForPhone = phone;
  }

  // احراز هویت محلی حذف شده است: به‌روزرسانی پروفایل هرگز وضعیت تأیید
  // آگهی‌های محلی را تغییر نمی‌دهد.
  write(sk(K.profile), next);
}

/* ========== Notifications ========== */

export function getNotifications(): PanelNotif[] {
  // اعلان‌ها فقط مال scope فعلی — دادهٔ قدیمی مشترک را نادیده بگیر
  return read<PanelNotif[]>(sk(K.notifs), []);
}

export function addNotification(n: {
  title: string;
  desc: string;
  kind?: PanelNotif["kind"];
}) {
  const item: PanelNotif = {
    id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: n.title,
    desc: n.desc,
    time: relativeFa(),
    unread: true,
    kind: n.kind,
  };
  write(sk(K.notifs), [item, ...getNotifications()].slice(0, 50));
}

export function markAllNotificationsRead() {
  write(
    sk(K.notifs),
    getNotifications().map((n) => ({ ...n, unread: false }))
  );
}

export function markNotificationRead(id: string) {
  write(
    sk(K.notifs),
    getNotifications().map((n) =>
      n.id === id ? { ...n, unread: false } : n
    )
  );
}

export function totalUnreadNotifications(): number {
  return getNotifications().filter((n) => n.unread).length;
}

/* ========== Views ========== */

/**
 * ثبت بازدید آگهی — برای همه آگهی‌ها (رایگان و پولی).
 * در هر نشست مرورگر فقط یک‌بار برای هر آگهی شمرده می‌شود.
 */
export function recordView(listingId: string) {
  if (typeof window === "undefined" || !listingId) return;
  try {
    const sessionKey = `freezzle_viewed_${listingId}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, "1");
  } catch {
    /* sessionStorage ممکن است مسدود باشد — ادامه می‌دهیم */
  }
  const map = read<Record<string, number>>(K.views, {});
  map[listingId] = (map[listingId] || 0) + 1;
  write(K.views, map);
  try {
    window.dispatchEvent(new Event("freezzle-store"));
  } catch {
    /* ignore */
  }
}

export function getViews(listingId: string): number {
  return read<Record<string, number>>(K.views, {})[listingId] || 0;
}

export function getAllViews(): Record<string, number> {
  return read<Record<string, number>>(K.views, {});
}

/** گوش دادن به تغییرات استور در همان تب و تب‌های دیگر */
export function subscribeStore(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener("freezzle-store", handler);
  window.addEventListener("freezzle-auth", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("freezzle-store", handler);
    window.removeEventListener("freezzle-auth", handler);
    window.removeEventListener("storage", handler);
  };
}

/* ========== My Listings (آگهی‌های کاربر) ========== */

export type MyListing = {
  id: string;
  status: "pending" | "active" | "expired" | "draft";
  /** عنوان آگهی که کاربر وارد کرده (اجباری در ثبت) */
  title: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  priceCurrency?: "toman" | "usd" | "aed" | "negotiable";
  priceOriginal?: number;
  km: number;
  cityLabel: string;
  zoneId: string;
  province: string;
  bodyType?: string;
  fuel?: string;
  gear?: string;
  color?: string;
  trim?: string;
  plateNo?: string;
  plateType?: "permanent" | "temporary" | "none";
  description?: string;
  phone?: string;
  mobile?: string;
  sellerName?: string;
  address?: string;
  /** چت داخل‌سایت با خریدار — false = غیرفعال */
  chatEnabled?: boolean;
  /**
   * @deprecated فقط برای سازگاری با آگهی‌های قدیمی؛ از chatEnabled استفاده کنید
   */
  whatsapp?: boolean;
  images: string[];
  createdAt: string;
  postedAt?: string;
  expiresAt?: string;
  premium?: boolean;
  vip?: boolean;
  verified?: boolean;
  publishPack?: "silver" | "gold" | "diamond";
  publishPackName?: string;
  /** شناسه سفارش پرداخت (برای پلن‌های پولی) */
  paymentOrderId?: string;
  /** وضعیت پرداخت: free | pending | paid | failed */
  paymentStatus?: "free" | "pending" | "paid" | "failed";
  /** آخرین زمان بالا آمدن (bump) برای رتبه‌بندی */
  lastBumpAt?: string;
  /** تعداد bump انجام‌شده از زمان شروع پلن */
  bumpCount?: number;
  /** زمان شروع پلن انتشار */
  packStartedAt?: string;
  engine?: string;
  cylinders?: string;
  hp?: string;
  torque?: string;
  drive?: string;
  doors?: string;
  seating?: string;
  regional?: string;
  features?: string[];
  bodyCondition?: string;
  /** وضعیت خودرو — فقط مقادیر enum سرور؛ آگهی‌های قدیمی این فیلد را ندارند */
  condition?: "NEW" | "USED";
};

const MY_LISTINGS_KEY = "freezzle_my_listings";
/** مدت اعتبار آگهی کاربر عادی (استاندارد) */
const LISTING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** مدت اعتبار آگهی نمایشگاه — طولانی‌تر از کاربر عادی */
const DEALER_LISTING_TTL_MS = 60 * 24 * 60 * 60 * 1000;

function isDealerScope(): boolean {
  try {
    return currentStorageScope().startsWith("dealer_");
  } catch {
    return false;
  }
}

/** TTL ثبت/تمدید آگهی: نمایشگاه ۶۰ روز، کاربر عادی بر اساس پلن تکی */
function resolveListingTtlMs(publishPack?: string | null): number {
  if (isDealerScope()) return DEALER_LISTING_TTL_MS;
  if (publishPack === "diamond") return 60 * 24 * 60 * 60 * 1000;
  if (publishPack === "gold") return 45 * 24 * 60 * 60 * 1000;
  return LISTING_TTL_MS;
}

function applyAutoExpire(list: MyListing[]): MyListing[] {
  const now = Date.now();
  let changed = false;
  const next = list.map((l) => {
    if (l.status !== "active") return l;
    const baseIso = l.expiresAt || l.postedAt || l.createdAt;
    if (!baseIso) return l;
    const t = new Date(baseIso).getTime();
    if (!Number.isFinite(t)) return l;
    const exp = l.expiresAt ? t : t + LISTING_TTL_MS;
    if (now > exp) {
      changed = true;
      return { ...l, status: "expired" as const };
    }
    return l;
  });
  if (changed) write(sk(MY_LISTINGS_KEY), next);
  return next;
}

export function getMyListings(): MyListing[] {
  migrateKeyIfNeeded(MY_LISTINGS_KEY);
  const list = read<MyListing[]>(sk(MY_LISTINGS_KEY), []);
  if (!Array.isArray(list)) return [];
  return applyAutoExpire(list);
}

/** حداکثر تعداد آگهی رایگان (پلن استاندارد) برای هر شماره */
export const FREE_SILVER_LIMIT = 2;

/**
 * تعداد آگهی‌هایی که با پلن رایگان (silver / بدون پرداخت) برای یک شماره ثبت شده‌اند.
 * همه scopeهای localStorage را می‌شمارد تا با تعویض حساب دور زده نشود.
 */
export function countFreeListingsForPhone(phone: string): number {
  if (typeof window === "undefined") return 0;
  const digits = String(phone || "").replace(/\D/g, "");
  if (!/^09\d{9}$/.test(digits)) return 0;
  let count = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(MY_LISTINGS_KEY)) continue;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as MyListing[];
      if (!Array.isArray(list)) continue;
      for (const l of list) {
        const p = String(l.phone || l.mobile || "").replace(/\D/g, "");
        if (p !== digits) continue;
        // رایگان = silver یا بدون پک پولی، و نه paid برای پلن بالاتر
        const isFreePack =
          l.publishPack === "silver" ||
          (!l.publishPack && l.paymentStatus !== "paid") ||
          l.paymentStatus === "free";
        if (isFreePack && l.status !== "draft") count += 1;
      }
    }
  } catch {
    /* ignore */
  }
  return count;
}

/** آیا کاربر هنوز سهمیه آگهی رایگان دارد؟ */
export function canUseFreePack(phone?: string | null): boolean {
  const p =
    phone ||
    (typeof window !== "undefined"
      ? (() => {
          try {
            return localStorage.getItem(AUTH_PHONE_KEY)?.replace(/\D/g, "") || "";
          } catch {
            return "";
          }
        })()
      : "");
  if (!p || !/^09\d{9}$/.test(p)) return false;
  return countFreeListingsForPhone(p) < FREE_SILVER_LIMIT;
}

/** تعداد باقی‌مانده سهمیه رایگان */
export function remainingFreeListings(phone?: string | null): number {
  const p =
    phone ||
    (typeof window !== "undefined"
      ? (() => {
          try {
            return localStorage.getItem(AUTH_PHONE_KEY)?.replace(/\D/g, "") || "";
          } catch {
            return "";
          }
        })()
      : "");
  if (!p || !/^09\d{9}$/.test(p)) return 0;
  return Math.max(0, FREE_SILVER_LIMIT - countFreeListingsForPhone(p));
}

export function getMyListingById(id: string): MyListing | undefined {
  const local = getMyListings().find((l) => l.id === id);
  if (local) return local;
  // برای صفحه عمومی آگهی: جستجو در همه scopeها
  return findListingAcrossScopes(id);
}

/** همه آگهی‌های ذخیره‌شده در همه شماره‌ها/نمایشگاه‌ها (برای نمایش عمومی) */
function findListingAcrossScopes(id: string): MyListing | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(MY_LISTINGS_KEY)) continue;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as MyListing[];
      if (!Array.isArray(list)) continue;
      const found = list.find((l) => l.id === id);
      if (found) return found;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

/** لیست همه آگهی‌های فعال از تمام کاربران (فید عمومی) */
export function getAllPublishedListings(): MyListing[] {
  if (typeof window === "undefined") return [];
  const byId = new Map<string, MyListing>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(MY_LISTINGS_KEY)) continue;
      const list = JSON.parse(localStorage.getItem(key) || "[]") as MyListing[];
      if (!Array.isArray(list)) continue;
      for (const l of applyAutoExpire(list)) {
        if (l.status === "active" || l.status === "pending") {
          byId.set(l.id, l);
        }
      }
    }
  } catch {
    /* ignore */
  }
  return Array.from(byId.values());
}

/**
 * ثبت آگهی جدید.
 * در صورت پر بودن localStorage سعی می‌کند با تعداد عکس کمتر ذخیره کند.
 * اگر باز هم جا نشد null برمی‌گرداند.
 */
export function saveMyListing(
  listing: Omit<MyListing, "id" | "createdAt" | "status" | "verified"> & {
    status?: MyListing["status"];
    verified?: boolean;
    id?: string;
  }
): MyListing | null {
  const all = getMyListings();
  const profile = getProfile();
  const nowIso = new Date().toISOString();
  const pack = listing.publishPack;
  const ttlMs = resolveListingTtlMs(pack);
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const item: MyListing = {
    ...listing,
    id: listing.id || `my-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    // P4-10.4.2-C — local storage is not a publication path: a new local
    // listing is always a draft, whatever the caller asks for.
    status: "draft",
    createdAt: nowIso,
    postedAt: listing.postedAt || nowIso,
    lastBumpAt: listing.lastBumpAt || listing.postedAt || nowIso,
    bumpCount: listing.bumpCount ?? 1,
    packStartedAt: listing.packStartedAt || listing.postedAt || nowIso,
    expiresAt: listing.expiresAt || expiresAt,
    images: listing.images ?? [],
    // هویت تأییدشدهٔ پروفایل محلی منبع تأیید آگهی نیست.
    verified: listing.verified ?? false,
  };

  const ok = write(sk(MY_LISTINGS_KEY), [item, ...all]);
  if (ok) {
    addNotification({
      title: "آگهی ثبت شد",
      desc:
        item.status === "active"
          ? `${item.title || `${item.brand} ${item.model}`} منتشر شد`
          : `${item.title || `${item.brand} ${item.model}`} در صف بررسی قرار گرفت`,
      kind: "listing",
    });
    return item;
  }

  if (item.images.length > 3) {
    const slim: MyListing = { ...item, images: item.images.slice(0, 3) };
    const ok2 = write(sk(MY_LISTINGS_KEY), [slim, ...all]);
    if (ok2) {
      addNotification({
        title: "آگهی با تعداد عکس کمتر ذخیره شد",
        desc: "فضای مرورگر محدود بود؛ فقط ۳ عکس اول نگه داشته شد.",
        kind: "listing",
      });
      return slim;
    }
  }

  const noImg: MyListing = { ...item, images: [] };
  const ok3 = write(sk(MY_LISTINGS_KEY), [noImg, ...all]);
  if (ok3) {
    addNotification({
      title: "آگهی بدون عکس ذخیره شد",
      desc: "فضای مرورگر پر است. بعداً می‌توانید عکس اضافه کنید یا آگهی‌های قدیمی را حذف کنید.",
      kind: "listing",
    });
    return noImg;
  }

  addNotification({
    title: "خطا در ذخیره آگهی",
    desc: "فضای مرورگر پر است. تعداد یا حجم عکس‌ها را کم کنید، یا از بخش آگهی‌های من چند آگهی قدیمی را حذف کنید.",
    kind: "system",
  });
  return null;
}

export function removeMyListing(id: string) {
  const found = getMyListings().find((l) => l.id === id);
  write(
    sk(MY_LISTINGS_KEY),
    getMyListings().filter((l) => l.id !== id)
  );
  if (found) {
    addNotification({
      title: "آگهی حذف شد",
      desc: `${found.title || `${found.brand} ${found.model}`} از لیست شما حذف شد.`,
      kind: "listing",
    });
  }
}

/** سازگار با PanelShell */
export function deleteMyListing(id: string): boolean {
  const before = getMyListings().length;
  removeMyListing(id);
  return getMyListings().length < before || before === 0;
}

export function updateMyListing(
  id: string,
  patch: Partial<Omit<MyListing, "id" | "createdAt">>
): MyListing | null {
  const all = getMyListings();
  const idx = all.findIndex((l) => l.id === id);
  if (idx < 0) return null;
  const updated = { ...all[idx], ...patch };
  const next = [...all];
  next[idx] = updated;
  const ok = write(sk(MY_LISTINGS_KEY), next);
  return ok ? updated : null;
}

/** ارتقا به ویژه / VIP — ریست bump و تمدید اعتبار پلن */
export function promoteMyListing(
  id: string,
  level: "premium" | "vip" = "premium"
): boolean {
  const l = getMyListingById(id);
  if (!l || l.status !== "active") return false;
  const now = new Date().toISOString();
  const isVip = level === "vip";
  // نمایشگاه حداقل ۶۰ روز؛ کاربر عادی: ویژه ۴۵ / VIP ۶۰
  const ttlDays = isDealerScope() ? 60 : isVip ? 60 : 45;
  const updated = updateMyListing(id, {
    premium: true,
    vip: isVip,
    publishPack: isVip ? "diamond" : "gold",
    publishPackName: isVip ? "پرمیوم" : "حرفه‌ای",
    lastBumpAt: now,
    bumpCount: 1,
    packStartedAt: now,
    expiresAt: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString(),
  });
  if (!updated) return false;
  addNotification({
    title: "آگهی ارتقا یافت",
    desc: `${l.title || `${l.brand} ${l.model}`} به ${
      level === "vip" ? "VIP" : "ویژه"
    } ارتقا داده شد.`,
    kind: "listing",
  });
  return true;
}

/** تمدید آگهی منقضی‌شده */
export function renewMyListing(id: string): boolean {
  const l = getMyListingById(id);
  if (!l) return false;
  const nowIso = new Date().toISOString();
  const ttlMs = resolveListingTtlMs(l.publishPack);
  const days = Math.round(ttlMs / (24 * 60 * 60 * 1000));
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const updated = updateMyListing(id, {
    status: "active",
    postedAt: nowIso,
    expiresAt,
  });
  if (!updated) return false;
  addNotification({
    title: "آگهی تمدید شد",
    desc: `${l.title || `${l.brand} ${l.model}`} دوباره فعال شد (${days} روز).`,
    kind: "listing",
  });
  return true;
}

/** تغییر وضعیت آگهی */
export function setListingStatus(
  id: string,
  status: MyListing["status"]
): boolean {
  const l = getMyListingById(id);
  if (!l) return false;
  const labels: Record<MyListing["status"], string> = {
    active: "فعال",
    pending: "در انتظار تایید",
    expired: "منقضی",
    draft: "پیش‌نویس",
  };
  const patch: Partial<MyListing> = { status };
  if (status === "active") {
    const nowIso = new Date().toISOString();
    patch.postedAt = nowIso;
    patch.expiresAt = new Date(
      Date.now() + resolveListingTtlMs(l.publishPack)
    ).toISOString();
  }
  const updated = updateMyListing(id, patch);
  if (!updated) return false;
  addNotification({
    title: "وضعیت آگهی تغییر کرد",
    desc: `${l.title || `${l.brand} ${l.model}`} → ${labels[status]}`,
    kind: "listing",
  });
  return true;
}
