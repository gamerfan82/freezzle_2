"use client";

import { useEffect, useState } from "react";
import {
  getExchangeRates,
  writeAdminJson,
  readAdminJson,
  logAdminAction,
  faNum,
  toEnglishDigits,
  type ExchangeRates,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, Card, Checkbox } from "../ui";
import {
  RefreshCw,
  Trash2,
  TrendingUp,
  Loader2,
  Save,
} from "lucide-react";

const KEY = "freezzle_exchange_rates_v2";
const API_KEY = "freezzle_exchange_api_config";

interface ApiConfig {
  enabled: boolean;
  /** آدرس API که JSON برمی‌گرداند با فیلد aed و usd (به تومان) */
  url: string;
  /** مسیر فیلد درهم در JSON مثلاً rates.AED یا aed */
  aedPath: string;
  usdPath: string;
  /** اگر API به دلار/درهم خام بدهد و باید در نرخ پایه تومان ضرب شود */
  multiplyBy?: number;
}

const defaultApi: ApiConfig = {
  enabled: false,
  url: "",
  aedPath: "aed",
  usdPath: "usd",
  multiplyBy: 1,
};

/** فقط رقم (انگلیسی) از رشته — ارقام فارسی/عربی هم پشتیبانی */
function extractDigits(v: string): string {
  return toEnglishDigits(v).replace(/[^\d]/g, "");
}

/** جداکننده سه‌رقمی با ارقام فارسی برای نمایش */
function formatGrouped(n: number): string {
  if (!n || !Number.isFinite(n)) return "";
  return Math.round(n).toLocaleString("fa-IR");
}

export default function ExchangeTab() {
  const [rates, setRates] = useState<ExchangeRates>({ aed: 0, usd: 0 });
  const [aedStr, setAedStr] = useState("");
  const [usdStr, setUsdStr] = useState("");
  const [api, setApi] = useState<ApiConfig>(defaultApi);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [displayAed, setDisplayAed] = useState(0);
  const [displayUsd, setDisplayUsd] = useState(0);
  const [multStr, setMultStr] = useState("1");

  useEffect(() => {
    const r = getExchangeRates();
    setRates(r);
    setAedStr(r.aed ? formatGrouped(r.aed) : "");
    setUsdStr(r.usd ? formatGrouped(r.usd) : "");
    setDisplayAed(r.aed);
    setDisplayUsd(r.usd);
    const cfg = readAdminJson<ApiConfig>(API_KEY) || defaultApi;
    setApi(cfg);
    setMultStr(String(cfg.multiplyBy ?? 1));
  }, []);

  /* انیمیشن شمارنده */
  useEffect(() => {
    animateValue(displayAed, rates.aed, setDisplayAed);
  }, [rates.aed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    animateValue(displayUsd, rates.usd, setDisplayUsd);
  }, [rates.usd]); // eslint-disable-line react-hooks/exhaustive-deps

  function onAedChange(v: string) {
    const raw = extractDigits(v);
    const num = raw ? Number(raw) : 0;
    setAedStr(raw ? formatGrouped(num) : "");
    setRates((r) => ({ ...r, aed: num }));
  }

  function onUsdChange(v: string) {
    const raw = extractDigits(v);
    const num = raw ? Number(raw) : 0;
    setUsdStr(raw ? formatGrouped(num) : "");
    setRates((r) => ({ ...r, usd: num }));
  }

  function save() {
    writeAdminJson(KEY, rates);
    writeAdminJson(API_KEY, api);
    logAdminAction(
      "exchange_rates",
      `AED=${rates.aed} USD=${rates.usd}`
    );
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function clearRates() {
    if (!confirm("نرخ‌ها پاک شوند؟")) return;
    setRates({ aed: 0, usd: 0 });
    setAedStr("");
    setUsdStr("");
    writeAdminJson(KEY, { aed: 0, usd: 0 });
    logAdminAction("exchange_clear", "پاک کردن نرخ ارز");
  }

  async function fetchFromApi() {
    setError("");
    if (!api.url.trim()) {
      setError("آدرس API را وارد کنید");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(api.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const mult = api.multiplyBy || 1;
      const aedVal = Math.round(Number(getByPath(json, api.aedPath)) * mult);
      const usdVal = Math.round(Number(getByPath(json, api.usdPath)) * mult);
      if (!aedVal && !usdVal) {
        setError(
          "مقدار aed/usd از پاسخ API خوانده نشد. مسیر فیلدها را چک کنید."
        );
        return;
      }
      const next = {
        aed: aedVal || rates.aed,
        usd: usdVal || rates.usd,
      };
      setRates(next);
      setAedStr(next.aed ? formatGrouped(next.aed) : "");
      setUsdStr(next.usd ? formatGrouped(next.usd) : "");
      writeAdminJson(KEY, next);
      writeAdminJson(API_KEY, api);
      logAdminAction("exchange_api", `API → AED=${next.aed} USD=${next.usd}`);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e?.message || "خطا در دریافت از API");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <TabHeader
        title="نرخ ارز"
        description="ورود دستی یا از API — اعداد سه‌رقم‌سه‌رقم و به فارسی نوشته می‌شوند."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* کارت نمایش زنده */}
        <Card className="p-6">
          <p className="mb-4 text-xs font-medium text-slate-500">نمایش فعلی</p>

          <RateDisplay
            label="درهم (AED)"
            value={displayAed}
            words={numberToPersianWords(Math.round(displayAed))}
            icon
          />
          <div className="my-4 border-t border-slate-200" />
          <RateDisplay
            label="دلار (USD)"
            value={displayUsd}
            words={numberToPersianWords(Math.round(displayUsd))}
            icon
          />
        </Card>

        {/* ورود دستی */}
        <Card className="space-y-4 p-6">
          <p className="text-xs font-medium text-slate-500">ورود دستی (تومان)</p>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              نرخ درهم به تومان
            </label>
            <input
              value={aedStr}
              onChange={(e) => onAedChange(e.target.value)}
              inputMode="numeric"
              placeholder="مثلاً ۱۵۰۰۰ یا 15000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
              dir="ltr"
            />
            {rates.aed > 0 && (
              <p className="mt-1.5 text-xs text-amber-700">
                {numberToPersianWords(rates.aed)} تومان
              </p>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              نرخ دلار به تومان
            </label>
            <input
              value={usdStr}
              onChange={(e) => onUsdChange(e.target.value)}
              inputMode="numeric"
              placeholder="مثلاً ۵۵۰۰۰ یا 55000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-blue-400"
              dir="ltr"
            />
            {rates.usd > 0 && (
              <p className="mt-1.5 text-xs text-amber-700">
                {numberToPersianWords(rates.usd)} تومان
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Btn onClick={save}>
              <Save size={14} /> {saved ? "ذخیره شد ✓" : "ذخیره نرخ"}
            </Btn>
            <Btn variant="danger" onClick={clearRates}>
              <Trash2 size={14} /> پاک کردن
            </Btn>
          </div>
        </Card>
      </div>

      {/* API */}
      <Card className="mt-5 space-y-4 p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-slate-800">دریافت از API</p>
          <Checkbox
            label="فعال"
            checked={api.enabled}
            onChange={(v) => setApi({ ...api, enabled: v })}
          />
        </div>
        <p className="text-xs leading-6 text-slate-500">
          آدرس API باید JSON برگرداند. مسیر فیلد درهم و دلار را مشخص کنید
          (مثلاً <code className="text-amber-700">aed</code> یا{" "}
          <code className="text-amber-700">rates.AED</code>).
        </p>

        <Input
          label="آدرس API"
          value={api.url}
          onChange={(v) => setApi({ ...api, url: v })}
          placeholder="https://api.example.com/rates"
          dir="ltr"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="مسیر فیلد درهم"
            value={api.aedPath}
            onChange={(v) => setApi({ ...api, aedPath: v })}
            placeholder="aed"
            dir="ltr"
          />
          <Input
            label="مسیر فیلد دلار"
            value={api.usdPath}
            onChange={(v) => setApi({ ...api, usdPath: v })}
            placeholder="usd"
            dir="ltr"
          />
        </div>
        <Input
          label="ضریب (اگر API به واحد دیگری است)"
          dir="ltr"
          value={multStr}
          onChange={(v) => {
            setMultStr(v);
            const n = parseFloat(toEnglishDigits(v));
            setApi({ ...api, multiplyBy: Number.isFinite(n) && n > 0 ? n : 1 });
          }}
        />

        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <Btn onClick={fetchFromApi} disabled={loading || !api.url}>
            {loading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} />
            )}
            دریافت از API
          </Btn>
          <Btn
            variant="outline"
            onClick={() => {
              writeAdminJson(API_KEY, api);
              setSaved(true);
              setTimeout(() => setSaved(false), 2000);
            }}
          >
            ذخیره تنظیمات API
          </Btn>
        </div>
      </Card>
    </div>
  );
}

function RateDisplay({
  label,
  value,
  words,
  icon,
}: {
  label: string;
  value: number;
  words: string;
  icon?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center gap-2">
        {icon && (
          <div className="rounded-lg bg-amber-50 p-1.5 text-amber-700">
            <TrendingUp size={16} />
          </div>
        )}
        <p className="text-xs text-slate-500">{label}</p>
      </div>
      <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-slate-800">
        {value > 0 ? faNum(Math.round(value)) : "—"}
        <span className="mr-2 text-sm font-normal text-slate-500">تومان</span>
      </p>
      {value > 0 && (
        <p className="mt-1.5 text-sm leading-6 text-amber-700">{words} تومان</p>
      )}
    </div>
  );
}

function getByPath(obj: any, path: string): any {
  if (!path) return undefined;
  return path
    .split(".")
    .reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}

/** انیمیشن شمارنده */
function animateValue(
  from: number,
  to: number,
  setter: (n: number) => void
) {
  if (from === to) {
    setter(to);
    return;
  }
  const start = performance.now();
  const duration = 600;
  const diff = to - from;
  function frame(now: number) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    setter(from + diff * eased);
    if (t < 1) requestAnimationFrame(frame);
    else setter(to);
  }
  requestAnimationFrame(frame);
}

/* ─── تبدیل عدد به حروف فارسی ─── */
const ONES = [
  "",
  "یک",
  "دو",
  "سه",
  "چهار",
  "پنج",
  "شش",
  "هفت",
  "هشت",
  "نه",
];
const TEENS = [
  "ده",
  "یازده",
  "دوازده",
  "سیزده",
  "چهارده",
  "پانزده",
  "شانزده",
  "هفده",
  "هجده",
  "نوزده",
];
const TENS = [
  "",
  "",
  "بیست",
  "سی",
  "چهل",
  "پنجاه",
  "شصت",
  "هفتاد",
  "هشتاد",
  "نود",
];
const HUNDREDS = [
  "",
  "صد",
  "دویست",
  "سیصد",
  "چهارصد",
  "پانصد",
  "ششصد",
  "هفتصد",
  "هشتصد",
  "نهصد",
];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

function threeDigitsToWords(n: number): string {
  if (n === 0) return "";
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rem >= 10 && rem < 20) {
    parts.push(TEENS[rem - 10]);
  } else {
    const t = Math.floor(rem / 10);
    const o = rem % 10;
    if (t) parts.push(TENS[t]);
    if (o) parts.push(ONES[o]);
  }
  return parts.join(" و ");
}

function numberToPersianWords(n: number): string {
  if (!n || n < 0) return "صفر";
  if (n === 0) return "صفر";
  const parts: string[] = [];
  let scale = 0;
  let num = Math.floor(n);
  while (num > 0 && scale < SCALES.length) {
    const chunk = num % 1000;
    if (chunk) {
      const words = threeDigitsToWords(chunk);
      const scaleName = SCALES[scale];
      parts.unshift(scaleName ? `${words} ${scaleName}` : words);
    }
    num = Math.floor(num / 1000);
    scale++;
  }
  return parts.join(" و ");
}
