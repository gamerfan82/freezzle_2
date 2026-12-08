"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  banPhone,
  getAllMyListings,
  formatDate,
  faNum,
  type Report,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Badge,
  EmptyState,
  Modal,
  TextArea,
  Card,
} from "../ui";
import {
  Check,
  X,
  Ban,
  Eye,
  Flag,
  Car,
  Phone,
  User,
  RefreshCw,
  Search,
} from "lucide-react";

const KEY = "freezzle_reports";

type Filter = "all" | "open" | "resolved" | "dismissed";

const STATUS_LABEL: Record<string, string> = {
  open: "باز",
  resolved: "حل‌شده",
  dismissed: "رد شده",
};

const STATUS_COLOR: Record<string, "orange" | "green" | "gray"> = {
  open: "orange",
  resolved: "green",
  dismissed: "gray",
};

export default function ReportsTab() {
  const [items, setItems] = useState<Report[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Report | null>(null);
  const [noteModal, setNoteModal] = useState<Report | null>(null);
  const [note, setNote] = useState("");
  const [action, setAction] = useState<"resolved" | "dismissed">("resolved");

  function reload() {
    const reports = readAdminJson<Report[]>(KEY) || [];
    // جدیدترین اول
    reports.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    );
    setItems(reports);
    setListings(getAllMyListings());
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  function saveAll(next: Report[]) {
    writeAdminJson(KEY, next);
    setItems(next);
  }

  function setStatus(r: Report, status: Report["status"], adminNote?: string) {
    const next = items.map((x) =>
      x.id === r.id
        ? {
            ...x,
            status,
            resolvedAt:
              status !== "open" ? new Date().toISOString() : undefined,
            adminNote: adminNote || x.adminNote,
          }
        : x
    );
    saveAll(next);
    logAdminAction("report_status", `گزارش ${r.id} → ${status}`);
    setNoteModal(null);
    setDetail(null);
    setNote("");
  }

  function openResolve(r: Report, act: "resolved" | "dismissed") {
    setNoteModal(r);
    setAction(act);
    setNote(r.adminNote || "");
  }

  const filtered = useMemo(() => {
    return items.filter((r) => {
      if (filter !== "all" && r.status !== filter) return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        (r.reason || "").toLowerCase().includes(s) ||
        (r.targetPhone || "").includes(s) ||
        (r.reporterPhone || "").includes(s) ||
        (r.listingId || "").includes(s) ||
        (r.id || "").includes(s)
      );
    });
  }, [items, filter, q]);

  const counts = useMemo(() => {
    const c = { all: items.length, open: 0, resolved: 0, dismissed: 0 };
    items.forEach((r) => {
      if (r.status === "open") c.open++;
      else if (r.status === "resolved") c.resolved++;
      else if (r.status === "dismissed") c.dismissed++;
    });
    return c;
  }, [items]);

  function findListing(listingId?: string) {
    if (!listingId) return null;
    return listings.find((l) => l.id === listingId) || null;
  }

  return (
    <div>
      <TabHeader
        title="گزارش‌ها"
        description="تمام گزارش‌های کاربران — روی هر کدام بزنید تا ببینید دقیقاً چه چیزی گزارش شده."
        actions={
          <RefreshBtn onRefresh={reload} />
        }
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {(
          [
            ["open", "باز"],
            ["resolved", "حل‌شده"],
            ["dismissed", "رد شده"],
            ["all", "همه"],
          ] as [Filter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filter === key
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-100 text-slate-500 hover:text-slate-900"
            }`}
          >
            {label}
            <span className="mr-1.5 font-mono opacity-70">
              {faNum(counts[key] || 0)}
            </span>
          </button>
        ))}
      </div>

      <div className="relative mb-5 max-w-md">
        <Search
          size={14}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو دلیل، شماره، شناسه آگهی..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          text={
            filter === "open"
              ? "گزارش بازی نیست."
              : "گزارشی با این فیلتر یافت نشد."
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => {
            const listing = findListing(r.listingId);
            return (
              <Card
                key={r.id}
                className="cursor-pointer overflow-hidden p-0 transition-colors hover:border-amber-400"
              >
                <div className="p-4" onClick={() => setDetail(r)}>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                        <Flag size={14} />
                      </div>
                      <Badge color={STATUS_COLOR[r.status] || "gray"}>
                        {STATUS_LABEL[r.status] || r.status}
                      </Badge>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {formatDate(r.createdAt)}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-sm font-medium text-slate-800">
                    {r.reason || "بدون دلیل"}
                  </p>

                  <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                    {r.listingId && (
                      <p className="flex items-center gap-1">
                        <Car size={11} />
                        آگهی:{" "}
                        <span className="text-slate-800">
                          {listing
                            ? listing.title ||
                              `${listing.brand || ""} ${listing.model || ""}`
                            : r.listingId}
                        </span>
                      </p>
                    )}
                    {r.targetPhone && (
                      <p className="flex items-center gap-1 font-mono">
                        <User size={11} /> هدف: {r.targetPhone}
                      </p>
                    )}
                    {r.reporterPhone && (
                      <p className="flex items-center gap-1 font-mono">
                        <Phone size={11} /> گزارش‌دهنده: {r.reporterPhone}
                      </p>
                    )}
                  </div>
                </div>

                {r.status === "open" && (
                  <div className="flex gap-1.5 border-t border-slate-200 p-2.5">
                    <Btn
                      size="sm"
                      variant="success"
                      className="flex-1"
                      onClick={() => openResolve(r, "resolved")}
                    >
                      <Check size={12} /> حل
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      className="flex-1"
                      onClick={() => openResolve(r, "dismissed")}
                    >
                      <X size={12} /> رد گزارش
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setDetail(r)}>
                      <Eye size={12} />
                    </Btn>
                  </div>
                )}

                {r.status !== "open" && (
                  <div className="flex justify-end border-t border-slate-200 px-2.5 py-2">
                    <Btn size="sm" variant="ghost" onClick={() => setDetail(r)}>
                      <Eye size={12} /> جزئیات
                    </Btn>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ─── جزئیات کامل گزارش + محتوای گزارش‌شده ─── */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title="جزئیات گزارش"
        wide
      >
        {detail && (
          <ReportDetail
            report={detail}
            listing={findListing(detail.listingId)}
            onResolve={() => openResolve(detail, "resolved")}
            onDismiss={() => openResolve(detail, "dismissed")}
            onBanTarget={() => {
              if (detail.targetPhone) {
                banPhone(detail.targetPhone);
                setStatus(detail, "resolved", "هدف مسدود شد");
              }
            }}
            onClose={() => setDetail(null)}
          />
        )}
      </Modal>

      {/* مودال حل / رد */}
      <Modal
        open={!!noteModal}
        onClose={() => setNoteModal(null)}
        title={action === "resolved" ? "حل گزارش" : "رد گزارش"}
      >
        {noteModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500 line-clamp-2">
              {noteModal.reason}
            </p>
            <TextArea
              label="یادداشت ادمین (اختیاری)"
              value={note}
              onChange={setNote}
              rows={3}
            />
            <div className="flex gap-2">
              <Btn
                variant={action === "resolved" ? "success" : "outline"}
                onClick={() =>
                  noteModal && setStatus(noteModal, action, note)
                }
              >
                {action === "resolved" ? "حل‌شده" : "رد گزارش"}
              </Btn>
              <Btn variant="ghost" onClick={() => setNoteModal(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ReportDetail({
  report: r,
  listing,
  onResolve,
  onDismiss,
  onBanTarget,
  onClose,
}: {
  report: Report;
  listing: any | null;
  onResolve: () => void;
  onDismiss: () => void;
  onBanTarget: () => void;
  onClose: () => void;
}) {
  const img =
    listing?.images?.[0] ||
    listing?.image ||
    listing?.cover ||
    listing?.photos?.[0] ||
    null;

  return (
    <div className="space-y-5">
      {/* وضعیت و دلیل */}
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge color={STATUS_COLOR[r.status] || "gray"}>
            {STATUS_LABEL[r.status] || r.status}
          </Badge>
          <span className="text-[11px] text-slate-500">
            {formatDate(r.createdAt)}
          </span>
        </div>
        <h3 className="text-base font-bold text-slate-800">
          {r.reason || "بدون دلیل"}
        </h3>
        {r.adminNote && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
            یادداشت ادمین: {r.adminNote}
          </p>
        )}
      </div>

      {/* طرفین */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">گزارش‌دهنده</p>
          <p className="mt-1 font-mono text-sm text-slate-800">
            {r.reporterPhone || "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">هدف گزارش</p>
          <p className="mt-1 font-mono text-sm text-slate-800">
            {r.targetPhone || "—"}
          </p>
        </div>
      </div>

      {/* محتوای گزارش‌شده — آگهی */}
      {r.listingId && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Car size={12} /> آگهی گزارش‌شده
            </p>
          </div>
          {listing ? (
            <div className="p-4">
              <div className="flex gap-4">
                <div className="h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={img}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-300">
                      <Car size={28} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-800">
                    {listing.title ||
                      `${listing.brand || ""} ${listing.model || ""}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[listing.brand, listing.model, listing.year]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-2 font-mono text-sm text-amber-700">
                    {listing.price
                      ? `${faNum(listing.price)} تومان`
                      : "توافقی"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {listing.phone && (
                      <span className="font-mono">{listing.phone}</span>
                    )}
                    {(listing.zone || listing.freeZone) && (
                      <span>{listing.zone || listing.freeZone}</span>
                    )}
                    <span>
                      وضعیت: {listing.status || "active"}
                    </span>
                  </div>
                </div>
              </div>
              {(listing.description || listing.desc) && (
                <p className="mt-3 line-clamp-4 text-xs leading-6 text-slate-500">
                  {listing.description || listing.desc}
                </p>
              )}
              <p className="mt-2 text-[10px] text-slate-500">
                شناسه: {listing.id}
              </p>
            </div>
          ) : (
            <div className="p-4">
              <p className="text-sm text-slate-500">
                آگهی با شناسه{" "}
                <span className="font-mono text-slate-800">{r.listingId}</span>{" "}
                در localStorage یافت نشد (ممکن است حذف شده باشد).
              </p>
            </div>
          )}
        </div>
      )}

      {/* اگر فقط شماره هدف بود بدون آگهی */}
      {!r.listingId && r.targetPhone && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-medium text-slate-500">
            گزارش روی کاربر / شماره
          </p>
          <p className="font-mono text-base text-slate-800">{r.targetPhone}</p>
        </div>
      )}

      {/* اکشن‌ها */}
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {r.status === "open" && (
          <>
            <Btn variant="success" onClick={onResolve}>
              <Check size={14} /> حل‌شده
            </Btn>
            <Btn variant="outline" onClick={onDismiss}>
              <X size={14} /> رد گزارش
            </Btn>
          </>
        )}
        {r.targetPhone && (
          <Btn variant="danger" onClick={onBanTarget}>
            <Ban size={14} /> مسدود کردن هدف
          </Btn>
        )}
        <div className="flex-1" />
        <Btn variant="ghost" onClick={onClose}>
          بستن
        </Btn>
      </div>
    </div>
  );
}
