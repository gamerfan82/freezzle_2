"use client";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  faNum,
} from "@/lib/adminConfig";
import { TabHeader, Card, EmptyState, Table } from "../ui";

export default function StatsTab() {
  const [favorites, setFavorites] = useState<any[]>([]);
  const [visits, setVisits] = useState<Record<string, number>>({});

  useEffect(() => {
    setFavorites(readAdminJson<any[]>("freezzle_favorites") || []);
    setVisits(readAdminJson<Record<string, number>>("freezzle_listing_visits") || {});
  }, []);

  const visitEntries = Object.entries(visits).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-5">
      <TabHeader
        title="علاقه و بازدید"
        description="علاقه‌مندی‌های کاربران و شمارنده بازدید آگهی‌ها."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            علاقه‌مندی‌ها ({faNum(favorites.length)})
          </h3>
          {favorites.length === 0 ? (
            <EmptyState text="علاقه‌مندی ثبت نشده." />
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {favorites.slice(0, 50).map((f, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500"
                >
                  {typeof f === "string"
                    ? f
                    : f.listingId || f.id || JSON.stringify(f).slice(0, 60)}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            بازدید آگهی‌ها ({faNum(visitEntries.length)})
          </h3>
          {visitEntries.length === 0 ? (
            <EmptyState text="بازدیدی ثبت نشده." />
          ) : (
            <Table headers={["آگهی", "بازدید"]}>
              {visitEntries.slice(0, 30).map(([id, count]) => (
                <tr key={id}>
                  <td className="px-4 py-2 font-mono text-xs text-slate-500">
                    {id}
                  </td>
                  <td className="px-4 py-2 font-mono text-slate-800">
                    {faNum(count)}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
