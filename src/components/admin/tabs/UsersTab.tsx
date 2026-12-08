"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  getAllMyListings,
  readAdminJson,
  writeAdminJson,
  banPhone,
  unbanPhone,
  isPhoneBanned,
  isValidIranPhone,
  logAdminAction,
  uid,
  faNum,
  formatDate,
  type Report,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  Badge,
  EmptyState,
  Modal,
  TextArea,
  Card,
  Select,
} from "../ui";
import {
  Ban,
  Check,
  Search,
  AlertTriangle,
  MessageSquareOff,
  ShieldOff,
  Eye,
  Flag,
  Phone,
  User,
} from "lucide-react";

/** شماره‌هایی که فقط از چت محروم شده‌اند */
const CHAT_BAN_KEY = "freezzle_chat_banned";
/** اخطارها: { phone, message, at, admin }[] */
const WARNINGS_KEY = "freezzle_user_warnings";

type Filter = "all" | "reported" | "banned" | "chat_banned" | "warned";

interface Warning {
  id: string;
  phone: string;
  message: string;
  at: string;
  admin: string;
}

interface UserRow {
  phone: string;
  banned: boolean;
  chatBanned: boolean;
  reportCount: number;
  warningCount: number;
  lastReportReason?: string;
  listingCount: number;
}

export default function UsersTab() {
  const [phones, setPhones] = useState<string[]>([]);
  const [banned, setBanned] = useState<string[]>([]);
  const [chatBanned, setChatBanned] = useState<string[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [filter, setFilter] = useState<Filter>("reported");
  const [q, setQ] = useState("");
  const [manual, setManual] = useState("");
  const [detailPhone, setDetailPhone] = useState<string | null>(null);
  const [warnModal, setWarnModal] = useState<string | null>(null);
  const [warnMsg, setWarnMsg] = useState(
    "شما یک اخطار دریافت کردید. در صورت تکرار تخلف، حساب شما مسدود خواهد شد."
  );

  function reload() {
    const fromListings = getAllMyListings()
      .map((l) => (l.phone || "").replace(/\s/g, ""))
      .filter(Boolean);

    const convs = readAdminJson<any[]>("freezzle_conversations") || [];
    setConversations(convs);
    const fromChats = convs
      .flatMap((c: any) =>
        [c.buyerPhone, c.sellerPhone, c.phone].filter(Boolean)
      )
      .map((p: string) => p.replace(/\s/g, ""));

    const reps = readAdminJson<Report[]>("freezzle_reports") || [];
    setReports(reps);
    const fromReports = reps
      .flatMap((r) => [r.targetPhone, r.reporterPhone].filter(Boolean))
      .map((p) => (p as string).replace(/\s/g, ""));

    const bannedList = readAdminJson<string[]>("freezzle_banned_users") || [];
    setBanned(bannedList);

    const chatBanList = readAdminJson<string[]>(CHAT_BAN_KEY) || [];
    setChatBanned(chatBanList);

    const warns = readAdminJson<Warning[]>(WARNINGS_KEY) || [];
    setWarnings(warns);

    const unique = Array.from(
      new Set([
        ...fromListings,
        ...fromChats,
        ...fromReports,
        ...bannedList,
        ...chatBanList,
        ...warns.map((w) => w.phone),
      ])
    );
    setPhones(unique);
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  const rows: UserRow[] = useMemo(() => {
    const listingCounts: Record<string, number> = {};
    getAllMyListings().forEach((l) => {
      const p = (l.phone || "").replace(/\s/g, "");
      if (p) listingCounts[p] = (listingCounts[p] || 0) + 1;
    });

    return phones.map((phone) => {
      const userReports = reports.filter(
        (r) => (r.targetPhone || "").replace(/\s/g, "") === phone
      );
      const userWarns = warnings.filter((w) => w.phone === phone);
      return {
        phone,
        banned: banned.includes(phone) || isPhoneBanned(phone),
        chatBanned: chatBanned.includes(phone),
        reportCount: userReports.length,
        warningCount: userWarns.length,
        lastReportReason: userReports[0]?.reason,
        listingCount: listingCounts[phone] || 0,
      };
    });
  }, [phones, banned, chatBanned, reports, warnings]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (filter === "reported" && r.reportCount === 0) return false;
      if (filter === "banned" && !r.banned) return false;
      if (filter === "chat_banned" && !r.chatBanned) return false;
      if (filter === "warned" && r.warningCount === 0) return false;
      if (q && !r.phone.includes(q)) return false;
      return true;
    });
  }, [rows, filter, q]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      reported: rows.filter((r) => r.reportCount > 0).length,
      banned: rows.filter((r) => r.banned).length,
      chat_banned: rows.filter((r) => r.chatBanned).length,
      warned: rows.filter((r) => r.warningCount > 0).length,
    }),
    [rows]
  );

  /* ─── اکشن‌ها ─── */
  function handleBan(phone: string) {
    banPhone(phone);
    // بن کامل = از چت هم محروم
    const next = Array.from(new Set([...chatBanned, phone]));
    writeAdminJson(CHAT_BAN_KEY, next);
    setChatBanned(next);
    notify(phone, "حساب شما مسدود شد", "دسترسی شما به سایت و چت قطع شده است.");
    logAdminAction("full_ban", `بلاک کامل ${phone}`);
    reload();
  }

  function handleUnban(phone: string) {
    unbanPhone(phone);
    // بلاک کامل، بن چت هم اضافه کرده بود؛ با رفع بلاک آن هم برداشته شود
    const nextChat = chatBanned.filter((p) => p !== phone);
    writeAdminJson(CHAT_BAN_KEY, nextChat);
    setChatBanned(nextChat);
    logAdminAction("unban", `رفع مسدودی ${phone}`);
    reload();
  }

  function handleChatBan(phone: string) {
    if (chatBanned.includes(phone)) {
      const next = chatBanned.filter((p) => p !== phone);
      writeAdminJson(CHAT_BAN_KEY, next);
      setChatBanned(next);
      logAdminAction("chat_unban", `رفع بن چت ${phone}`);
    } else {
      const next = [...chatBanned, phone];
      writeAdminJson(CHAT_BAN_KEY, next);
      setChatBanned(next);
      notify(
        phone,
        "محرومیت از چت",
        "شما از ارسال پیام در چت محروم شده‌اید."
      );
      logAdminAction("chat_ban", `بن چت ${phone}`);
    }
    reload();
  }

  function openWarn(phone: string) {
    setWarnModal(phone);
    setWarnMsg(
      "شما یک اخطار دریافت کردید. در صورت تکرار تخلف، حساب شما مسدود خواهد شد."
    );
  }

  function confirmWarn() {
    if (!warnModal) return;
    const w: Warning = {
      id: uid(),
      phone: warnModal,
      message: warnMsg,
      at: new Date().toISOString(),
      admin: "admin",
    };
    const next = [w, ...warnings];
    writeAdminJson(WARNINGS_KEY, next.slice(0, 500));
    setWarnings(next);
    notify(warnModal, "اخطار از مدیریت", warnMsg);
    logAdminAction("user_warning", `اخطار به ${warnModal}`);
    setWarnModal(null);
  }

  function banManual() {
    const p = manual.replace(/\s/g, "");
    if (!isValidIranPhone(p)) {
      alert("شماره معتبر نیست (۱۱ رقم، شروع با ۰۹)");
      return;
    }
    handleBan(p);
    setManual("");
  }

  function notify(phone: string, title: string, body: string) {
    const list = readAdminJson<any[]>("freezzle_notifications") || [];
    list.unshift({
      id: uid(),
      title,
      body,
      type: "warning",
      read: false,
      createdAt: new Date().toISOString(),
      target: phone,
    });
    writeAdminJson("freezzle_notifications", list.slice(0, 200));
  }

  /* جزئیات کاربر انتخاب‌شده */
  const detailReports = detailPhone
    ? reports.filter(
        (r) => (r.targetPhone || "").replace(/\s/g, "") === detailPhone
      )
    : [];
  const detailWarns = detailPhone
    ? warnings.filter((w) => w.phone === detailPhone)
    : [];
  const detailChats = detailPhone
    ? conversations.filter((c) => {
        const phones = [c.buyerPhone, c.sellerPhone, c.phone]
          .filter(Boolean)
          .map((p: string) => p.replace(/\s/g, ""));
        return phones.includes(detailPhone);
      })
    : [];
  const detailRow = detailPhone
    ? rows.find((r) => r.phone === detailPhone)
    : null;

  return (
    <div>
      <TabHeader
        title="کاربران و مسدودی"
        description="گزارش‌شده‌ها، مسدودها و اخطارها — اخطار، بن چت، یا بلاک کامل اکانت."
        actions={
          <RefreshBtn onRefresh={reload} />
        }
      />

      {/* بلاک دستی */}
      <Card className="mb-5 p-4">
        <p className="mb-3 text-xs font-medium text-slate-500">
          بلاک کامل دستی (دیگر نمی‌تواند وارد شود)
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            value={manual}
            onChange={setManual}
            placeholder="09xxxxxxxxx"
            className="min-w-[180px] flex-1"
          />
          <Btn variant="danger" onClick={banManual}>
            <ShieldOff size={14} /> بلاک کامل
          </Btn>
        </div>
      </Card>

      {/* فیلتر */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {(
          [
            ["reported", "گزارش‌شده"],
            ["banned", "بلاک کامل"],
            ["chat_banned", "بن چت"],
            ["warned", "اخطار گرفته"],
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
          placeholder="جستجوی شماره..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState text="موردی یافت نشد." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => (
            <Card
              key={r.phone}
              className="cursor-pointer p-4 transition-colors hover:border-amber-400"
            >
              <div onClick={() => setDetailPhone(r.phone)}>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                      <User size={16} />
                    </div>
                    <span className="font-mono text-sm text-slate-800">
                      {r.phone}
                    </span>
                  </div>
                </div>

                <div className="mb-3 flex flex-wrap gap-1">
                  {r.banned && <Badge color="red">بلاک کامل</Badge>}
                  {r.chatBanned && <Badge color="orange">بن چت</Badge>}
                  {r.reportCount > 0 && (
                    <Badge color="orange">
                      {faNum(r.reportCount)} گزارش
                    </Badge>
                  )}
                  {r.warningCount > 0 && (
                    <Badge color="gold">
                      {faNum(r.warningCount)} اخطار
                    </Badge>
                  )}
                  {!r.banned &&
                    !r.chatBanned &&
                    r.reportCount === 0 &&
                    r.warningCount === 0 && (
                      <Badge color="green">عادی</Badge>
                    )}
                </div>

                {r.lastReportReason && (
                  <p className="mb-2 line-clamp-2 text-[11px] text-slate-500">
                    آخرین گزارش: {r.lastReportReason}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  {faNum(r.listingCount)} آگهی
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-200 pt-3">
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => openWarn(r.phone)}
                >
                  <AlertTriangle size={12} /> اخطار
                </Btn>
                <Btn
                  size="sm"
                  variant={r.chatBanned ? "success" : "outline"}
                  onClick={() => handleChatBan(r.phone)}
                >
                  <MessageSquareOff size={12} />
                  {r.chatBanned ? "رفع بن چت" : "بن چت"}
                </Btn>
                {r.banned ? (
                  <Btn
                    size="sm"
                    variant="success"
                    onClick={() => handleUnban(r.phone)}
                  >
                    <Check size={12} /> رفع بلاک
                  </Btn>
                ) : (
                  <Btn
                    size="sm"
                    variant="danger"
                    onClick={() => handleBan(r.phone)}
                  >
                    <ShieldOff size={12} /> بلاک کامل
                  </Btn>
                )}
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => setDetailPhone(r.phone)}
                >
                  <Eye size={12} />
                </Btn>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ─── جزئیات کاربر ─── */}
      <Modal
        open={!!detailPhone}
        onClose={() => setDetailPhone(null)}
        title={`کاربر ${detailPhone || ""}`}
        wide
      >
        {detailPhone && detailRow && (
          <div className="space-y-5">
            {/* وضعیت */}
            <div className="flex flex-wrap gap-2">
              {detailRow.banned && <Badge color="red">بلاک کامل</Badge>}
              {detailRow.chatBanned && <Badge color="orange">بن چت</Badge>}
              {detailRow.reportCount > 0 && (
                <Badge color="orange">
                  {faNum(detailRow.reportCount)} گزارش
                </Badge>
              )}
              {detailRow.warningCount > 0 && (
                <Badge color="gold">
                  {faNum(detailRow.warningCount)} اخطار
                </Badge>
              )}
            </div>

            {/* اکشن‌های سریع */}
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" variant="outline" onClick={() => openWarn(detailPhone)}>
                <AlertTriangle size={13} /> اخطار
              </Btn>
              <Btn
                size="sm"
                variant={detailRow.chatBanned ? "success" : "outline"}
                onClick={() => handleChatBan(detailPhone)}
              >
                <MessageSquareOff size={13} />
                {detailRow.chatBanned ? "رفع بن چت" : "بن از چت"}
              </Btn>
              {detailRow.banned ? (
                <Btn size="sm" variant="success" onClick={() => handleUnban(detailPhone)}>
                  <Check size={13} /> رفع بلاک کامل
                </Btn>
              ) : (
                <Btn size="sm" variant="danger" onClick={() => handleBan(detailPhone)}>
                  <ShieldOff size={13} /> بلاک کامل اکانت
                </Btn>
              )}
            </div>

            {/* گزارش‌ها و دلایل */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Flag size={14} /> گزارش‌ها و دلایل
              </h4>
              {detailReports.length === 0 ? (
                <p className="text-xs text-slate-500">گزارشی ثبت نشده</p>
              ) : (
                <div className="space-y-2">
                  {detailReports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Badge
                          color={
                            r.status === "open"
                              ? "orange"
                              : r.status === "resolved"
                                ? "green"
                                : "gray"
                          }
                        >
                          {r.status === "open"
                            ? "باز"
                            : r.status === "resolved"
                              ? "حل‌شده"
                              : "رد شده"}
                        </Badge>
                        <span className="text-[10px] text-slate-500">
                          {formatDate(r.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800">{r.reason}</p>
                      {r.reporterPhone && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          گزارش‌دهنده: {r.reporterPhone}
                        </p>
                      )}
                      {r.listingId && (
                        <p className="text-[11px] text-slate-500">
                          آگهی: {r.listingId}
                        </p>
                      )}
                      {r.adminNote && (
                        <p className="mt-1 text-[11px] text-amber-700">
                          یادداشت ادمین: {r.adminNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* اخطارها */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <AlertTriangle size={14} /> اخطارها
              </h4>
              {detailWarns.length === 0 ? (
                <p className="text-xs text-slate-500">اخطاری نیست</p>
              ) : (
                <div className="space-y-2">
                  {detailWarns.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <p className="text-sm text-slate-800">{w.message}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {formatDate(w.at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* چت‌ها */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Phone size={14} /> چت‌های این کاربر
              </h4>
              {detailChats.length === 0 ? (
                <p className="text-xs text-slate-500">گفتگویی یافت نشد</p>
              ) : (
                <div className="max-h-72 space-y-3 overflow-y-auto">
                  {detailChats.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <p className="mb-2 text-xs text-slate-500">
                        {c.listingTitle || c.listingId || "گفتگو"} · خریدار:{" "}
                        {c.buyerPhone || "—"} · فروشنده: {c.sellerPhone || "—"}
                      </p>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto">
                        {(c.messages || []).map((m: any, i: number) => {
                          const isTarget =
                            // پیام‌های مرتبط با این کاربر — تقریبی بر اساس who
                            true;
                          return (
                            <div
                              key={i}
                              className={`rounded-lg px-2.5 py-1.5 text-xs ${
                                m.who === "in"
                                  ? "bg-slate-100 text-slate-800"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              <span className="text-[10px] opacity-50">
                                {m.who === "in" ? "خریدار" : "فروشنده"} ·{" "}
                                {formatDate(m.at)}
                              </span>
                              <p className="mt-0.5">{m.text || m.body}</p>
                            </div>
                          );
                        })}
                        {(c.messages || []).length === 0 && (
                          <p className="text-[11px] text-slate-500">بدون پیام</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-3">
              <Btn variant="ghost" onClick={() => setDetailPhone(null)}>
                بستن
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* مودال اخطار */}
      <Modal
        open={!!warnModal}
        onClose={() => setWarnModal(null)}
        title="ارسال اخطار"
      >
        {warnModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              به شماره{" "}
              <span className="font-mono text-slate-800">{warnModal}</span>
            </p>
            <TextArea
              label="متن اخطار"
              value={warnMsg}
              onChange={setWarnMsg}
              rows={4}
            />
            <div className="flex gap-2">
              <Btn variant="outline" onClick={confirmWarn}>
                <AlertTriangle size={14} /> ارسال اخطار
              </Btn>
              <Btn variant="ghost" onClick={() => setWarnModal(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
