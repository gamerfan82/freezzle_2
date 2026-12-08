"use client";

import type { AdminListingDetail } from "@/lib/api/adminModeration";
import {
  actionLabel,
  auditStatusTransition,
  formatModerationTimestamp,
  shortId,
} from "@/lib/admin/moderationModel";

export function ModerationAudit({ actions }: { actions: AdminListingDetail["moderationActions"] }) {
  return (
    <section aria-labelledby="audit-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="audit-heading" className="text-sm font-bold text-slate-900">
          تاریخچه بازبینی
        </h2>
        <p className="text-xs text-slate-500">حداکثر ۲۰ اقدام اخیر؛ فهرست کامل صفحه‌بندی ندارد.</p>
      </div>

      {actions.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          هنوز اقدامی ثبت نشده است.
        </p>
      ) : (
        <ol className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {actions.map((action) => (
            <li key={action.id} className="space-y-1.5 p-3 text-sm sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-800">{actionLabel(action.action)}</span>
                <span className="text-xs text-slate-500">
                  {formatModerationTimestamp(action.createdAt) ?? "—"}
                </span>
              </div>
              <p className="text-xs text-slate-600">{auditStatusTransition(action)}</p>
              {action.reason && (
                <p className="rounded-lg bg-slate-50 p-2 text-xs leading-5 text-slate-700">
                  {action.reason}
                </p>
              )}
              <p className="text-[11px] text-slate-500" dir="ltr">
                {action.mediaId ? `media: ${shortId(action.mediaId)} · ` : ""}
                admin: {shortId(action.administratorId)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
