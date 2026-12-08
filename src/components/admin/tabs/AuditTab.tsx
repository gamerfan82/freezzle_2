"use client";

import { RefreshBtn } from "../ui";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  formatDate,
  faNum,
  type AuditLog,
  AUDIT_KEY,
} from "@/lib/adminConfig";
import {
  countOnlineAdmins,
  getLiveAdminSessions,
  MAX_ADMIN_SESSIONS,
  type LiveAdminSession,
} from "@/lib/adminSessions";
import { TabHeader, Btn, Table, EmptyState, Badge, Card } from "../ui";
import { RefreshCw, Circle, Users } from "lucide-react";

export default function AuditTab() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [online, setOnline] = useState(0);
  const [sessions, setSessions] = useState<LiveAdminSession[]>([]);

  function reload() {
    setLogs(readAdminJson<AuditLog[]>(AUDIT_KEY) || []);
    setOnline(countOnlineAdmins());
    setSessions(getLiveAdminSessions());
  }

  useEffect(() => {
    reload();
    const t = setInterval(reload, 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <TabHeader
        title="لاگ ادمین"
        description="تاریخچه اقدامات مهم + وضعیت آنلاین مدیران (حداکثر ۲ نفر همزمان)."
        actions={
          <RefreshBtn onRefresh={reload} />
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11px] text-slate-500">مدیران آنلاین</p>
          <p
            className={`mt-1 flex items-center gap-2 font-mono text-2xl font-bold ${
              online >= MAX_ADMIN_SESSIONS ? "text-rose-600" : "text-emerald-600"
            }`}
          >
            <Circle size={12} className="fill-current" />
            {faNum(online)} / {faNum(MAX_ADMIN_SESSIONS)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {online >= MAX_ADMIN_SESSIONS
              ? "ظرفیت پر — ورود جدید مسدود است"
              : "ظرفیت آزاد برای ورود"}
          </p>
        </Card>

        <Card className="p-4 sm:col-span-2">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Users size={12} /> نشست‌های فعال
          </p>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500">هیچ نشستی فعال نیست</p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s, i) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-[10px] font-bold text-emerald-600">
                      {i + 1}
                    </span>
                    <span className="text-slate-800">{s.label || "admin"}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {s.id.slice(0, 8)}…
                    </span>
                  </div>
                  <div className="text-slate-500">
                    ورود: {formatDate(s.startedAt)} · آخرین فعالیت:{" "}
                    {formatDate(s.lastSeen)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {logs.length === 0 ? (
        <EmptyState text="هنوز اقدامی ثبت نشده." />
      ) : (
        <Table headers={["زمان", "اقدام", "جزئیات", "ادمین"]}>
          {logs.map((l) => (
            <tr key={l.id} className="hover:bg-slate-100/50">
              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                {formatDate(l.at)}
              </td>
              <td className="px-4 py-3">
                <Badge
                  color={
                    l.action.includes("login_blocked")
                      ? "red"
                      : l.action.includes("login")
                        ? "green"
                        : l.action.includes("logout")
                          ? "orange"
                          : "gold"
                  }
                >
                  {l.action}
                </Badge>
              </td>
              <td className="max-w-[320px] px-4 py-3 text-sm text-slate-800">
                {l.detail}
              </td>
              <td className="px-4 py-3 text-xs text-slate-500">{l.admin}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
