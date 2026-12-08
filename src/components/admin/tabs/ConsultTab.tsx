"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TabHeader,
  Btn,
  Table,
  EmptyState,
  Badge,
  RefreshBtn,
  useAutoReload,
  Modal,
} from "../ui";
import { Printer, Trash2, Eye, Phone } from "lucide-react";

const CONSULT_KEY = "freezzle_consult_requests";

type ConsultRequest = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  note?: string;
  zone?: string;
  budgetHint?: string;
  source?: "budget" | "browse" | "home";
  createdAt: string;
};

const SOURCE_LABEL: Record<string, string> = {
  budget: "بخش بودجه",
  browse: "بخش خودروهای موجود",
  home: "صفحه اصلی سفارش",
};

function formatDateFa(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("fa-IR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function loadConsultRequests(): ConsultRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(CONSULT_KEY) || "[]") as ConsultRequest[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveConsultRequests(list: ConsultRequest[]) {
  try {
    localStorage.setItem(CONSULT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function fullName(r: ConsultRequest) {
  return `${r.firstName || ""} ${r.lastName || ""}`.trim() || "—";
}

function escapeHtml(s: string) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ConsultTab() {
  const [items, setItems] = useState<ConsultRequest[]>([]);
  const [detail, setDetail] = useState<ConsultRequest | null>(null);
  const [query, setQuery] = useState("");

  const reload = useCallback(() => {
    setItems(loadConsultRequests());
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useAutoReload(reload);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((r) => {
      const blob = [
        r.firstName,
        r.lastName,
        r.phone,
        r.zone,
        r.note,
        r.budgetHint,
        r.id,
        SOURCE_LABEL[r.source || ""] || r.source,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return blob.includes(q);
    });
  }, [items, query]);

  function remove(r: ConsultRequest) {
    if (!confirm(`حذف درخواست ${fullName(r)}؟`)) return;
    const next = items.filter((x) => x.id !== r.id);
    saveConsultRequests(next);
    setItems(next);
    if (detail?.id === r.id) setDetail(null);
  }

  function printOne(r: ConsultRequest) {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) {
      alert("پنجره چاپ مسدود شده است. اجازه پاپ‌آپ را بدهید.");
      return;
    }
    const rows: [string, string, boolean?][] = [
      ["شناسه", r.id, true],
      ["نام", r.firstName || "—"],
      ["نام خانوادگی", r.lastName || "—"],
      ["شماره تماس", r.phone || "—", true],
      ["منطقه آزاد مقصد", r.zone || "—"],
      ["بودجه", r.budgetHint || "—"],
      ["منبع", SOURCE_LABEL[r.source || ""] || r.source || "—"],
      ["توضیح", r.note || "—"],
      ["تاریخ ثبت", formatDateFa(r.createdAt)],
    ];
    const tableRows = rows
      .map(
        ([k, v, ltr]) =>
          `<tr>
            <th>${escapeHtml(k)}</th>
            <td class="${ltr ? "ltr" : "wrap"}">${escapeHtml(v)}</td>
          </tr>`
      )
      .join("");

    w.document.write(`<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<title>درخواست مشاوره — ${escapeHtml(fullName(r))}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Tahoma, "Segoe UI", sans-serif; color: #0f172a; padding: 24px; margin: 0; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: #64748b; font-size: 12px; margin: 0 0 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; table-layout: fixed; }
  th, td { border: 1px solid #e2e8f0; padding: 10px 12px; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
  th { width: 28%; background: #f8fafc; text-align: right; font-weight: 600; }
  td { text-align: right; }
  td.ltr { direction: ltr; unicode-bidi: plaintext; }
  td.wrap { white-space: pre-wrap; line-height: 1.7; }
  @media print {
    body { padding: 0; }
    @page { margin: 12mm; }
  }
</style>
</head>
<body>
  <h1>درخواست مشاوره</h1>
  <p class="sub">فری‌زل — چاپ‌شده در ${escapeHtml(formatDateFa(new Date().toISOString()))}</p>
  <table>${tableRows}</table>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    w.document.close();
  }

  /** لیست کامل قابل چاپ — مناسب ۱۰۰+ ردیف، توضیح کامل، شکست صفحه درست */
  function printList() {
    const list = filtered;
    if (list.length === 0) {
      alert("موردی برای چاپ نیست.");
      return;
    }
    const w = window.open("", "_blank", "width=1100,height=900");
    if (!w) {
      alert("پنجره چاپ مسدود شده است. اجازه پاپ‌آپ را بدهید.");
      return;
    }

    const cards = list
      .map((r, i) => {
        const note = (r.note || "—").trim() || "—";
        return `<article class="card">
  <div class="head">
    <span class="num">${i + 1}</span>
    <strong>${escapeHtml(fullName(r))}</strong>
    <span class="meta">${escapeHtml(formatDateFa(r.createdAt))}</span>
  </div>
  <div class="grid">
    <div><span class="k">شماره</span><span class="v ltr">${escapeHtml(r.phone || "—")}</span></div>
    <div><span class="k">منطقه</span><span class="v">${escapeHtml(r.zone || "—")}</span></div>
    <div><span class="k">بودجه</span><span class="v">${escapeHtml(r.budgetHint || "—")}</span></div>
    <div><span class="k">منبع</span><span class="v">${escapeHtml(SOURCE_LABEL[r.source || ""] || r.source || "—")}</span></div>
    <div><span class="k">شناسه</span><span class="v ltr">${escapeHtml(r.id)}</span></div>
  </div>
  <div class="note">
    <span class="k">توضیح</span>
    <p>${escapeHtml(note)}</p>
  </div>
</article>`;
      })
      .join("\n");

    w.document.write(`<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<title>لیست درخواست‌های مشاوره (${list.length})</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: Tahoma, "Segoe UI", sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 16px;
    font-size: 12px;
    line-height: 1.55;
  }
  .title-block { margin-bottom: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 10px; }
  h1 { font-size: 16px; margin: 0 0 4px; }
  .sub { color: #475569; font-size: 11px; margin: 0; }
  .card {
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 10px;
    break-inside: avoid;
    page-break-inside: avoid;
    background: #fff;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #e2e8f0;
  }
  .num {
    display: inline-flex;
    min-width: 22px;
    height: 22px;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: #0f172a;
    color: #fff;
    font-size: 11px;
    font-weight: 700;
  }
  .head strong { font-size: 13px; }
  .meta { margin-right: auto; color: #64748b; font-size: 11px; }
  .grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px 10px;
    margin-bottom: 8px;
  }
  .grid > div { min-width: 0; }
  .k {
    display: block;
    color: #64748b;
    font-size: 10px;
    margin-bottom: 1px;
  }
  .v {
    display: block;
    font-size: 12px;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  .ltr { direction: ltr; unicode-bidi: plaintext; text-align: right; }
  .note p {
    margin: 2px 0 0;
    white-space: pre-wrap;
    word-wrap: break-word;
    overflow-wrap: anywhere;
    line-height: 1.7;
    font-size: 12px;
  }
  @media print {
    body { padding: 0; }
    @page { size: A4; margin: 10mm; }
    .card { margin-bottom: 8px; }
  }
  @media screen and (max-width: 800px) {
    .grid { grid-template-columns: 1fr 1fr; }
  }
</style>
</head>
<body>
  <div class="title-block">
    <h1>لیست کامل درخواست‌های مشاوره</h1>
    <p class="sub">تعداد: ${list.length} مورد — تاریخ چاپ: ${escapeHtml(formatDateFa(new Date().toISOString()))} — فری‌زل</p>
  </div>
  ${cards}
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    w.document.close();
  }

  return (
    <div>
      <TabHeader
        title="درخواست مشاوره"
        description="درخواست‌هایی که کاربران از فرم مشاوره صفحه سفارش ثبت کرده‌اند."
        actions={
          <>
            <RefreshBtn onRefresh={reload} />
            <Btn variant="outline" onClick={printList} disabled={filtered.length === 0}>
              <Printer size={14} />
              چاپ لیست کامل
            </Btn>
          </>
        }
      />

      <div className="mb-4">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جستجو نام، شماره، منطقه، توضیح..."
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
        />
      </div>

      <div className="mb-3 text-xs text-slate-500">
        {filtered.length === items.length
          ? `${items.length} درخواست`
          : `${filtered.length} از ${items.length} درخواست`}
      </div>

      {filtered.length === 0 ? (
        <EmptyState text="درخواست مشاوره‌ای ثبت نشده است." />
      ) : (
        <Table
          headers={[
            "نام / توضیح",
            "شماره تماس",
            "منطقه مقصد",
            "بودجه",
            "منبع",
            "تاریخ",
            "عملیات",
          ]}
        >
          {filtered.map((r) => (
            <tr key={r.id} className="hover:bg-slate-100/50">
              <td className="px-4 py-3 align-top">
                <p className="text-sm font-medium text-slate-800">{fullName(r)}</p>
                {r.note ? (
                  <p className="mt-1 max-w-[280px] whitespace-pre-wrap break-words text-xs leading-6 text-slate-500">
                    {r.note}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">بدون توضیح</p>
                )}
              </td>
              <td className="px-4 py-3 align-top">
                <a
                  href={`tel:${r.phone}`}
                  className="inline-flex items-center gap-1.5 text-sm text-blue-700 hover:underline"
                  dir="ltr"
                >
                  <Phone size={12} className="opacity-60" />
                  {r.phone}
                </a>
              </td>
              <td className="px-4 py-3 align-top text-sm text-slate-700">
                {r.zone || "—"}
              </td>
              <td className="px-4 py-3 align-top text-sm text-slate-700">
                {r.budgetHint || "—"}
              </td>
              <td className="px-4 py-3 align-top">
                <Badge color="blue">
                  {SOURCE_LABEL[r.source || ""] || r.source || "—"}
                </Badge>
              </td>
              <td className="px-4 py-3 align-top text-xs text-slate-500">
                {formatDateFa(r.createdAt)}
              </td>
              <td className="px-4 py-3 align-top">
                <div className="flex flex-wrap gap-1.5">
                  <Btn size="sm" variant="outline" onClick={() => setDetail(r)}>
                    <Eye size={12} />
                    جزئیات
                  </Btn>
                  <Btn size="sm" variant="outline" onClick={() => printOne(r)}>
                    <Printer size={12} />
                    چاپ
                  </Btn>
                  <Btn size="sm" variant="danger" onClick={() => remove(r)}>
                    <Trash2 size={12} />
                  </Btn>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title="جزئیات درخواست مشاوره"
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <Row label="شناسه" value={detail.id} ltr />
            <Row label="نام" value={detail.firstName || "—"} />
            <Row label="نام خانوادگی" value={detail.lastName || "—"} />
            <Row label="شماره تماس" value={detail.phone || "—"} ltr />
            <Row label="منطقه آزاد مقصد" value={detail.zone || "—"} />
            <Row label="بودجه" value={detail.budgetHint || "—"} />
            <Row
              label="منبع"
              value={SOURCE_LABEL[detail.source || ""] || detail.source || "—"}
            />
            <div className="space-y-1">
              <span className="block text-xs font-medium text-slate-500">توضیح</span>
              <p className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm leading-7 text-slate-800">
                {detail.note?.trim() ? detail.note : "—"}
              </p>
            </div>
            <Row label="تاریخ ثبت" value={formatDateFa(detail.createdAt)} />

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Btn onClick={() => printOne(detail)}>
                <Printer size={14} />
                چاپ این درخواست
              </Btn>
              <Btn variant="ghost" onClick={() => setDetail(null)}>
                بستن
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({
  label,
  value,
  ltr,
}: {
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <span className="shrink-0 text-xs font-medium text-slate-500">{label}</span>
      <span
        className="break-words text-slate-800 sm:text-left"
        dir={ltr ? "ltr" : undefined}
      >
        {value}
      </span>
    </div>
  );
}
