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
import { clearAuth, getStoredPhone, getStoredDealer } from "@/components/AuthModal";
import { useSession } from "@/components/SessionProvider";
import { runPanelLogout } from "@/lib/panelLogout";
import {
  getFavorites,
  removeFavorite,
  getConversations,
  openConversation,
  markAllConversationsRead,
  totalUnreadMessages,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  totalUnreadNotifications,
  getProfile,
  getViews,
  getAllViews,
  markMessagesReadBySeller,
  getActiveConversations,
  getMyListings,
  getMyListingById,
  deleteMyListing,
  promoteMyListing,
  renewMyListing,
  updateMyListing,
  sendConversationMessage,
  blockConversation,
  reportConversation,
  isBlocked,
  subscribeStore,
  type StoredListing,
  type Conversation,
  type PanelNotif,
  type PanelProfile,
} from "@/lib/panelStore";
import {
  getApprovedGulfListings,
  getApprovedResponsesForOrder,
  acceptGulfOfferForOrder,
  setGulfOfferRejectedForOrder,
  type BuyerVisibleGulfResponse,
} from "@/lib/gulfStore";
import { initialPackFields } from "@/lib/listingRank";
import { detailRouteFor } from "@/lib/detailRoute";
import FavoriteLink from "./FavoriteLink";
import { PanelLegacyListings } from "./PanelLegacyListings";
import { PanelServerListings } from "@/components/seller/SellerListingsSection";

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const BADGE_MSG_KEY = "freezzle_badge_msg";
const BADGE_NOTIF_KEY = "freezzle_badge_notif";
const MSG_READ_KEY = "freezzle_msgs_read";
const NOTIF_READ_KEY = "freezzle_notifs_read";

function loadBadge(key: string, fallback: number): number {
  if (typeof window === "undefined") return fallback;
  try {
    const v = sessionStorage.getItem(key);
    if (v === null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

function saveBadge(key: string, n: number) {
  try {
    sessionStorage.setItem(key, String(n));
  } catch {
    /* ignore */
  }
}

type ToastItem = {
  id: string;
  title: string;
  desc: string;
  kind: "msg" | "notif" | "ok";
};

type Tab =
  | "dashboard"
  | "listings"
  | "serverListings"
  | "favorites"
  | "messages"
  | "order"
  | "notifications"
  | "profile";

const PANEL_TABS: Tab[] = [
  "dashboard",
  "listings",
  "serverListings",
  "favorites",
  "messages",
  "order",
  "notifications",
  "profile",
];

function isPanelTab(v: string | null): v is Tab {
  return !!v && (PANEL_TABS as string[]).includes(v);
}

const titles: Record<Tab, [string, string]> = {
  dashboard: ["داشبورد", "خلاصه فعالیت شما در فری‌زل"],
  listings: ["آگهی‌های من", "مدیریت آگهی‌های سرور و رکوردهای محلی این دستگاه"],
  serverListings: ["آگهی‌های سرور", "آگهی‌های ثبت‌شده در حساب سرور فری‌زل"],
  favorites: ["علاقه‌مندی‌ها", "آگهی‌هایی که ذخیره کرده‌اید"],
  messages: ["پیام‌ها", "گفتگو با خریداران علاقه‌مند"],
  order: ["سفارش از امارات", "سفارش خودرو با مشخصات خلیجی"],
  notifications: ["اعلان‌ها", "آخرین رویدادهای مربوط به حساب شما"],
  profile: ["حساب کاربری", "اطلاعات شخصی و تنظیمات امنیتی"],
};

type PanelShellProps = {
  phone: string;
  /**
   * P5-C0 — the server-backed seller profile, composed by the panel route and
   * mounted only inside the account tab. Passing the element keeps the profile
   * API untouched by the dashboard and by every other tab.
   */
  accountProfile?: ReactNode;
};

export default function PanelShell({ phone, accountProfile }: PanelShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // خروج پنل باید مثل هدر، نشست واقعی بک‌اند را هم ببندد.
  const { logout, user } = useSession();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [msgBadge, setMsgBadge] = useState(0);
  const [notifBadge, setNotifBadge] = useState(0);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [profile, setProfile] = useState<PanelProfile>({
    name: "کاربر فری‌زل",
    avatar: null,
    email: "",
    city: "",
    nationalId: "",
    verified: false,
  });
  const name = profile.name || "کاربر";
  const initial = name.charAt(0);

  useEffect(() => {
    const sync = () => {
      setMsgBadge(totalUnreadMessages());
      setNotifBadge(totalUnreadNotifications());
      setProfile(getProfile());
    };
    sync();
    return subscribeStore(sync);
  }, []);

  useEffect(() => {
    const msgs = totalUnreadMessages();
    const notifs = totalUnreadNotifications();
    const welcome: ToastItem[] = [];
    if (msgs > 0) {
      welcome.push({
        id: "t-msg",
        title: `${toFa(msgs)} پیام جدید`,
        desc: "پیام‌های خوانده‌نشده دارید",
        kind: "msg",
      });
    }
    if (notifs > 0) {
      const list = getNotifications().filter((n) => n.unread).slice(0, 2);
      list.forEach((n, i) => {
        welcome.push({
          id: `t-n-${n.id}`,
          title: n.title,
          desc: n.desc,
          kind: i === 0 ? "ok" : "notif",
        });
      });
    }
    if (welcome.length) {
      setToasts(welcome);
      const timers = welcome.map((t, i) =>
        setTimeout(() => {
          setToasts((prev) => prev.filter((x) => x.id !== t.id));
        }, 4500 + i * 800)
      );
      return () => timers.forEach(clearTimeout);
    }
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // تب از URL — دکمه Back بین تب‌های پنل درست کار می‌کند
  useEffect(() => {
    const t = searchParams.get("tab");
    if (isPanelTab(t)) setTab(t);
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

  const handleLogout = async () => {
    // ابتدا خروج از بک‌اند (کوکی HttpOnly)، سپس پاک‌سازی هویت محلی قدیمی.
    await runPanelLogout(logout, clearAuth);
    setShowLogoutConfirm(false);
    router.push("/");
  };

  const goto = (t: Tab) => {
    setTab(t);
    setMobileNavOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("conv");
    if (t === "dashboard") params.delete("tab");
    else params.set("tab", t);
    const q = params.toString();
    router.push(q ? `/panel?${q}` : "/panel", { scroll: false });
    if (t === "messages") {
      // بج فقط با باز کردن هر گفتگو پاک می‌شود (نه همه با هم)
      setMsgBadge(totalUnreadMessages());
    }
    if (t === "notifications") {
      markAllNotificationsRead();
      setNotifBadge(0);
      saveBadge(BADGE_NOTIF_KEY, 0);
      try {
        sessionStorage.setItem(NOTIF_READ_KEY, "1");
      } catch {
        /* ignore */
      }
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
            <span className="text-[11px] text-[#8b9199]">پنل مشتری</span>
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
            <div className="w-[42px] h-[42px] rounded-full bg-gradient-to-br from-[var(--brass-light)] to-[var(--brass)] flex items-center justify-center font-bold text-[15px] shrink-0 overflow-hidden">
              {profile.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar} alt="" className="w-full h-full object-cover" />
              ) : (
                initial
              )}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[13.5px] truncate">{name}</div>
              <div
                className="text-[11px] text-[var(--brass-light)] font-semibold mt-0.5"
                dir="ltr"
              >
                {toFa(phone)}
              </div>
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
              active={tab === "serverListings"}
              onClick={() => goto("serverListings")}
              icon="server"
            >
              آگهی‌های سرور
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
              active={tab === "order"}
              onClick={() => goto("order")}
              icon="order"
            >
              سفارش از امارات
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
                  {tab === "order" ? "سفارش‌ها" : titles[tab][0]}
                </span>
                <span className="hidden lg:inline">{titles[tab][0]}</span>
              </h1>
              {tab !== "messages" && (
                <p className="text-[12.5px] text-[var(--muted)] mt-0.5 font-medium truncate max-sm:hidden">
                  {titles[tab][1]}
                </p>
              )}
            </div>
            <div className="ms-auto flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <Link
                href="/panel/new"
                className="bg-[var(--green)] text-white px-3.5 sm:px-4 py-2.5 rounded-xl sm:rounded-lg text-[13.5px] font-semibold max-sm:font-bold max-sm:shadow-sm max-sm:shadow-[var(--green)]/25 hover:bg-[var(--green-light)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="text-lg leading-none">+</span>
                <span className="hidden sm:inline">ثبت آگهی جدید</span>
                <span className="sm:hidden">ثبت آگهی</span>
              </Link>
              <Link
                href="/"
                aria-label="بازگشت به سایت"
                className="inline-flex items-center justify-center gap-2 max-sm:w-10 max-sm:h-10 sm:px-3.5 sm:py-2 max-sm:rounded-xl sm:rounded-full border border-[var(--line)] bg-[var(--paper)] text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)] hover:bg-white transition-colors whitespace-nowrap"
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
            {tab === "dashboard" && <DashboardView onGoto={goto} />}
            {tab === "listings" && <ListingsView />}
            {tab === "serverListings" && <PanelServerListings />}
            {tab === "favorites" && <FavoritesView />}
            {tab === "messages" && (
              <div className="flex-1 min-h-0 max-h-[calc(100dvh-7.5rem)] max-sm:max-h-none rounded-2xl border border-[var(--line)] overflow-hidden shadow-sm bg-[var(--card)]">
                <MessagesView />
              </div>
            )}
            {tab === "order" && <OrderFromEmiratesView phone={phone} />}
            {tab === "notifications" && <NotificationsView />}
            {tab === "profile" && (
              <AccountView
                identity={user}
                profileSlot={accountProfile}
                onLogout={handleLogout}
              />
            )}
          </div>
        </div>
      </div>

      {/* اعلان‌های شناور هنگام ورود — سمت چپ */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 left-4 z-[85] flex flex-col gap-2.5 w-[min(100%-2rem,340px)] pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex gap-3 items-start bg-white border border-[var(--line)] rounded-2xl shadow-[0_12px_40px_rgba(20,23,28,0.16)] px-4 py-3.5 animate-[slideIn_0.35s_ease-out]"
              style={{
                animation: "panelToastIn 0.35s ease-out",
              }}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  t.kind === "msg"
                    ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                    : t.kind === "ok"
                      ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                      : "bg-[var(--brass-pale)] text-[var(--brass)]"
                }`}
              >
                {t.kind === "msg" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                  </svg>
                ) : t.kind === "ok" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
                  </svg>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-bold text-[var(--text)]">{t.title}</div>
                <div className="text-[12px] text-[var(--muted)] mt-0.5 leading-relaxed">
                  {t.desc}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    dismissToast(t.id);
                    if (t.kind === "msg") goto("messages");
                    else goto("notifications");
                  }}
                  className="mt-1.5 text-[12px] font-semibold text-[var(--green)] hover:underline"
                >
                  مشاهده
                </button>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-[var(--muted)] hover:text-[var(--text)] text-lg leading-none shrink-0"
                aria-label="بستن"
              >
                ×
              </button>
            </div>
          ))}
          <style>{`
            @keyframes panelToastIn {
              from { opacity: 0; transform: translateX(-16px); }
              to { opacity: 1; transform: translateX(0); }
            }
          `}</style>
        </div>
      )}

      {/* تأیید خروج از حساب */}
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
                آیا مطمئن هستید که می‌خواهید از حساب کاربری خارج شوید؟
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
            active
              ? "bg-white/20 text-white"
              : "bg-[var(--brass)] text-white"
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
          <path d="M3 7h18M3 12h18M3 17h10" />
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
    case "user":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
        </svg>
      );
    case "order":
      return (
        <svg {...props}>
          <path d="M3 7h18M5 7l2-4h10l2 4M6 7v11a2 2 0 002 2h8a2 2 0 002-2V7" />
          <path d="M9 11v4M15 11v4" />
        </svg>
      );
    case "server":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="7" rx="1.5" />
          <rect x="3" y="14" width="18" height="7" rx="1.5" />
          <path d="M6.5 6.5h.01M6.5 17.5h.01" />
        </svg>
      );
    case "eye":
      return (
        <svg {...props}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    default:
      return null;
  }
}

function IconLogout() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

/* ========== آگهی‌های واقعی پنل (getMyListings) ========== */

/** ردیف نمایش آگهی در پنل (از داده واقعی getMyListings) */
type PanelListingRow = {
  id: string;
  status: string;
  brand: string;
  title: string;
  price: string;
  year: string;
  km: string;
  loc: string;
  views: string;
  favs: string;
  msgs: string;
  images: string[];
  premium?: boolean;
  vip?: boolean;
};

function formatFaGrouped(n: number): string {
  if (!Number.isFinite(n)) return toFa(0);
  return toFa(Math.round(n).toLocaleString("en-US").replace(/,/g, "٬"));
}

function mapMyListingToRow(l: StoredListing & {
  status?: string;
  title?: string;
  zoneId?: string;
  images?: string[];
  trim?: string;
  priceCurrency?: string;
}): PanelListingRow {
  // StoredListing از panelStore؛ فیلدهای اضافه از MyListing
  const anyL = l as StoredListing & {
    status?: string;
    title?: string;
    trim?: string;
    priceCurrency?: string;
  };
  const status = anyL.status || "active";
  const priceStr =
    anyL.priceCurrency === "negotiable" || !anyL.price
      ? "توافقی"
      : formatFaGrouped(Number(anyL.price) || 0);
  const images = Array.isArray(anyL.images)
    ? anyL.images.filter(Boolean)
    : [];
  return {
    id: anyL.id,
    status,
    brand: `${anyL.brand} ${anyL.model}`.trim(),
    title: (anyL.title || anyL.trim || "").trim() || anyL.model,
    price: priceStr,
    year: toFa(anyL.year),
    km: formatFaGrouped(Number(anyL.km) || 0),
    loc: anyL.cityLabel || "",
    views: "0",
    favs: "0",
    msgs: "0",
    images,
    premium: !!anyL.premium,
    vip: !!anyL.vip,
  };
}

function loadPanelListingRows(): PanelListingRow[] {
  return getMyListings().map((l) =>
    mapMyListingToRow(l as unknown as StoredListing & { status?: string; title?: string; trim?: string; priceCurrency?: string })
  );
}

const statusLabel: Record<string, string> = {
  active: "فعال",
  pending: "در انتظار تایید",
  expired: "منقضی‌شده",
  draft: "پیش‌نویس",
};

/* ========== VIEWS ========== */

function parseFaInt(s: string | number): number {
  const n = Number(
    String(s)
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[^\d]/g, "")
  );
  return Number.isFinite(n) ? n : 0;
}

function sumListingViews(): number {
  // فقط بازدید آگهی‌های خود کاربر — نه کل سایت
  const stored = getAllViews();
  const mine = getMyListings();
  let total = 0;
  for (const l of mine) {
    total += stored[l.id] || 0;
  }
  return total;
}

function sumListingMessages(): number {
  // فقط گفتگوهای مرتبط با کاربر فعلی
  return getActiveConversations().reduce((s, c) => s + (c.messages?.length || 0), 0);
}

export function DashboardView({ onGoto }: { onGoto: (t: Tab) => void }) {
  const [stats, setStats] = useState({
    active: 0,
    views: 0,
    msgs: 0,
    unread: 0,
    favs: 0,
    viewDelta: 0,
    msgDelta: 0,
  });
  const [recentRows, setRecentRows] = useState<PanelListingRow[]>([]);

  useEffect(() => {
    let viewDelta = 0;
    let msgDelta = 0;
    let inited = false;

    const compute = () => {
      const views = sumListingViews();
      const msgs = sumListingMessages();
      const unread = totalUnreadMessages();
      const favs = getFavorites().length;
      const active = getMyListings().filter((l) => l.status === "active").length;
      setRecentRows(loadPanelListingRows().slice(0, 2));

      if (!inited) {
        try {
          const prevV = sessionStorage.getItem("freezzle_stat_views");
          const prevM = sessionStorage.getItem("freezzle_stat_msgs");
          if (prevV !== null) viewDelta = views - Number(prevV);
          if (prevM !== null) msgDelta = msgs - Number(prevM);
          sessionStorage.setItem("freezzle_stat_views", String(views));
          sessionStorage.setItem("freezzle_stat_msgs", String(msgs));
        } catch {
          /* ignore */
        }
        inited = true;
      }

      setStats({
        active,
        views,
        msgs,
        unread,
        favs,
        viewDelta,
        msgDelta,
      });
    };

    compute();
    return subscribeStore(compute);
  }, []);

  const viewTrend =
    stats.viewDelta > 0
      ? `+${toFa(stats.viewDelta)}`
      : stats.viewDelta < 0
        ? toFa(stats.viewDelta)
        : undefined;
  const msgTrend =
    stats.msgDelta > 0
      ? `+${toFa(stats.msgDelta)}`
      : stats.unread > 0
        ? `+${toFa(stats.unread)}`
        : stats.msgDelta < 0
          ? toFa(stats.msgDelta)
          : undefined;

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
        <StatCardPro
          label="آگهی فعال"
          value={stats.active}
          color="green"
          icon="list"
        />
        <StatCardPro
          label="بازدید کل"
          value={stats.views}
          trend={viewTrend}
          trendUp={stats.viewDelta >= 0}
          trendLabel="از آخرین ورود"
          color="brass"
          icon="eye"
        />
        <StatCardPro
          label="پیام‌ها"
          value={stats.msgs}
          trend={msgTrend}
          trendUp={(stats.msgDelta || stats.unread) >= 0}
          trendLabel={stats.unread > 0 ? "خوانده‌نشده" : "از آخرین ورود"}
          color="green"
          icon="chat"
        />
        <StatCardPro
          label="علاقه‌مندی"
          value={stats.favs}
          color="brass"
          icon="heart"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-4 mb-6">
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[15px] font-bold">آخرین آگهی‌ها</h2>
            <button
              onClick={() => onGoto("listings")}
              className="text-[12.5px] font-semibold text-[var(--green)] hover:underline"
            >
              مشاهده همه
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {recentRows.length ? (
              recentRows.map((l) => (
                <ListingRow key={l.id} item={l} compact />
              ))
            ) : (
              <div className="text-[13px] text-[var(--muted)] py-3 text-center">
                هنوز آگهی ثبت نکرده‌اید
              </div>
            )}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[15px] font-bold">آخرین پیام‌ها</h2>
            <button
              onClick={() => onGoto("messages")}
              className="text-[12.5px] font-semibold text-[var(--green)] hover:underline"
            >
              مشاهده همه
            </button>
          </div>
          <DashboardMessages onGoto={onGoto} />
        </div>
      </div>
    </div>
  );
}

function DashboardMessages({ onGoto }: { onGoto: (t: Tab) => void }) {
  const [rows, setRows] = useState<Conversation[]>([]);

  useEffect(() => {
    const sync = () => setRows(getActiveConversations().slice(0, 5));
    sync();
    return subscribeStore(sync);
  }, []);

  if (rows.length === 0) {
    return (
      <div className="text-[13px] text-[var(--muted)] py-4 text-center">
        هنوز پیامی ندارید. از صفحه آگهی چت را شروع کنید.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {rows.map((m, i) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onGoto("messages")}
          className={`w-full flex gap-2.5 p-2.5 rounded-lg text-right transition-colors cursor-pointer ${
            m.unread > 0
              ? "bg-[var(--green-pale)]/40 hover:bg-[var(--green-pale)]/70"
              : "hover:bg-[var(--paper)]"
          }`}
        >
          <div className="w-9 h-9 rounded-full bg-[var(--steel)] text-white flex items-center justify-center text-xs font-bold shrink-0">
            {m.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2 items-center">
              <span className="text-[13px] font-bold truncate">{m.name}</span>
              <span
                className={`text-[10.5px] shrink-0 ${
                  m.unread > 0
                    ? "text-[var(--green-text)] font-semibold"
                    : "text-[var(--muted)]"
                }`}
              >
                {m.time}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <div
                className={`text-[12px] truncate flex-1 ${
                  m.unread > 0
                    ? "text-[var(--text)] font-semibold"
                    : "text-[var(--muted)]"
                }`}
              >
                {m.last}
              </div>
              {m.unread > 0 && (
                <span className="min-w-[20px] h-[20px] rounded-full bg-[var(--green-text)] text-white text-[11px] font-bold flex items-center justify-center px-1.5 shrink-0">
                  {toFa(m.unread)}
                </span>
              )}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

/**
 * P5-C1 — «آگهی‌های من» is now the server-backed workspace.
 *
 * The server list is the primary section and the only source of listing status.
 * Legacy browser-local records are demoted to a separate read-only section that
 * this phase never merges into the server list, its filters or its counts.
 */
function ListingsView() {
  return (
    <div className="flex flex-col gap-5">
      <PanelServerListings />
      <PanelLegacyListings />
    </div>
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

function ListingRowStats({
  item,
}: {
  item: PanelListingRow;
}) {
  const [views, setViews] = useState(
    () => parseFaInt(item.views) + getViews(item.id)
  );
  const [msgs, setMsgs] = useState(
    () =>
      getConversations()
        .filter((c) => c.listingId === item.id)
        .reduce((s, c) => s + (c.messages?.length || 0), 0) || parseFaInt(item.msgs)
  );
  const [favs, setFavs] = useState(() => parseFaInt(item.favs));

  useEffect(() => {
    const sync = () => {
      setViews(parseFaInt(item.views) + getViews(item.id));
      const fromStore = getConversations()
        .filter((c) => c.listingId === item.id)
        .reduce((s, c) => s + (c.messages?.length || 0), 0);
      setMsgs(fromStore > 0 ? fromStore : parseFaInt(item.msgs));
      setFavs(
        parseFaInt(item.favs) +
          (getFavorites().some((f) => f.id === item.id) ? 0 : 0)
      );
    };
    sync();
    return subscribeStore(sync);
  }, [item.id, item.views, item.msgs, item.favs]);

  return (
    <div className="flex items-center gap-3 text-[12.5px] text-[var(--muted)]">
      <span>{toFa(views)} بازدید</span>
      <span>{toFa(favs)} علاقه‌مندی</span>
      <span>{toFa(msgs)} پیام</span>
    </div>
  );
}

/** تعرفه‌های انتشار — هم‌تراز با NewListingWizard */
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

function currentPromoteTier(item: PanelListingRow): keyof typeof PROMOTE_PACKS {
  if (item.vip) return "diamond";
  if (item.premium) return "gold";
  const full = getMyListingById(item.id);
  if (full?.publishPack === "diamond" || full?.vip) return "diamond";
  if (full?.publishPack === "gold" || full?.premium) return "gold";
  if (full?.publishPack === "silver") return "silver";
  return "silver";
}

function ListingRow({
  item,
  compact,
}: {
  item: PanelListingRow;
  compact?: boolean;
}) {
  const router = useRouter();
  const [showPromote, setShowPromote] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const onDelete = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowDeleteConfirm(true);
  };

  const confirmDelete = () => {
    deleteMyListing(item.id);
    setShowDeleteConfirm(false);
  };

  /**
   * ارتقا فقط با پرداخت اختلاف قیمت پلن فعلی تا پلن هدف
   * کاربر نمی‌تواند رایگان بین پلن‌ها جابه‌جا شود
   */
  const applyPromote = (target: "gold" | "diamond") => {
    if (item.status !== "active") {
      window.alert("فقط آگهی‌های فعال قابل ارتقا هستند.");
      return;
    }
    const fromKey = currentPromoteTier(item);
    const from = PROMOTE_PACKS[fromKey];
    const to = PROMOTE_PACKS[target];
    if (to.level <= from.level) {
      window.alert(
        target === "diamond"
          ? "این آگهی همین حالا در بالاترین سطح (VIP) است."
          : "این آگهی از قبل در سطح ویژه یا بالاتر است."
      );
      return;
    }
    const diff = Math.max(0, to.price - from.price);
    const diffFa = toFa(diff.toLocaleString("en-US"));
    const okPay = window.confirm(
      `ارتقا از «${from.name}» به «${to.name}»\n\n` +
        `مبلغ قابل پرداخت (اختلاف پلن): ${diffFa} تومان\n\n` +
        `آیا پرداخت را تأیید می‌کنید؟`
    );
    if (!okPay) return;

    setPromoting(true);
    try {
      const level = target === "diamond" ? "vip" : "premium";
      let ok = promoteMyListing(item.id, level);
      if (!ok) {
        const full = getMyListingById(item.id);
        if (full && full.status === "active") {
          const packFields = initialPackFields(target);
          const ttlDays = target === "diamond" ? 60 : 45;
          const patched = updateMyListing(item.id, {
            ...packFields,
            publishPackName: to.name,
            expiresAt: new Date(
              Date.now() + ttlDays * 24 * 60 * 60 * 1000
            ).toISOString(),
          });
          ok = !!patched;
        }
      }
      if (ok) {
        setShowPromote(false);
        window.alert(
          `ارتقا انجام شد.\nمبلغ پرداخت‌شده: ${diffFa} تومان\nسطح جدید: ${to.name}`
        );
      } else {
        window.alert(
          "ارتقا انجام نشد. مطمئن شوید آگهی فعال است و دوباره تلاش کنید."
        );
      }
    } finally {
      setPromoting(false);
    }
  };

  const onPromote = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (item.vip || currentPromoteTier(item) === "diamond") {
      window.alert("این آگهی همین حالا در بالاترین سطح (VIP) است.");
      return;
    }
    setShowPromote(true);
  };

  const onRenew = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = renewMyListing(item.id);
    if (!ok) {
      window.alert("تمدید انجام نشد. دوباره تلاش کنید.");
    }
  };

  const onEdit = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const full = getMyListingById(item.id);
      if (full) {
        sessionStorage.setItem("freezzle_edit_listing", JSON.stringify(full));
      }
    } catch {
      /* ignore */
    }
    router.push(`/panel/new?edit=${encodeURIComponent(item.id)}`);
  };

  const carHref = `/car/${item.id}?from=panel`;
  const isNegotiable = item.price === "توافقی";
  /** فقط موبایل: عدد خیلی بلند → فونت کوچک‌تر؛ دسکتاپ همیشه یکسان */
  const priceDigitCount = isNegotiable ? 0 : String(parseFaInt(item.price)).length;
  const priceMobileSize =
    priceDigitCount >= 15
      ? "text-[12px]"
      : priceDigitCount >= 12
        ? "text-[13.5px]"
        : priceDigitCount >= 10
          ? "text-[15px]"
          : "text-[17px]";

  return (
    <div
      className={`bg-[var(--card)] border border-[var(--line)] overflow-hidden flex flex-col sm:flex-row sm:items-stretch hover:shadow-[0_8px_24px_rgba(20,23,28,0.08)] transition-shadow group/card ${
        compact ? "rounded-xl" : "rounded-2xl"
      }`}
    >
      <Link
        href={carHref}
        className={`shrink-0 block ${
          compact
            ? "sm:w-[180px] md:w-[200px]"
            : "sm:w-[260px] md:w-[300px]"
        }`}
      >
        <SwipeCarousel
          images={item.images}
          className={
            compact
              ? "w-full aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[140px] md:min-h-[152px]"
              : "w-full aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[200px] md:min-h-[220px]"
          }
        >
            <span
              className={`absolute top-2 start-2 z-10 font-bold rounded-md text-white shadow-sm ${
                compact
                  ? "text-[10px] px-2 py-0.5"
                  : "text-[10.5px] px-2.5 py-1 top-2.5 start-2.5"
              } ${
                item.status === "active"
                  ? "bg-[var(--green-text)]"
                  : item.status === "pending"
                    ? "bg-[var(--brass)]"
                    : item.status === "expired"
                      ? "bg-[var(--red-text)]"
                      : "bg-black/70"
              }`}
            >
              {statusLabel[item.status] || item.status}
            </span>
        </SwipeCarousel>
      </Link>
      <div
        className={`flex-1 min-w-0 flex flex-col ${
          compact ? "p-3.5 gap-2" : "p-4 sm:p-5 gap-2.5"
        }`}
      >
        <Link href={carHref} className="min-w-0 block hover:opacity-90">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`font-bold text-[var(--text)] leading-snug truncate ${
                compact ? "text-[14px] sm:text-[15px]" : "text-[15px] sm:text-[16px]"
              }`}
            >
              {item.brand}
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
            <p
              className={`text-[var(--muted)] mt-0.5 truncate ${
                compact ? "text-[12.5px]" : "text-[13px]"
              }`}
            >
              {item.title}
            </p>
          ) : null}
        </Link>

        <div
          className={`flex flex-wrap items-center text-[var(--muted)] ${
            compact
              ? "gap-x-3 gap-y-1 text-[12.5px]"
              : "gap-x-3.5 gap-y-1.5 text-[13px]"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <svg width={compact ? 13 : 14} height={compact ? 13 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            {item.year}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width={compact ? 13 : 14} height={compact ? 13 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {item.km} کیلومتر
          </span>
          {item.loc ? (
            <span className="inline-flex items-center gap-1.5">
              <svg width={compact ? 13 : 14} height={compact ? 13 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-65 shrink-0" aria-hidden>
                <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              {item.loc}
            </span>
          ) : null}
        </div>

        {!compact && <ListingRowStats item={item} />}

        <div
          className={`mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/70 ${
            compact ? "pt-2" : "pt-2 gap-3"
          }`}
        >
          <div className="min-w-0">
            {isNegotiable ? (
              <span
                className={`font-extrabold text-[var(--text)] ${
                  compact ? "text-[15px]" : "text-[17px]"
                }`}
              >
                توافقی
              </span>
            ) : (
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-extrabold text-[var(--text)] tabular-nums ${
                    compact ? "text-[15px]" : `${priceMobileSize} sm:text-[18px] whitespace-nowrap`
                  }`}
                >
                  {item.price}
                </span>
                <span
                  className={`font-medium text-[var(--muted)] ${
                    compact ? "text-[11.5px]" : "text-[11px] sm:text-[12px] shrink-0"
                  }`}
                >
                  تومان
                </span>
              </div>
            )}
          </div>
          {!compact && (
            <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
              <button
                type="button"
                onClick={onEdit}
                className="max-sm:flex-1 max-sm:text-center px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-white border border-[var(--line)] text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors"
              >
                ویرایش
              </button>
              {item.status === "active" && !item.vip && (
                <button
                  type="button"
                  onClick={onPromote}
                  className="max-sm:flex-[1.8] max-sm:whitespace-nowrap max-sm:text-center px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-[var(--brass-pale)] border border-[var(--brass-light)] text-[var(--brass)] hover:opacity-90 transition-opacity"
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
                  className="max-sm:flex-1 max-sm:text-center px-3.5 py-2 rounded-lg text-[12.5px] font-semibold bg-[var(--brass-pale)] border border-[var(--brass-light)] text-[var(--brass)] hover:opacity-90"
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
                className="max-sm:flex-1 max-sm:text-center px-3.5 py-2 rounded-lg text-[12.5px] font-semibold text-[var(--red-text)] border border-[var(--line)] hover:border-[var(--red-text)] hover:bg-[var(--red-pale)] transition-colors"
              >
                حذف
              </button>
            </div>
          )}
        </div>
      </div>

      {/* مودال تأیید حذف */}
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
                <span className="font-semibold text-[var(--text)]">
                  {item.brand}
                </span>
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

      {/* مودال ارتقا آگهی */}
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
                {item.brand} — فقط اختلاف قیمت پلن فعلی تا پلن بالاتر از شما گرفته می‌شود.
              </p>
              {(() => {
                const from = PROMOTE_PACKS[currentPromoteTier(item)];
                return (
                  <p className="text-[12px] font-semibold text-[var(--text)] mt-2">
                    پلن فعلی: {from.name}{" "}
                    <span className="text-[var(--muted)] font-medium">
                      ({toFa(from.price.toLocaleString("en-US"))} تومان)
                    </span>
                  </p>
                );
              })()}
            </div>
            <div className="p-4 space-y-3">
              {(() => {
                const from = PROMOTE_PACKS[currentPromoteTier(item)];
                const goldDiff = Math.max(0, PROMOTE_PACKS.gold.price - from.price);
                const diamondDiff = Math.max(0, PROMOTE_PACKS.diamond.price - from.price);
                const canGold = from.level < PROMOTE_PACKS.gold.level;
                const canDiamond = from.level < PROMOTE_PACKS.diamond.level;
                return (
                  <>
                    {canGold && (
                      <button
                        type="button"
                        disabled={promoting}
                        onClick={() => applyPromote("gold")}
                        className="w-full text-right rounded-xl border border-[var(--brass)]/40 bg-[var(--brass-pale)] px-4 py-3.5 hover:border-[var(--brass)] transition-colors disabled:opacity-60"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[14px] font-bold text-[var(--text)]">
                            ویژه (حرفه‌ای)
                          </span>
                          <span className="text-[13px] font-bold text-[var(--brass)] tabular-nums">
                            {toFa(goldDiff.toLocaleString("en-US"))} تومان
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--muted)] mt-1.5 leading-6">
                          اختلاف تا پلن حرفه‌ای · برچسب ویژه · اولویت در نتایج
                        </p>
                      </button>
                    )}
                    {canDiamond && (
                      <button
                        type="button"
                        disabled={promoting}
                        onClick={() => applyPromote("diamond")}
                        className="w-full text-right rounded-xl border border-sky-200 bg-[#f0f7fb] px-4 py-3.5 hover:border-sky-400 transition-colors disabled:opacity-60"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[14px] font-bold text-[var(--text)]">
                            VIP (پرمیوم)
                          </span>
                          <span className="text-[13px] font-bold text-sky-700 tabular-nums">
                            {toFa(diamondDiff.toLocaleString("en-US"))} تومان
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--muted)] mt-1.5 leading-6">
                          اختلاف تا پلن پرمیوم · برچسب VIP · بالاترین اولویت
                        </p>
                      </button>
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
                {promoting ? "در حال پرداخت و ارتقا..." : "انصراف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function FavoritesView() {
  const [favs, setFavs] = useState<StoredListing[]>([]);

  useEffect(() => {
    const sync = () => setFavs(getFavorites());
    sync();
    return subscribeStore(sync);
  }, []);

  const removeFav = (id: string) => {
    removeFavorite(id);
    setFavs(getFavorites());
  };

  if (favs.length === 0) {
    return (
      <div className="py-16 text-center text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-[14px] text-sm space-y-2">
        <div>هنوز آگهی‌ای ذخیره نکرده‌اید</div>
        <Link href="/" className="text-[var(--green)] font-semibold hover:underline">
          مشاهده آگهی‌ها
        </Link>
      </div>
    );
  }

  const fmtPrice = (n: number) =>
    toFa(n.toLocaleString("en-US").replace(/,/g, "٬"));

  /**
   * Favorites open the page of their own source: local rows keep
   * `/car/[id]?from=panel` (unchanged), public API rows open
   * `/car/<slug>?from=favorites` so their back link returns to this tab.
   * A row with neither gets no href at all (never a dead "#").
   */
  const rows = favs.map((f) => ({
    ...f,
    href: detailRouteFor(f, { from: "panel", origin: "favorites" })?.href ?? null,
  }));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {rows.map((f) => (
        <div
          key={f.id}
          className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden hover:shadow-[0_8px_24px_rgba(20,23,28,0.08)] transition-shadow"
        >
          <FavoriteLink href={f.href} className="block">
            <SwipeCarousel
              images={f.images}
              className="w-full aspect-[4/3]"
            >
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeFav(f.id);
                  }}
                  className="absolute top-3 end-3 z-20 w-8 h-8 rounded-full bg-[var(--brass-pale)] border border-[var(--brass-light)]/40 flex items-center justify-center text-[var(--brass)] shadow-sm hover:bg-[var(--brass)] hover:text-white hover:scale-105 transition-all"
                  aria-label="حذف از علاقه‌مندی"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2">
                    <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
                  </svg>
                </button>
            </SwipeCarousel>
          </FavoriteLink>
          <div className="p-4">
            <FavoriteLink
              href={f.href}
              className="block"
              linkClassName="block hover:opacity-90"
            >
              <div className="text-[14px] font-semibold text-[var(--text)] truncate leading-snug">
                {f.brand} {f.model}
              </div>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 mt-2 text-[12.5px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path d="M3 10h18M8 3v4M16 3v4" />
                  </svg>
                  {toFa(f.year)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                    <path d="M4 15a8 8 0 1 1 16 0" />
                    <path d="M12 15l3-4" />
                  </svg>
                  {f.kmKnown === false
                    ? "کارکرد نامشخص"
                    : `${toFa(f.km.toLocaleString("en-US").replace(/,/g, "٬"))} کیلومتر`}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                    <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
                    <circle cx="12" cy="10" r="2.5" />
                  </svg>
                  {f.cityLabel}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-1.5">
                <span className="text-[18px] md:text-[19px] font-bold tracking-tight text-[var(--text)] leading-none">
                  {f.priceLabel ? toFa(f.priceLabel) : fmtPrice(f.price)}
                </span>
                <span className="text-[12.5px] font-medium text-[var(--muted)]">
                  {f.priceCurrencyLabel ?? "تومان"}
                </span>
              </div>
            </FavoriteLink>
            <button
              type="button"
              onClick={() => removeFav(f.id)}
              className="mt-3 w-full py-2 rounded-lg text-[12.5px] font-semibold text-[var(--red-text)] border border-[var(--line)] hover:border-[var(--red-text)] hover:bg-[var(--red-pale)] transition-colors"
            >
              حذف از علاقه‌مندی‌ها
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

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
                if (confirm(`آیا «${name}» مسدود شود؟ دیگر نمی‌تواند به شما پیام دهد.`)) {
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
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border cursor-pointer text-[13px] ${
                      reason === r
                        ? "border-[var(--green)] bg-[var(--green-pale)]"
                        : "border-[var(--line)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      checked={reason === r}
                      onChange={() => setReason(r)}
                      className="accent-[var(--green)]"
                    />
                    {r}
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
                  alert("گزارش ثبت شد");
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
  const [input, setInput] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  /** mine = آگهی‌های من (فروشنده) | others = آگهی‌های دیگران (خریدار) */
  const [filter, setFilter] = useState<"mine" | "others">("mine");
  const colors = ["var(--green)", "var(--brass)", "#2F6FD1", "#8A5FC0"];
  const searchParamsMsg = useSearchParams();
  /** فقط موبایل: بعد از برگشت از «مشاهده آگهی» همان گفتگو باز شود */
  const restoreConvRef = useRef<string | null>(
    typeof window !== "undefined" && window.innerWidth < 768
      ? searchParamsMsg.get("conv")
      : null
  );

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
          setFilter(isMineConvo(match) ? "mine" : "others");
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

  const myListingIds = new Set(getMyListings().map((l) => l.id));

  const isMineConvo = (c: Conversation) => {
    // فقط اگر آگهی واقعاً مال کاربر فعلی باشد (نه هر id که با my- شروع شود)
    if (myListingIds.has(c.listingId)) return true;
    // شبیه‌سازی ورودی فقط وقتی آگهی در لیست من است
    if (c.id.startsWith("buyer-") && myListingIds.has(c.listingId)) return true;
    return false;
  };

  /** فروشنده → نام خریدار | خریدار → نام فروشنده */
  const peerName = (c: Conversation) =>
    isMineConvo(c) ? c.name : (c.sellerName || c.name);

  const filtered = convos.filter((c) =>
    filter === "mine" ? isMineConvo(c) : !isMineConvo(c)
  );

  const current = filtered.find((c) => c.id === activeId) ?? filtered[0];
  const currentIndex = current ? filtered.findIndex((c) => c.id === current.id) : -1;

  const mineCount = convos.filter(isMineConvo).length;
  const othersCount = convos.length - mineCount;
  const mineUnread = convos.filter((c) => isMineConvo(c)).reduce((s, c) => s + (c.unread || 0), 0);
  const othersUnread = convos.filter((c) => !isMineConvo(c)).reduce((s, c) => s + (c.unread || 0), 0);

  const openChat = (id: string) => {
    setActiveId(id);
    setMobileChatOpen(true);
    openConversation(id);
    setConvos(getActiveConversations());
  };

  const send = () => {
    const text = input.trim();
    if (!text || !current) return;
    sendConversationMessage(current.id, text);
    setConvos(getActiveConversations());
    setInput("");
    const convId = current.id;
    setTimeout(() => {
      markMessagesReadBySeller(convId);
      setConvos(getActiveConversations());
    }, 2500);
  };

  const emptyLabel =
    filter === "mine"
      ? "هنوز خریداری برای آگهی‌های شما پیام نداده است."
      : "هنوز با فروشنده‌ای گفتگو نکرده‌اید.";
  const emptyHint =
    filter === "mine"
      ? "وقتی کسی روی آگهی شما «چت» بزند، اینجا نمایش داده می‌شود."
      : "از صفحه آگهی دکمه «چت» را بزنید تا گفتگو اینجا بیاید.";

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[var(--card)]">
      {/* فیلتر نقش — شمارنده = پیام‌های خوانده‌نشده؛ تب غیرفعال پررنگ‌تر */}
      <div className="shrink-0 px-3 pt-3 pb-2 border-b border-[var(--line)] bg-white">
        <div className="flex p-1 rounded-xl bg-[var(--paper)] gap-1">
          <button
            type="button"
            onClick={() => {
              setFilter("mine");
              setActiveId(null);
              setMobileChatOpen(false);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-bold transition-colors ${
              filter === "mine"
                ? "bg-[var(--green-pale)] text-[var(--green-text)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            آگهی‌های من
            {mineUnread > 0 && (
              <span
                className={`text-[11px] font-extrabold min-w-[20px] h-[20px] px-1.5 rounded-full flex items-center justify-center text-white shadow-sm ${
                  filter === "mine"
                    ? "bg-[var(--green)] opacity-80"
                    : "bg-[var(--green)] ring-2 ring-[var(--green)]/30 scale-105"
                }`}
              >
                {toFa(mineUnread)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter("others");
              setActiveId(null);
              setMobileChatOpen(false);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-bold transition-colors ${
              filter === "others"
                ? "bg-[var(--red-pale)] text-[var(--red-text)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            آگهی‌های دیگران
            {othersUnread > 0 && (
              <span
                className={`text-[11px] font-extrabold min-w-[20px] h-[20px] px-1.5 rounded-full flex items-center justify-center text-white shadow-sm ${
                  filter === "others"
                    ? "bg-[var(--red-text)] opacity-80"
                    : "bg-[var(--red-text)] ring-2 ring-[var(--red-text)]/35 scale-105"
                }`}
              >
                {toFa(othersUnread)}
              </span>
            )}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center text-center p-8 text-[var(--muted)] text-sm gap-2">
          <div className="text-[15px] font-semibold text-[var(--text)]">{emptyLabel}</div>
          <p className="max-w-xs leading-relaxed">{emptyHint}</p>
          <Link href="/" className="text-[var(--green)] font-semibold hover:underline mt-2">
            رفتن به آگهی‌ها
          </Link>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <div
            className={`w-full md:w-[300px] shrink-0 border-e border-[var(--line)] overflow-y-auto bg-white min-h-0 h-full ${
              mobileChatOpen ? "max-md:hidden" : ""
            }`}
          >
            {filtered.map((c, i) => {
              const mine = isMineConvo(c);
              const selected = current?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openChat(c.id)}
                  className={`w-full flex gap-3 px-4 py-3 border-b border-[var(--line)] text-right transition-colors ${
                    selected ? "bg-[#f0f2f5]" : "hover:bg-[#f5f6f6]"
                  }`}
                >
                  <div
                    className="w-11 h-11 rounded-full text-white flex items-center justify-center text-sm font-bold shrink-0"
                    style={{ background: colors[i % colors.length] }}
                  >
                    {peerName(c).charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between gap-2 items-center">
                      <span className="text-[14px] font-semibold truncate text-[var(--text)]">
                        {peerName(c)}
                      </span>
                      <span
                        className={`text-[11px] shrink-0 ${
                          c.unread > 0
                            ? mine
                              ? "text-[var(--green-text)] font-semibold"
                              : "text-[var(--red-text)] font-semibold"
                            : "text-[var(--muted)]"
                        }`}
                      >
                        {c.time}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div
                        className={`text-[13px] truncate flex-1 ${
                          c.unread > 0
                            ? "text-[var(--text)] font-medium"
                            : "text-[var(--muted)]"
                        }`}
                      >
                        {c.last}
                      </div>
                      {c.unread > 0 && !selected && (
                        <span
                          className={`min-w-[20px] h-[20px] rounded-full text-white text-[11px] font-bold flex items-center justify-center px-1.5 shrink-0 ${
                            mine ? "bg-[var(--green-text)]" : "bg-[var(--red-text)]"
                          }`}
                        >
                          {toFa(c.unread)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded max-sm:leading-none max-sm:pt-[4px] max-sm:pb-[2px] ${
                          mine
                            ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                            : "bg-[var(--red-pale)] text-[var(--red-text)]"
                        }`}
                      >
                        {mine ? "فروش" : "خرید"}
                      </span>
                      <span className="text-[11px] text-[var(--muted)] truncate font-medium">
                        {c.car}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {current && (
            <div
              className={`flex flex-col min-w-0 min-h-0 flex-1 ${
                mobileChatOpen ? "" : "max-md:hidden"
              }`}
            >
              <div className="px-3 md:px-4 py-2.5 border-b border-[var(--line)] bg-[var(--card)] flex items-center gap-2.5 md:gap-3 max-sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  className="md:hidden w-9 h-9 rounded-full border border-[var(--line)] flex items-center justify-center text-[var(--muted)] shrink-0"
                  onClick={() => setMobileChatOpen(false)}
                  aria-label="بازگشت"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
                <div
                  className="w-10 h-10 max-sm:w-8 max-sm:h-8 rounded-full text-white flex items-center justify-center text-sm font-bold shrink-0"
                  style={{
                    background: colors[(currentIndex >= 0 ? currentIndex : 0) % colors.length],
                  }}
                >
                  {peerName(current).charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[14.5px] truncate text-[var(--text)] flex items-center gap-2">
                    <span className="truncate">{peerName(current)}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded max-sm:leading-none max-sm:pt-[4px] max-sm:pb-[2px] ${
                        isMineConvo(current)
                          ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                          : "bg-[var(--red-pale)] text-[var(--red-text)]"
                      }`}
                    >
                      {isMineConvo(current) ? "فروش" : "خرید"}
                    </span>
                  </div>
                  <div className="text-[12px] max-sm:text-[12.5px] text-[var(--muted)]">{current.car}</div>
                </div>
                <Link
                  href={`/car/${current.listingId}?from=panel&backTab=messages&backConv=${encodeURIComponent(current.id)}`}
                  aria-label="مشاهده آگهی"
                  className="max-sm:inline-flex max-sm:items-center max-sm:justify-center max-sm:w-8 max-sm:h-8 max-sm:shrink-0 max-sm:rounded-full max-sm:border max-sm:border-[var(--line)] max-sm:no-underline sm:block text-[12px] text-[var(--green)] font-semibold hover:underline"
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
                    setConvos(getActiveConversations());
                    setActiveId(null);
                    setMobileChatOpen(false);
                  }}
                />
              </div>

              <div className="flex-1 overflow-y-auto max-md:overflow-x-hidden min-h-0 bg-[#efeae2] px-3 py-3">
                <div className="flex flex-col gap-1.5">
                  {current.messages.map((m, mi) => {
                    // فروشنده (mine): out = من | خریدار (others): in = من
                    const fromMe = isMineConvo(current)
                      ? m.who === "out"
                      : m.who === "in";
                    return (
                    <div
                      key={`${current.id}-${mi}`}
                      className={`flex ${fromMe ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`relative max-w-[75%] md:max-w-[65%] max-sm:max-w-[85%] max-md:[overflow-wrap:anywhere] max-sm:[text-wrap:pretty] px-3.5 py-2 text-[14px] leading-relaxed max-sm:leading-[1.9] shadow-sm ${
                          fromMe
                            ? "bg-[#d9fdd3] text-[var(--text)] rounded-2xl rounded-be-md"
                            : "bg-white text-[var(--text)] rounded-2xl rounded-bs-md"
                        }`}
                      >
                        <span>{m.text}</span>
                        <span className="inline-flex items-center gap-1 ms-2 align-bottom text-[10.5px] text-[var(--muted)] whitespace-nowrap">
                          {m.time}
                          {fromMe && m.status && (
                            <span
                              className="inline-flex items-center"
                              title={m.status === "read" ? "دیده شده" : "ارسال شد"}
                            >
                              <svg width="14" height="11" viewBox="0 0 16 11" fill="none">
                                <path
                                  d="M1 5.5L4.5 9L11 1.5"
                                  stroke="currentColor"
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
                                    stroke="#93c5c0"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              )}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );})}
                </div>
              </div>

              <div className="px-3 py-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[var(--card)] border-t border-[var(--line)] flex gap-2 items-center shrink-0">
                <button
                  type="button"
                  onClick={send}
                  disabled={!input.trim()}
                  className="w-10 h-10 rounded-full bg-[var(--green)] text-white flex items-center justify-center shrink-0 hover:bg-[var(--green-light)] disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                  aria-label="ارسال"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}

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
      <div className="py-16 text-center text-[var(--muted)] bg-[var(--card)] border border-dashed border-[var(--line)] rounded-[14px] text-sm space-y-2">
        <p className="font-semibold text-[var(--text)]">اعلانی وجود ندارد</p>
        <p className="text-[12.5px] max-w-sm mx-auto leading-6">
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

/**
 * P5-C0.1 — «حساب کاربری» has one clear hierarchy.
 *
 * The authenticated account identity (name, email, logout) sits above the
 * backend-backed seller profile (`profileSlot`, mounted by the panel route).
 * The legacy browser-local profile editor is no longer rendered: it duplicated
 * the server profile without being authoritative. Its stored records are left
 * untouched and are never migrated into the server profile — the local
 * `getProfile()` reads that other legacy paths still use stay intact.
 */
export function AccountView({
  identity,
  profileSlot,
  onLogout,
}: {
  identity: { name?: string | null; email?: string | null } | null;
  profileSlot?: ReactNode;
  onLogout: () => Promise<void> | void;
}) {
  const [loggingOut, setLoggingOut] = useState(false);
  const title = identity?.name ?? identity?.email ?? "";

  return (
    <div className="flex flex-col gap-5" data-account-view>
      <section
        aria-label="اطلاعات حساب"
        data-account-identity
        className="rounded-[14px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[11px] font-bold text-[var(--muted)]">اطلاعات حساب</h2>
            <p className="mt-1.5 text-[14px] font-bold text-[var(--text)] truncate">
              {title}
            </p>
            {identity?.email && (
              <p className="mt-1 text-[11.5px] text-[var(--muted)] truncate" dir="ltr">
                {identity.email}
              </p>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">
              این اطلاعات ورود شما به حساب است و در آگهی‌های عمومی نمایش داده نمی‌شود.
            </p>
          </div>
          <button
            type="button"
            data-action="account-logout"
            disabled={loggingOut}
            onClick={async () => {
              setLoggingOut(true);
              await onLogout();
              setLoggingOut(false);
            }}
            className="shrink-0 rounded-xl border border-[var(--line)] px-3 py-2 text-[12px] font-semibold text-[var(--muted)] hover:text-[var(--red-text)] transition-colors disabled:opacity-60"
          >
            {loggingOut ? "در حال خروج..." : "خروج از حساب"}
          </button>
        </div>
      </section>

      {profileSlot}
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

function OrderFromEmiratesView({ phone }: { phone: string }) {
  return (
    <div className="space-y-4">
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] p-5 max-sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h3 className="text-[15px] font-bold text-[var(--text)]">سفارش‌های من</h3>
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

        <UaeOrdersList phone={phone} hideEmptyCta />

        <div className="mt-6 flex justify-center">
          <Link
            href="/order"
            className="inline-flex items-center justify-center gap-2 min-w-[220px] max-sm:w-full bg-[var(--ink)] text-white font-bold text-[15px] px-8 py-3.5 rounded-xl hover:bg-black transition-colors shadow-sm"
          >
            ثبت سفارش
          </Link>
        </div>
      </div>
    </div>
  );
}

function StatCardPro({
  label,
  value,
  trend,
  trendUp,
  trendLabel,
  color,
  icon,
}: {
  label: string;
  value: number;
  trend?: string;
  trendUp?: boolean;
  trendLabel?: string;
  color: "green" | "brass";
  icon: string;
}) {
  const isGreen = color === "green";
  const hasTrend = Boolean(trend);
  return (
    <div className="relative bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 pb-6 overflow-hidden hover:shadow-[0_8px_24px_rgba(20,23,28,0.08)] transition-shadow flex flex-col items-center text-center min-h-[160px]">
      <div
        className="pointer-events-none absolute -top-8 -end-8 w-28 h-28 rounded-full opacity-[0.07]"
        style={{
          background: isGreen
            ? "radial-gradient(circle, var(--green-text), transparent 70%)"
            : "radial-gradient(circle, var(--brass), transparent 70%)",
        }}
      />
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${
          isGreen
            ? "bg-[var(--green-pale)] text-[var(--green-text)]"
            : "bg-[var(--brass-pale)] text-[var(--brass)]"
        }`}
      >
        <NavIcon name={icon} />
      </div>
      <div className="text-[28px] font-extrabold tracking-tight text-[var(--text)] leading-none tabular-nums">
        {toFa(value.toLocaleString("en-US"))}
      </div>
      <div className="text-[13px] text-[var(--muted)] font-medium mt-2">
        {label}
      </div>
      {hasTrend && (
        <>
          {trendLabel && (
            <span className="absolute bottom-3 left-3 text-[10.5px] text-[var(--muted)] font-medium">
              {trendLabel}
            </span>
          )}
          <span
            className={`absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
              trendUp
                ? "bg-[var(--green-pale)] text-[var(--green-text)]"
                : "bg-[var(--red-pale)] text-[var(--red-text)]"
            }`}
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className={trendUp ? "" : "rotate-180"}
            >
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
            {toFa(trend!)}
          </span>
        </>
      )}
    </div>
  );
}


function ToggleRow({
  label,
  desc,
  defaultOn,
}: {
  label: string;
  desc: string;
  defaultOn: boolean;
}) {
  const [on, setOn] = useState(defaultOn);
  return (
    <div className="flex items-center justify-between py-3 border-b border-[var(--line)] last:border-0">
      <div>
        <div className="text-[13.5px] font-semibold">{label}</div>
        <div className="text-[12px] text-[var(--muted)] mt-0.5">{desc}</div>
      </div>
      <button
        type="button"
        onClick={() => setOn((v) => !v)}
        className={`w-[42px] h-6 rounded-full relative transition-colors shrink-0 ${
          on ? "bg-[var(--green)]" : "bg-[var(--line)]"
        }`}
      >
        <span
          className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white transition-all ${
            on ? "left-[3px]" : "right-[3px]"
          }`}
        />
      </button>
    </div>
  );
}
