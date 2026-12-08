"use client";

import { RefreshBtn } from "../ui";

import { useEffect, useRef, useState, useMemo } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  formatDate,
  faNum,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Badge,
  EmptyState,
  Card,
  Input,
  Modal,
  TextArea,
} from "../ui";
import {
  MessageSquare,
  EyeOff,
  Lock,
  Unlock,
  Search,
  RefreshCw,
  AlertTriangle,
  User,
} from "lucide-react";

const KEY = "freezzle_conversations";

type ChatStatus = "active" | "closed" | "hidden";

interface ChatMsg {
  who?: "in" | "out";
  text?: string;
  body?: string;
  at?: string;
  status?: string;
}

interface Conversation {
  id: string;
  listingId?: string;
  listingTitle?: string;
  buyerPhone?: string;
  sellerPhone?: string;
  phone?: string;
  messages?: ChatMsg[];
  updatedAt?: string;
  createdAt?: string;
  status?: ChatStatus;
  closedReason?: string;
  closedAt?: string;
  hidden?: boolean;
}

type Filter = "all" | "active" | "closed" | "hidden";

export default function ChatsTab() {
  const [items, setItems] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [q, setQ] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const [closeModal, setCloseModal] = useState<Conversation | null>(null);
  const [closeReason, setCloseReason] = useState(
    "این گفتگو به دلیل نقض قوانین توسط مدیریت بسته شد."
  );

  function reload() {
    const raw = readAdminJson<Conversation[]>(KEY) || [];
    // نرمال‌سازی وضعیت
    const normalized = raw.map((c) => {
      let status: ChatStatus = c.status || "active";
      if (c.hidden && status === "active") status = "hidden";
      return { ...c, status };
    });
    // جدیدترین‌ها اول
    normalized.sort((a, b) => {
      const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return tb - ta;
    });
    setItems(normalized);
    // selected را با داده تازه همگام کن (بدون closure کهنه)
    setSelected((prev) =>
      prev ? normalized.find((c) => c.id === prev.id) || null : prev
    );
  }

  useEffect(() => {
    reload();
    // هر ۴ ثانیه رفرش — وقتی چت جدید شروع شود اینجا می‌آید
    const t = setInterval(reload, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // روی موبایل با انتخاب چت، به پنل پیام‌ها برو
  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId && window.innerWidth < 1024) {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedId]);

  function saveAll(next: Conversation[]) {
    writeAdminJson(KEY, next);
    setItems(next);
  }

  function updateChat(id: string, patch: Partial<Conversation>) {
    const next = items.map((c) => (c.id === id ? { ...c, ...patch } : c));
    saveAll(next);
    if (selected?.id === id) setSelected({ ...selected, ...patch });
  }

  function openClose(c: Conversation) {
    setCloseModal(c);
    setCloseReason("این گفتگو به دلیل نقض قوانین توسط مدیریت بسته شد.");
  }

  function confirmClose() {
    if (!closeModal) return;
    const now = new Date().toISOString();
    const conv = items.find((c) => c.id === closeModal.id);
    updateChat(closeModal.id, {
      status: "closed",
      closedReason: closeReason,
      closedAt: now,
      hidden: false,
      updatedAt: now,
      messages: [
        ...(conv?.messages || []),
        { who: "out" as const, text: `🔒 ${closeReason}`, at: now, status: "sent" },
      ],
    });
    logAdminAction(
      "chat_close",
      `بستن چت ${closeModal.id}: ${closeReason.slice(0, 60)}`
    );
    setCloseModal(null);
  }

  function reopen(c: Conversation) {
    updateChat(c.id, {
      status: "active",
      closedReason: undefined,
      closedAt: undefined,
      hidden: false,
    });
    logAdminAction("chat_reopen", `بازگشایی چت ${c.id}`);
  }

  function hide(c: Conversation) {
    updateChat(c.id, { status: "hidden", hidden: true });
    logAdminAction("chat_hide", `مخفی کردن چت ${c.id}`);
  }

  function unhide(c: Conversation) {
    updateChat(c.id, { status: "active", hidden: false });
    logAdminAction("chat_unhide", `نمایش مجدد چت ${c.id}`);
  }

  const filtered = useMemo(() => {
    return items.filter((c) => {
      const st = c.status || "active";
      if (filter === "active" && st !== "active") return false;
      if (filter === "closed" && st !== "closed") return false;
      if (filter === "hidden" && st !== "hidden") return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        (c.listingTitle || "").toLowerCase().includes(s) ||
        (c.listingId || "").includes(s) ||
        (c.buyerPhone || "").includes(s) ||
        (c.sellerPhone || "").includes(s) ||
        (c.id || "").includes(s)
      );
    });
  }, [items, filter, q]);

  const counts = useMemo(() => {
    const c = { all: items.length, active: 0, closed: 0, hidden: 0 };
    items.forEach((x) => {
      const st = x.status || "active";
      if (st === "active") c.active++;
      else if (st === "closed") c.closed++;
      else if (st === "hidden") c.hidden++;
    });
    return c;
  }, [items]);

  const statusBadge = (st?: string) => {
    if (st === "closed") return <Badge color="red">بسته شده</Badge>;
    if (st === "hidden") return <Badge color="gray">مخفی</Badge>;
    return <Badge color="green">فعال</Badge>;
  };

  return (
    <div>
      <TabHeader
        title="چت‌ها"
        description="هر گفتگویی که بین دو نفر شروع شود اینجا نمایش داده می‌شود. در صورت تخلف می‌توانید چت را ببندید."
        actions={
          <RefreshBtn onRefresh={reload} />
        }
      />

      {/* فیلتر */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {(
          [
            ["active", "فعال"],
            ["closed", "بسته شده"],
            ["hidden", "مخفی"],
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
          placeholder="جستجو آگهی، شماره خریدار/فروشنده..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          text={
            filter === "active"
              ? "هنوز چت فعالی شروع نشده. وقتی دو نفر گفتگو کنند اینجا ظاهر می‌شود."
              : "موردی یافت نشد."
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          {/* لیست گفتگوها */}
          <div className="space-y-2 lg:col-span-2">
            {filtered.map((c) => {
              const lastMsg = (c.messages || [])[(c.messages || []).length - 1];
              const isSel = selected?.id === c.id;
              return (
                <Card
                  key={c.id}
                  className={`cursor-pointer p-3.5 transition-colors ${
                    isSel
                      ? "border-amber-500"
                      : "hover:border-amber-400"
                  }`}
                >
                  <div onClick={() => setSelected(c)}>
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {c.listingTitle || c.listingId || "گفتگو بدون عنوان"}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-0.5">
                            <User size={10} /> {c.buyerPhone || "—"}
                          </span>
                          <span>↔</span>
                          <span className="inline-flex items-center gap-0.5">
                            <User size={10} /> {c.sellerPhone || "—"}
                          </span>
                        </p>
                      </div>
                      {statusBadge(c.status)}
                    </div>
                    {lastMsg && (
                      <p className="truncate text-xs text-slate-500">
                        {lastMsg.who === "in" ? "خریدار: " : "فروشنده: "}
                        {lastMsg.text || lastMsg.body || "..."}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{faNum((c.messages || []).length)} پیام</span>
                      <span>{formatDate(c.updatedAt || c.createdAt)}</span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* پنل پیام‌ها */}
          <div ref={panelRef} className="scroll-mt-20 lg:col-span-3">
          <Card className="flex min-h-[420px] flex-col p-0">
            {!selected ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <MessageSquare size={32} className="mb-3 text-slate-300" />
                <p className="text-sm text-slate-500">
                  یک گفتگو را از لیست انتخاب کنید
                </p>
              </div>
            ) : (
              <>
                {/* هدر چت */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-800">
                      {selected.listingTitle || selected.listingId || "گفتگو"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      خریدار (in): {selected.buyerPhone || "—"} · فروشنده
                      (out): {selected.sellerPhone || "—"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {statusBadge(selected.status)}
                    {selected.status === "active" && (
                      <Btn
                        size="sm"
                        variant="danger"
                        onClick={() => openClose(selected)}
                      >
                        <Lock size={12} /> بستن چت
                      </Btn>
                    )}
                    {selected.status === "closed" && (
                      <Btn
                        size="sm"
                        variant="success"
                        onClick={() => reopen(selected)}
                      >
                        <Unlock size={12} /> بازگشایی
                      </Btn>
                    )}
                    {selected.status !== "hidden" ? (
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() => hide(selected)}
                      >
                        <EyeOff size={12} /> مخفی
                      </Btn>
                    ) : (
                      <Btn
                        size="sm"
                        variant="outline"
                        onClick={() => unhide(selected)}
                      >
                        نمایش
                      </Btn>
                    )}
                  </div>
                </div>

                {selected.status === "closed" && selected.closedReason && (
                  <div className="flex items-start gap-2 border-b border-slate-200 bg-rose-50 px-4 py-2.5">
                    <AlertTriangle
                      size={14}
                      className="mt-0.5 shrink-0 text-rose-600"
                    />
                    <div>
                      <p className="text-xs font-medium text-rose-600">
                        چت بسته شده
                      </p>
                      <p className="text-xs text-slate-800">
                        {selected.closedReason}
                      </p>
                      {selected.closedAt && (
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {formatDate(selected.closedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* پیام‌ها */}
                <div className="max-h-[60dvh] flex-1 space-y-2 overflow-y-auto p-3 sm:p-4 lg:max-h-[520px]">
                  {(selected.messages || []).length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      هنوز پیامی رد و بدل نشده
                    </p>
                  ) : (
                    (selected.messages || []).map((m, i) => (
                      <div
                        key={i}
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${
                          m.who === "in"
                            ? "mr-auto bg-slate-100 text-slate-800"
                            : "ml-auto bg-amber-50 text-amber-700"
                        }`}
                      >
                        <p className="text-[10px] opacity-50">
                          {m.who === "in" ? "خریدار" : "فروشنده"}
                          {m.at ? ` · ${formatDate(m.at)}` : ""}
                          {m.status ? ` · ${m.status}` : ""}
                        </p>
                        <p className="mt-0.5 leading-6">
                          {m.text || m.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </Card>
          </div>
        </div>
      )}

      {/* مودال بستن چت */}
      <Modal
        open={!!closeModal}
        onClose={() => setCloseModal(null)}
        title="بستن و غیرفعال کردن چت"
      >
        {closeModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              گفتگوی بین{" "}
              <span className="font-mono text-slate-800">
                {closeModal.buyerPhone || "—"}
              </span>{" "}
              و{" "}
              <span className="font-mono text-slate-800">
                {closeModal.sellerPhone || "—"}
              </span>
            </p>
            <TextArea
              label="دلیل بستن (برای طرفین نمایش داده می‌شود)"
              value={closeReason}
              onChange={setCloseReason}
              rows={3}
            />
            <div className="flex gap-2">
              <Btn variant="danger" onClick={confirmClose}>
                <Lock size={14} /> بستن چت
              </Btn>
              <Btn variant="ghost" onClick={() => setCloseModal(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
