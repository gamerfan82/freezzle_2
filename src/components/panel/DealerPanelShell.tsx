"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type ReactNode,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  clearAuth,
  updateDealerEmployeesInDb,
  updateDealerSubscription,
  getStoredDealer,
  getStoredPhone,
  getEmployeePhoneConflict,
  DEALERS_DB_KEY,
  DEALER_AUTH_KEY as AUTH_DEALER_KEY,
  type DealerData,
  type DealerEmployee,
} from "@/components/AuthModal";
import DealerLinkCard from "@/components/DealerLinkCard";
import QrPosterModal from "@/components/QrPosterModal";
import QrBatchModal from "@/components/QrBatchModal";
import {
  slugify,
  isSlugTaken,
  suggestUniqueSlug,
  resolveDealerSlug,
} from "@/lib/dealerSlug";
import {
  getApprovedGulfListings,
  getApprovedResponsesForOrder,
  acceptGulfOfferForOrder,
  setGulfOfferRejectedForOrder,
  type BuyerVisibleGulfResponse,
} from "@/lib/gulfStore";

const DEALER_AUTH_KEY = "freezzle_dealer";

const onlyDigits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString())
    .replace(/\D/g, "");

const isValidMobile = (phone: string) => /^09\d{9}$/.test(onlyDigits(phone));
import {
  getMyListings,
  getMyListingById,
  deleteMyListing,
  promoteMyListing,
  renewMyListing,
  updateMyListing,
  getConversations,
  getActiveConversations,
  openConversation,
  sendConversationMessage,
  markMessagesReadBySeller,
  blockConversation,
  reportConversation,
  isBlocked,
  totalUnreadMessages,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  totalUnreadNotifications,
  getFavorites,
  removeFavorite,
  getAllViews,
  getViews,
  subscribeStore,
  type MyListing,
  type StoredListing,
  type Conversation,
  type PanelNotif,
} from "@/lib/panelStore";
import { initialPackFields } from "@/lib/listingRank";
import {
  DEALER_PLANS,
  PERIOD_DISCOUNTS,
  calcSubscriptionPrice,
  calcPlanChangePrice,
  daysLeft,
  getDealerPlan,
  getCreditBalance,
  hasUpgradeCredit,
  consumeUpgradeCredit,
  isSubscriptionActive,
  isOnTrial,
  type BillingPeriod,
  type DealerPlanId,
} from "@/lib/dealerPlans";
import { detailRouteFor } from "@/lib/detailRoute";
import FavoriteLink from "./FavoriteLink";
import DealerPanelUnavailable from "./DealerPanelUnavailable";
import { resolveDealerPanelAccess } from "@/lib/dealerAccess";

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

type Tab =
  | "dashboard"
  | "listings"
  | "favorites"
  | "messages"
  | "notifications"
  | "order"
  | "exhibition"
  | "staff"
  | "dealerLink"
  | "subscription"
  | "profile";

const DEALER_TABS: Tab[] = [
  "dashboard",
  "listings",
  "favorites",
  "messages",
  "notifications",
  "order",
  "exhibition",
  "staff",
  "dealerLink",
  "subscription",
  "profile",
];

function isDealerTab(v: string | null): v is Tab {
  return !!v && (DEALER_TABS as string[]).includes(v);
}

const titles: Record<Tab, [string, string]> = {
  dashboard: ["داشبورد نمایشگاه", "خلاصه عملکرد و آمار آگهی‌های شما"],
  listings: ["آگهی‌های نمایشگاه", "مدیریت و ویرایش آگهی‌های ثبت‌شده"],
  favorites: ["علاقه‌مندی‌ها", "آگهی‌هایی که ذخیره کرده‌اید"],
  messages: ["پیام‌ها", "گفتگو با خریداران علاقه‌مند"],
  notifications: ["اعلان‌ها", "آخرین رویدادهای مربوط به نمایشگاه"],
  order: ["سفارش از امارات", "سفارش خودرو با مشخصات خلیجی"],
  exhibition: ["اطلاعات نمایشگاه", "مشخصات و وضعیت احراز هویت"],
  staff: ["کارمندان", "شماره‌های مجاز ورود به پنل نمایشگاه"],
  dealerLink: ["لینک نمایشگاه", "لینک عمومی صفحه نمایشگاه برای اشتراک‌گذاری"],
  subscription: ["اشتراک و پلن", "پلن ماهانه، دوره پرداخت و سقف آگهی"],
  profile: ["حساب کاربری", "اطلاعات ورود و تنظیمات امنیتی"],
};

/** عناوین کوتاه‌تر فقط برای هدر موبایل */
const mobileTitles: Partial<Record<Tab, string>> = {
  dashboard: "داشبورد",
  listings: "آگهی‌ها",
  favorites: "علاقه‌مندی‌ها",
  exhibition: "اطلاعات",
  dealerLink: "لینک عمومی",
  order: "سفارش‌ها",
};

/** تعرفه‌های ارتقا — هم‌تراز پنل مشتری */
const PROMOTE_PACKS = {
  silver: { id: "silver" as const, name: "استاندارد", price: 0, level: 0 },
  gold: { id: "gold" as const, name: "حرفه‌ای (ویژه)", price: 129_000, level: 1 },
  diamond: {
    id: "diamond" as const,
    name: "پرمیوم (VIP)",
    price: 249_000,
    level: 2,
  },
};

function currentPromoteTier(l: MyListing): keyof typeof PROMOTE_PACKS {
  if (l.vip || l.publishPack === "diamond") return "diamond";
  if (l.premium || l.publishPack === "gold") return "gold";
  if (l.publishPack === "silver") return "silver";
  return "silver";
}

type DealerPanelShellProps = {
  dealer: DealerData;
};

/**
 * P4-10.4.2-E — a legacy `freezzle_dealer` record is not a login.
 *
 * Until dealer identity is backed by the real backend, the shell renders an
 * honest unavailable state. `DealerPanelContent` below stays intact for the
 * phase that replaces this gate with a backend dealer session.
 */
export default function DealerPanelShell(props: DealerPanelShellProps) {
  const access = resolveDealerPanelAccess();
  if (access.allowed) return <DealerPanelContent {...props} />;
  return <DealerPanelUnavailable reason={access.reason} />;
}

function DealerPanelContent({ dealer: dealerProp }: DealerPanelShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [dealer, setDealer] = useState<DealerData>(dealerProp);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showQrBatch, setShowQrBatch] = useState(false);
  const [msgBadge, setMsgBadge] = useState(0);
  const [notifBadge, setNotifBadge] = useState(0);
  const [myListingsSnap, setMyListingsSnap] = useState<MyListing[]>([]);
  /** منوی سایدبار موبایل — فقط زیر lg */
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        setMyListingsSnap(getMyListings());
      } catch {
        setMyListingsSnap([]);
      }
    };
    sync();
    return subscribeStore(sync);
  }, []);

  const name = dealer.exhibitionName || "نمایشگاه";
  const initial = name.charAt(0);
  const isManager =
    !dealer.sessionRole ||
    dealer.sessionRole === "manager" ||
    onlyDigits(dealer.sessionPhone || "") === onlyDigits(dealer.mobile);

  useEffect(() => {
    setDealer(dealerProp);
  }, [dealerProp]);

  useEffect(() => {
    const sync = () => {
      setMsgBadge(totalUnreadMessages());
      setNotifBadge(totalUnreadNotifications());
    };
    sync();
    return subscribeStore(sync);
  }, []);

  // تب از URL — دکمه Back بین تب‌های پنل نمایشگاه
  useEffect(() => {
    const t = searchParams.get("tab");
    if (isDealerTab(t)) setTab(t);
    else if (!t) setTab("dashboard");
  }, [searchParams]);

  // قفل اسکرول بدنه وقتی منوی موبایل باز است
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  const handleLogout = () => {
    clearAuth();
    setShowLogoutConfirm(false);
    router.push("/");
  };

  /** ثبت آگهی جدید — اگر اشتراک منقضی است به تب اشتراک هدایت شود */
  const goNewListing = () => {
    const d = getStoredDealer() || dealer;
    if (!isSubscriptionActive(d.subscription)) {
      goto("subscription");
      return;
    }
    router.push("/panel/new?from=dealer");
  };

  const goto = (t: Tab) => {
    setTab(t);
    setMobileNavOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("conv");
    if (t === "dashboard") params.delete("tab");
    else params.set("tab", t);
    const q = params.toString();
    router.push(q ? `/panel/dealer?${q}` : "/panel/dealer", { scroll: false });
    if (t === "notifications") {
      markAllNotificationsRead();
      setNotifBadge(0);
    }
    if (t === "messages") {
      setMsgBadge(totalUnreadMessages());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isMessages = tab === "messages";

  return (
    <div
      className={`bg-[var(--paper)] ${isMessages ? "h-[100dvh] overflow-hidden" : "min-h-screen"}`}
      dir="rtl"
    >
      <div
        className={`grid grid-cols-1 lg:grid-cols-[260px_1fr] ${
          isMessages ? "h-full overflow-hidden" : "min-h-screen"
        }`}
      >
        {/* ===== Overlay موبایل ===== */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-[70] bg-black/50 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden
          />
        )}

        {/* ===== Sidebar ===== */}
        {/* موبایل: drawer ثابت | دسکتاپ: همان سایدبار قبلی بدون تغییر */}
        <aside
          className={`bg-[var(--ink)] text-white flex flex-col
            fixed inset-y-0 right-0 z-[80] w-[min(280px,86vw)] h-[100dvh] transition-transform duration-300 ease-out
            ${mobileNavOpen ? "translate-x-0" : "translate-x-full"}
            lg:translate-x-0 lg:transition-none lg:sticky lg:top-0 lg:inset-auto lg:right-auto lg:z-auto lg:w-auto
            ${isMessages ? "lg:h-full" : "lg:h-screen"}
          `}
        >
          <div className="flex items-center gap-2.5 px-5 py-5 border-b border-white/10">
            <Link
              href="/"
              className="font-extrabold text-[21px] flex items-baseline gap-0.5"
            >
              فری‌زل<span className="text-[var(--brass-light)]">.</span>
            </Link>
            <span className="text-[11px] text-[#8b9199]">پنل نمایشگاه</span>
            {/* بستن منو — فقط موبایل */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="ms-auto lg:hidden w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="بستن منو"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
            <div className="w-[42px] h-[42px] rounded-full bg-gradient-to-br from-[var(--brass-light)] to-[var(--brass)] flex items-center justify-center font-bold text-[15px] shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[13.5px] truncate">{name}</div>
              <div className="text-[11px] text-[var(--brass-light)] font-semibold mt-0.5">
                {dealer.city && dealer.province
                  ? `${dealer.city}، ${dealer.province}`
                  : dealer.city ||
                    dealer.province ||
                    dealer.freeZone ||
                    ""}
              </div>
              <div className="text-[10.5px] text-[#8b9199] mt-0.5">
                {isManager ? "ورود به‌عنوان مدیر" : "ورود به‌عنوان کارمند"}
              </div>
            </div>
          </div>

          <div className="px-5 py-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="w-2 h-2 rounded-full bg-[var(--green)] shrink-0" />
              <span className="text-[#c3c8cd]">وضعیت:</span>
              <span className="font-semibold text-[var(--brass-light)]">تأیید شده</span>
            </div>
          </div>

          <nav className="flex-1 px-3 py-3.5 flex flex-col gap-0.5 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <NavBtn
              active={tab === "dashboard"}
              onClick={() => goto("dashboard")}
              icon="home"
            >
              داشبورد
            </NavBtn>
            <NavBtn
              active={tab === "listings"}
              onClick={() => goto("listings")}
              icon="list"
            >
              آگهی‌های من
            </NavBtn>
            <NavBtn
              active={tab === "favorites"}
              onClick={() => goto("favorites")}
              icon="heart"
            >
              علاقه‌مندی‌ها
            </NavBtn>
            <NavBtn
              active={tab === "messages"}
              onClick={() => goto("messages")}
              icon="chat"
              badge={msgBadge}
            >
              پیام‌ها
            </NavBtn>
            <NavBtn
              active={tab === "notifications"}
              onClick={() => goto("notifications")}
              icon="bell"
              badge={notifBadge}
            >
              اعلان‌ها
            </NavBtn>
            <NavBtn
              active={tab === "order"}
              onClick={() => goto("order")}
              icon="order"
            >
              سفارش از امارات
            </NavBtn>
            <NavBtn
              active={tab === "exhibition"}
              onClick={() => goto("exhibition")}
              icon="store"
            >
              اطلاعات نمایشگاه
            </NavBtn>
            <NavBtn
              active={tab === "staff"}
              onClick={() => goto("staff")}
              icon="users"
            >
              کارمندان
            </NavBtn>
            <NavBtn
              active={tab === "dealerLink"}
              onClick={() => goto("dealerLink")}
              icon="link"
            >
              لینک نمایشگاه
            </NavBtn>
            <NavBtn
              active={tab === "subscription"}
              onClick={() => goto("subscription")}
              icon="store"
            >
              اشتراک و پلن
            </NavBtn>
            <NavBtn
              active={tab === "profile"}
              onClick={() => goto("profile")}
              icon="user"
            >
              حساب کاربری
            </NavBtn>
          </nav>

          <div className="px-3 py-4 border-t border-white/10">
            <button
              onClick={() => {
                setMobileNavOpen(false);
                setShowLogoutConfirm(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold text-[#e39a90] hover:bg-red-500/10 transition-colors"
            >
              <IconLogout />
              خروج از حساب
            </button>
          </div>
        </aside>

        {/* ===== Main ===== */}
        <div
          className={`min-w-0 flex flex-col ${
            isMessages ? "h-full overflow-hidden" : "min-h-screen"
          }`}
        >
          <div
            className={`bg-[var(--card)] border-b border-[var(--line)] px-3 sm:px-5 md:px-7 flex items-center gap-2.5 sm:gap-4 shrink-0 z-20 max-lg:z-40 max-lg:sticky max-lg:top-0 ${
              tab === "messages" ? "py-2.5" : "py-3 sm:py-3.5"
            }`}
          >
            {/* همبرگر — فقط موبایل */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden w-10 h-10 flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--paper)] text-[var(--text)] hover:bg-white shrink-0"
              aria-label="منوی پنل"
              aria-expanded={mobileNavOpen}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <div className="min-w-0 flex-1">
              <h1
                className={`font-bold text-[var(--text)] truncate ${
                  tab === "messages" ? "text-[16px]" : "text-[16px] sm:text-[18px] md:text-[19px]"
                }`}
              >
                <span className="lg:hidden">
                  {mobileTitles[tab] ?? titles[tab][0]}
                </span>
                <span className="hidden lg:inline">{titles[tab][0]}</span>
              </h1>
              {tab !== "messages" && (
                <p className="text-[12px] sm:text-[12.5px] text-[var(--muted)] mt-0.5 font-medium truncate max-sm:hidden">
                  {titles[tab][1]}
                </p>
              )}
            </div>
            <div className="ms-auto flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={goNewListing}
                className="bg-[var(--green)] text-white px-3.5 sm:px-4 py-2.5 rounded-xl sm:rounded-lg text-[13.5px] font-bold sm:font-semibold hover:bg-[var(--green-light)] flex items-center gap-1.5 shadow-sm shadow-[var(--green)]/25"
              >
                <span className="text-[18px] sm:text-lg leading-none">+</span>
                <span className="hidden sm:inline">ثبت آگهی جدید</span>
                <span className="sm:hidden">ثبت آگهی</span>
              </button>
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl sm:rounded-full border border-[var(--line)] bg-[var(--paper)] text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-white transition-colors whitespace-nowrap"
                aria-label="بازگشت به سایت"
              >
                <span className="hidden sm:inline">بازگشت به سایت</span>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="opacity-70 sm:w-[15px] sm:h-[15px]"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </Link>
            </div>
          </div>

          <div
            className={
              tab === "messages"
                ? "p-3 md:p-4 w-full flex-1 flex flex-col min-h-0 overflow-hidden"
                : "p-3.5 sm:p-5 md:p-7 max-w-[1180px] w-full"
            }
          >
            {tab === "dashboard" && (
              <DashboardView dealer={dealer} onGoto={goto} />
            )}
            {tab === "listings" && (
              <ListingsView
                onNewListing={goNewListing}
                onQrBatch={() => setShowQrBatch(true)}
              />
            )}
            {tab === "favorites" && <FavoritesView />}
            {tab === "messages" && (
              <div className="flex-1 min-h-0 max-h-[calc(100dvh-7.5rem)] max-sm:max-h-none rounded-2xl border border-[var(--line)] overflow-hidden shadow-sm bg-[var(--card)]">
                <MessagesView />
              </div>
            )}
            {tab === "notifications" && <NotificationsView />}
            {tab === "order" && (
              <OrderFromEmiratesView dealer={dealer} />
            )}
            {tab === "exhibition" && (
              <ExhibitionView
                dealer={dealer}
                isManager={isManager}
                onDealerUpdate={setDealer}
              />
            )}
            {tab === "staff" && (
              <StaffView
                dealer={dealer}
                isManager={isManager}
                onDealerUpdate={setDealer}
              />
            )}
            {tab === "dealerLink" && (
              <div className="max-w-[420px]">
                <DealerLinkCard
                  username={dealer.username}
                  slug={dealer.slug}
                  exhibitionNameLatin={dealer.exhibitionNameLatin}
                  exhibitionName={dealer.exhibitionName}
                />
              </div>
            )}
            {tab === "subscription" && (
              <SubscriptionView
                dealer={dealer}
                isManager={isManager}
                onDealerUpdate={setDealer}
              />
            )}
            {tab === "profile" && (
              <AccountSettingsView
                dealer={dealer}
                isManager={isManager}
                onDealerUpdate={setDealer}
              />
            )}
          </div>
        </div>
      </div>

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 pt-6 pb-2 text-center">
              <div className="w-12 h-12 rounded-full bg-[var(--red-pale)] text-[var(--red-text)] flex items-center justify-center mx-auto mb-3">
                <IconLogout />
              </div>
              <h3 className="text-[17px] font-bold text-[var(--text)]">
                خروج از حساب
              </h3>
              <p className="text-[13.5px] text-[var(--muted)] mt-2 leading-relaxed">
                آیا مطمئن هستید که می‌خواهید از پنل نمایشگاه خارج شوید؟
              </p>
            </div>
            <div className="p-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 py-3 rounded-xl border border-[var(--line)] text-[14px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 py-3 rounded-xl bg-[var(--red-text)] text-white text-[14px] font-bold hover:opacity-90"
              >
                بله، خارج می‌شوم
              </button>
            </div>
          </div>
        </div>
      )}

      <QrBatchModal
        open={showQrBatch}
        onClose={() => setShowQrBatch(false)}
        listings={myListingsSnap}
        exhibitionName={dealer.exhibitionName || "نمایشگاه"}
        exhibitionNameLatin={dealer.exhibitionNameLatin}
        dealerUsername={dealer.username || ""}
      />
    </div>
  );
}

/* ---------- Nav button ---------- */
function NavBtn({
  active,
  onClick,
  icon,
  badge,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-medium w-full text-right transition-colors ${
        active
          ? "bg-[var(--green)] text-white"
          : "text-[#c3c8cd] hover:bg-white/5 hover:text-white"
      }`}
    >
      <NavIcon name={icon} />
      <span className="flex-1">{children}</span>
      {badge != null && badge > 0 && (
        <span
          className={`min-w-[20px] h-[20px] rounded-full text-[11px] font-bold flex items-center justify-center px-1.5 ${
            active ? "bg-white/20 text-white" : "bg-[var(--brass)] text-white"
          }`}
        >
          {toFa(badge)}
        </span>
      )}
    </button>
  );
}

function NavIcon({ name }: { name: string }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
  };
  switch (name) {
    case "home":
      return (
        <svg {...props}>
          <path d="M3 12l9-9 9 9M5 10v10h14V10" />
        </svg>
      );
    case "list":
      return (
        <svg {...props}>
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
      );
    case "heart":
      return (
        <svg {...props}>
          <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
        </svg>
      );
    case "chat":
      return (
        <svg {...props}>
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
        </svg>
      );
    case "bell":
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
        </svg>
      );
    case "store":
      return (
        <svg {...props}>
          <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      );
    case "user":
      return (
        <svg {...props}>
          <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
        </svg>
      );
    case "link":
      return (
        <svg {...props}>
          <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
        </svg>
      );
    case "order":
      return (
        <svg {...props}>
          <path d="M3 7h18M5 7l2-4h10l2 4M6 7v11a2 2 0 002 2h8a2 2 0 002-2V7" />
          <path d="M9 11v4M15 11v4" />
        </svg>
      );
    default:
      return null;
  }
}

function IconLogout() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

/* ---------- Dashboard ---------- */
function DashboardView({
  dealer,
  onGoto,
}: {
  dealer: DealerData;
  onGoto: (t: Tab) => void;
}) {
  const [activeCount, setActiveCount] = useState(0);
  const [viewsToday, setViewsToday] = useState(0);
  const [msgCount, setMsgCount] = useState(0);
  const [favCount, setFavCount] = useState(0);

  useEffect(() => {
    const sync = () => {
      const mine = getMyListings();
      setActiveCount(mine.filter((l) => l.status === "active").length);
      setMsgCount(totalUnreadMessages());
      setFavCount(getFavorites().length);
      try {
        const views = getAllViews();
        const today = new Date().toDateString();
        let sum = 0;
        for (const v of Object.values(views || {})) {
          if (typeof v === "number") sum += v;
        }
        setViewsToday(sum);
        void today;
      } catch {
        setViewsToday(0);
      }
    };
    sync();
    return subscribeStore(sync);
  }, []);

  return (
    <div className="space-y-5">
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <h2 className="text-[16px] font-bold text-[var(--text)]">
          سلام 👋
        </h2>
        <p className="text-[13px] text-[var(--muted)] mt-1">
          به پنل نمایشگاه <strong>{dealer.exhibitionName}</strong> خوش آمدید.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="آگهی‌های فعال" value={activeCount} color="green" icon="list" />
        <StatCard label="بازدید کل" value={viewsToday} color="brass" icon="home" />
        <StatCard label="پیام‌های جدید" value={msgCount} color="green" icon="chat" />
        <StatCard label="علاقه‌مندی‌ها" value={favCount} color="brass" icon="list" />
      </div>

      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <h3 className="text-[14px] font-bold text-[var(--text)] mb-3.5 sm:mb-4">دسترسی سریع</h3>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <QuickBtn onClick={() => onGoto("listings")} label="آگهی‌های من" icon="list" />
          <QuickBtn onClick={() => onGoto("messages")} label="پیام‌ها" icon="chat" />
          <QuickBtn onClick={() => onGoto("exhibition")} label="اطلاعات نمایشگاه" icon="store" />
        </div>
      </div>

      <div className="bg-[var(--brass-pale)] border border-[var(--brass)]/20 rounded-2xl p-4 text-[13px] text-[var(--text)] leading-7">
        <strong className="text-[var(--brass)]">نکته:</strong> آگهی‌ها با برچسب «نمایشگاه» دیده می‌شوند. در پلن یکسان، آگهی نمایشگاه کمی بالاتر از کاربر عادی است. برای دیده‌شدن بیشتر، همان آگهی را ویژه یا VIP کنید.
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: number;
  color: "green" | "brass";
  icon: string;
}) {
  const isGreen = color === "green";
  return (
    <div className="relative bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 overflow-hidden flex flex-col items-center text-center min-h-[112px] sm:min-h-[130px]">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${
          isGreen
            ? "bg-[var(--green-pale)] text-[var(--green-text)]"
            : "bg-[var(--brass-pale)] text-[var(--brass)]"
        }`}
      >
        <NavIcon name={icon} />
      </div>
      <div className="text-[26px] font-extrabold tracking-tight text-[var(--text)] leading-none">
        {toFa(value)}
      </div>
      <div className="text-[12.5px] text-[var(--muted)] font-medium mt-2">
        {label}
      </div>
    </div>
  );
}

function QuickBtn({
  onClick,
  label,
  icon,
}: {
  onClick: () => void;
  label: string;
  icon: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 px-2 py-3 sm:px-4 sm:py-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:bg-white hover:border-[var(--muted)] transition-colors text-center sm:text-right min-h-[72px] sm:min-h-0"
    >
      <span className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-[var(--green-pale)] text-[var(--green-text)] flex items-center justify-center shrink-0">
        <NavIcon name={icon} />
      </span>
      <span className="text-[11.5px] sm:text-[13px] font-semibold text-[var(--text)] leading-snug">
        {label}
      </span>
    </button>
  );
}

/* ---------- اسلایدر عکس نرم (scroll-snap + درگ موس) ---------- */
function SwipeCarousel({
  images,
  className = "",
  children,
}: {
  images?: string[];
  className?: string;
  children?: ReactNode;
}) {
  const photos = (images || []).filter(Boolean);
  const total = photos.length;
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const moved = useRef(false);
  const safe = total ? Math.min(idx, total - 1) : 0;
  const maxDots = Math.min(total, 6);

  const scrollToPhoto = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const sign = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollTo({ left: sign * i * el.clientWidth, behavior: "smooth" });
  };
  const step = (e: MouseEvent, dir: 1 | -1) => {
    e.preventDefault();
    e.stopPropagation();
    if (total <= 1) return;
    scrollToPhoto((safe + dir + total) % total);
  };

  return (
    <div
      className={`relative overflow-hidden select-none group/photo bg-[var(--ink)] ${className}`}
    >
      {total > 0 ? (
        <div
          ref={ref}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (!el.clientWidth) return;
            const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
            const c = Math.min(Math.max(i, 0), total - 1);
            if (c !== idx) setIdx(c);
          }}
          onPointerDown={(e) => {
            moved.current = false;
            if (e.pointerType !== "mouse" || e.button !== 0) return;
            const el = e.currentTarget;
            drag.current = { x: e.clientX, left: el.scrollLeft };
            el.style.scrollSnapType = "none";
            try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            if (Math.abs(e.clientX - d.x) > 5) moved.current = true;
            e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d) return;
            drag.current = null;
            const el = e.currentTarget;
            const w = el.clientWidth || 1;
            const dx = e.clientX - d.x;
            const startIdx = Math.round(Math.abs(d.left) / w);
            let target = startIdx;
            if (Math.abs(dx) > w * 0.12) target = dx > 0 ? startIdx + 1 : startIdx - 1;
            target = Math.min(Math.max(target, 0), total - 1);
            scrollToPhoto(target);
            setTimeout(() => { el.style.scrollSnapType = ""; }, 400);
          }}
          onPointerCancel={(e) => {
            if (!drag.current) return;
            drag.current = null;
            e.currentTarget.style.scrollSnapType = "";
          }}
          onClickCapture={(e) => {
            if (moved.current) {
              e.preventDefault();
              e.stopPropagation();
              moved.current = false;
            }
          }}
          className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain md:cursor-grab md:active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {photos.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={src}
              alt=""
              draggable={false}
              className="w-full h-full shrink-0 snap-center snap-always object-cover select-none"
            />
          ))}
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-white/40 text-[13px]">
          بدون تصویر
        </div>
      )}

      {children}

      {total > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => step(e, -1)}
            aria-label="عکس قبلی"
            className="max-md:hidden absolute start-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
          </button>
          <button
            type="button"
            onClick={(e) => step(e, 1)}
            aria-label="عکس بعدی"
            className="max-md:hidden absolute end-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="absolute bottom-2.5 start-2.5 z-10 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-black/55 text-white tabular-nums pointer-events-none">
            {toFa(safe + 1)} / {toFa(total)}
          </span>
          <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1 pointer-events-none">
            {Array.from({ length: maxDots }).map((_, i) => (
              <span
                key={i}
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  i === safe % maxDots ? "bg-white" : "bg-white/40"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Favorites ---------- */
export function FavoritesView() {
  const [favs, setFavs] = useState<StoredListing[]>([]);

  useEffect(() => {
    const sync = () => setFavs(getFavorites());
    sync();
    return subscribeStore(sync);
  }, []);

  const remove = (id: string) => {
    removeFavorite(id);
    setFavs(getFavorites());
  };

  if (favs.length === 0) {
    return (
      <div className="py-16 text-center text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-2xl text-sm space-y-2">
        <div>هنوز آگهی‌ای ذخیره نکرده‌اید</div>
        <Link href="/" className="text-[var(--green)] font-semibold hover:underline">
          مشاهده آگهی‌ها
        </Link>
      </div>
    );
  }

  const fmtPrice = (n: number) =>
    toFa(n.toLocaleString("en-US").replace(/,/g, "٬"));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {favs.map((f) => {
        // Each favorite opens the page of its own source: local rows keep
        // `/car/[id]?from=dealer-panel` (unchanged), public API rows open
        // `/car/<slug>?from=dealer-favorites` so their back link returns here.
        const href =
          detailRouteFor(f, { from: "dealer-panel", origin: "dealer-favorites" })?.href ?? null;
        const imgs = (f as unknown as { images?: string[] }).images;
        return (
          <div
            key={f.id}
            className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden hover:shadow-[0_8px_24px_rgba(20,23,28,0.08)] transition-shadow flex flex-col"
          >
            <FavoriteLink href={href} className="block">
              <SwipeCarousel images={imgs} className="w-full aspect-[4/3]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    remove(f.id);
                  }}
                  aria-label="حذف از علاقه‌مندی"
                  className="absolute top-3 end-3 z-20 w-8 h-8 rounded-full bg-[var(--brass-pale)] border border-[var(--brass-light)]/40 flex items-center justify-center text-[var(--brass)] shadow-sm hover:bg-[var(--brass)] hover:text-white transition-colors"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2">
                    <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
                  </svg>
                </button>
              </SwipeCarousel>
            </FavoriteLink>

            <div className="p-4 flex-1 flex flex-col">
              <FavoriteLink href={href} className="block" linkClassName="block hover:opacity-90">
                <div className="text-[14.5px] font-bold text-[var(--text)] truncate">
                  {f.brand} {f.model}
                </div>
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-2 text-[12.5px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <path d="M16 2v4M8 2v4M3 10h18" />
                    </svg>
                    {toFa(f.year)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                    {f.kmKnown === false
                      ? "کارکرد نامشخص"
                      : `${toFa((f.km || 0).toLocaleString("en-US").replace(/,/g, "٬"))} کیلومتر`}
                  </span>
                  {f.cityLabel ? (
                    <span className="inline-flex items-center gap-1.5">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
                        <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
                        <circle cx="12" cy="10" r="2.5" />
                      </svg>
                      {f.cityLabel}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5">
                  {f.priceLabel ? (
                    <>
                      <span className="text-[18px] font-extrabold text-[var(--text)] tabular-nums">
                        {toFa(f.priceLabel)}
                      </span>
                      {f.priceCurrencyLabel ? (
                        <span className="text-[12px] font-medium text-[var(--muted)]">
                          {f.priceCurrencyLabel}
                        </span>
                      ) : null}
                    </>
                  ) : f.price ? (
                    <>
                      <span className="text-[18px] font-extrabold text-[var(--text)] tabular-nums">
                        {fmtPrice(f.price)}
                      </span>
                      <span className="text-[12px] font-medium text-[var(--muted)]">تومان</span>
                    </>
                  ) : (
                    <span className="text-[17px] font-extrabold text-[var(--text)]">توافقی</span>
                  )}
                </div>
              </FavoriteLink>
              <button
                type="button"
                onClick={() => remove(f.id)}
                className="mt-auto w-full py-2 rounded-lg text-[12.5px] font-semibold text-[var(--red-text)] border border-[var(--line)] hover:border-[var(--red-text)] hover:bg-[var(--red-pale)] transition-colors"
                style={{ marginTop: 12 }}
              >
                حذف از علاقه‌مندی‌ها
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Listings ---------- */
function ListingsView({
  onNewListing,
  onQrBatch,
}: {
  onNewListing: () => void;
  onQrBatch: () => void;
}) {
  const [items, setItems] = useState<MyListing[]>([]);
  const [filter, setFilter] = useState<"all" | MyListing["status"]>("all");

  useEffect(() => {
    const sync = () => {
      try {
        setItems(getMyListings());
      } catch {
        setItems([]);
      }
    };
    sync();
    const unsub = subscribeStore(sync);
    const onStore = () => sync();
    window.addEventListener("storage", onStore);
    window.addEventListener("freezzle-store", onStore as EventListener);
    // رفرش دوره‌ای کوتاه بعد از اکشن‌ها
    const t = window.setInterval(sync, 2000);
    return () => {
      unsub?.();
      window.clearInterval(t);
      window.removeEventListener("storage", onStore);
      window.removeEventListener("freezzle-store", onStore as EventListener);
    };
  }, []);

  const visible =
    filter === "all" ? items : items.filter((l) => l.status === filter);

  if (items.length === 0) {
    return (
      <div className="space-y-4">
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--paper)] flex items-center justify-center mb-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.8">
              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            </svg>
          </div>
          <h3 className="text-[15px] font-bold text-[var(--text)]">هنوز آگهی ثبت نکرده‌اید</h3>
          <p className="text-[13px] text-[var(--muted)] mt-2 max-w-sm mx-auto leading-7">
            اولین آگهی نمایشگاه خود را ثبت کنید تا در نتایج جستجوی فری‌زل نمایش داده شود.
          </p>
          <button
            type="button"
            onClick={onNewListing}
            className="inline-flex items-center gap-2 mt-5 px-6 py-2.5 rounded-xl bg-[var(--green)] text-white text-[13.5px] font-semibold hover:bg-[var(--green-light)]"
          >
            <span className="text-lg leading-none">+</span>
            ثبت آگهی جدید
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2 order-2 md:order-1">
          {(
            [
              { v: "all" as const, label: "همه" },
              { v: "active" as const, label: "فعال" },
              { v: "pending" as const, label: "در انتظار" },
              { v: "expired" as const, label: "منقضی" },
            ] as const
          ).map((s) => (
            <button
              key={s.v}
              type="button"
              onClick={() => setFilter(s.v)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] max-sm:text-[13px] font-semibold border transition-colors ${
                filter === s.v
                  ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                  : "bg-white text-[var(--muted)] border-[var(--line)] hover:border-[var(--muted)]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onQrBatch}
          title="پوستر QR آگهی‌ها"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold border border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--brass)] hover:bg-[var(--brass-pale)] hover:text-[var(--brass)] transition-colors order-1 md:order-2"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20v.01" />
          </svg>
          <span>QR پوستر</span>
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="py-10 text-center text-[13.5px] text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-2xl">
          آگهی‌ای با این وضعیت نیست
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((l) => (
            <DealerListingRow
              key={l.id}
              item={l}
              onChanged={() => setItems(getMyListings())}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DealerListingRow({ item, onChanged }: { item: MyListing; onChanged?: () => void }) {
  const router = useRouter();
  const [showPromote, setShowPromote] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showQrPoster, setShowQrPoster] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promoteFeedback, setPromoteFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [views, setViews] = useState(0);
  const dealerInfo = getStoredDealer();

  useEffect(() => {
    const sync = () => setViews(getViews(item.id) || 0);
    sync();
    return subscribeStore(sync);
  }, [item.id]);

  const brandModel = `${item.brand} ${item.model}`.trim();
  const priceLabel =
    !item.price || item.priceCurrency === "negotiable"
      ? "توافقی"
      : toFa(item.price.toLocaleString("en-US"));
  /** فقط موبایل: عدد خیلی بلند → فونت کوچک‌تر؛ دسکتاپ همیشه یکسان */
  const priceDigitCount =
    priceLabel === "توافقی"
      ? 0
      : String(item.price ?? "").replace(/\D/g, "").length;
  const priceMobileSize =
    priceLabel === "توافقی"
      ? "text-[17px]"
      : priceDigitCount >= 15
        ? "text-[12px]"
        : priceDigitCount >= 12
          ? "text-[13.5px]"
          : priceDigitCount >= 10
            ? "text-[15px]"
            : "text-[17px]";
  /** لینک جزئیات — بازگشت به پنل نمایشگاه (نه صفحه اصلی / پنل کاربر) */
  const carHref = `/car/${item.id}?from=dealer-panel`;

  const statusMap: Record<string, string> = {
    active: "فعال",
    pending: "در انتظار",
    expired: "منقضی",
    draft: "پیش‌نویس",
  };

  const statusClass =
    item.status === "active"
      ? "bg-[var(--green-text)]"
      : item.status === "pending"
        ? "bg-[var(--brass)]"
        : item.status === "expired"
          ? "bg-[var(--red-text)]"
          : "bg-black/70";

  const onEdit = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const full = getMyListingById(item.id) || item;
    if (!full?.id) {
      window.alert("آگهی برای ویرایش پیدا نشد.");
      return;
    }
    try {
      // تصاویر base64 خیلی بزرگ‌اند؛ اگر quota پر شد بدون تصاویر ذخیره کن
      try {
        sessionStorage.setItem("freezzle_edit_listing", JSON.stringify(full));
      } catch {
        const slim = { ...full, images: (full.images || []).slice(0, 3) };
        try {
          sessionStorage.setItem("freezzle_edit_listing", JSON.stringify(slim));
        } catch {
          sessionStorage.setItem(
            "freezzle_edit_listing",
            JSON.stringify({ ...full, images: [] })
          );
        }
      }
    } catch {
      /* ignore */
    }
    // ناوبری به ویزارد — صفحه /panel/new حالا نمایشگاه‌دار را هم قبول می‌کند
    router.push(`/panel/new?edit=${encodeURIComponent(String(full.id))}`);
  };

  const onDelete = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowDeleteConfirm(true);
  };

  const confirmDelete = () => {
    const id = String(item.id);
    // 1) API استور
    try {
      deleteMyListing(id);
    } catch {
      /* ignore */
    }
    // 2) پاک‌سازی مستقیم از تمام کلیدهای محتمل localStorage
    try {
      const keys = [
        "freezzle_my_listings",
        "freezzle_listings",
        "freezzle_dealer_listings",
      ];
      // هر کلید دیگری که آرایه‌ای از آبجکت با id باشد
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.includes("listing") && !keys.includes(k)) keys.push(k);
      }
      for (const KEY of keys) {
        try {
          const raw = localStorage.getItem(KEY);
          if (!raw) continue;
          const list = JSON.parse(raw);
          if (!Array.isArray(list)) continue;
          const next = list.filter(
            (l: { id?: string }) => l && String(l.id) !== id
          );
          if (next.length !== list.length) {
            localStorage.setItem(KEY, JSON.stringify(next));
          }
        } catch {
          /* ignore this key */
        }
      }
    } catch {
      /* ignore */
    }
    try {
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new CustomEvent("freezzle-store"));
      window.dispatchEvent(new CustomEvent("freezzle-auth"));
    } catch {
      /* ignore */
    }
    setShowDeleteConfirm(false);
    onChanged?.();
    window.setTimeout(() => onChanged?.(), 30);
    window.setTimeout(() => onChanged?.(), 200);
  };

  const onPromote = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (item.status !== "active") {
      window.alert("فقط آگهی‌های فعال قابل ارتقا هستند.");
      return;
    }
    if (item.vip || currentPromoteTier(item) === "diamond") {
      window.alert("این آگهی همین حالا در بالاترین سطح (VIP) است.");
      return;
    }
    setPromoteFeedback(null);
    setShowPromote(true);
  };

  const onRenew = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = renewMyListing(item.id);
    if (!ok) {
      window.alert("تمدید انجام نشد. دوباره تلاش کنید.");
      return;
    }
    onChanged?.();
  };

  const applyPromote = (target: "gold" | "diamond") => {
    setPromoteFeedback(null);
    if (item.status !== "active") {
      setPromoteFeedback({ type: "err", text: "فقط آگهی‌های فعال قابل ارتقا هستند." });
      return;
    }
    const from = PROMOTE_PACKS[currentPromoteTier(item)];
    const to = PROMOTE_PACKS[target];
    if (to.level <= from.level) {
      setPromoteFeedback({
        type: "err",
        text: "این آگهی از قبل در این سطح یا بالاتر است.",
      });
      return;
    }

    // نمایشگاه: فقط از اعتبار اشتراک — بدون پرداخت تکی و بدون confirm مرورگر
    const creditKind = target === "diamond" ? "vip" : "featured";
    const dealer = getStoredDealer();
    const sub = dealer?.subscription;
    const credits = getCreditBalance(sub);

    if (!hasUpgradeCredit(sub, creditKind)) {
      const label = creditKind === "vip" ? "VIP" : "ویژه";
      setPromoteFeedback({
        type: "err",
        text: `اعتبار ${label} کافی نیست. از بخش «اشتراک و پلن» پلن بالاتر بگیرید.`,
      });
      return;
    }

    setPromoting(true);
    try {
      if (!sub) {
        setPromoteFeedback({ type: "err", text: "اشتراک یافت نشد." });
        return;
      }
      const nextSub = consumeUpgradeCredit(sub, creditKind);
      if (!nextSub) {
        setPromoteFeedback({ type: "err", text: "اعتبار کافی نیست. دوباره تلاش کنید." });
        return;
      }
      updateDealerSubscription(nextSub);

      const level = target === "diamond" ? "vip" : "premium";
      let ok = promoteMyListing(item.id, level);
      if (!ok) {
        const packFields = initialPackFields(target);
        const patched = updateMyListing(item.id, {
          ...packFields,
          publishPackName: to.name,
          expiresAt: new Date(
            Date.now() + 60 * 24 * 60 * 60 * 1000
          ).toISOString(),
        });
        ok = !!patched;
      }
      if (ok) {
        const left = creditKind === "vip" ? credits.vip - 1 : credits.featured - 1;
        setPromoteFeedback({
          type: "ok",
          text: `ارتقا به «${to.name}» انجام شد. اعتبار باقی‌مانده: ${toFa(Math.max(0, left))}`,
        });
        onChanged?.();
        window.setTimeout(() => {
          setShowPromote(false);
          setPromoteFeedback(null);
        }, 1400);
      } else {
        setPromoteFeedback({ type: "err", text: "ارتقا انجام نشد." });
      }
    } finally {
      setPromoting(false);
    }
  };

  const kmLabel = toFa((item.km || 0).toLocaleString("en-US"));

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl overflow-hidden flex flex-col sm:flex-row sm:items-stretch hover:shadow-[0_8px_24px_rgba(20,23,28,0.08)] transition-shadow">
      <div className="sm:w-[260px] md:w-[300px] shrink-0 bg-[var(--paper)]">
        <Link href={carHref} className="block">
          <SwipeCarousel
            images={item.images}
            className="w-full aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[200px] md:min-h-[220px]"
          >
            <span
              className={`absolute top-2.5 start-2.5 z-10 text-[10.5px] font-bold px-2.5 py-1 rounded-md text-white shadow-sm ${statusClass}`}
            >
              {statusMap[item.status] || item.status}
            </span>
          </SwipeCarousel>
        </Link>
      </div>

      {/* محتوا */}
      <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col gap-2.5 relative">
        {/* آیکون پوستر QR — گوشه چپ کارت */}
        {item.status === "active" && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShowQrPoster(true);
            }}
            title="دانلود / پرینت پوستر QR"
            className="absolute top-4 left-4 z-10 w-10 h-10 rounded-xl bg-white border border-[var(--line)] text-[var(--text)] hover:border-[var(--brass)] hover:bg-[var(--brass-pale)] hover:text-[var(--brass)] shadow-sm flex items-center justify-center transition-colors"
            aria-label="پوستر QR"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20v.01" />
            </svg>
          </button>
        )}

        <div className="flex items-start justify-between gap-3 max-sm:pl-12">
          <Link
            href={carHref}
            className="min-w-0 flex-1 hover:opacity-90"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-[15px] sm:text-[16px] text-[var(--text)] leading-snug truncate">
                {brandModel}
              </h3>
              {item.vip && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/25 shrink-0">
                  VIP
                </span>
              )}
              {!item.vip && item.premium && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--brass)] text-white shrink-0">
                  ویژه
                </span>
              )}
            </div>
            {item.title ? (
              <p className="text-[13px] text-[var(--muted)] mt-0.5 truncate">
                {item.title}
              </p>
            ) : null}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            {toFa(item.year || "—")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {kmLabel} کیلومتر
          </span>
          {item.cityLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
                <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              {item.cityLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 text-[12.5px] text-[var(--muted)] font-medium">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="opacity-70 shrink-0"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span>{toFa(views)} بازدید</span>
        </div>

        <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)]/70">
          <div className="min-w-0">
            {priceLabel === "توافقی" ? (
              <span className="text-[17px] font-extrabold text-[var(--text)]">
                توافقی
              </span>
            ) : (
              <div className="flex items-baseline gap-1 min-w-0 max-w-full">
                <span
                  className={`${priceMobileSize} sm:text-[18px] font-extrabold text-[var(--text)] tabular-nums whitespace-nowrap`}
                >
                  {priceLabel}
                </span>
                <span className="text-[11px] sm:text-[12px] font-medium text-[var(--muted)] shrink-0">
                  تومان
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <button
              type="button"
              onClick={onEdit}
              className="max-sm:flex-1 px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-white border border-[var(--line)] text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
            >
              ویرایش
            </button>

            {item.status === "active" && !item.vip && (
              <button
                type="button"
                onClick={onPromote}
                className="max-sm:flex-[1.8] max-sm:whitespace-nowrap px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-[var(--brass-pale)] border border-[var(--brass-light)] text-[var(--brass)] hover:opacity-90 transition-opacity"
              >
                {item.premium ? "ارتقا به VIP" : "ارتقا"}
              </button>
            )}
            {item.status === "active" && item.vip && (
              <span className="max-sm:flex-1 max-sm:text-center px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/25">
                VIP فعال
              </span>
            )}
            {item.status === "expired" && (
              <button
                type="button"
                onClick={onRenew}
                className="max-sm:flex-1 px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-[var(--brass-pale)] border border-[var(--brass-light)] text-[var(--brass)] hover:opacity-90"
              >
                تمدید
              </button>
            )}
            {item.status === "pending" && (
              <span className="max-sm:flex-1 max-sm:text-center px-3 py-2 rounded-lg text-[12px] font-semibold bg-[var(--brass-pale)] text-[var(--brass)] border border-[var(--brass-light)]/40">
                در انتظار تأیید مدیر
              </span>
            )}

            <button
              type="button"
              onClick={onDelete}
              className="max-sm:flex-1 px-3.5 py-2 rounded-lg text-[12.5px] font-semibold text-[var(--red-text)] border border-[var(--line)] hover:border-[var(--red-text)] hover:bg-[var(--red-pale)] transition-colors"
            >
              حذف
            </button>
          </div>
        </div>
      </div>

      {/* تأیید حذف */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="px-5 pt-5 pb-2">
              <h3 className="text-[16px] font-bold text-[var(--text)]">حذف آگهی</h3>
              <p className="text-[13.5px] text-[var(--muted)] mt-2 leading-7">
                مطمئن هستید می‌خواهید آگهی «
                <span className="font-semibold text-[var(--text)]">{brandModel}</span>
                » را حذف کنید؟
                <br />
                این کار قابل بازگشت نیست.
              </p>
            </div>
            <div className="p-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--line)] text-[13.5px] font-semibold text-[var(--text)] hover:bg-[var(--paper)]"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-[var(--red-text)] text-white text-[13.5px] font-bold hover:opacity-90"
              >
                بله، حذف شود
              </button>
            </div>
          </div>
        </div>
      )}

      {/* مودال ارتقا */}
      {showPromote && (
        <div
          className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
          onClick={() => !promoting && setShowPromote(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl max-sm:max-h-[90dvh] max-sm:overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="px-5 pt-5 pb-3 border-b border-[var(--line)]">
              <h3 className="text-[16px] font-bold text-[var(--text)]">ارتقا آگهی</h3>
              <p className="text-[12.5px] text-[var(--muted)] mt-1 leading-relaxed">
                {brandModel} — فقط با اعتبار اشتراک (بدون پرداخت تکی).
              </p>
              {(() => {
                const from = PROMOTE_PACKS[currentPromoteTier(item)];
                const bal = getCreditBalance(getStoredDealer()?.subscription);
                return (
                  <>
                    <p className="text-[12px] font-semibold text-[var(--text)] mt-2">
                      سطح فعلی: {from.name}
                    </p>
                    <p className="text-[12px] text-[var(--muted)] mt-1">
                      اعتبار ویژه: {toFa(bal.featured)}
                      <span className="mx-1.5">|</span>
                      اعتبار VIP: {toFa(bal.vip)}
                    </p>
                  </>
                );
              })()}
            </div>
            <div className="p-4 space-y-3">
              {promoteFeedback && (
                <p
                  className={`text-[13px] rounded-xl px-3 py-2.5 leading-relaxed border ${
                    promoteFeedback.type === "ok"
                      ? "text-emerald-800 bg-emerald-50 border-emerald-100"
                      : "text-amber-800 bg-amber-50 border-amber-100"
                  }`}
                >
                  {promoteFeedback.text}
                </p>
              )}
              {(() => {
                const from = PROMOTE_PACKS[currentPromoteTier(item)];
                const canGold = from.level < PROMOTE_PACKS.gold.level;
                const canDiamond = from.level < PROMOTE_PACKS.diamond.level;
                const sub = getStoredDealer()?.subscription;
                const goldFree = hasUpgradeCredit(sub, "featured");
                const diamondFree = hasUpgradeCredit(sub, "vip");
                return (
                  <>
                    {canGold && (
                      <button
                        type="button"
                        disabled={promoting || !goldFree || promoteFeedback?.type === "ok"}
                        onClick={() => applyPromote("gold")}
                        className={`w-full text-right rounded-xl border px-4 py-3.5 transition-opacity ${
                          goldFree
                            ? "border-[var(--brass)]/40 bg-[var(--brass-pale)] hover:opacity-95 disabled:opacity-60"
                            : "border-slate-200 bg-slate-50 opacity-70 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex justify-between gap-3 items-center">
                          <span className="text-[14px] font-bold text-[var(--text)]">
                            ویژه
                          </span>
                          <span
                            className={`text-[13px] font-bold ${
                              goldFree ? "text-[var(--brass)]" : "text-slate-400"
                            }`}
                          >
                            {promoting ? "در حال ارتقا..." : goldFree ? "رایگان (از اعتبار)" : "اعتبار کافی نیست"}
                          </span>
                        </div>
                      </button>
                    )}
                    {canDiamond && (
                      <button
                        type="button"
                        disabled={promoting || !diamondFree || promoteFeedback?.type === "ok"}
                        onClick={() => applyPromote("diamond")}
                        className={`w-full text-right rounded-xl border px-4 py-3.5 transition-opacity ${
                          diamondFree
                            ? "border-sky-200 bg-[#f0f7fb] hover:opacity-95 disabled:opacity-60"
                            : "border-slate-200 bg-slate-50 opacity-70 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex justify-between gap-3 items-center">
                          <span className="text-[14px] font-bold text-[var(--text)]">
                            VIP
                          </span>
                          <span
                            className={`text-[13px] font-bold ${
                              diamondFree ? "text-sky-700" : "text-slate-400"
                            }`}
                          >
                            {promoting ? "در حال ارتقا..." : diamondFree ? "رایگان (از اعتبار)" : "اعتبار کافی نیست"}
                          </span>
                        </div>
                      </button>
                    )}
                    {!goldFree && !diamondFree && (
                      <p className="text-[12.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5 leading-relaxed">
                        اعتبار ارتقا تمام شده است. از بخش «اشتراک و پلن» پلن بالاتر
                        تهیه کنید تا اعتبار ویژه / VIP شارژ شود.
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
            <div className="px-4 pb-4">
              <button
                type="button"
                disabled={promoting}
                onClick={() => setShowPromote(false)}
                className="w-full py-2.5 rounded-xl border border-[var(--line)] text-[13.5px] font-semibold text-[var(--muted)] hover:bg-[var(--paper)]"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* پوستر QR قابل پرینت */}
      <QrPosterModal
        open={showQrPoster}
        onClose={() => setShowQrPoster(false)}
        listing={item}
        exhibitionName={dealerInfo?.exhibitionName || "نمایشگاه"}
        exhibitionNameLatin={dealerInfo?.exhibitionNameLatin}
        dealerUsername={dealerInfo?.username || ""}
      />
    </div>
  );
}

/* ---------- Messages ---------- */
function ChatActions({
  conversationId,
  name,
  onBlocked,
}: {
  conversationId: string;
  name: string;
  onBlocked: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("هرزنامه / تبلیغات");

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-9 h-9 rounded-full border border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:bg-[var(--paper)]"
        aria-label="گزینه‌های گفتگو"
      >
        ⋮
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute end-0 top-10 z-50 w-48 bg-white border border-[var(--line)] rounded-xl shadow-lg py-1.5 text-[13px]">
            <button
              type="button"
              className="w-full text-right px-3.5 py-2.5 hover:bg-[var(--paper)]"
              onClick={() => {
                setOpen(false);
                setReportOpen(true);
              }}
            >
              گزارش کاربر
            </button>
            <button
              type="button"
              className="w-full text-right px-3.5 py-2.5 text-[var(--red-text)] hover:bg-[var(--red-pale)]"
              onClick={() => {
                if (
                  confirm(
                    `آیا «${name}» مسدود شود؟ دیگر نمی‌تواند به شما پیام دهد.`
                  )
                ) {
                  blockConversation(conversationId);
                  setOpen(false);
                  onBlocked();
                }
              }}
            >
              مسدود کردن
            </button>
          </div>
        </>
      )}
      {reportOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-center justify-center p-4"
          onClick={() => setReportOpen(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-bold mb-1">گزارش {name}</h3>
            <p className="text-[12.5px] text-[var(--muted)] mb-3">
              دلیل گزارش را انتخاب کنید
            </p>
            <div className="space-y-2 mb-4">
              {["هرزنامه / تبلیغات", "رفتار نامناسب", "کلاهبرداری مشکوک", "سایر"].map(
                (r) => (
                  <label
                    key={r}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--line)] cursor-pointer hover:bg-[var(--paper)]"
                  >
                    <input
                      type="radio"
                      name="report-reason-dealer"
                      checked={reason === r}
                      onChange={() => setReason(r)}
                    />
                    <span className="text-[13px]">{r}</span>
                  </label>
                )
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--line)] text-[13px] font-semibold"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  reportConversation(conversationId, reason);
                  setReportOpen(false);
                  alert("گزارش ثبت شد. تیم فری‌زل بررسی می‌کند.");
                }}
                className="flex-1 py-2.5 rounded-xl bg-[var(--red-text)] text-white text-[13px] font-bold"
              >
                ثبت گزارش
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MessagesView() {
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [input, setInput] = useState("");
  /** mine = آگهی‌های نمایشگاه (فروش) | others = آگهی‌های دیگران (خرید) */
  const [roleFilter, setRoleFilter] = useState<"mine" | "others">("mine");
  const colors = ["var(--green)", "var(--brass)", "#2F6FD1", "#8A5FC0"];
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const searchParamsMsg = useSearchParams();
  /** فقط موبایل: بعد از برگشت از «مشاهده آگهی» همان گفتگو باز شود */
  const restoreConvRef = useRef<string | null>(
    typeof window !== "undefined" && window.innerWidth < 640
      ? searchParamsMsg.get("conv")
      : null
  );

  /** گفتگو روی آگهی خود نمایشگاه (نقش فروشنده)؟ در غیر این صورت نقش خریدار */
  const isSellerConvo = (c: Conversation) => {
    const myIds = new Set(getMyListings().map((l) => l.id));
    return myIds.has(c.listingId) || c.id.startsWith("buyer-");
  };
  /** طرف مقابل: فروشنده → نام خریدار | خریدار → نام فروشنده */
  const peerName = (c: Conversation) =>
    isSellerConvo(c) ? c.name || "خریدار" : c.sellerName || c.name || "فروشنده";

  useEffect(() => {
    const sync = () => {
      const list = getActiveConversations();
      setConvos(list);

      // برگشت از صفحه آگهی (موبایل): همان گفتگو را مستقیم باز کن
      const target = restoreConvRef.current;
      if (target) {
        const match = list.find((c) => c.id === target);
        if (match) {
          restoreConvRef.current = null;
          setRoleFilter(isSellerConvo(match) ? "mine" : "others");
          setActiveId(match.id);
          setMobileChatOpen(true);
          return;
        }
      }

      setActiveId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    };
    sync();
    return subscribeStore(sync);
  }, []);

  const filtered = convos.filter((c) =>
    roleFilter === "mine" ? isSellerConvo(c) : !isSellerConvo(c)
  );
  const mineUnread = convos
    .filter((c) => isSellerConvo(c))
    .reduce((n, c) => n + (c.unread || 0), 0);
  const othersUnread = convos
    .filter((c) => !isSellerConvo(c))
    .reduce((n, c) => n + (c.unread || 0), 0);
  const isSellRole = roleFilter === "mine";
  const emptyLabel = isSellRole
    ? "هنوز خریداری برای آگهی‌های نمایشگاه پیام نداده است."
    : "هنوز با فروشنده‌ای گفتگو نکرده‌اید.";
  const emptyHint = isSellRole
    ? "وقتی کسی روی آگهی نمایشگاه «چت» بزند، اینجا نمایش داده می‌شود."
    : "از صفحه آگهی دیگران دکمه «چت» را بزنید تا گفتگو اینجا بیاید.";

  const current = filtered.find((c) => c.id === activeId) ?? filtered[0];
  const blocked = current ? isBlocked(current.id) : false;

  // اسکرول خودکار به آخر پیام‌ها
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [current?.messages, activeId]);

  const openChat = (id: string) => {
    setActiveId(id);
    setMobileChatOpen(true);
    openConversation(id);
    // refresh
    setConvos(getActiveConversations());
  };

  const refreshList = () => {
    setConvos(getActiveConversations());
  };

  const send = () => {
    const text = input.trim();
    if (!text || !current || blocked) return;
    sendConversationMessage(current.id, text);
    refreshList();
    setInput("");
    const convId = current.id;
    setTimeout(() => {
      markMessagesReadBySeller(convId);
      refreshList();
    }, 2500);
  };

  if (convos.length === 0) {
    return (
      <div className="h-full flex items-center justify-center bg-[var(--card)]">
        <div className="text-center px-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--paper)] flex items-center justify-center mb-4">
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.8"
            >
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
          </div>
          <h3 className="text-[15px] font-bold text-[var(--text)]">
            پیامی وجود ندارد
          </h3>
          <p className="text-[13px] text-[var(--muted)] mt-2 leading-7 max-w-sm mx-auto">
            وقتی خریداران روی آگهی‌های نمایشگاه «چت» بزنند، یا شما روی آگهی دیگران
            چت کنید، گفتگو اینجا نمایش داده می‌شود.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-[var(--card)]">
      {/* لیست گفتگوها */}
      <div
        className={`w-full sm:w-[300px] shrink-0 border-e border-[var(--line)] flex flex-col min-h-0 ${
          mobileChatOpen ? "hidden sm:flex" : "flex"
        }`}
      >
        <div className="px-3 pt-3 pb-2 border-b border-[var(--line)] shrink-0 bg-white">
          <div className="flex p-1 rounded-xl bg-[var(--paper)] gap-1">
            {(
              [
                { k: "mine" as const, label: "آگهی‌های نمایشگاه", unread: mineUnread },
                { k: "others" as const, label: "آگهی‌های دیگران", unread: othersUnread },
              ]
            ).map((t) => {
              const on = roleFilter === t.k;
              const green = t.k === "mine";
              return (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => {
                    setRoleFilter(t.k);
                    setActiveId(null);
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-bold transition-colors ${
                    on
                      ? green
                        ? "bg-[var(--green-pale)] text-[var(--green-text)] shadow-sm"
                        : "bg-[var(--red-pale)] text-[var(--red-text)] shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.label}
                  {t.unread > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10.5px] font-extrabold flex items-center justify-center ${
                        green ? "bg-[var(--green)]" : "bg-[var(--red-text)]"
                      } ${on ? "opacity-80" : "ring-2 ring-black/10"}`}
                    >
                      {toFa(t.unread)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] mt-2 px-1 leading-5">
            {isSellRole
              ? "خریدارانی که روی آگهی‌های نمایشگاه شما پیام داده‌اند"
              : "گفتگوهای شما با فروشندگان آگهی‌های دیگر"}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {filtered.length === 0 && (
            <div className="p-6 text-center text-[var(--muted)]">
              <div className="text-[13.5px] font-semibold text-[var(--text)]">
                {emptyLabel}
              </div>
              <p className="text-[12.5px] mt-1.5 leading-6">{emptyHint}</p>
            </div>
          )}
          {filtered.map((c, i) => {
            const active = current?.id === c.id;
            const color = colors[i % colors.length];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => openChat(c.id)}
                className={`w-full flex items-center gap-3 px-3 py-3 text-right border-b border-[var(--line)] transition-colors ${
                  active
                    ? isSellRole
                      ? "bg-[var(--green-pale)]"
                      : "bg-[var(--red-pale)]"
                    : "hover:bg-[var(--paper)]"
                }`}
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white shrink-0 text-[14px]"
                  style={{ background: color }}
                >
                  {peerName(c).charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[13.5px] text-[var(--text)] truncate">
                      {peerName(c)}
                    </span>
                    {c.unread > 0 && (
                      <span
                        className={`min-w-[18px] h-[18px] rounded-full text-white text-[10px] font-bold flex items-center justify-center px-1 ${
                          isSellRole ? "bg-[var(--green)]" : "bg-[var(--red-text)]"
                        }`}
                      >
                        {toFa(c.unread)}
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[var(--muted)] truncate mt-0.5">
                    {c.car} · {c.last}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--muted)] shrink-0">
                  {c.time}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* پنجره گفتگو */}
      {current && (
        <div
          className={`flex-1 flex-col min-w-0 min-h-0 ${
            mobileChatOpen ? "flex" : "hidden sm:flex"
          }`}
        >
          <div className="px-3 py-2.5 border-b border-[var(--line)] flex items-center gap-2.5 max-sm:gap-1.5 shrink-0 bg-white">
            <button
              type="button"
              className="sm:hidden w-9 h-9 shrink-0 rounded-full border border-[var(--line)] flex items-center justify-center text-[var(--muted)]"
              onClick={() => setMobileChatOpen(false)}
              aria-label="بازگشت"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
            <div
              className="w-9 h-9 max-sm:w-8 max-sm:h-8 rounded-full flex items-center justify-center font-bold text-white shrink-0 text-[13px]"
              style={{
                background:
                  colors[
                    Math.max(
                      0,
                      convos.findIndex((x) => x.id === current.id)
                    ) % colors.length
                  ],
              }}
            >
              {peerName(current).charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-[14px] text-[var(--text)] truncate flex items-center gap-2">
                <span className="truncate">{peerName(current)}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 max-sm:leading-none max-sm:pt-[4px] max-sm:pb-[2px] ${
                    isSellRole
                      ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                      : "bg-[var(--red-pale)] text-[var(--red-text)]"
                  }`}
                >
                  {isSellRole ? "فروش" : "خرید"}
                </span>
              </div>
              <div className="text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] truncate">
                {current.car}
              </div>
            </div>
            <Link
              href={`/car/${current.listingId}?from=dealer-panel&backTab=messages&backConv=${encodeURIComponent(current.id)}`}
              aria-label="مشاهده آگهی"
              className="inline-flex items-center justify-center text-[12px] font-semibold text-[var(--green)] hover:underline px-2 max-sm:px-0 max-sm:w-8 max-sm:h-8 max-sm:shrink-0 max-sm:rounded-full max-sm:border max-sm:border-[var(--line)] max-sm:no-underline"
            >
              <span className="max-sm:hidden">مشاهده آگهی</span>
              <svg className="sm:hidden" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
              </svg>
            </Link>
            <ChatActions
              conversationId={current.id}
              name={peerName(current)}
              onBlocked={() => {
                refreshList();
                setActiveId(null);
                setMobileChatOpen(false);
              }}
            />
          </div>

          {blocked ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-[13.5px] text-[var(--muted)]">
              این گفتگو مسدود شده است.
            </div>
          ) : (
            <>
              <div
                ref={messagesScrollRef}
                className={`flex-1 overflow-y-auto max-sm:overflow-x-hidden p-4 min-h-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
                  !current.messages?.length
                    ? "flex items-center justify-center"
                    : "space-y-3"
                }`}
                style={{
                  backgroundColor: "#eef8f4",
                  backgroundImage:
                    "radial-gradient(circle, #c5e0d4 1px, transparent 1px)",
                  backgroundSize: "14px 14px",
                }}
              >
                {!current.messages?.length && (
                  <p className="text-center text-[13px] text-[var(--muted)]">
                    پیام خود را بنویسید تا گفتگو ادامه پیدا کند
                  </p>
                )}
                {(current.messages || []).map((m, i) => {
                  // فروشنده: out = من | خریدار: in = من
                  const fromMe = isSellerConvo(current)
                    ? m.who === "out"
                    : m.who === "in";
                  return (
                    <div
                      key={i}
                      className={`flex ${
                        fromMe ? "justify-start" : "justify-end"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] max-sm:max-w-[85%] max-sm:[overflow-wrap:anywhere] max-sm:[text-wrap:pretty] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed max-sm:leading-[1.9] ${
                          fromMe
                            ? "bg-[var(--green)] text-white rounded-br-md"
                            : "bg-white border border-[var(--line)] text-[var(--text)] rounded-bl-md"
                        }`}
                      >
                        <span>{m.text}</span>
                        {fromMe && (
                          <span
                            className="inline-flex items-center ms-1.5 align-bottom"
                            title={
                              m.status === "read" ? "دیده شده" : "ارسال شد"
                            }
                          >
                            <svg
                              width="14"
                              height="11"
                              viewBox="0 0 16 11"
                              fill="none"
                              className="opacity-90"
                            >
                              <path
                                d="M1 5.5L4.5 9L11 1.5"
                                stroke={
                                  m.status === "read"
                                    ? "#b7e4d8"
                                    : "rgba(255,255,255,0.85)"
                                }
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {m.status === "read" && (
                              <svg
                                width="14"
                                height="11"
                                viewBox="0 0 16 11"
                                fill="none"
                                className="-ms-2"
                              >
                                <path
                                  d="M1 5.5L4.5 9L11 1.5"
                                  stroke="#b7e4d8"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-3 py-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[var(--card)] border-t border-[var(--line)] flex gap-2 items-center shrink-0">
                <button
                  type="button"
                  onClick={send}
                  disabled={!input.trim()}
                  className="w-10 h-10 rounded-full bg-[var(--green)] text-white flex items-center justify-center shrink-0 hover:bg-[var(--green-light)] disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                  aria-label="ارسال"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="پیام خود را بنویسید..."
                  className="flex-1 max-sm:min-w-0 bg-[var(--paper)] border border-[var(--line)] rounded-full px-4 py-2 text-[16px] sm:text-[14px] outline-none focus:border-[var(--green)]"
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Notifications ---------- */
function NotificationsView() {
  const [items, setItems] = useState<PanelNotif[]>([]);

  useEffect(() => {
    const sync = () => setItems(getNotifications());
    sync();
    markAllNotificationsRead();
    setItems(getNotifications());
    return subscribeStore(sync);
  }, []);

  if (items.length === 0) {
    return (
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--paper)] flex items-center justify-center mb-4">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.8">
            <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
          </svg>
        </div>
        <h3 className="text-[15px] font-bold text-[var(--text)]">اعلانی وجود ندارد</h3>
        <p className="text-[13px] text-[var(--muted)] mt-2">
          با ثبت آگهی، ارتقا، حذف یا دریافت پیام، اعلان‌ها اینجا نمایش داده می‌شوند.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] p-2">
      <div className="flex justify-end px-2 pt-1 pb-2">
        <button
          type="button"
          onClick={() => {
            markAllNotificationsRead();
            setItems(getNotifications());
          }}
          className="text-[12px] font-semibold text-[var(--green)] hover:underline"
        >
          همه را خوانده‌شده کن
        </button>
      </div>
      {items.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => {
            markNotificationRead(n.id);
            setItems(getNotifications());
          }}
          className={`w-full flex gap-3 p-3.5 rounded-xl text-right transition-colors ${
            n.unread ? "bg-[var(--green-pale)]" : "hover:bg-[var(--paper)]"
          }`}
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              n.kind === "message"
                ? "bg-sky-50 text-sky-700"
                : n.kind === "listing"
                  ? "bg-[var(--brass-pale)] text-[var(--brass)]"
                  : "bg-[var(--green-pale)] text-[var(--green-text)]"
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {n.kind === "message" ? (
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              ) : (
                <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
              )}
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-bold flex items-center gap-2">
              {n.title}
              {n.unread && (
                <span className="w-2 h-2 rounded-full bg-[var(--green-text)] shrink-0" />
              )}
            </div>
            <div className="text-[12.5px] text-[var(--muted)] mt-0.5">{n.desc}</div>
            <div className="text-[11px] text-[var(--muted)] mt-1">{n.time}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

/* ---------- Exhibition Info ---------- */
function ExhibitionView({
  dealer,
  isManager,
  onDealerUpdate,
}: {
  dealer: DealerData;
  isManager: boolean;
  onDealerUpdate: (d: DealerData) => void;
}) {
  const [exhibitionName, setExhibitionName] = useState(dealer.exhibitionName || "");
  const [exhibitionNameLatin, setExhibitionNameLatin] = useState(
    dealer.exhibitionNameLatin || ""
  );
  const [slug, setSlug] = useState(
    dealer.slug ||
      suggestUniqueSlug(
        dealer.exhibitionNameLatin || dealer.username,
        { username: dealer.username, mobile: dealer.mobile }
      )
  );
  /** اگر کاربر اسلاگ را دستی عوض کرده، دیگر با اسم لاتین بازنویسی نشود */
  const [slugManual, setSlugManual] = useState(Boolean(dealer.slug));
  const [address, setAddress] = useState(dealer.address || "");
  const [instagram, setInstagram] = useState(
    (dealer.businessLicense || "").replace(/^@/, "")
  );
  const [email, setEmail] = useState(dealer.email || "");
  const [about, setAbout] = useState(dealer.about || "");
  const [avatar, setAvatar] = useState<string | null>(dealer.avatar || null);
  const [cover, setCover] = useState<string | null>(dealer.cover || null);
  const initPublicPhones = (): string[] => {
    if (
      Array.isArray(dealer.publicContactPhones) &&
      dealer.publicContactPhones.length > 0
    ) {
      return dealer.publicContactPhones.filter(Boolean);
    }
    if (dealer.publicContactPhone) return [dealer.publicContactPhone];
    if (dealer.mobile) return [dealer.mobile];
    return [];
  };
  const [publicContactPhones, setPublicContactPhones] =
    useState<string[]>(initPublicPhones);
  const [phoneDropOpen, setPhoneDropOpen] = useState(false);
  const phoneDropRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const [error, setError] = useState("");
  const avatarRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  const autoSlugFrom = (latin: string) =>
    suggestUniqueSlug(latin.trim() || dealer.username, {
      username: dealer.username,
      mobile: dealer.mobile,
    });

  useEffect(() => {
    setExhibitionName(dealer.exhibitionName || "");
    setExhibitionNameLatin(dealer.exhibitionNameLatin || "");
    setSlug(
      dealer.slug ||
        suggestUniqueSlug(
          dealer.exhibitionNameLatin || dealer.username,
          { username: dealer.username, mobile: dealer.mobile }
        )
    );
    setSlugManual(Boolean(dealer.slug));
    setAddress(dealer.address || "");
    setInstagram((dealer.businessLicense || "").replace(/^@/, ""));
    setEmail(dealer.email || "");
    setAbout(dealer.about || "");
    setAvatar(dealer.avatar || null);
    setCover(dealer.cover || null);
    if (
      Array.isArray(dealer.publicContactPhones) &&
      dealer.publicContactPhones.length > 0
    ) {
      setPublicContactPhones(dealer.publicContactPhones.filter(Boolean));
    } else if (dealer.publicContactPhone) {
      setPublicContactPhones([dealer.publicContactPhone]);
    } else if (dealer.mobile) {
      setPublicContactPhones([dealer.mobile]);
    } else {
      setPublicContactPhones([]);
    }
  }, [dealer]);

  useEffect(() => {
    if (!phoneDropOpen) return;
    const onDoc = (e: globalThis.MouseEvent) => {
      if (
        phoneDropRef.current &&
        !phoneDropRef.current.contains(e.target as Node)
      ) {
        setPhoneDropOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [phoneDropOpen]);

  const readImage = (file: File, cb: (data: string) => void) => {
    if (!file.type.startsWith("image/")) {
      setError("فقط فایل تصویری مجاز است");
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setError("حجم تصویر حداکثر ۲٫۵ مگابایت باشد");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const persistDealer = (updated: DealerData) => {
    const raw = localStorage.getItem(DEALERS_DB_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const arr = Array.isArray(list) ? list : [];
    const idx = arr.findIndex(
      (d: DealerData) =>
        String(d.username || "").toLowerCase() ===
          String(dealer.username || "").toLowerCase() ||
        String(d.mobile || "") === String(dealer.mobile || "")
    );
    if (idx >= 0) arr[idx] = { ...arr[idx], ...updated };
    else arr.push(updated);
    localStorage.setItem(DEALERS_DB_KEY, JSON.stringify(arr));
    try {
      const sessionRaw = localStorage.getItem(AUTH_DEALER_KEY);
      if (sessionRaw) {
        const session = JSON.parse(sessionRaw);
        localStorage.setItem(
          AUTH_DEALER_KEY,
          JSON.stringify({ ...session, ...updated })
        );
      }
    } catch {
      /* ignore */
    }
    onDealerUpdate(updated);
    window.dispatchEvent(new Event("freezzle-store"));
  };

  const handleSave = () => {
    if (!isManager) {
      setError("فقط مدیر نمایشگاه می‌تواند این بخش را ویرایش کند");
      return;
    }
    if (!exhibitionName.trim()) {
      setError("نام نمایشگاه الزامی است");
      return;
    }
    if (!address.trim()) {
      setError("نشانی الزامی است");
      return;
    }
    if (
      exhibitionName.length > 40 ||
      exhibitionNameLatin.length > 40 ||
      instagram.length > 30 ||
      email.length > 50 ||
      address.length > 120 ||
      about.length > 500
    ) {
      setError("طول یکی از فیلدها بیشتر از حد مجاز است");
      return;
    }
    const rawSlug = slugify(slug.trim() || exhibitionNameLatin.trim() || dealer.username);
    if (!rawSlug || rawSlug.length < 2) {
      setError("اسلاگ لینک حداقل ۲ کاراکتر لاتین باشد");
      return;
    }
    if (isSlugTaken(rawSlug, { username: dealer.username, mobile: dealer.mobile })) {
      setError("این اسلاگ قبلاً توسط نمایشگاه دیگری استفاده شده است");
      return;
    }
    setSaving(true);
    setError("");
    setOkMsg("");
    try {
      const ig = instagram.trim().replace(/^@/, "");
      const finalSlug = rawSlug || suggestUniqueSlug(
        exhibitionNameLatin.trim() || dealer.username,
        { username: dealer.username, mobile: dealer.mobile }
      );
      const updated: DealerData = {
        ...dealer,
        exhibitionName: exhibitionName.trim(),
        exhibitionNameLatin: exhibitionNameLatin.trim() || undefined,
        slug: finalSlug,
        address: address.trim(),
        businessLicense: ig,
        email: email.trim(),
        about: about.trim() || null,
        avatar,
        cover,
        publicContactPhones:
          publicContactPhones.length > 0
            ? publicContactPhones
            : dealer.mobile
              ? [dealer.mobile]
              : [],
        // سازگاری با داده قدیم
        publicContactPhone:
          publicContactPhones[0] || dealer.mobile || undefined,
      };
      persistDealer(updated);
      setOkMsg("تغییرات ذخیره شد");
      setTimeout(() => setOkMsg(""), 2500);
    } catch {
      setError("خطا در ذخیره. دوباره تلاش کنید.");
    }
    setSaving(false);
  };

  return (
    <div className="space-y-5 w-full">
      {/* کاور */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl overflow-hidden">
        <div className="relative w-full aspect-[5/1] min-h-[100px] bg-gradient-to-br from-[#1a1d24] via-[#2B313B] to-[#0E4034]">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-white/25 text-[13px] font-bold">
              عکس کاور
            </div>
          )}
        </div>
        {isManager ? (
          <div className="flex flex-wrap gap-3 px-5 py-2.5 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={() => coverRef.current?.click()}
              className="text-[12.5px] font-semibold text-[var(--green-text)] hover:underline"
            >
              تغییر کاور
            </button>
            {cover ? (
              <button
                type="button"
                onClick={() => setCover(null)}
                className="text-[12.5px] font-semibold text-[var(--muted)] hover:text-[var(--red-text)]"
              >
                حذف کاور
              </button>
            ) : null}
            <input
              ref={coverRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readImage(f, setCover);
                e.target.value = "";
              }}
            />
          </div>
        ) : null}
      </div>

      {/* پروفایل */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <div className="w-[72px] h-[72px] rounded-full overflow-hidden bg-[var(--ink)] border-2 border-[var(--line)] flex items-center justify-center shrink-0">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-white text-[26px] font-black">
                {(exhibitionName || dealer.exhibitionName || "ن").charAt(0)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-[var(--text)] truncate">
              {exhibitionName || dealer.exhibitionName || "نمایشگاه"}
            </div>
            <div className="text-[12.5px] text-[var(--muted)] mt-0.5">
              عکس پروفایل صفحه عمومی
            </div>
            {isManager ? (
              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => avatarRef.current?.click()}
                  className="text-[12.5px] font-semibold text-[var(--green-text)] hover:underline"
                >
                  تغییر عکس
                </button>
                {avatar ? (
                  <button
                    type="button"
                    onClick={() => setAvatar(null)}
                    className="text-[12.5px] font-semibold text-[var(--muted)] hover:text-[var(--red-text)]"
                  >
                    حذف
                  </button>
                ) : null}
                <input
                  ref={avatarRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readImage(f, setAvatar);
                    e.target.value = "";
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* مشخصات ثبت‌شده */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h3 className="text-[15px] font-bold text-[var(--text)]">
              اطلاعات نمایشگاه
            </h3>
            <p className="text-[12.5px] text-[var(--muted)] mt-1">
              مشخصات صفحه عمومی و اطلاعات قابل ویرایش
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--green-text)] bg-[var(--green-pale)] px-2.5 py-1 rounded-full shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            تأیید شده
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
          <InfoRow
            label="موقعیت"
            value={
              dealer.city && dealer.province
                ? `${dealer.city}، ${dealer.province}`
                : dealer.city ||
                  dealer.province ||
                  dealer.freeZone ||
                  "—"
            }
          />
          <div>
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              شماره تماس صفحه عمومی
            </label>
            {(() => {
              const options: { phone: string; label: string }[] = [
                { phone: dealer.mobile, label: "مدیر" },
                ...(dealer.employees || []).slice(0, 2).map((e, i) => ({
                  phone: e.phone,
                  label: e.name?.trim() || `کارمند ${i + 1}`,
                })),
              ];
              const norm = (p: string) =>
                p.replace(/\D/g, "").replace(/^98/, "0");
              const selectedSet = new Set(
                publicContactPhones.map(norm).filter(Boolean)
              );
              const selectedOpts = options.filter((o) =>
                selectedSet.has(norm(o.phone))
              );
              const summary =
                selectedOpts.length === 0
                  ? "انتخاب شماره"
                  : selectedOpts.length === 1
                    ? selectedOpts[0].phone
                    : `${selectedOpts.length} شماره انتخاب شده`;
              const toggle = (phone: string) => {
                if (!isManager) return;
                const k = norm(phone);
                setPublicContactPhones((prev) => {
                  const has = prev.some((p) => norm(p) === k);
                  if (has) {
                    const next = prev.filter((p) => norm(p) !== k);
                    return next.length > 0 ? next : prev;
                  }
                  return [...prev, phone];
                });
              };
              return (
                <div className="relative" ref={phoneDropRef}>
                  <button
                    type="button"
                    disabled={!isManager}
                    onClick={() => setPhoneDropOpen((v) => !v)}
                    className="w-full flex items-center gap-2 border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[14px] bg-white outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green)]/15 disabled:opacity-60 disabled:bg-[var(--paper)] text-right"
                  >
                    <span
                      className={`flex-1 min-w-0 truncate font-semibold ${
                        selectedOpts.length ? "text-[var(--text)]" : "text-[var(--muted)]"
                      }`}
                      dir={selectedOpts.length === 1 ? "ltr" : "rtl"}
                    >
                      {summary}
                    </span>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`shrink-0 text-[var(--muted)] transition-transform ${
                        phoneDropOpen ? "rotate-180" : ""
                      }`}
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                  {phoneDropOpen && (
                    <div className="absolute z-30 top-full mt-1.5 inset-x-0 rounded-xl border border-[var(--line)] bg-white shadow-[0_12px_32px_rgba(20,23,28,0.12)] overflow-hidden py-1.5">
                      {options.map((opt) => {
                        const checked = selectedSet.has(norm(opt.phone));
                        return (
                          <button
                            key={opt.phone}
                            type="button"
                            disabled={!isManager}
                            onClick={() => toggle(opt.phone)}
                            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-right transition-colors ${
                              checked
                                ? "bg-[var(--green-pale)]/50"
                                : "hover:bg-[var(--paper)]"
                            } disabled:opacity-60`}
                          >
                            <span
                              className={`w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? "bg-[var(--green)] border-[var(--green)] text-white"
                                  : "border-[var(--line)] bg-white"
                              }`}
                            >
                              {checked && (
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="3"
                                >
                                  <path
                                    d="M20 6L9 17l-5-5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              )}
                            </span>
                            <span
                              className="flex-1 min-w-0 text-[13.5px] font-semibold text-[var(--text)]"
                              dir="ltr"
                            >
                              {opt.phone}
                            </span>
                            <span className="shrink-0 text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] font-medium">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
            <p className="text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] mt-1.5 leading-6">
              از لیست، یک یا چند شماره را انتخاب کنید تا در مودال تماس صفحه عمومی
              نشان داده شوند.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              نام نمایشگاه
            </label>
            <input
              type="text"
              value={exhibitionName}
              onChange={(e) => setExhibitionName(e.target.value)}
              maxLength={40}
              disabled={!isManager}
              className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none focus:border-[var(--green)] bg-white disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
          </div>
          <div>
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              اسم لاتین نمایشگاه
            </label>
            <input
              type="text"
              value={exhibitionNameLatin}
              onChange={(e) => {
                const v = e.target.value
                  .replace(/[^A-Za-z0-9\s\-.'&]/g, "")
                  .slice(0, 40);
                setExhibitionNameLatin(v);
                // اگر اسلاگ دستی تنظیم نشده، از روی اسم لاتین خودکار بساز
                if (!slugManual && isManager) {
                  setSlug(autoSlugFrom(v).slice(0, 40));
                }
              }}
              disabled={!isManager}
              dir="ltr"
              placeholder="Momtaz Khodro"
              className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none focus:border-[var(--green)] bg-white text-left disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)]">
                اسلاگ لینک عمومی
              </label>
              {isManager && (
                <button
                  type="button"
                  onClick={() => {
                    const next = autoSlugFrom(exhibitionNameLatin).slice(0, 40);
                    setSlug(next);
                    setSlugManual(false);
                  }}
                  className="text-[11.5px] font-semibold text-[var(--green-text)] hover:underline"
                >
                  ساخت خودکار از اسم لاتین
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-0 flex-row-reverse border border-[var(--line)] rounded-xl overflow-hidden bg-white focus-within:border-[var(--green)]">
              <span
                className="shrink-0 flex items-center px-3 py-2.5 text-[12.5px] text-[var(--muted)] bg-[var(--paper)] border-r border-[var(--line)]"
                dir="ltr"
              >
                /dealer/
              </span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugManual(true);
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, "")
                      .replace(/-+/g, "-")
                      .slice(0, 40)
                  );
                }}
                disabled={!isManager}
                dir="ltr"
                placeholder={
                  slugify(exhibitionNameLatin || dealer.username) || "momtaz-khodro"
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none bg-transparent text-left disabled:opacity-60"
              />
            </div>
            <p className="text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] mt-1.5 leading-5">
              سیستم به‌صورت خودکار می‌سازد؛ در صورت تمایل خودتان تغییر دهید. لینک نهایی:{" "}
              <span dir="ltr" className="inline-block font-medium text-[var(--text)]">
                /dealer/{resolveDealerSlug({ slug, exhibitionNameLatin, username: dealer.username })}
              </span>
            </p>
          </div>
          <div>
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              آیدی اینستاگرام
            </label>
            <div className="flex items-center gap-1 flex-row-reverse border border-[var(--line)] rounded-xl px-3.5 py-2.5 bg-white focus-within:border-[var(--green)]">
              <span className="text-[var(--muted)] text-[14px]" dir="ltr">
                @
              </span>
              <input
                type="text"
                value={instagram}
                onChange={(e) =>
                  setInstagram(
                    e.target.value.replace(/^@/, "").replace(/\s/g, "").slice(0, 30)
                  )
                }
                disabled={!isManager}
                dir="ltr"
                placeholder="خالی — وارد کنید"
                className="flex-1 bg-transparent text-[16px] sm:text-[14px] outline-none disabled:opacity-60"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              ایمیل
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={50}
              disabled={!isManager}
              dir="ltr"
              placeholder="email@example.com"
              className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none focus:border-[var(--green)] bg-white text-left disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              نشانی
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={120}
              disabled={!isManager}
              placeholder="آدرس دقیق نمایشگاه"
              className="max-sm:hidden w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none focus:border-[var(--green)] bg-white disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
            {/* موبایل: آدرس بلند به خط بعد می‌رود */}
            <textarea
              rows={1}
              value={address}
              onChange={(e) => setAddress(e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              ref={(el) => {
                if (el) {
                  el.style.height = "auto";
                  el.style.height = el.scrollHeight + "px";
                }
              }}
              maxLength={120}
              disabled={!isManager}
              placeholder="آدرس دقیق نمایشگاه"
              className="sm:hidden w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] leading-6 outline-none focus:border-[var(--green)] bg-white resize-none overflow-hidden break-words disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">
              توضیحات نمایشگاه
            </label>
            <textarea
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={500}
              disabled={!isManager}
              rows={4}
              placeholder="توضیح کوتاه درباره نمایشگاه..."
              className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] max-sm:leading-6 max-sm:min-h-[132px] break-words outline-none focus:border-[var(--green)] bg-white resize-none disabled:opacity-60 disabled:bg-[var(--paper)]"
            />
            <div className="mt-1 text-end text-[11.5px] max-sm:text-[12.5px] text-[var(--muted)] tabular-nums">
              <span className="max-sm:hidden">
                {toFa(about.length)} / {toFa(500)}
              </span>
              <span dir="ltr" className="sm:hidden inline-block">
                {toFa(about.length)} / {toFa(500)}
              </span>
            </div>
          </div>
        </div>

        {error ? (
          <p className="mt-3 text-[13px] text-[var(--red-text)]">{error}</p>
        ) : null}
        {okMsg ? (
          <p className="mt-3 text-[13px] text-[var(--green-text)] font-semibold">
            {okMsg}
          </p>
        ) : null}

        {isManager ? (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="max-sm:w-full px-7 py-2.5 rounded-full bg-[var(--green)] text-white text-[13.5px] font-bold hover:bg-[var(--green-light)] disabled:opacity-60 transition-colors"
            >
              {saving ? "در حال ذخیره..." : "ذخیره تغییرات"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}


function InfoRow({
  label,
  value,
  dir,
  full,
}: {
  label: string;
  value: string;
  dir?: string;
  full?: boolean;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <div className="text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1">{label}</div>
      <div
        className="text-[14px] font-medium text-[var(--text)] bg-[var(--paper)] rounded-lg px-3.5 py-2.5 border border-[var(--line)]"
        dir={dir}
      >
        {value}
      </div>
    </div>
  );
}

/* ---------- Staff (کارمندان) ---------- */
const MAX_EMPLOYEES = 2;

function StaffView({
  dealer,
  isManager,
  onDealerUpdate,
}: {
  dealer: DealerData;
  isManager: boolean;
  onDealerUpdate: (d: DealerData) => void;
}) {
  const [employees, setEmployees] = useState<DealerEmployee[]>(
    () => dealer.employees || []
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [okMsg, setOkMsg] = useState("");

  useEffect(() => {
    setEmployees(dealer.employees || []);
  }, [dealer.employees]);

  const persist = (next: DealerEmployee[]) => {
    setSaving(true);
    setError("");
    setOkMsg("");
    const updated = updateDealerEmployeesInDb(dealer.mobile, next);
    if (!updated) {
      setError("خطا در ذخیره. دوباره تلاش کنید.");
      setSaving(false);
      return;
    }
    const session: DealerData = {
      ...(updated as DealerData),
      sessionPhone: dealer.sessionPhone,
      sessionRole: dealer.sessionRole,
      employees: updated.employees || [],
    };
    try {
      localStorage.setItem(DEALER_AUTH_KEY, JSON.stringify(session));
    } catch {
      /* ignore */
    }
    setEmployees(session.employees || []);
    onDealerUpdate(session);
    setOkMsg("لیست کارمندان ذخیره شد");
    setSaving(false);
    setTimeout(() => setOkMsg(""), 2500);
  };

  const handleAdd = () => {
    setError("");
    if (!isManager) {
      setError("فقط مدیر نمایشگاه می‌تواند کارمند اضافه کند");
      return;
    }
    if (employees.length >= MAX_EMPLOYEES) {
      setError(`حداکثر ${toFa(MAX_EMPLOYEES)} کارمند می‌توانید اضافه کنید`);
      return;
    }
    const p = onlyDigits(phone);
    if (!isValidMobile(p)) {
      setError("شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹)");
      return;
    }
    if (p === onlyDigits(dealer.mobile)) {
      setError("شماره مدیر را نمی‌توان به‌عنوان کارمند ثبت کرد");
      return;
    }
    if (employees.some((e) => onlyDigits(e.phone) === p)) {
      setError("این شماره قبلاً اضافه شده است");
      return;
    }
    // یک شماره فقط می‌تواند به یک نمایشگاه متصل باشد
    const conflict = getEmployeePhoneConflict(p, dealer.mobile);
    if (conflict) {
      setError(
        conflict.as === "manager"
          ? `این شماره مدیر نمایشگاه «${conflict.exhibitionName}» است و قابل ثبت به‌عنوان کارمند نیست.`
          : `این شماره قبلاً به‌عنوان کارمند نمایشگاه «${conflict.exhibitionName}» ثبت شده است.`
      );
      return;
    }
    const next = [
      ...employees,
      { phone: p, name: name.trim() || "کارمند" },
    ];
    persist(next);
    setName("");
    setPhone("");
  };

  const handleRemove = (phoneToRemove: string) => {
    if (!isManager) return;
    const next = employees.filter(
      (e) => onlyDigits(e.phone) !== onlyDigits(phoneToRemove)
    );
    persist(next);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <h3 className="text-[15px] font-bold text-[var(--text)]">
              کارمندان نمایشگاه
            </h3>
            <p className="text-[12.5px] text-[var(--muted)] mt-1 leading-6 max-sm:text-[13px] max-sm:leading-7">
              تا {toFa(MAX_EMPLOYEES)} شماره موبایل می‌توانید ثبت کنید. هر شماره
              فقط متعلق به یک نمایشگاه است. کارمندان با همان شماره و کد تأیید
              (OTP) وارد پنل نمایشگاه می‌شوند.
            </p>
          </div>
          <span className="text-[12px] font-semibold text-[var(--muted)] bg-[var(--paper)] px-2.5 py-1 rounded-full shrink-0">
            {toFa(employees.length)} / {toFa(MAX_EMPLOYEES)}
          </span>
        </div>

        {!isManager && (
          <div className="mt-3 mb-4 text-[13px] text-amber-900 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-3 leading-7">
            <strong className="block mb-1">شما به‌عنوان کارمند وارد شده‌اید.</strong>
            فقط مدیر می‌تواند لیست کارمندان را تغییر دهد. برای ورود بعدی هم همیشه
            از «ورود با موبایل» (کاربر عادی) استفاده کنید — نه از «ورود نمایشگاه».
          </div>
        )}

        <div className="space-y-2.5 mt-4">
          {employees.length === 0 ? (
            <div className="text-center py-8 text-[13.5px] text-[var(--muted)] bg-[var(--paper)] rounded-xl border border-dashed border-[var(--line)]">
              هنوز کارمندی ثبت نشده است
            </div>
          ) : (
            employees.map((e) => (
              <div
                key={e.phone}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
              >
                <div className="w-10 h-10 rounded-full bg-[var(--green-pale)] text-[var(--green-text)] flex items-center justify-center font-bold shrink-0">
                  {(e.name || "ک").charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[13.5px] text-[var(--text)] truncate">
                    {e.name || "کارمند"}
                  </div>
                  <div className="text-[12.5px] text-[var(--muted)] mt-0.5" dir="ltr">
                    {toFa(e.phone)}
                  </div>
                </div>
                {isManager && (
                  <button
                    type="button"
                    onClick={() => handleRemove(e.phone)}
                    disabled={saving}
                    className="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-[var(--red-text)] border border-[var(--line)] hover:border-[var(--red-text)] disabled:opacity-50"
                  >
                    حذف
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {isManager && employees.length < MAX_EMPLOYEES && (
          <div className="mt-5 pt-5 border-t border-[var(--line)] space-y-3">
            <h4 className="text-[13.5px] font-bold text-[var(--text)]">
              افزودن کارمند
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1.5">
                  نام کارمند
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 40))}
                  placeholder="مثال: علی رضایی"
                  className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[13.5px] outline-none focus:border-[var(--green)]"
                />
              </div>
              <div>
                <label className="block text-[12px] max-sm:text-[14px] font-bold text-[var(--muted)] mb-1.5">
                  موبایل <span className="text-[var(--red-text)]">*</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(onlyDigits(e.target.value).slice(0, 11))}
                  placeholder="09123456789"
                  maxLength={11}
                  dir="ltr"
                  className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[13.5px] outline-none focus:border-[var(--green)] text-left"
                />
              </div>
            </div>
            {error && (
              <p className="text-[12.5px] text-[var(--red-text)]">{error}</p>
            )}
            {okMsg && (
              <p className="text-[12.5px] text-[var(--green-text)]">{okMsg}</p>
            )}
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving || !phone}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--green)] text-white text-[13.5px] font-semibold hover:bg-[var(--green-light)] disabled:opacity-50 disabled:cursor-not-allowed max-sm:w-full max-sm:justify-center max-sm:py-3 max-sm:text-[14px]"
            >
              {saving ? "در حال ذخیره..." : "افزودن کارمند"}
            </button>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-[var(--line)] space-y-3">
          <div className="rounded-xl bg-[var(--green-pale)] border border-[var(--green)]/20 px-4 py-3.5">
            <div className="text-[13.5px] font-bold text-[var(--green-text)] mb-2">
              راهنمای ورود کارمند (مهم)
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-[12.5px] text-[var(--text)] leading-7 max-sm:text-[13.5px] max-sm:leading-8">
              <li>
                روی سایت دکمه <strong>ورود</strong> را بزند
              </li>
              <li>
                از مسیر <strong>کاربر عادی</strong> (ورود با موبایل) استفاده کند —
                <span className="text-[var(--red-text)] font-semibold">
                  {" "}
                  نه تب «ورود نمایشگاه»
                </span>
              </li>
              <li>
                همان شماره موبایلی که اینجا ثبت شده را وارد کند
              </li>
              <li>
                کد تأیید (OTP) را بزند → مستقیم وارد پنل نمایشگاه می‌شود
              </li>
            </ol>
          </div>
          <p className="text-[12px] text-[var(--muted)] leading-6 px-0.5">
            کارمند نام کاربری و رمز جدا ندارد. فقط مدیر با «نام کاربری + رمز»
            وارد می‌شود؛ کارمندان فقط با موبایل + کد تأیید.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------- حساب کاربری ---------- */
function AccountSettingsView({
  dealer,
  isManager,
  onDealerUpdate,
}: {
  dealer: DealerData;
  isManager: boolean;
  onDealerUpdate: (d: DealerData) => void;
}) {
  const [showPassForm, setShowPassForm] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passStep, setPassStep] = useState<"form" | "otp">("form");
  const [passOtp, setPassOtp] = useState(["", "", "", ""]);
  const [passLoading, setPassLoading] = useState(false);
  const [passError, setPassError] = useState("");
  const [passOk, setPassOk] = useState("");
  const [countdown, setCountdown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const persistDealer = (updated: DealerData) => {
    const raw = localStorage.getItem(DEALERS_DB_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const arr = Array.isArray(list) ? list : [];
    const idx = arr.findIndex(
      (d: DealerData) =>
        String(d.username || "").toLowerCase() ===
          String(dealer.username || "").toLowerCase() ||
        String(d.mobile || "") === String(dealer.mobile || "")
    );
    if (idx >= 0) arr[idx] = { ...arr[idx], ...updated };
    else arr.push(updated);
    localStorage.setItem(DEALERS_DB_KEY, JSON.stringify(arr));
    try {
      const sessionRaw = localStorage.getItem(AUTH_DEALER_KEY);
      if (sessionRaw) {
        const session = JSON.parse(sessionRaw);
        localStorage.setItem(
          AUTH_DEALER_KEY,
          JSON.stringify({ ...session, ...updated })
        );
      }
    } catch {
      /* ignore */
    }
    onDealerUpdate(updated);
    window.dispatchEvent(new Event("freezzle-store"));
  };

  const requestPassOtp = async () => {
    setPassError("");
    if (newPass.length < 6) {
      setPassError("رمز عبور حداقل ۶ کاراکتر باشد");
      return;
    }
    if (newPass !== confirmPass) {
      setPassError("رمز عبور و تکرار آن یکسان نیست");
      return;
    }
    setPassLoading(true);
    await new Promise((r) => setTimeout(r, 700));
    setPassLoading(false);
    setPassStep("otp");
    setPassOtp(["", "", "", ""]);
    setCountdown(60);
    setTimeout(() => otpRefs.current[0]?.focus(), 100);
  };

  const verifyPassOtp = async () => {
    const code = passOtp.join("");
    if (code.length < 4) {
      setPassError("کد تأیید را کامل وارد کنید");
      return;
    }
    setPassLoading(true);
    setPassError("");
    await new Promise((r) => setTimeout(r, 700));
    try {
      const updated: DealerData = { ...dealer, password: newPass };
      persistDealer(updated);
      setPassOk("رمز عبور با موفقیت تغییر کرد");
      setShowPassForm(false);
      setPassStep("form");
      setNewPass("");
      setConfirmPass("");
      setPassOtp(["", "", "", ""]);
      setTimeout(() => setPassOk(""), 3000);
    } catch {
      setPassError("خطا در ذخیره رمز. دوباره تلاش کنید.");
    }
    setPassLoading(false);
  };

  const onOtpChange = (index: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const next = [...passOtp];
    next[index] = digit;
    setPassOtp(next);
    if (digit && index < 3) otpRefs.current[index + 1]?.focus();
  };

  const onOtpKeyDown = (index: number, e: { key: string }) => {
    if (e.key === "Backspace" && !passOtp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  return (
    <div className="space-y-5 w-full">
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
        <h3 className="text-[15px] font-bold text-[var(--text)] mb-1">
          حساب کاربری
        </h3>
        <p className="text-[12.5px] text-[var(--muted)] mb-5">
          اطلاعات ورود و مشخصات ثبت‌شده نمایشگاه
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InfoRow label="نام کاربری" value={dealer.username} />
          <InfoRow
            label="نقش فعلی شما"
            value={isManager ? "مدیر نمایشگاه" : "کارمند"}
          />
          <InfoRow label="نام نمایشگاه" value={dealer.exhibitionName || "—"} />
          <InfoRow
            label="اسم لاتین نمایشگاه"
            value={dealer.exhibitionNameLatin || "—"}
            dir="ltr"
          />
          <InfoRow
            label="اسلاگ لینک عمومی"
            value={
              resolveDealerSlug(dealer)
                ? `/dealer/${resolveDealerSlug(dealer)}`
                : "—"
            }
            dir="ltr"
          />
          <InfoRow label="نام مدیر مسئول" value={dealer.managerName || "—"} />
          <InfoRow label="موبایل مدیر" value={toFa(dealer.mobile)} dir="ltr" />
          {dealer.sessionPhone ? (
            <InfoRow
              label="شماره ورود فعلی"
              value={toFa(dealer.sessionPhone)}
              dir="ltr"
            />
          ) : null}
          <InfoRow
            label="موقعیت"
            value={
              dealer.city && dealer.province
                ? `${dealer.city}، ${dealer.province}`
                : dealer.city ||
                  dealer.province ||
                  dealer.freeZone ||
                  "—"
            }
          />
          <InfoRow label="ایمیل" value={dealer.email || "—"} dir="ltr" />
          <InfoRow label="نشانی" value={dealer.address || "—"} full />
        </div>
      </div>

      {isManager ? (
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 max-sm:flex max-sm:flex-col">
          <div className="flex items-center justify-between gap-3 mb-1 max-sm:contents">
            <h3 className="text-[15px] font-bold text-[var(--text)] max-sm:order-1 max-sm:mb-1">
              رمز عبور
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowPassForm(true);
                setPassStep("form");
                setPassError("");
                setPassOk("");
                setNewPass("");
                setConfirmPass("");
                setPassOtp(["", "", "", ""]);
              }}
              className="text-[13px] font-semibold text-[var(--green-text)] hover:underline max-sm:order-3 max-sm:self-end max-sm:mt-3 max-sm:py-1"
            >
              تغییر رمز عبور
            </button>
          </div>
          <p className="text-[12.5px] text-[var(--muted)] max-sm:order-2">
            برای امنیت حساب، تغییر رمز نیاز به کد تأیید پیامکی دارد
          </p>
          {passOk ? (
            <p className="mt-3 text-[13px] text-[var(--green-text)] font-semibold max-sm:order-4">
              {passOk}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5">
          <p className="text-[12.5px] text-[var(--muted)] leading-7">
            شما به‌عنوان کارمند وارد شده‌اید. برای تغییر دسترسی‌ها با مدیر
            نمایشگاه هماهنگ کنید.
          </p>
        </div>
      )}

      {/* مودال تغییر رمز — شبیه ورود */}
      {showPassForm ? (
        <div
          className="fixed inset-0 z-[90] overflow-y-auto"
          onClick={() => {
            setShowPassForm(false);
            setPassError("");
            setPassStep("form");
          }}
        >
          <div className="fixed inset-0 bg-black/55 backdrop-blur-[3px]" />
          <div className="relative z-10 min-h-full flex items-center justify-center p-4">
            <div
              className="relative bg-white rounded-3xl w-full max-w-md shadow-2xl border border-black/5 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[var(--green)] text-white px-6 py-5 text-center relative">
                <h2 className="text-xl font-bold">تغییر رمز عبور</h2>
                <p className="text-sm mt-1 opacity-90">
                  {passStep === "form"
                    ? "رمز جدید را وارد کنید"
                    : "کد تأیید پیامکی را وارد کنید"}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowPassForm(false);
                    setPassError("");
                    setPassStep("form");
                  }}
                  className="absolute left-auto right-4 top-4 text-2xl opacity-70 hover:opacity-100 leading-none"
                  aria-label="بستن"
                >
                  ×
                </button>
              </div>

              <div className="px-6 py-6 space-y-4">
                {passStep === "form" ? (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-[var(--text)] mb-1.5">
                        رمز جدید
                      </label>
                      <input
                        type="password"
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        autoComplete="new-password"
                        placeholder="حداقل ۶ کاراکتر"
                        className="w-full border border-[var(--line)] rounded-xl px-4 py-3 text-base sm:text-sm outline-none focus:border-[var(--green)] transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[var(--text)] mb-1.5">
                        تکرار رمز جدید
                      </label>
                      <input
                        type="password"
                        value={confirmPass}
                        onChange={(e) => setConfirmPass(e.target.value)}
                        autoComplete="new-password"
                        placeholder="تکرار رمز"
                        className="w-full border border-[var(--line)] rounded-xl px-4 py-3 text-base sm:text-sm outline-none focus:border-[var(--green)] transition-colors"
                      />
                    </div>
                    {passError ? (
                      <p className="text-[var(--red-text)] text-xs">{passError}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={requestPassOtp}
                      disabled={passLoading}
                      className="w-full font-bold py-3.5 rounded-full bg-[var(--green)] hover:bg-[var(--green-light)] text-white text-[15px] disabled:opacity-60 transition-colors"
                    >
                      {passLoading ? "ارسال کد..." : "ادامه و دریافت کد تأیید"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPassForm(false);
                        setPassError("");
                      }}
                      className="w-full text-[13px] text-[var(--muted)] hover:text-[var(--text)] py-1"
                    >
                      انصراف
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[13.5px] text-[var(--text)] leading-7 text-center">
                      کد تأیید به شماره{" "}
                      <span className="font-bold" dir="ltr">
                        {toFa(dealer.mobile)}
                      </span>{" "}
                      ارسال شد
                    </p>
                    <div className="flex gap-2.5 justify-center" dir="ltr">
                      {passOtp.map((d, i) => (
                        <input
                          key={i}
                          ref={(el) => {
                            otpRefs.current[i] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={d}
                          onChange={(e) => onOtpChange(i, e.target.value)}
                          onKeyDown={(e) => onOtpKeyDown(i, e)}
                          className="w-12 h-14 text-center text-[20px] font-bold border border-[var(--line)] rounded-xl outline-none focus:border-[var(--green)] focus:bg-[var(--green-pale)] transition-colors"
                        />
                      ))}
                    </div>
                    {passError ? (
                      <p className="text-[var(--red-text)] text-xs text-center">
                        {passError}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      onClick={verifyPassOtp}
                      disabled={passLoading}
                      className="w-full font-bold py-3.5 rounded-full bg-[var(--green)] hover:bg-[var(--green-light)] text-white text-[15px] disabled:opacity-60 transition-colors"
                    >
                      {passLoading ? "در حال تأیید..." : "تأیید و تغییر رمز"}
                    </button>
                    <div className="flex justify-center gap-4 text-[13px]">
                      {countdown > 0 ? (
                        <span className="text-[var(--muted)]">
                          ارسال مجدد تا {toFa(countdown)} ثانیه
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={requestPassOtp}
                          className="font-semibold text-[var(--green-text)] hover:underline"
                        >
                          ارسال مجدد کد
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPassStep("form");
                          setPassError("");
                        }}
                        className="font-semibold text-[var(--muted)] hover:underline"
                      >
                        بازگشت
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );
}

/* ========== اشتراک نمایشگاه ========== */
function SubscriptionView({
  dealer,
  isManager,
  onDealerUpdate,
}: {
  dealer: DealerData;
  isManager: boolean;
  onDealerUpdate: (d: DealerData) => void;
}) {
  const sub = dealer.subscription;
  const active = isSubscriptionActive(sub);
  const left = daysLeft(sub);
  const plan = sub ? getDealerPlan(sub.planId) : null;
  const activeListings = getMyListings().filter(
    (l) => l.status === "active" || l.status === "pending"
  ).length;

  const [planId, setPlanId] = useState<DealerPlanId>("pro");
  const [period, setPeriod] = useState<BillingPeriod>(3);
  const [paying, setPaying] = useState(false);
  const [payNotice, setPayNotice] = useState<string | null>(null);

  const pricing = calcSubscriptionPrice(planId, period);
  const changePrice = calcPlanChangePrice(sub, planId, period);

  const onTrial = isOnTrial(sub);
  const statusLabel =
    !sub
      ? "بدون اشتراک"
      : onTrial
        ? "دوره رایگان ۴۰ روزه"
        : sub.status === "active" && active
          ? `فعال — ${plan?.name || ""}`
          : "منقضی شده";

  const maxLabel =
    sub && active
      ? isOnTrial(sub) || plan?.maxActiveListings == null
        ? "نامحدود"
        : toFa(plan!.maxActiveListings!)
      : "۰";

  const handlePay = () => {
    if (!isManager) {
      window.alert("فقط مدیر نمایشگاه می‌تواند اشتراک را تمدید کند.");
      return;
    }
    const p = getDealerPlan(planId);
    const amount = changePrice.amountDue;
    const modeHint =
      changePrice.mode === "upgrade"
        ? `\n(ارتقا — فقط اختلاف پلن: ${toFa(amount.toLocaleString("en-US"))} تومان)`
        : changePrice.mode === "renew"
          ? "\n(تمدید همان پلن)"
          : changePrice.mode === "downgrade"
            ? "\n(تغییر به پلن پایین‌تر — مبلغ کامل پلن جدید)"
            : "";
    const ok = window.confirm(
      `فعال‌سازی پلن «${p.name}» — ${PERIOD_DISCOUNTS[period].label}\n` +
        `سقف آگهی فعال: ${p.maxActiveListings == null ? "نامحدود" : toFa(p.maxActiveListings)}\n` +
        `مبلغ قابل پرداخت: ${toFa(amount.toLocaleString("en-US"))} تومان` +
        (changePrice.discountPercent
          ? ` (${toFa(changePrice.discountPercent)}٪ تخفیف دوره‌ای)`
          : "") +
        modeHint +
        `\n\nآیا پرداخت را تأیید می‌کنید؟`
    );
    if (!ok) return;
    setPaying(true);
    try {
      const now = new Date();
      // ارتقا وسط دوره: تاریخ پایان فعلی حفظ می‌شود؛ تمدید/جدید: از الان + دوره
      let expires: Date;
      if (
        changePrice.mode === "upgrade" &&
        sub &&
        isSubscriptionActive(sub) &&
        sub.status === "active"
      ) {
        expires = new Date(sub.expiresAt);
        if (expires.getTime() <= now.getTime()) {
          expires = new Date(now.getTime() + period * 30 * 24 * 60 * 60 * 1000);
        }
      } else {
        expires = new Date(now.getTime() + period * 30 * 24 * 60 * 60 * 1000);
      }
      const nextSub = {
        planId,
        status: "active" as const,
        startedAt:
          changePrice.mode === "upgrade" && sub?.startedAt
            ? sub.startedAt
            : now.toISOString(),
        expiresAt: expires.toISOString(),
        periodMonths: period,
        lastPaidAmount: amount,
        featuredCreditsLeft: p.featuredCreditsPerMonth * period,
        vipCreditsLeft: p.vipCreditsPerMonth * period,
        trialUsed: true,
      };
      const updated = updateDealerSubscription(nextSub);
      if (updated) {
        onDealerUpdate(updated);
        window.alert(
          `پلن «${p.name}» فعال شد.\n` +
            `سقف آگهی: ${p.maxActiveListings == null ? "نامحدود" : toFa(p.maxActiveListings)}\n` +
            `مبلغ: ${toFa(amount.toLocaleString("en-US"))} تومان\n` +
            `اعتبار تا: ${expires.toLocaleDateString("fa-IR")}`
        );
      } else {
        window.alert("خطا در ذخیره اشتراک. دوباره تلاش کنید.");
      }
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[960px]">
      {/* وضعیت فعلی */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 md:p-6 max-sm:p-4">
        <h2 className="text-[16px] font-extrabold text-[var(--text)] mb-4">
          وضعیت اشتراک
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3.5 max-sm:col-span-2">
            <div className="text-[12px] text-[var(--muted)] mb-1">وضعیت:</div>
            <div className="text-[14px] font-bold text-[var(--text)]">{statusLabel}</div>
          </div>
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3.5">
            <div className="text-[12px] text-[var(--muted)] mb-1">روز باقی‌مانده:</div>
            <div className="text-[14px] font-bold text-[var(--text)]">
              {active ? toFa(left) : "۰"}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3.5">
            <div className="text-[12px] text-[var(--muted)] mb-1">آگهی فعال:</div>
            <div className="text-[14px] font-bold text-[var(--text)]">
              {toFa(activeListings)}
              <span className="text-[var(--muted)] font-normal mx-1">از</span>
              {maxLabel}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3.5">
            <div className="text-[12px] text-[var(--muted)] mb-1">اعتبار ویژه:</div>
            <div className="text-[14px] font-bold text-[var(--text)]">
              {toFa(sub?.featuredCreditsLeft ?? 0)}
              <span className="text-[12px] font-normal text-[var(--muted)] mr-1 max-sm:block max-sm:mr-0 max-sm:mt-1 max-sm:leading-5">
                ارتقای رایگان به ویژه
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3.5 max-md:col-span-2 max-sm:col-span-1">
            <div className="text-[12px] text-[var(--muted)] mb-1">اعتبار VIP:</div>
            <div className="text-[14px] font-bold text-[var(--text)]">
              {toFa(sub?.vipCreditsLeft ?? 0)}
              <span className="text-[12px] font-normal text-[var(--muted)] mr-1 max-sm:block max-sm:mr-0 max-sm:mt-1 max-sm:leading-5">
                ارتقای رایگان به VIP
              </span>
            </div>
          </div>
        </div>
        {isOnTrial(sub) && (
          <p className="mt-4 text-[13px] text-[#6b4e2e] bg-[#fbf6ee] border border-[#e8c99a] rounded-xl px-3.5 py-2.5 leading-relaxed">
            دوره رایگان <strong>۴۰ روزه</strong> برای نمایشگاه جدید فعال است —{" "}
            <strong>آگهی نامحدود</strong> (هر آگهی ۶۰ روز)،{" "}
            <strong>۱۵ ارتقای ویژه</strong> و <strong>۱۰ ارتقای VIP</strong>.{" "}
            <strong>{toFa(left)}</strong> روز باقی مانده.
            تا پایان این دوره خرید پلن پولی ممکن نیست؛ بعد از آن یکی را انتخاب کنید تا اشتراک قطع نشود.
          </p>
        )}
        {!active && (
          <p className="mt-4 text-[13px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-2.5 leading-relaxed">
            اشتراک فعال ندارید. تا زمان تمدید، امکان ثبت آگهی جدید وجود ندارد.
          </p>
        )}
      </div>

      {/* انتخاب پلن اشتراک نمایشگاه */}
      <div>
        <h2 className="text-[16px] font-extrabold text-[var(--text)] mb-1">
          انتخاب پلن نمایشگاه
        </h2>
        <p className="text-[13px] text-[var(--muted)] mb-4 max-sm:leading-7">
          اشتراک ماهانه سقف آگهی فعال و اعتبار ارتقا (ویژه / VIP) را مشخص می‌کند.
          ثبت هر آگهی داخل سهمیه رایگان است؛ برای بالاتر دیده شدن از اعتبار ارتقا استفاده کنید.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {DEALER_PLANS.map((p) => {
            const selected = planId === p.id;
            const isPopular = !!p.popular;
            const isPremium = p.id === "premium";
            const isPro = p.id === "pro";
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlanId(p.id)}
                className={`relative flex flex-col text-right rounded-2xl border p-5 pt-6 transition-all duration-200 ${
                  selected
                    ? isPro
                      ? "border-[var(--brass)] bg-[#fffbf3] shadow-[0_4px_18px_rgba(192,138,62,0.12)]"
                      : isPremium
                        ? "border-[#5b9bb8] bg-[#f3f9fc] shadow-[0_4px_18px_rgba(91,155,184,0.12)]"
                        : "border-[var(--green)] bg-[var(--green-pale)]/70 shadow-[0_4px_18px_rgba(0,0,0,0.06)]"
                    : isPro
                      ? "border-amber-100/80 bg-[#fffdf7] hover:border-amber-200"
                      : isPremium
                        ? "border-sky-100/80 bg-[#fafcfe] hover:border-sky-200"
                        : "border-slate-100 bg-[#fbfcfd] hover:border-slate-200"
                }`}
              >
                {isPopular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                    پیشنهاد ویژه
                  </span>
                )}

                <div className="flex items-center justify-between mb-5">
                  <span
                    className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      selected
                        ? "bg-[var(--green)] border-[var(--green)]"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {selected && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                  <span
                    className={`text-[20px] font-extrabold transition-colors ${
                      selected ? "text-[var(--ink)]" : "text-slate-900"
                    }`}
                  >
                    {p.name}
                  </span>
                </div>

                <div className="mb-5 flex items-baseline gap-1.5 justify-end">
                  <span
                    className={`text-[26px] font-black tracking-tight leading-none tabular-nums transition-colors ${
                      selected ? "text-[var(--ink)]" : "text-slate-900"
                    }`}
                  >
                    {toFa(p.monthlyPrice.toLocaleString("en-US"))}
                  </span>
                  <span
                    className={`text-[13px] font-medium ${
                      selected ? "text-[var(--text)]" : "text-slate-500"
                    }`}
                  >
                    تومان / ماه
                  </span>
                </div>

                <ul className="flex-1 space-y-3">
                  {p.features.map((f) => (
                    <li
                      key={f}
                      className={`flex items-center justify-between gap-2 text-[13px] transition-colors ${
                        selected
                          ? "text-[var(--text)] font-medium"
                          : "text-slate-600"
                      }`}
                    >
                      <span className="text-end flex-1 leading-snug">{f}</span>
                      <span
                        className={`shrink-0 ${
                          isPro
                            ? "text-[#c08a3e]"
                            : isPremium
                              ? "text-[#5b9bb8]"
                              : "text-[var(--green)]"
                        }`}
                      >
                        ✓
                      </span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </div>

      {/* دوره پرداخت */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 max-sm:p-4">
        <h3 className="text-[15px] font-bold text-[var(--text)] mb-3">
          دوره پرداخت
        </h3>
        <div className="flex flex-wrap gap-2 mb-4 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2.5">
          {([1, 3, 6, 12] as BillingPeriod[]).map((m) => {
            const d = PERIOD_DISCOUNTS[m];
            const selected = period === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setPeriod(m)}
                className={`max-sm:flex-1 max-sm:basis-[45%] max-sm:text-center max-sm:flex max-sm:flex-col max-sm:items-center max-sm:justify-center max-sm:min-h-[64px] max-sm:px-2 max-sm:py-3 max-sm:whitespace-nowrap px-4 py-2.5 rounded-xl text-[13px] font-bold border transition-colors ${
                  selected
                    ? "bg-[var(--green)] text-white border-[var(--green)]"
                    : "bg-white border-[var(--line)] text-[var(--text)] hover:border-slate-300"
                }`}
              >
                {d.label}
                {d.discountPercent > 0 && (
                  <span
                    className={`ms-1.5 max-sm:ms-0 max-sm:mt-1 max-sm:block text-[11px] font-bold ${
                      selected ? "text-white/95" : "text-[var(--red-text)]"
                    }`}
                  >
                    {toFa(d.discountPercent)}٪ تخفیف
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-4 space-y-2 text-[13.5px] max-sm:p-3.5 max-sm:text-[13px] max-sm:[&_span]:whitespace-nowrap">
          <div className="flex justify-between">
            <span className="text-[var(--muted)]">جمع بدون تخفیف</span>
            <span className="font-semibold tabular-nums">
              {toFa(changePrice.subtotal.toLocaleString("en-US"))} تومان
            </span>
          </div>
          {changePrice.discountPercent > 0 && (
            <div className="flex justify-between text-[var(--red-text)]">
              <span className="font-semibold">
                تخفیف {toFa(changePrice.discountPercent)}٪
              </span>
              <span className="font-semibold tabular-nums inline-flex items-baseline gap-1">
                <bdi dir="ltr">−{toFa(changePrice.discountAmount.toLocaleString("en-US"))}</bdi>
                <span>تومان</span>
              </span>
            </div>
          )}
          {changePrice.mode === "upgrade" && changePrice.creditFromCurrent > 0 && (
            <div className="flex justify-between text-[var(--muted)]">
              <span>کسر بابت پلن فعلی (اختلاف)</span>
              <span className="font-semibold tabular-nums inline-flex items-baseline gap-1">
                <bdi dir="ltr">−{toFa(changePrice.creditFromCurrent.toLocaleString("en-US"))}</bdi>
                <span>تومان</span>
              </span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-[var(--line)] text-[15px] font-extrabold max-sm:flex-col max-sm:items-start max-sm:gap-1 max-sm:pt-3">
            <span className="max-sm:text-[13px] max-sm:font-bold max-sm:text-[var(--muted)]">مبلغ قابل پرداخت</span>
            <span className="tabular-nums text-[var(--text)] max-sm:text-[22px] max-sm:leading-tight">
              {toFa(changePrice.amountDue.toLocaleString("en-US"))} تومان
            </span>
          </div>
          <p className="text-[12px] text-[var(--muted)]">
            {changePrice.mode === "upgrade"
              ? "با ارتقا، فقط اختلاف قیمت پلن پرداخت می‌شود و سقف آگهی / جایگاه جدید اعمال می‌شود."
              : `معادل حدود ${toFa(pricing.effectiveMonthly.toLocaleString("en-US"))} تومان در ماه`}
          </p>
        </div>

        <button
          type="button"
          disabled={paying || !isManager}
          onClick={() => {
            if (onTrial) {
              setPayNotice(
                "شما در دوره رایگان ۴۰ روزه هستید. تا پایان این دوره امکان خرید یا فعال‌سازی پلن پولی وجود ندارد. می‌توانید بدون محدودیت آگهی ثبت کنید."
              );
              return;
            }
            setPayNotice(null);
            handlePay();
          }}
          className={`mt-4 w-full py-3.5 rounded-xl text-white text-[14px] sm:text-[15px] font-bold transition-colors max-sm:px-3 max-sm:text-[13px] max-sm:leading-6 max-sm:text-center ${
            onTrial
              ? "bg-slate-400 hover:bg-slate-500"
              : "bg-[var(--green)] hover:bg-[var(--green-light)] disabled:opacity-50"
          }`}
        >
          {paying
            ? "در حال ثبت..."
            : onTrial
              ? "پرداخت بعد از پایان دوره رایگان فعال می‌شود"
            : changePrice.mode === "upgrade" &&
                changePrice.amountDue < changePrice.fullPrice
              ? `پرداخت اختلاف و ارتقا — ${toFa(changePrice.amountDue.toLocaleString("en-US"))} تومان`
              : `پرداخت و فعال‌سازی — ${toFa(changePrice.amountDue.toLocaleString("en-US"))} تومان`}
        </button>
        {payNotice && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900 leading-relaxed text-center">
            {payNotice}
          </div>
        )}
        {onTrial && !payNotice && (
          <p className="mt-2 text-center text-[12px] text-[var(--muted)]">
            در دوره رایگان ۴۰ روزه امکان خرید پلن وجود ندارد.
          </p>
        )}
        {!isManager && !onTrial && (
          <p className="mt-2 text-center text-[12px] text-[var(--muted)]">
            فقط مدیر نمایشگاه می‌تواند اشتراک را خریداری کند.
          </p>
        )}
      </div>
    </div>
  );
}

/* ========== لیست مشترک سفارش‌های امارات (همه‌جا یکسان) ========== */
type UoStatus = "new" | "searching" | "found" | "rejected";

type UoOrder = {
  id: string;
  title: string;
  status: UoStatus;
  date: string;
  createdAt?: string;
  orderType?: "existing" | "custom" | "budget";
  phone?: string;
  name?: string;
  brand?: string;
  model?: string;
  year?: string;
  yearFrom?: string;
  km?: string;
  zone?: string;
  sourceCountry?: string;
  carId?: string;
  sourceListingId?: string;
  rejectedReason?: string;
  carSnapshot?: {
    year?: number;
    km?: number;
    priceAed?: number;
    priceUsd?: number;
    currency?: "AED" | "USD";
  };
  buyerAcceptedOfferId?: string;
  rejectedOfferIds?: string[];
  importCostEstimate?: string;
  isDealerOrder?: boolean;
  dealerUsername?: string;
  dealerExhibitionName?: string;
  dealerSessionPhone?: string;
};

type UoCar = {
  id: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  km: number;
  city: string;
  country: string;
  tag: string;
  body: string;
  images?: string[];
  description?: string;
  color?: string;
  sellerListing?: boolean;
  currency?: "AED" | "USD";
};

const UO_KEY = "freezzle_uae_orders";
const UO_RATES_KEY = "freezzle_exchange_rates_v2";
const UO_DEFAULT_AED_TO_TOMAN = 53_000;
const UO_SCROLL_KEY = "freezzle_orders_scroll";

/** نرخ درهم→تومان تنظیم‌شده توسط مدیر (همان کلید صفحه سفارش) */
function uoLoadAedRate(): number {
  if (typeof window === "undefined") return UO_DEFAULT_AED_TO_TOMAN;
  try {
    const raw = localStorage.getItem(UO_RATES_KEY);
    if (!raw) return UO_DEFAULT_AED_TO_TOMAN;
    const n = Number((JSON.parse(raw) as { aed?: number })?.aed);
    return Number.isFinite(n) && n > 0 ? n : UO_DEFAULT_AED_TO_TOMAN;
  } catch {
    return UO_DEFAULT_AED_TO_TOMAN;
  }
}


const uoFa = (n: number | string) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const uoEn = (s: string) =>
  s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
const uoFmt = (n: number) => uoFa(Number(n || 0).toLocaleString("en-US"));

function uoNormPhone(phone: string): string {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("98") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("9") && d.length === 10) d = "0" + d;
  return d;
}

function uoLoadAll(): UoOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(UO_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** نمایشگاه‌دار تأییدشده → سفارش‌های نمایشگاه؛ وگرنه سفارش‌های همان شماره */
function uoLoadOrders(phoneHint?: string | null): UoOrder[] {
  const all = uoLoadAll();
  try {
    const d = getStoredDealer();
    if (d && d.status === "approved") {
      const uname = (d.username || "").trim().toLowerCase();
      const phones = new Set(
        [
          d.mobile,
          d.sessionPhone,
          ...(d.employees || []).map((e) => e.phone),
          phoneHint || "",
        ]
          .filter(Boolean)
          .map((p) => uoNormPhone(p as string))
          .filter(Boolean)
      );
      return all.filter((o) => {
        if (uname && o.dealerUsername && o.dealerUsername.toLowerCase() === uname)
          return true;
        const op = uoNormPhone(o.phone || "");
        if (op && phones.has(op)) return true;
        const sp = uoNormPhone(o.dealerSessionPhone || "");
        return !!(sp && phones.has(sp));
      });
    }
  } catch {
    /* ignore */
  }
  const p = uoNormPhone(phoneHint || getStoredPhone() || "");
  if (!p) return [];
  return all.filter((o) => uoNormPhone(o.phone || "") === p);
}

const UO_GONE_MSG =
  "متأسفانه این خودرو به فروش رسیده است. می‌توانید از سایر آگهی‌های موجود یا ثبت سفارش اختصاصی استفاده کنید.";

const uoStatusStyle: Record<string, string> = {
  new: "bg-[#EAF1FB] text-[#2D6FC4]",
  searching: "bg-[var(--brass-pale)] text-[var(--brass)]",
  found: "bg-[var(--green-pale)] text-[var(--green)]",
  rejected: "bg-[var(--red-pale)] text-[var(--red-text)]",
};
const uoStatusShort: Record<string, string> = {
  all: "همه",
  new: "ثبت شد",
  searching: "در حال جستجو",
  found: "مشاهده درخواست",
  rejected: "فروش رفته",
};
const uoStatusLabel: Record<string, string> = {
  new: "ثبت شد",
  searching: "در حال جستجو",
  found: "مشاهده درخواست",
  rejected: "فروش رفته است",
};
const uoOrderTypeLabel = (t?: UoOrder["orderType"]) =>
  t === "existing"
    ? "خودروی موجود"
    : t === "budget"
      ? "بر اساس بودجه"
      : "سفارش اختصاصی";

const uoStatusLabelFor = (o: UoOrder) => {
  if (o.orderType === "existing" || o.carId) {
    return o.status === "rejected" ? "فروش رفته است" : "ثبت شد";
  }
  return uoStatusLabel[o.status] || o.status;
};

/** آیکون‌های کوچک چیپ مشخصات پیشنهاد */
function UoChipIcon({ name }: { name: "year" | "km" | "color" | "place" }) {
  const p = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "shrink-0 text-[var(--muted)]",
    "aria-hidden": true,
  };
  switch (name) {
    case "year":
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "km":
      return (
        <svg {...p}>
          <path d="M4 15a8 8 0 1 1 16 0" />
          <path d="M12 15l3-4" />
        </svg>
      );
    case "color":
      return (
        <svg {...p}>
          <path d="M12 3a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A3.6 3.6 0 0 0 21 8.8C21 5.6 17 3 12 3z" />
          <circle cx="7.5" cy="11" r="1" />
          <circle cx="10" cy="7" r="1" />
          <circle cx="15" cy="7" r="1" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
  }
}

function UaeOrdersList({
  phone,
  onViewCar,
  onBrowse,
  onNewOrder,
  hideEmptyCta,
}: {
  phone?: string | null;
  /** اگر داده شود جزئیات همان‌جا باز می‌شود؛ وگرنه لینک به /order?view=myorders */
  onViewCar?: (car: UoCar, listingId?: string) => void;
  onBrowse?: () => void;
  onNewOrder?: () => void;
  /** وقتی صفحه خودش دکمه «ثبت سفارش» دارد، دکمه حالت خالی نمایش داده نشود */
  hideEmptyCta?: boolean;
}) {
  const [orders, setOrders] = useState<UoOrder[]>([]);
  const [liveIds, setLiveIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<"all" | UoStatus>("all");
  const router = useRouter();
  const [aedRate, setAedRate] = useState(UO_DEFAULT_AED_TO_TOMAN);

  useEffect(() => {
    const load = () => setAedRate(uoLoadAedRate());
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === UO_RATES_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // بازگشت از صفحه جزئیات: همان‌جایی که بود (بدون پرش به بالا)
  useEffect(() => {
    if (!loaded) return;
    let saved: { y?: number; t?: number } | null = null;
    try {
      const raw = sessionStorage.getItem(UO_SCROLL_KEY);
      if (raw) saved = JSON.parse(raw);
      sessionStorage.removeItem(UO_SCROLL_KEY);
    } catch {
      saved = null;
    }
    if (!saved || typeof saved.y !== "number") return;
    if (Date.now() - (saved.t || 0) > 30 * 60 * 1000) return;
    const y = saved.y;
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    const apply = () => {
      html.style.scrollBehavior = "auto";
      window.scrollTo(0, y);
    };
    const timers = [0, 80, 250, 600].map((ms) => window.setTimeout(apply, ms));
    timers.push(
      window.setTimeout(() => {
        html.style.scrollBehavior = prev;
      }, 700)
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [loaded]);

  const refresh = useCallback(() => {
    setOrders(uoLoadOrders(phone));
    try {
      setLiveIds(new Set(getApprovedGulfListings().map((l) => l.id)));
    } catch {
      setLiveIds(new Set());
    }
    setLoaded(true);
  }, [phone]);

  useEffect(() => {
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === UO_KEY ||
        e.key === "freezzle_gulf_demands" ||
        e.key === "freezzle_gulf_seller_listings"
      )
        refresh();
    };
    window.addEventListener("freezzle-orders-store", refresh);
    window.addEventListener("freezzle-gulf-store", refresh);
    window.addEventListener("freezzle-auth", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("freezzle-orders-store", refresh);
      window.removeEventListener("freezzle-gulf-store", refresh);
      window.removeEventListener("freezzle-auth", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  const isGone = useCallback(
    (o: UoOrder) =>
      loaded &&
      !!o.carId &&
      (o.orderType === "existing" || !!o.sourceListingId) &&
      !liveIds.has(o.carId),
    [loaded, liveIds]
  );

  const eff = useMemo<UoOrder[]>(
    () =>
      orders.map((o) =>
        isGone(o) && o.status !== "rejected"
          ? {
              ...o,
              status: "rejected" as const,
              rejectedReason: o.rejectedReason || UO_GONE_MSG,
            }
          : o
      ),
    [orders, isGone]
  );

  const aed = (n: number) => uoFmt(n).replace(/,/g, "٬");
  const toman = (n: number) => aed(Math.round((Number(n) || 0) * aedRate));

  const acceptOffer = (orderId: string, offerId: string) => {
    if (
      !window.confirm(
        "تأیید اولیه این پیشنهاد را ثبت کنیم؟ (هنوز قرارداد نهایی نیست)"
      )
    )
      return;
    if (!acceptGulfOfferForOrder(orderId, offerId)) {
      window.alert("ثبت تأیید انجام نشد.");
      return;
    }
    refresh();
  };

  const toggleRejected = (orderId: string, offerId: string, on: boolean) => {
    if (on && !window.confirm("این پیشنهاد رد شود؟")) return;
    if (!setGulfOfferRejectedForOrder(orderId, offerId, on)) {
      window.alert("ثبت انجام نشد.");
      return;
    }
    refresh();
  };

  const visible = filter === "all" ? eff : eff.filter((o) => o.status === filter);

  const carBtnCls =
    "w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:border-[var(--muted)] py-2.5 text-[13px] font-bold text-[var(--ink)] transition-colors";

  const Chevron = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );

  if (eff.length === 0) {
    const btn =
      "inline-flex items-center gap-2 bg-[var(--ink)] text-white font-bold text-[13.5px] px-6 py-3 rounded-xl hover:bg-black transition-colors";
    return (
      <div className="bg-white border border-[var(--line)] rounded-2xl p-12 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[var(--paper)] flex items-center justify-center text-[var(--muted)]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        </div>
        <p className="text-[var(--muted)] text-[14px] mb-2">هنوز سفارشی ثبت نشده</p>
        <p className={`text-[12.5px] text-[var(--muted)] ${hideEmptyCta ? "" : "mb-5"}`}>
          هم‌زمان می‌توانید چند سفارش برای مدل‌ها یا مشتریان مختلف ثبت کنید.
        </p>
        {!hideEmptyCta &&
          (onNewOrder ? (
            <button onClick={onNewOrder} className={btn}>
              ثبت اولین سفارش
            </button>
          ) : (
            <Link href="/order" className={btn}>
              ثبت اولین سفارش
            </Link>
          ))}
      </div>
    );
  }

  return (
    <>
      <div className="flex gap-2 mb-6 sm:flex-wrap sm:justify-center max-sm:overflow-x-auto max-sm:-mx-1 max-sm:px-1 max-sm:pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(["all", "new", "searching", "found", "rejected"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`shrink-0 px-3.5 py-2 max-sm:min-h-[40px] rounded-full text-[12.5px] font-semibold border transition-colors whitespace-nowrap ${
              filter === s
                ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                : "bg-white text-[var(--muted)] border-[var(--line)] hover:border-[var(--muted)]"
            }`}
          >
            {uoStatusShort[s]}
            <span className="mr-1 opacity-60 tabular-nums">
              ({uoFa(s === "all" ? eff.length : eff.filter((x) => x.status === s).length)})
            </span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-[var(--line)] rounded-2xl p-10 text-center">
          <p className="text-[var(--muted)] text-[13.5px]">سفارشی با این وضعیت پیدا نشد</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => {
            const gone = isGone(o);
            const offers: BuyerVisibleGulfResponse[] = (() => {
              try {
                return getApprovedResponsesForOrder(o.id).filter(
                  (r) => r.action === "found" && r.foundCar
                );
              } catch {
                return [];
              }
            })();

            let dateParts: { d: string; t: string } | null = null;
            if (o.createdAt) {
              try {
                const dt = new Date(o.createdAt);
                if (!Number.isNaN(dt.getTime())) {
                  const parts = new Intl.DateTimeFormat("fa-IR", {
                    timeZone: "Asia/Tehran",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  }).formatToParts(dt);
                  const g = (t: string) => parts.find((x) => x.type === t)?.value || "";
                  dateParts = {
                    d: `${g("year")}/${g("month")}/${g("day")}`,
                    t: `${g("hour")}:${g("minute")}`,
                  };
                }
              } catch {
                /* ignore */
              }
            }

            const infoRows: { k: string; v: string; ltr?: boolean }[] = [
              { k: "نوع سفارش", v: uoOrderTypeLabel(o.orderType) },
              { k: "تاریخ ثبت", v: o.date || "—" },
              ...(o.isDealerOrder || o.dealerUsername
                ? [{ k: "به نام", v: o.dealerExhibitionName || "نمایشگاه" }]
                : []),
              { k: "نام", v: o.name || "—" },
              { k: "شماره تماس", v: o.phone ? uoFa(o.phone) : "—", ltr: true },
              { k: "منطقه مقصد", v: o.zone || "ثبت نشده" },
            ];

            const isExisting = o.orderType === "existing" || !!o.carId;

            return (
              <article
                key={o.id}
                className="bg-white border border-[var(--line)] rounded-2xl px-4 py-4 sm:px-5 sm:py-5 hover:border-[var(--muted)]/40 transition-colors"
              >
                <h3 className="font-extrabold text-[15.5px] text-[var(--text)] leading-7">
                  <bdi>{o.title || "سفارش"}</bdi>
                </h3>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                    کد پیگیری
                    <bdi dir="ltr" className="font-bold text-[var(--text)] tabular-nums tracking-wide">
                      {o.id}
                    </bdi>
                  </span>
                  <span
                    className={`text-[11.5px] font-bold px-3 py-1.5 rounded-full whitespace-nowrap ${
                      uoStatusStyle[o.status] || "bg-[var(--paper)] text-[var(--muted)]"
                    }`}
                  >
                    {uoStatusLabelFor(o)}
                  </span>
                </div>

                {o.status === "rejected" && (
                  <div className="mt-3 rounded-xl border border-[var(--red-text)]/20 bg-[var(--red-pale)] px-3.5 py-3 text-[13px] leading-6 text-[var(--red-text)]">
                    {o.rejectedReason ||
                      (isExisting
                        ? "متأسفانه این خودرو به فروش رسیده است."
                        : "درخواست شما رد شده است.")}
                  </div>
                )}

                <dl className="mt-3.5 border-t border-[var(--line)] sm:grid sm:grid-cols-2 sm:gap-x-8">
                  {infoRows.map((r) => (
                    <div
                      key={r.k}
                      className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--line)]/70 text-[13px] last:border-b-0"
                    >
                      <dt className="text-[var(--muted)] shrink-0">{r.k}</dt>
                      <dd
                        dir={r.ltr ? "ltr" : undefined}
                        className="font-semibold text-[var(--text)] text-left min-w-0 break-words"
                      >
                        {r.k === "تاریخ ثبت" && dateParts ? (
                          <>
                            <span dir="ltr" className="inline-block">{dateParts.d}</span>
                            <span className="mx-1.5 font-medium text-[var(--muted)]">ساعت</span>
                            <span dir="ltr" className="inline-block">{dateParts.t}</span>
                          </>
                        ) : (
                          r.v
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                {gone && (
                  <div className="mt-3.5 space-y-2">
                    {o.carSnapshot && (
                      <p className="text-[12px] text-[var(--muted)]">
                        {[
                          o.carSnapshot.year ? uoFa(o.carSnapshot.year) : "",
                          o.carSnapshot.km != null
                            ? o.carSnapshot.km === 0
                              ? "صفر کیلومتر"
                              : `${uoFmt(o.carSnapshot.km)} کیلومتر`
                            : "",
                          o.carSnapshot.currency === "USD" && o.carSnapshot.priceUsd
                            ? `${uoFmt(o.carSnapshot.priceUsd)} دلار`
                            : o.carSnapshot.priceAed
                              ? `${uoFmt(o.carSnapshot.priceAed)} درهم`
                              : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] py-2.5 text-[13px] font-bold text-[var(--muted)] opacity-70 cursor-not-allowed"
                    >
                      این آگهی دیگر موجود نیست
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      {onBrowse ? (
                        <button
                          type="button"
                          onClick={onBrowse}
                          className="rounded-xl border border-[var(--line)] bg-white py-2.5 text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)]"
                        >
                          خودروهای مشابه
                        </button>
                      ) : (
                        <Link
                          href="/order?view=browse"
                          className="text-center rounded-xl border border-[var(--line)] bg-white py-2.5 text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)]"
                        >
                          خودروهای مشابه
                        </Link>
                      )}
                      {onNewOrder ? (
                        <button
                          type="button"
                          onClick={onNewOrder}
                          className="rounded-xl bg-[var(--ink)] py-2.5 text-[12.5px] font-bold text-white hover:bg-black"
                        >
                          ثبت سفارش اختصاصی
                        </button>
                      ) : (
                        <Link
                          href="/order"
                          className="text-center rounded-xl bg-[var(--ink)] py-2.5 text-[12.5px] font-bold text-white hover:bg-black"
                        >
                          ثبت سفارش اختصاصی
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {isExisting && !gone && (
                  <div className="mt-3.5">
                    {onViewCar ? (
                      <button
                        type="button"
                        onClick={() => {
                          const year =
                            Number(uoEn(String(o.year || o.yearFrom || "")).replace(/\D/g, "")) ||
                            new Date().getFullYear();
                          const parts = (o.title || "")
                            .replace(/\s*·\s*/g, " ")
                            .trim()
                            .split(/\s+/);
                          onViewCar(
                            {
                              id: o.carId || `order-${o.id}`,
                              brand: o.brand || parts[0] || "خودرو",
                              model: o.model || parts.slice(1).join(" ") || "",
                              year,
                              price: 0,
                              km: Number(uoEn(String(o.km || "0")).replace(/\D/g, "")) || 0,
                              city: "",
                              country: o.sourceCountry || "امارات",
                              tag: "سفارش ثبت‌شده",
                              body: "",
                              sellerListing: false,
                              currency: "AED",
                            },
                            o.carId
                          );
                        }}
                        className={carBtnCls}
                      >
                        مشاهده خودرو {Chevron}
                      </button>
                    ) : (
                      <Link href="/order?view=myorders" className={carBtnCls}>
                        مشاهده خودرو {Chevron}
                      </Link>
                    )}
                  </div>
                )}

                {offers.length > 0 && (
                  <section className="mt-4 rounded-2xl border border-[var(--brass)]/25 bg-[var(--brass-pale)]/50 p-3 sm:p-4">
                    <header className="flex items-center gap-3 mb-3 px-1">
                      <span className="w-9 h-9 rounded-xl bg-[var(--brass)] text-white flex items-center justify-center shrink-0">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z" />
                          <path d="M9 12l2 2 4-4" />
                        </svg>
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-[14px] font-extrabold text-[var(--text)] leading-6">
                          خودروهای پیشنهادی برای سفارش شما
                        </h4>
                        <p className="text-[12px] text-[var(--muted)] leading-5">
                          این خودروها بررسی شده و برای سفارش شما تأیید شده‌اند
                        </p>
                      </div>
                      <span className="min-w-[26px] h-[26px] px-2 rounded-full bg-white border border-[var(--brass)]/30 text-[var(--brass)] text-[12px] font-extrabold flex items-center justify-center tabular-nums shrink-0">
                        {uoFa(offers.length)}
                      </span>
                    </header>

                    <div className="space-y-3">
                      {offers.map((offer, idx) => {
                        const car = offer.foundCar!;
                        const accepted = o.buyerAcceptedOfferId === offer.id;
                        const chips: { icon: "year" | "km" | "color" | "place"; text: string }[] = [
                          { icon: "year" as const, text: car.year ? uoFa(car.year) : "" },
                          {
                            icon: "km" as const,
                            text: car.km === 0 ? "صفر کیلومتر" : `${aed(car.km)} کیلومتر`,
                          },
                          { icon: "color" as const, text: car.color ? `رنگ ${car.color}` : "" },
                          {
                            icon: "place" as const,
                            text: [car.country, car.city].filter(Boolean).join("، "),
                          },
                        ].filter((c) => c.text);
                        const desc = car.description || offer.message;
                        const isRej = (o.rejectedOfferIds || []).includes(offer.id) && !accepted;
                        const lockedByOther = !!o.buyerAcceptedOfferId && !accepted;
                        return (
                          <div
                            key={offer.id}
                            className={`bg-white rounded-xl border overflow-hidden flex flex-col sm:flex-row shadow-[0_1px_2px_rgba(20,23,28,0.05)] ${
                              accepted
                                ? "border-[var(--green)] ring-1 ring-[var(--green)]/30"
                                : "border-[var(--line)]"
                            } ${isRej || lockedByOther ? "opacity-60" : ""}`}
                          >
                            <div className="relative sm:w-[200px] shrink-0 bg-[var(--ink)] aspect-[16/10] sm:aspect-auto sm:min-h-[172px]">
                              {car.images?.[0] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={car.images[0]}
                                  alt={`${car.brand} ${car.model}`}
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                              ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-[12px] text-white/40">
                                  بدون تصویر
                                </div>
                              )}
                              <span className="absolute top-2 start-2 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-[var(--brass)] text-white shadow-md ring-2 ring-white/90">
                                پیشنهاد {uoFa(idx + 1)}
                              </span>
                            </div>

                            <div className="flex-1 min-w-0 p-4 flex flex-col gap-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <h5 className="font-extrabold text-[15.5px] text-[var(--text)] leading-7 min-w-0">
                                  <bdi>
                                    {car.brand} {car.model}
                                  </bdi>
                                </h5>
                                {accepted && (
                                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--green-pale)] border border-[var(--green)]/30 text-[var(--green)] text-[11.5px] font-bold whitespace-nowrap">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M20 6L9 17l-5-5" />
                                    </svg>
                                    تأیید شد
                                  </span>
                                )}
                                {isRej && (
                                  <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--red-pale)] border border-[var(--red-text)]/25 text-[var(--red-text)] text-[11.5px] font-bold whitespace-nowrap">
                                    رد شد
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {chips.map((c) => (
                                  <span
                                    key={c.icon}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[12px] font-medium text-[var(--text)]"
                                  >
                                    <UoChipIcon name={c.icon} />
                                    {c.text}
                                  </span>
                                ))}
                              </div>

                              {desc && (
                                <p className="text-[12.5px] text-[var(--muted)] leading-6 line-clamp-1">
                                  {desc}
                                </p>
                              )}

                              {accepted && o.importCostEstimate && (
                                <div className="rounded-lg bg-[var(--green-pale)]/60 border border-[var(--green)]/25 px-3 py-2 text-[12.5px] text-[var(--text)]">
                                  برآورد هزینه فری‌زل:{" "}
                                  <span className="font-bold">{o.importCostEstimate}</span>
                                </div>
                              )}

                              <div className="mt-auto pt-3 border-t border-dashed border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="text-[11px] font-medium text-[var(--muted)]">
                                    قیمت پیشنهادی
                                  </div>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-[19px] font-extrabold text-[var(--brass)] tabular-nums leading-tight">
                                      {toman(car.priceAed)}
                                    </span>
                                    <span className="text-[12px] font-semibold text-[var(--muted)]">
                                      تومان
                                    </span>
                                  </div>
                                  <div dir="rtl" className="text-[12px] text-[var(--muted)] tabular-nums mt-0.5">
                                    ({aed(car.priceAed)} درهم)
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-2 max-sm:w-full">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const payload: UoCar = {
                                        id: `offer-${offer.id}`,
                                        brand: car.brand,
                                        model: car.model,
                                        year: car.year,
                                        price: car.priceAed,
                                        km: car.km,
                                        city: car.city || "",
                                        country: car.country || "",
                                        tag: "پیشنهاد تأییدشده",
                                        body: car.body || "",
                                        images: car.images || [],
                                        description: car.description || offer.message,
                                        color: car.color,
                                      };
                                      if (onViewCar) {
                                        onViewCar(payload);
                                        return;
                                      }
                                      // صفحه جزئیات /order خودرو را از sessionStorage می‌خواند
                                      const save = (c: UoCar) =>
                                        sessionStorage.setItem(
                                          "freezzle_open_offer",
                                          JSON.stringify({ orderId: o.id, offerId: offer.id, car: c })
                                        );
                                      try {
                                        save(payload);
                                      } catch {
                                        try {
                                          save({ ...payload, images: [] });
                                        } catch {
                                          /* ignore */
                                        }
                                      }
                                      // موقعیت اسکرول پنل را نگه دار تا با «بازگشت» همان‌جا برگردد
                                      try {
                                        sessionStorage.setItem(
                                          UO_SCROLL_KEY,
                                          JSON.stringify({ y: window.scrollY, t: Date.now() })
                                        );
                                      } catch {
                                        /* ignore */
                                      }
                                      // بدون اسکرول نرم (پایین → بالا) در ورود به صفحه جزئیات
                                      const html = document.documentElement;
                                      const prevBehavior = html.style.scrollBehavior;
                                      html.style.scrollBehavior = "auto";
                                      router.push("/order?view=detail");
                                      window.setTimeout(() => {
                                        html.style.scrollBehavior = prevBehavior;
                                      }, 800);
                                    }}
                                    className="max-sm:flex-1 max-sm:min-w-[96px] px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-white text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
                                  >
                                    مشاهده جزئیات
                                  </button>
                                  {!accepted && !lockedByOther &&
                                    (isRej ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleRejected(o.id, offer.id, false)}
                                        className="max-sm:flex-1 max-sm:min-w-[96px] px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-white text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
                                      >
                                        بازگردانی
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => acceptOffer(o.id, offer.id)}
                                          className="max-sm:flex-1 max-sm:min-w-[96px] px-4 py-2.5 rounded-xl bg-[var(--ink)] text-white text-[12.5px] font-bold hover:bg-black transition-colors"
                                        >
                                          تأیید اولیه
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => toggleRejected(o.id, offer.id, true)}
                                          className="max-sm:flex-1 max-sm:min-w-[96px] px-3.5 py-2.5 rounded-xl border border-[var(--red-text)]/25 bg-[var(--red-pale)] text-[var(--red-text)] text-[12.5px] font-bold hover:bg-[var(--red-text)] hover:text-white transition-colors"
                                        >
                                          رد پیشنهاد
                                        </button>
                                      </>
                                    ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- سفارش از امارات — به نام نمایشگاه ---------- */
function OrderFromEmiratesView({ dealer }: { dealer: DealerData }) {
  const exhibitionLabel =
    dealer.exhibitionName?.trim() || dealer.username || "نمایشگاه";

  return (
    <div className="space-y-4">
      <div className="bg-[var(--brass-pale)] border border-[var(--brass)]/25 rounded-[14px] px-5 py-4">
        <div className="text-[13px] font-bold text-[var(--brass)]">
          سفارش به نام نمایشگاه
        </div>
        <p className="text-[12.5px] text-[var(--text)] mt-0.5 leading-6">
          همه سفارش‌ها با عنوان <span className="font-bold">{exhibitionLabel}</span>{" "}
          ذخیره می‌شوند و بین مدیر و کارمندان مشترک است. پیشنهادهای تأییدشده
          فری‌زل هم همین‌جا دیده می‌شود.
        </p>
      </div>

      <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] p-5 max-sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h3 className="text-[15px] font-bold text-[var(--text)]">
              سفارش‌های نمایشگاه
            </h3>
            <p className="text-[12.5px] text-[var(--muted)] mt-0.5">
              همان سفارش‌های صفحه سفارش از امارات
            </p>
          </div>
          <Link
            href="/order?view=myorders"
            className="text-[12.5px] font-semibold text-[var(--green)] hover:underline shrink-0"
          >
            صفحه کامل سفارش‌ها
          </Link>
        </div>

        <UaeOrdersList phone={dealer.sessionPhone || dealer.mobile} hideEmptyCta />

        <div className="mt-6 flex justify-center">
          <Link
            href="/order"
            className="inline-flex items-center justify-center gap-2 min-w-[220px] max-sm:w-full bg-[var(--ink)] text-white font-bold text-[15px] px-8 py-3.5 rounded-xl hover:bg-black transition-colors shadow-sm"
          >
            ثبت سفارش جدید
          </Link>
        </div>
      </div>
    </div>
  );
}
