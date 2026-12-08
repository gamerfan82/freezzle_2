"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  getAllMyListings,
  readAdminJson,
  writeAdminJson,
  faNum,
  formatDate,
  type SiteStats,
  type Dealer,
} from "@/lib/adminConfig";
import { Card, Badge, Btn } from "../ui";
import {
  Eye,
  CarFront,
  Wallet,
  Users,
  X,
  Building2,
  User,
  MapPin,
  Image as ImageIcon,
  Activity,
} from "lucide-react";

type Panel = null | "traffic" | "listings" | "revenue" | "users";

interface HourlyPoint {
  hour: number;
  visits: number;
}

interface RevenueEntry {
  id: string;
  type: "banner" | "listing";
  amount: number;
  zone?: string;
  title?: string;
  at: string;
}

const REVENUE_KEY = "freezzle_revenue_log";
const TRAFFIC_HOURLY_KEY = "freezzle_traffic_hourly";

function cityOf(l: any): string {
  return (
    String(l.city || l.zone || l.freeZone || l.region || "").trim() || "نامشخص"
  );
}

function BarChart({
  data,
  maxVal,
  color = "#30A46C",
  height = 120,
  labels,
}: {
  data: number[];
  maxVal?: number;
  color?: string;
  height?: number;
  labels?: string[];
}) {
  const max = maxVal || Math.max(...data, 1);
  return (
    <div className="flex items-end gap-0.5" style={{ height }}>
      {data.map((v, i) => (
        <div
          key={i}
          className="group relative flex h-full flex-1 flex-col items-center justify-end"
        >
          <div
            className="w-full min-w-[3px] rounded-t transition-all hover:opacity-80"
            style={{
              height: `${Math.max(2, (v / max) * 100)}%`,
              backgroundColor: color,
            }}
            title={`${labels?.[i] ?? i}: ${v}`}
          />
        </div>
      ))}
    </div>
  );
}

function LineChart({
  data,
  height = 160,
  color = "#3ECF8E",
}: {
  data: number[];
  height?: number;
  color?: string;
}) {
  const max = Math.max(...data, 1);
  const w = 100;
  const h = 40;
  const pts = data
    .map((v, i) => {
      const x = data.length <= 1 ? 0 : (i / (data.length - 1)) * w;
      const y = h - (v / max) * h;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.2"
        points={pts}
        vectorEffect="non-scaling-stroke"
      />
      <polygon
        fill={color}
        fillOpacity="0.12"
        points={`0,${h} ${pts} ${w},${h}`}
      />
    </svg>
  );
}

function KpiBig({
  label,
  value,
  sub,
  icon,
  accent,
  onClick,
  active,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  accent: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-5 text-right transition-all ${
        active
          ? "border-amber-500 bg-amber-50 ring-1 ring-amber-200"
          : "border-slate-200 bg-white hover:border-amber-400"
      }`}
    >
      <div className="flex items-start justify-between">
        <div
          className="rounded-xl p-2.5"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          {icon}
        </div>
        <span className="text-[11px] text-slate-500">کلیک برای جزئیات</span>
      </div>
      <p className="mt-4 font-mono text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
        {value}
      </p>
      <p className="mt-1 text-sm text-slate-500">{label}</p>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
    </button>
  );
}

export default function DashboardTab() {
  const [panel, setPanel] = useState<Panel>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [authUsers, setAuthUsers] = useState<any[]>([]);
  const [visits, setVisits] = useState<Record<string, number>>({});
  const [stats, setStats] = useState<SiteStats>({
    visits: 0,
    revenue: 0,
    growth: 0,
    bounce: 0,
  });
  const [revenueLog, setRevenueLog] = useState<RevenueEntry[]>([]);
  const [hourly, setHourly] = useState<HourlyPoint[]>([]);
  const [revFilter, setRevFilter] = useState<"all" | "banner" | "listing">("all");
  const [revZone, setRevZone] = useState("all");

  function reload() {
    const all = getAllMyListings();
    setListings(all);
    setDealers(readAdminJson<Dealer[]>("freezzle_dealers") || []);
    setAuthUsers(readAdminJson<any[]>("freezzle_auth_users") || []);
    setVisits(
      readAdminJson<Record<string, number>>("freezzle_listing_visits") || {}
    );
    setStats(
      readAdminJson<SiteStats>("freezzle_site_stats") || {
        visits: 0,
        revenue: 0,
        growth: 0,
        bounce: 0,
      }
    );
    setRevenueLog(readAdminJson<RevenueEntry[]>(REVENUE_KEY) || []);

    const storedHourly = readAdminJson<HourlyPoint[]>(TRAFFIC_HOURLY_KEY);
    // داده‌ی موجود را حفظ کن؛ برای ساعت‌های بدون رکورد صفر نشان بده و آمار ساختگی نساز.
    const h: HourlyPoint[] = Array.from({ length: 24 }, (_, hour) => {
      const point = Array.isArray(storedHourly)
        ? storedHourly.find((item) => Number(item?.hour) === hour)
        : undefined;
      return {
        hour,
        visits: Math.max(0, Math.round(Number(point?.visits) || 0)),
      };
    });
    setHourly(h);
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  const totalVisits = useMemo(() => {
    const fromListings = Object.values(visits).reduce((a, b) => a + b, 0);
    const fromHourly = hourly.reduce((a, b) => a + b.visits, 0);
    return fromHourly || fromListings || stats.visits || 0;
  }, [visits, hourly, stats.visits]);

  const liveHint = useMemo(() => {
    const nowH = new Date().getHours();
    return hourly.find((x) => x.hour === nowH)?.visits ?? 0;
  }, [hourly]);

  const listingsByZone = useMemo(() => {
    const map: Record<string, number> = {};
    listings.forEach((l) => {
      const z = cityOf(l);
      map[z] = (map[z] || 0) + 1;
    });
    return Object.entries(map)
      .map(([zone, count]) => ({ zone, count }))
      .sort((a, b) => b.count - a.count);
  }, [listings]);

  const revenue24h = useMemo(() => {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const recent = revenueLog.filter(
      (r) => new Date(r.at).getTime() >= since
    );
    if (recent.length > 0) {
      return recent.reduce((s, r) => s + (r.amount || 0), 0);
    }
    return stats.revenue || 0;
  }, [revenueLog, stats.revenue]);

  const revenueBreakdown = useMemo(() => {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    let rows = revenueLog.filter((r) => new Date(r.at).getTime() >= since);
    if (revFilter !== "all") rows = rows.filter((r) => r.type === revFilter);
    if (revZone !== "all")
      rows = rows.filter((r) => (r.zone || "نامشخص") === revZone);
    const banner = rows
      .filter((r) => r.type === "banner")
      .reduce((s, r) => s + r.amount, 0);
    const listing = rows
      .filter((r) => r.type === "listing")
      .reduce((s, r) => s + r.amount, 0);
    const byZone: Record<string, number> = {};
    rows.forEach((r) => {
      const z = r.zone || "نامشخص";
      byZone[z] = (byZone[z] || 0) + r.amount;
    });
    return {
      rows,
      banner,
      listing,
      total: banner + listing,
      byZone: Object.entries(byZone)
        .map(([zone, amount]) => ({ zone, amount }))
        .sort((a, b) => b.amount - a.amount),
    };
  }, [revenueLog, stats.revenue, revFilter, revZone]);

  const revenueZones = useMemo(() => {
    const set = new Set<string>();
    revenueLog.forEach((r) => set.add(r.zone || "نامشخص"));
    if (set.size === 0) set.add("کل");
    return Array.from(set);
  }, [revenueLog]);

  const users24h = useMemo(() => {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const recentAuth = authUsers.filter((u) => {
      const t = new Date(
        u.lastLoginAt || u.verifiedAt || u.createdAt || 0
      ).getTime();
      return t >= since;
    });
    const dealerPhones = new Set(
      dealers.map((d) => (d.phone || "").replace(/\s/g, ""))
    );
    let dealerCount = recentAuth.filter(
      (u) =>
        u.role === "dealer" ||
        dealerPhones.has((u.phone || "").replace(/\s/g, ""))
    ).length;
    let userCount = recentAuth.filter(
      (u) =>
        u.role !== "dealer" &&
        !dealerPhones.has((u.phone || "").replace(/\s/g, ""))
    ).length;

    if (recentAuth.length === 0) {
      dealerCount = dealers.filter((d) => {
        const t = new Date(d.createdAt || 0).getTime();
        return t >= since || d.status === "approved";
      }).length;
      const phones = new Set(
        listings
          .map((l) => (l.phone || "").replace(/\s/g, ""))
          .filter(Boolean)
      );
      userCount = Math.max(0, phones.size);
    }

    return {
      total: userCount + dealerCount,
      users: userCount,
      dealers: dealerCount,
    };
  }, [authUsers, dealers, listings]);

  const hourlyValues = hourly.map((h) => h.visits);
  const maxZone = Math.max(...listingsByZone.map((z) => z.count), 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">نمای کلی عملکرد</h2>
          <p className="mt-1 text-sm text-slate-500">آمار آگهی‌ها، بازدیدها، کاربران و درآمد ثبت‌شده فری‌زل</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshBtn onRefresh={reload} />
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500">بر پایه داده‌های موجود</span>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiBig
          label="ترافیک و بازدید"
          value={faNum(totalVisits)}
          sub={`ثبت‌شده در این ساعت: ${faNum(liveHint)}`}
          icon={<Eye size={20} />}
          accent="#3ECF8E"
          onClick={() => setPanel(panel === "traffic" ? null : "traffic")}
          active={panel === "traffic"}
        />
        <KpiBig
          label="تعداد آگهی‌های کل"
          value={faNum(listings.length)}
          sub={`${faNum(listingsByZone.length)} منطقه`}
          icon={<CarFront size={20} />}
          accent="#D4A857"
          onClick={() => setPanel(panel === "listings" ? null : "listings")}
          active={panel === "listings"}
        />
        <KpiBig
          label="درآمد ثبت‌شده"
          value={faNum(revenue24h)}
          sub="تومان · لاگ پرداخت یا KPI تنظیمات"
          icon={<Wallet size={20} />}
          accent="#5B8DEF"
          onClick={() => setPanel(panel === "revenue" ? null : "revenue")}
          active={panel === "revenue"}
        />
        <KpiBig
          label="کاربران شناسایی‌شده"
          value={faNum(users24h.total)}
          sub={`${faNum(users24h.users)} عادی · ${faNum(users24h.dealers)} نمایشگاه`}
          icon={<Users size={20} />}
          accent="#E5484D"
          onClick={() => setPanel(panel === "users" ? null : "users")}
          active={panel === "users"}
        />
      </div>

      {panel === null && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">بازدیدهای ثبت‌شده — ۲۴ ساعت</h3>
                <p className="mt-1 text-[11px] text-slate-500">بر اساس داده‌های ثبت‌شده‌ی موجود در مرورگر</p>
              </div>
              <Badge color="blue">آمار ثبت‌شده</Badge>
            </div>
            <LineChart data={hourlyValues} height={140} color="#5B8DEF" />
            <div className="mt-2 flex justify-between text-[10px] text-slate-500">
              <span>۰۰</span><span>۰۶</span><span>۱۲</span><span>۱۸</span><span>۲۳</span>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">پراکندگی آگهی‌ها بر اساس منطقه</h3>
                <p className="mt-1 text-[11px] text-slate-500">{faNum(listings.length)} آگهی در {faNum(listingsByZone.length)} منطقه</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-2 text-blue-700"><MapPin size={18} /></div>
            </div>
            {listingsByZone.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">هنوز آگهی‌ای ثبت نشده است.</p>
            ) : (
              <>
                <BarChart
                  data={listingsByZone.slice(0, 8).map((z) => z.count)}
                  color="#5B8DEF"
                  height={125}
                  labels={listingsByZone.slice(0, 8).map((z) => z.zone)}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {listingsByZone.slice(0, 6).map((z) => (
                    <Badge key={z.zone} color="blue">{z.zone}: {faNum(z.count)}</Badge>
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {panel === "traffic" && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                بازدید ثبت‌شده ساعت‌به‌ساعت
              </h3>
              <p className="text-xs text-slate-500">
                مجموع ۲۴ساعت: {faNum(totalVisits)} · این ساعت: {faNum(liveHint)}
              </p>
            </div>
            <Btn size="sm" variant="ghost" onClick={() => setPanel(null)}>
              <X size={14} /> بستن
            </Btn>
          </div>
          <BarChart
            data={hourlyValues}
            color="#5B8DEF"
            height={180}
            labels={hourly.map((h) => `${h.hour}:00`)}
          />
          <div className="mt-2 flex justify-between text-[10px] text-slate-500">
            {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((h) => (
              <span key={h}>{String(h).padStart(2, "0")}</span>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {hourly.map((h) => (
              <div
                key={h.hour}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <p className="text-[10px] text-slate-500">
                  {String(h.hour).padStart(2, "0")}:00
                </p>
                <p className="font-mono text-sm text-slate-800">
                  {faNum(h.visits)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {panel === "listings" && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                آگهی‌ها به تفکیک منطقه
              </h3>
              <p className="text-xs text-slate-500">
                کل: {faNum(listings.length)} آگهی
              </p>
            </div>
            <Btn size="sm" variant="ghost" onClick={() => setPanel(null)}>
              <X size={14} /> بستن
            </Btn>
          </div>
          {listingsByZone.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">آگهی‌ای نیست</p>
          ) : (
            <div className="space-y-3">
              {listingsByZone.map((z) => (
                <div key={z.zone}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-800">
                      <MapPin size={12} className="text-amber-700" />
                      {z.zone}
                    </span>
                    <span className="font-mono text-amber-700">
                      {faNum(z.count)}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.round((z.count / maxZone) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {panel === "revenue" && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                جزئیات درآمد ثبت‌شده
              </h3>
              <p className="text-xs text-slate-500">
                مجموع رکوردهای قابل تفکیک: {faNum(revenueBreakdown.total)} تومان
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={revFilter}
                onChange={(e) => setRevFilter(e.target.value as any)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800"
              >
                <option value="all">همه منابع</option>
                <option value="banner">بنر تبلیغاتی</option>
                <option value="listing">آگهی‌ها</option>
              </select>
              <select
                value={revZone}
                onChange={(e) => setRevZone(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800"
              >
                <option value="all">همه مناطق</option>
                {revenueZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <Btn size="sm" variant="ghost" onClick={() => setPanel(null)}>
                <X size={14} /> بستن
              </Btn>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1 text-[11px] text-slate-500">
                <ImageIcon size={12} /> بنر تبلیغاتی
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#5B8DEF]">
                {faNum(revenueBreakdown.banner)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1 text-[11px] text-slate-500">
                <CarFront size={12} /> آگهی‌ها
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-700">
                {faNum(revenueBreakdown.listing)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1 text-[11px] text-slate-500">
                <Wallet size={12} /> کل
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600">
                {faNum(revenueBreakdown.total)}
              </p>
            </div>
          </div>

          {revenueBreakdown.byZone.length > 0 && (
            <div className="mb-5">
              <p className="mb-2 text-xs font-medium text-slate-500">
                به تفکیک منطقه
              </p>
              <BarChart
                data={revenueBreakdown.byZone.map((z) => z.amount)}
                color="#5B8DEF"
                height={100}
                labels={revenueBreakdown.byZone.map((z) => z.zone)}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {revenueBreakdown.byZone.map((z) => (
                  <Badge key={z.zone} color="blue">
                    {z.zone}: {faNum(z.amount)}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="max-h-64 space-y-2 overflow-y-auto">
            {revenueBreakdown.rows.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                در این بازه رکورد درآمدی برای تفکیک ثبت نشده است.
              </p>
            ) : (
              revenueBreakdown.rows.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge color={r.type === "banner" ? "blue" : "gold"}>
                        {r.type === "banner" ? "بنر" : "آگهی"}
                      </Badge>
                      <span className="text-sm text-slate-800">
                        {r.title || "—"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {r.zone || "—"} · {formatDate(r.at)}
                    </p>
                  </div>
                  <span className="font-mono text-sm text-emerald-600">
                    {faNum(r.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {panel === "users" && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                کاربران بر اساس داده‌های موجود
              </h3>
              <p className="text-xs text-slate-500">
                مجموع: {faNum(users24h.total)}
              </p>
            </div>
            <Btn size="sm" variant="ghost" onClick={() => setPanel(null)}>
              <X size={14} /> بستن
            </Btn>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                <User size={22} />
              </div>
              <p className="font-mono text-3xl font-bold text-slate-800">
                {faNum(users24h.users)}
              </p>
              <p className="mt-1 text-sm text-slate-500">کاربر عادی</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                <Building2 size={22} />
              </div>
              <p className="font-mono text-3xl font-bold text-slate-800">
                {faNum(users24h.dealers)}
              </p>
              <p className="mt-1 text-sm text-slate-500">نمایشگاه‌دار</p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-8">
            <svg width="120" height="120" viewBox="0 0 100 100" className="-rotate-90">
              {(() => {
                const total = users24h.total || 1;
                const u = (users24h.users / total) * 2 * Math.PI * 36;
                const d = (users24h.dealers / total) * 2 * Math.PI * 36;
                const c = 2 * Math.PI * 36;
                return (
                  <>
                    <circle cx="50" cy="50" r="36" fill="none" stroke="#1A1E27" strokeWidth="14" />
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      fill="none"
                      stroke="#8DA4EF"
                      strokeWidth="14"
                      strokeDasharray={`${u} ${c - u}`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      fill="none"
                      stroke="#D4A857"
                      strokeWidth="14"
                      strokeDasharray={`${d} ${c - d}`}
                      strokeDashoffset={-u}
                    />
                  </>
                );
              })()}
            </svg>
            <div className="space-y-2 text-xs">
              <p className="flex items-center gap-2 text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8DA4EF]" />
                کاربر عادی {faNum(users24h.users)}
              </p>
              <p className="flex items-center gap-2 text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                نمایشگاه {faNum(users24h.dealers)}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-4">
        <p className="text-[11px] leading-6 text-slate-500">
          <Activity size={12} className="ml-1 inline text-amber-700" />
          داده واقعی:{" "}
          <code className="text-amber-700">freezzle_traffic_hourly</code>،{" "}
          <code className="text-amber-700">freezzle_revenue_log</code> با شکل{" "}
          {"{ id, type: banner|listing, amount, zone, title, at }"}، کاربران از{" "}
          <code className="text-amber-700">freezzle_auth_users</code>.
        </p>
      </Card>
    </div>
  );
}
