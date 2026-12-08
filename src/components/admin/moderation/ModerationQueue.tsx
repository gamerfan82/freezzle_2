"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge, Btn, Card, EmptyState, Spinner, TabHeader } from "@/components/admin/ui";
import type { AdminListingSummary } from "@/lib/api/adminModeration";
import {
  formatModerationNumber,
  formatModerationPrice,
  formatModerationTimestamp,
  QUEUE_TABS,
  statusLabel,
} from "@/lib/admin/moderationModel";
import { useModerationQueue } from "./useModerationQueue";

const STATUS_COLOR = {
  DRAFT: "gray",
  PENDING_REVIEW: "gold",
  PUBLISHED: "green",
  REJECTED: "red",
  SUSPENDED: "orange",
  SOLD: "blue",
  ARCHIVED: "gray",
} as const;

const ACTIVE_TAB = QUEUE_TABS[0]!;

/**
 * When `onOpen` is given the queue opens rows inside the current view (the
 * legacy admin panel tab) instead of navigating to `/admin/moderation/:id`.
 */
export function ModerationQueue({
  onOpen,
}: {
  onOpen?: (listingId: string) => void;
} = {}) {
  const [status, setStatus] = useState(ACTIVE_TAB.status);
  const { state, refresh, loadMore } = useModerationQueue(status);
  const tab = QUEUE_TABS.find((item) => item.status === status) ?? ACTIVE_TAB;

  if (state.forbidden) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm font-bold text-rose-700">دسترسی مدیر لازم است</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          حساب فعلی به صف بازبینی دسترسی ندارد. این درخواست به‌طور خودکار تکرار نمی‌شود.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          بازگشت به سایت
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <TabHeader
        title="صف بازبینی آگهی‌ها"
        description="فهرست بر اساس آخرین تغییر مرتب می‌شود، نه زمان ارسال. صفحه‌بندی یک پنجرهٔ متحرک است و ممکن است با ورود موارد تازه جابه‌جا شود."
        actions={
          <Btn variant="outline" onClick={refresh} disabled={state.phase === "loading"}>
            بروزرسانی
          </Btn>
        }
      />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="وضعیت صف">
        {QUEUE_TABS.map((item) => {
          const selected = item.status === status;
          return (
            <button
              key={item.status}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setStatus(item.status)}
              className={`rounded-xl px-3 py-2 text-sm transition-colors ${
                selected
                  ? "bg-blue-700 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <p className="text-xs leading-5 text-slate-500">{tab.description}</p>

      {state.refreshedAt && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
          فهرست بازخوانی شد · {formatModerationTimestamp(state.refreshedAt) ?? ""} ·{" "}
          {formatModerationNumber(state.items.length)} مورد بارگذاری‌شده
        </p>
      )}

      {state.error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800">
          <p>{state.error}</p>
          <Btn size="sm" variant="outline" className="mt-2" onClick={refresh}>
            تلاش دوباره
          </Btn>
        </div>
      )}

      {state.phase === "loading" && state.items.length === 0 ? (
        <div className="flex min-h-[30vh] items-center justify-center gap-2 text-sm text-slate-500">
          <Spinner /> در حال دریافت صف…
        </div>
      ) : state.items.length === 0 ? (
        <Card>
          <EmptyState text="در این وضعیت موردی برای نمایش نیست." />
        </Card>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {formatModerationNumber(state.items.length)} مورد بارگذاری‌شده (تعداد کل از سرور
            در دسترس نیست)
          </p>

          <ul className="space-y-2">
            {state.items.map((item) => (
              <QueueRow key={item.id} item={item} {...(onOpen ? { onOpen } : {})} />
            ))}
          </ul>

          {state.nextCursor !== null && (
            <div className="flex justify-center pt-1">
              <Btn variant="outline" onClick={loadMore} disabled={state.loadingMore}>
                {state.loadingMore ? "در حال بارگذاری…" : "بارگذاری بیشتر"}
              </Btn>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const ROW_CLASS =
  "block w-full rounded-2xl border border-slate-200 bg-white p-3 text-right shadow-sm transition hover:border-blue-200 hover:bg-blue-50/30 sm:p-4";

function QueueRow({
  item,
  onOpen,
}: {
  item: AdminListingSummary;
  onOpen?: (listingId: string) => void;
}) {
  const body = (
    <>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color={STATUS_COLOR[item.status]}>{statusLabel(item.status)}</Badge>
              {item.media.pending > 0 && (
                <Badge color="gold">
                  {formatModerationNumber(item.media.pending)} تصویر در انتظار
                </Badge>
              )}
            </div>
            <h3 className="mt-2 truncate text-sm font-bold text-slate-900">{item.title}</h3>
            <p className="mt-0.5 truncate text-xs text-slate-500" dir="ltr">
              {item.seller.email}
              {item.seller.displayName ? ` · ${item.seller.displayName}` : ""}
            </p>
          </div>

          <div className="text-left text-xs text-slate-500">
            <p>{formatModerationPrice(item.price)}</p>
            <p className="mt-0.5">
              {item.year.toLocaleString("fa-IR")} · {item.condition === "NEW" ? "نو" : "کارکرده"}
            </p>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span>آخرین تغییر: {formatModerationTimestamp(item.updatedAt) ?? "—"}</span>
          <span>تغییر محتوا: {formatModerationTimestamp(item.contentUpdatedAt) ?? "—"}</span>
          <span>
            تصاویر: {formatModerationNumber(item.media.approved)} تأیید ·{" "}
            {formatModerationNumber(item.media.pending)} در انتظار
          </span>
        </div>

        {item.rejection && (
          <p className="mt-2 line-clamp-2 rounded-lg bg-rose-50 p-2 text-xs leading-5 text-rose-800">
            دلیل رد: {item.rejection.reason}
          </p>
        )}
    </>
  );

  return (
    <li>
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(item.id)}
          className={`${ROW_CLASS} cursor-pointer`}
        >
          {body}
        </button>
      ) : (
        <Link href={`/admin/moderation/${item.id}`} className={ROW_CLASS}>
          {body}
        </Link>
      )}
    </li>
  );
}
