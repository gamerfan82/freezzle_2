"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  CarFront,
  Building2,
  Users,
  MessagesSquare,
  Sparkles,
  Flag,
  Image as ImageIcon,
  ListTree,
  Landmark,
  ShoppingBag,
  FileText,
  Scale,
  Bell,
  ShieldCheck,
  Heart,
  ScrollText,
  ClipboardList,
  Search,
  Settings,
  ArrowLeftRight,
  LogOut,
  Menu,
  X,
  Headset,
} from "lucide-react";
import { TAB_LIST, type TabId } from "@/lib/adminConfig";
import { useSession } from "@/components/SessionProvider";
import { pushBackEntry, silentBack, consumeIgnoredPop, runBackHandlers } from "./adminBack";
import { AdminAccessGate } from "./AdminAccessGate";

import DashboardTab from "./tabs/DashboardTab";
import ListingsTab from "./tabs/ListingsTab";
import DealersTab from "./tabs/DealersTab";
import UsersTab from "./tabs/UsersTab";
import ChatsTab from "./tabs/ChatsTab";
import StoriesTab from "./tabs/StoriesTab";
import ReportsTab from "./tabs/ReportsTab";
import BannersTab from "./tabs/BannersTab";
import TaxonomyTab from "./tabs/TaxonomyTab";
import ExchangeTab from "./tabs/ExchangeTab";
import OrdersTab from "./tabs/OrdersTab";
import ContentTab from "./tabs/ContentTab";
import RulesTab from "./tabs/RulesTab";
import LegalTab from "./tabs/LegalTab";
import NotificationsTab from "./tabs/NotificationsTab";
import OtpTab from "./tabs/OtpTab";
import StatsTab from "./tabs/StatsTab";
import AuditTab from "./tabs/AuditTab";
import SeoTab from "./tabs/SeoTab";
import SettingsTab from "./tabs/SettingsTab";
import CompareTab from "./tabs/CompareTab";
import ConsultTab from "./tabs/ConsultTab";

const ICONS: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard size={18} />,
  listings: <CarFront size={18} />,
  dealers: <Building2 size={18} />,
  users: <Users size={18} />,
  chats: <MessagesSquare size={18} />,
  stories: <Sparkles size={18} />,
  reports: <Flag size={18} />,
  banners: <ImageIcon size={18} />,
  taxonomy: <ListTree size={18} />,
  exchange: <Landmark size={18} />,
  orders: <ShoppingBag size={18} />,
  consult: <Headset size={18} />,
  content: <FileText size={18} />,
  compare: <ArrowLeftRight size={18} />,
  rules: <Scale size={18} />,
  legal: <ScrollText size={18} />,
  notifications: <Bell size={18} />,
  otp: <ShieldCheck size={18} />,
  stats: <Heart size={18} />,
  audit: <ClipboardList size={18} />,
  seo: <Search size={18} />,
  settings: <Settings size={18} />,
};

const TAB_COMPONENTS: Record<string, () => ReactNode> = {
  dashboard: () => <DashboardTab />,
  listings: () => <ListingsTab />,
  dealers: () => <DealersTab />,
  users: () => <UsersTab />,
  chats: () => <ChatsTab />,
  stories: () => <StoriesTab />,
  reports: () => <ReportsTab />,
  banners: () => <BannersTab />,
  taxonomy: () => <TaxonomyTab />,
  exchange: () => <ExchangeTab />,
  orders: () => <OrdersTab />,
  consult: () => <ConsultTab />,
  content: () => <ContentTab />,
  compare: () => <CompareTab />,
  rules: () => <RulesTab />,
  legal: () => <LegalTab />,
  notifications: () => <NotificationsTab />,
  otp: () => <OtpTab />,
  stats: () => <StatsTab />,
  audit: () => <AuditTab />,
  seo: () => <SeoTab />,
  settings: () => <SettingsTab />,
};

/**
 * The admin panel keeps its own shell and navigation; only its authentication
 * changed in P4-ADMIN-01. The backend session and ADMIN role decide access.
 */
export default function AdminShell() {
  return (
    <AdminAccessGate>
      <AdminPanel />
    </AdminAccessGate>
  );
}

function AdminPanel() {
  const { user, logout } = useSession();
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const mainRef = useRef<HTMLElement>(null);

  const sidebarRef = useRef(false);
  const tabRef = useRef<TabId>("dashboard");
  const prevTab = useRef<TabId>("dashboard");
  const sidebarPopped = useRef(false);
  sidebarRef.current = sidebarOpen;
  tabRef.current = activeTab;

  // منوی موبایل یک entry تاریخچه می‌گیرد تا Back آن را ببندد
  useEffect(() => {
    if (!sidebarOpen) return;
    pushBackEntry();
    return () => {
      if (!sidebarPopped.current) silentBack();
      sidebarPopped.current = false;
    };
  }, [sidebarOpen]);

  // رفتن از داشبورد به تب دیگر یک entry می‌سازد
  useEffect(() => {
    if (prevTab.current === "dashboard" && activeTab !== "dashboard") pushBackEntry();
    prevTab.current = activeTab;
  }, [activeTab]);

  // Back: منو → مودال/زیرمسیر تب → داشبورد
  useEffect(() => {
    const onPop = () => {
      if (consumeIgnoredPop()) return;
      if (sidebarRef.current) {
        sidebarPopped.current = true;
        setSidebarOpen(false);
        return;
      }
      if (runBackHandlers()) return;
      if (tabRef.current !== "dashboard") setActiveTab("dashboard");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // قفل اسکرول صفحه وقتی منوی موبایل باز است
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  // با عوض‌شدن تب، به بالای صفحه برگرد
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  // بستن منو با Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSidebarOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // اگر تب مشاوره در adminConfig نباشد، بعد از «سفارشات» اضافه می‌شود
  const navTabs = (() => {
    const list = [...TAB_LIST] as { id: TabId | string; label: string }[];
    if (!list.some((t) => t.id === "consult")) {
      const ordersIdx = list.findIndex((t) => t.id === "orders");
      const entry = { id: "consult", label: "درخواست مشاوره" };
      if (ordersIdx >= 0) list.splice(ordersIdx + 1, 0, entry);
      else list.push(entry);
    }
    return list;
  })();
  const currentTab = navTabs.find((t) => t.id === activeTab) || navTabs[0]!;

  return (
    <>
      <style jsx global>{`
        /* جلوگیری از زوم خودکار iOS روی فیلدها */
        @media (max-width: 640px) {
          #freezzle-admin-theme input:not([type="checkbox"]):not([type="radio"]),
          #freezzle-admin-theme select,
          #freezzle-admin-theme textarea { font-size: 16px; }
        }
      `}</style>
      <div id="freezzle-admin-theme" dir="rtl" className="flex min-h-[100dvh] overflow-x-hidden bg-[#F4F7FB] text-slate-800">
      {/* سایدبار */}
      <aside
        className={`fixed inset-y-0 right-0 z-30 w-72 max-w-[85vw] shrink-0 transform border-l border-slate-200 bg-white shadow-sm transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "translate-x-full md:translate-x-0"
        }`}
      >
        <div className="flex h-[100dvh] flex-col md:h-full">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-5">
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-800">
                پنل مدیریت فری‌زل
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500" dir="ltr">
                {user?.email ?? "مدیر"}
              </p>
            </div>
            <button
              className="text-slate-500 md:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-label="بستن منو"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
            {navTabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id as TabId);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors md:py-2.5 ${
                    isActive
                      ? "bg-blue-50 text-blue-800 shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={isActive ? "text-blue-700" : "text-slate-400"}
                  >
                    {ICONS[tab.id]}
                  </span>
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-3">
            <button
              onClick={() => void logout()}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut size={18} />
              خروج
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-900/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-3 sm:px-5 sm:py-4 shadow-sm backdrop-blur">
          <div className="min-w-0">
            <p className="truncate text-xs text-slate-500">
              پنل مدیریت / {currentTab.label}
            </p>
            <h1 className="mt-0.5 truncate text-base font-bold text-slate-800">
              {currentTab.label}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              نشست مدیر تأییدشده
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-700" title="مدیریت فری‌زل">
              <ShieldCheck size={18} />
            </div>
            <button
              className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-700 shadow-sm md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="باز کردن منو"
            >
              <Menu size={18} />
            </button>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 overflow-x-hidden bg-[#F4F7FB] p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 xl:p-7">
          {TAB_COMPONENTS[activeTab]?.() ?? null}
        </main>
      </div>
      </div>
    </>
  );
}

