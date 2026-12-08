"use client";

import { useEffect, useState } from "react";
import { Info } from "lucide-react";

import { getAllMyListings, faNum, formatDate } from "@/lib/adminConfig";
import { Badge, Card } from "../ui";
import { ModerationDetail } from "../moderation/ModerationDetail";
import { ModerationQueue } from "../moderation/ModerationQueue";

/**
 * P4-ADMIN-01 — the listings tab is the first legacy tab connected to the real
 * backend. Approval/rejection/media decisions are server moderation decisions;
 * the browser-local records are kept, but only as a clearly labelled read-only
 * list, so no local status change can look like a backend moderation result.
 */
export default function ListingsTab() {
  const [openId, setOpenId] = useState<string | null>(null);

  if (openId) {
    return (
      <ModerationDetail listingId={openId} onBack={() => setOpenId(null)} />
    );
  }

  return (
    <div className="space-y-8">
      <ModerationQueue onOpen={setOpenId} />
      <LocalRecords />
    </div>
  );
}

const LOCAL_STATUS_LABEL: Record<string, string> = {
  pending: "در انتظار (محلی)",
  active: "فعال (محلی)",
  rejected: "ردشده (محلی)",
  expired: "منقضی (محلی)",
  draft: "پیش‌نویس (محلی)",
};

function LocalRecords() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    setItems(getAllMyListings());
  }, []);

  return (
    <section aria-labelledby="local-records-heading" className="space-y-3">
      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
        <div>
          <h2
            id="local-records-heading"
            className="text-sm font-bold text-slate-800"
          >
            آگهی‌های ذخیره‌شده در این مرورگر (محلی)
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            این رکوردها فقط در localStorage همین مرورگر هستند و در سرور ثبت
            نشده‌اند. تأیید یا رد آن‌ها از این پنل ممکن نیست و وضعیت آگهی در
            بک‌اند را تغییر نمی‌دهد؛ بازبینی واقعی فقط در صف بالا انجام می‌شود.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <p className="p-4 text-xs text-slate-500">
            رکورد محلی ذخیره نشده است.
          </p>
        </Card>
      ) : (
        <Card className="p-0">
          <p className="border-b border-slate-200 p-3 text-xs text-slate-500">
            {faNum(items.length)} رکورد محلی — بدون اتصال به بک‌اند
          </p>
          <ul className="divide-y divide-slate-100">
            {items.map((item) => (
              <li
                key={`${item._storageKey || ""}${item.id}`}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
              >
                <span className="min-w-0 truncate text-slate-800">
                  {item.title ||
                    `${item.brand || ""} ${item.model || ""}`.trim() ||
                    "بدون عنوان"}
                </span>
                <span className="flex items-center gap-2 text-slate-500">
                  <Badge color="gray">
                    {LOCAL_STATUS_LABEL[item.status] ?? item.status ?? "—"}
                  </Badge>
                  <span>{formatDate(item.createdAt || item.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
