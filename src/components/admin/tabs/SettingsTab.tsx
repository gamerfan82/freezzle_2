"use client";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  type BackendConfig,
  type SiteStats,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, Checkbox, TextArea, Card } from "../ui";

export default function SettingsTab() {
  const [section, setSection] = useState<"backend" | "kpi" | "sort">("backend");
  const [backend, setBackend] = useState<BackendConfig>({
    apiBaseUrl: "",
    enabled: false,
    notes: "",
  });
  const [stats, setStats] = useState<SiteStats>({
    visits: 0,
    revenue: 0,
    growth: 0,
    bounce: 0,
  });
  const [sortHome, setSortHome] = useState("newest");
  const [sortSearch, setSortSearch] = useState("newest");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setBackend(
      readAdminJson<BackendConfig>("freezzle_backend_config") || {
        apiBaseUrl: "",
        enabled: false,
        notes: "",
      }
    );
    setStats(
      readAdminJson<SiteStats>("freezzle_site_stats") || {
        visits: 0,
        revenue: 0,
        growth: 0,
        bounce: 0,
      }
    );
    const sort = readAdminJson<{ home?: string; search?: string }>(
      "freezzle_sort_defaults"
    );
    if (sort) {
      setSortHome(sort.home || "newest");
      setSortSearch(sort.search || "newest");
    }
  }, []);

  function flash() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function saveBackend() {
    writeAdminJson("freezzle_backend_config", backend);
    logAdminAction("backend_config", backend.apiBaseUrl || "disabled");
    flash();
  }

  function saveKpi() {
    writeAdminJson("freezzle_site_stats", stats);
    logAdminAction("site_stats", JSON.stringify(stats));
    flash();
  }

  function saveSort() {
    writeAdminJson("freezzle_sort_defaults", {
      home: sortHome,
      search: sortSearch,
    });
    logAdminAction("sort_defaults", `${sortHome} / ${sortSearch}`);
    flash();
  }

  const tabs = [
    { id: "backend" as const, label: "بک‌اند" },
    { id: "kpi" as const, label: "KPI دستی" },
    { id: "sort" as const, label: "مرتب‌سازی" },
  ];

  return (
    <div>
      <TabHeader
        title="تنظیمات / بک‌اند"
        description="اتصال API، KPI دستی و مرتب‌سازی پیش‌فرض. ورود مدیر از حساب سرور انجام می‌شود و رمز محلی ندارد."
        actions={
          saved ? (
            <span className="text-xs text-emerald-600">ذخیره شد ✓</span>
          ) : null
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

      {section === "backend" && (
        <Card className="max-w-md space-y-3 p-6">
          <Checkbox
            label="فعال‌سازی بک‌اند"
            checked={backend.enabled}
            onChange={(v) => setBackend({ ...backend, enabled: v })}
          />
          <Input
            label="API Base URL"
            value={backend.apiBaseUrl}
            onChange={(v) => setBackend({ ...backend, apiBaseUrl: v })}
            placeholder="https://api.example.com"
            dir="ltr"
          />
          <TextArea
            label="یادداشت"
            value={backend.notes}
            onChange={(v) => setBackend({ ...backend, notes: v })}
            rows={3}
          />
          <Btn onClick={saveBackend}>ذخیره بک‌اند</Btn>
        </Card>
      )}

      {section === "kpi" && (
        <Card className="max-w-md space-y-3 p-6">
          <Input
            label="بازدید"
            type="number"
            value={stats.visits}
            onChange={(v) => setStats({ ...stats, visits: Number(v) || 0 })}
          />
          <Input
            label="درآمد (تومان)"
            type="number"
            value={stats.revenue}
            onChange={(v) => setStats({ ...stats, revenue: Number(v) || 0 })}
          />
          <Input
            label="رشد %"
            type="number"
            value={stats.growth}
            onChange={(v) => setStats({ ...stats, growth: Number(v) || 0 })}
          />
          <Input
            label="نرخ پرش %"
            type="number"
            value={stats.bounce}
            onChange={(v) => setStats({ ...stats, bounce: Number(v) || 0 })}
          />
          <Btn onClick={saveKpi}>ذخیره KPI</Btn>
        </Card>
      )}

      {section === "sort" && (
        <Card className="max-w-md space-y-3 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              مرتب‌سازی صفحه اصلی
            </label>
            <select
              value={sortHome}
              onChange={(e) => setSortHome(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800"
            >
              <option value="newest">جدیدترین</option>
              <option value="price_asc">ارزان‌ترین</option>
              <option value="price_desc">گران‌ترین</option>
              <option value="popular">محبوب‌ترین</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              مرتب‌سازی جستجو
            </label>
            <select
              value={sortSearch}
              onChange={(e) => setSortSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800"
            >
              <option value="newest">جدیدترین</option>
              <option value="price_asc">ارزان‌ترین</option>
              <option value="price_desc">گران‌ترین</option>
              <option value="popular">محبوب‌ترین</option>
            </select>
          </div>
          <Btn onClick={saveSort}>ذخیره مرتب‌سازی</Btn>
        </Card>
      )}
    </div>
  );
}
