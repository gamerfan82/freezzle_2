"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  formatDate,
  faNum,
  type Dealer,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  Select,
  Badge,
  EmptyState,
  Modal,
  TextArea,
  Card,
} from "../ui";
import {
  Plus,
  Check,
  Ban,
  X,
  Trash2,
  Eye,
  Building2,
  Phone,
  MapPin,
  User,
  IdCard,
  Search,
} from "lucide-react";

const KEY = "freezzle_dealers";

type StatusFilter = "all" | "pending" | "approved" | "rejected" | "suspended";

const STATUS_LABEL: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "تأیید شده",
  rejected: "رد شده",
  suspended: "تعلیق",
};

const STATUS_COLOR: Record<string, "orange" | "green" | "red" | "gray"> = {
  pending: "orange",
  approved: "green",
  rejected: "red",
  suspended: "gray",
};

type DealerExt = Dealer & {
  rejectReason?: string;
  rejectedAt?: string;
  approvedAt?: string;
  address?: string;
  description?: string;
  /** داده قدیمی — فیلتر منطقه از آن هم استفاده می‌کند */
  city?: string;
};

export default function DealersTab() {
  const [items, setItems] = useState<DealerExt[]>([]);
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [zone, setZone] = useState<string>("all");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<DealerExt | null>(null);
  const [rejectModal, setRejectModal] = useState<DealerExt | null>(null);
  const [rejectMsg, setRejectMsg] = useState(
    "درخواست نمایشگاه شما رد شد. لطفاً مدارک را تکمیل کنید و دوباره ارسال نمایید."
  );
  const [addModal, setAddModal] = useState(false);
  const [form, setForm] = useState<Partial<DealerExt>>({
    name: "",
    phone: "",
    status: "pending",
  });

  function reload() {
    setItems(readAdminJson<DealerExt[]>(KEY) || []);
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  function saveAll(next: DealerExt[]) {
    writeAdminJson(KEY, next);
    setItems(next);
  }

  const filtered = useMemo(() => {
    return items.filter((d) => {
      if (status !== "all" && d.status !== status) return false;
      if (zone !== "all" && String(d.zone || d.city || "").trim() !== zone) return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        d.name?.toLowerCase().includes(s) ||
        d.managerName?.toLowerCase().includes(s) ||
        d.phone?.includes(s) ||
        d.zone?.toLowerCase().includes(s) ||
        d.nationalId?.includes(s)
      );
    });
  }, [items, status, q, zone]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: items.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      suspended: 0,
    };
    items.forEach((d) => {
      c[d.status] = (c[d.status] || 0) + 1;
    });
    return c;
  }, [items]);

  function approve(d: DealerExt) {
    const next = items.map((x) =>
      x.id === d.id
        ? {
            ...x,
            status: "approved" as const,
            approvedAt: new Date().toISOString(),
            rejectReason: undefined,
          }
        : x
    );
    saveAll(next);
    logAdminAction("dealer_approve", `تأیید نمایشگاه ${d.name}`);
    notifyDealer(
      d.phone,
      "نمایشگاه شما تأیید شد",
      `نمایشگاه «${d.name}» تأیید شد و می‌توانید از پنل نمایشگاه استفاده کنید.`
    );
    setDetail(null);
  }

  function openReject(d: DealerExt) {
    setRejectModal(d);
    setRejectMsg(
      `درخواست نمایشگاه «${d.name}» رد شد. لطفاً اطلاعات و مدارک را تکمیل کنید.`
    );
  }

  function confirmReject() {
    if (!rejectModal) return;
    const next = items.map((x) =>
      x.id === rejectModal.id
        ? {
            ...x,
            status: "rejected" as const,
            rejectReason: rejectMsg,
            rejectedAt: new Date().toISOString(),
          }
        : x
    );
    saveAll(next);
    logAdminAction(
      "dealer_reject",
      `رد ${rejectModal.name}: ${rejectMsg.slice(0, 80)}`
    );
    notifyDealer(rejectModal.phone, "درخواست نمایشگاه رد شد", rejectMsg);
    setRejectModal(null);
    setDetail(null);
  }

  function suspend(d: DealerExt) {
    const next = items.map((x) =>
      x.id === d.id ? { ...x, status: "suspended" as const } : x
    );
    saveAll(next);
    logAdminAction("dealer_suspend", `تعلیق ${d.name}`);
    notifyDealer(
      d.phone,
      "نمایشگاه تعلیق شد",
      `نمایشگاه «${d.name}» موقتاً تعلیق شده است. برای اطلاعات بیشتر با پشتیبانی تماس بگیرید.`
    );
    setDetail(null);
  }

  function remove(d: DealerExt) {
    if (!confirm(`نمایشگاه «${d.name}» حذف شود؟`)) return;
    saveAll(items.filter((x) => x.id !== d.id));
    logAdminAction("dealer_delete", `حذف ${d.name}`);
    setDetail(null);
  }

  function add() {
    if (!form.name || !form.phone) return;
    const d: DealerExt = {
      id: uid(),
      name: form.name!,
      phone: form.phone!,
      managerName: form.managerName,
      zone: form.zone,
      status: (form.status as Dealer["status"]) || "pending",
      nationalId: form.nationalId,
      employees: [],
      createdAt: new Date().toISOString(),
    };
    saveAll([d, ...items]);
    logAdminAction("dealer_create", `ایجاد ${d.name}`);
    setAddModal(false);
    setForm({ name: "", phone: "", status: "pending" });
  }

  function notifyDealer(phone: string, title: string, body: string) {
    if (!phone) return;
    const list = readAdminJson<any[]>("freezzle_notifications") || [];
    list.unshift({
      id: uid(),
      title,
      body,
      type:
        title.includes("رد") || title.includes("تعلیق") ? "warning" : "success",
      read: false,
      createdAt: new Date().toISOString(),
      target: phone,
    });
    writeAdminJson("freezzle_notifications", list.slice(0, 200));
  }

  return (
    <div>
      <TabHeader
        title="نمایشگاه‌ها"
        description="درخواست‌های جدید را بررسی کنید؛ تأیید، رد با دلیل، یا تعلیق."
        actions={
          <>
          <RefreshBtn onRefresh={reload} />
          <Btn onClick={() => setAddModal(true)}>
            <Plus size={14} /> افزودن دستی
          </Btn>
          </>
        }
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {(
          [
            ["pending", "در انتظار بررسی"],
            ["approved", "تأیید شده"],
            ["rejected", "رد شده"],
            ["suspended", "تعلیق"],
            ["all", "همه"],
          ] as [StatusFilter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setStatus(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              status === key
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


      {/* فیلتر منطقه نمایشگاه */}
      <div className="mb-4">
        <p className="mb-1.5 text-[11px] text-slate-500">منطقه آزاد</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setZone("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              zone === "all" ? "bg-amber-500 text-slate-950" : "bg-slate-100 text-slate-500"
            }`}
          >
            همه مناطق
          </button>
          {Array.from(
            new Set(
              items
                .map((d: any) => String(d.zone || d.city || "").trim())
                .filter(Boolean)
            )
          )
            .sort((a, b) => a.localeCompare(b, "fa"))
            .map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZone(z)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                  zone === z ? "bg-amber-500 text-slate-950" : "bg-slate-100 text-slate-500"
                }`}
              >
                {z}
              </button>
            ))}
        </div>
      </div>

      <div className="relative mb-5 max-w-md">
        <Search
          size={14}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو نام، مدیر، شماره، منطقه..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          text={
            status === "pending"
              ? "درخواست در انتظاری نیست."
              : "نمایشگاهی با این فیلتر یافت نشد."
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((d) => (
            <DealerCard
              key={d.id}
              dealer={d}
              onOpen={() => setDetail(d)}
              onApprove={() => approve(d)}
              onReject={() => openReject(d)}
            />
          ))}
        </div>
      )}

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title="جزئیات درخواست نمایشگاه"
        wide
      >
        {detail && (
          <DealerDetail
            dealer={detail}
            onApprove={() => approve(detail)}
            onReject={() => openReject(detail)}
            onSuspend={() => suspend(detail)}
            onDelete={() => remove(detail)}
            onClose={() => setDetail(null)}
          />
        )}
      </Modal>

      <Modal
        open={!!rejectModal}
        onClose={() => setRejectModal(null)}
        title="رد درخواست و ارسال دلیل"
      >
        {rejectModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              نمایشگاه:{" "}
              <span className="text-slate-800">{rejectModal.name}</span>
              {" · "}
              <span className="font-mono text-slate-800">
                {rejectModal.phone}
              </span>
            </p>
            <TextArea
              label="دلیل رد (برای نمایشگاه‌دار ارسال می‌شود)"
              value={rejectMsg}
              onChange={setRejectMsg}
              rows={4}
            />
            <div className="flex gap-2">
              <Btn variant="danger" onClick={confirmReject}>
                <X size={14} /> رد و ارسال دلیل
              </Btn>
              <Btn variant="ghost" onClick={() => setRejectModal(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={addModal}
        onClose={() => setAddModal(false)}
        title="نمایشگاه جدید"
      >
        <div className="space-y-3">
          <Input
            label="نام نمایشگاه"
            value={form.name || ""}
            onChange={(v) => setForm({ ...form, name: v })}
          />
          <Input
            label="نام مدیر"
            value={form.managerName || ""}
            onChange={(v) => setForm({ ...form, managerName: v })}
          />
          <Input
            label="شماره موبایل"
            value={form.phone || ""}
            onChange={(v) => setForm({ ...form, phone: v })}
          />
          <Input
            label="منطقه آزاد"
            value={form.zone || ""}
            onChange={(v) => setForm({ ...form, zone: v })}
          />
          <Input
            label="کد ملی"
            value={form.nationalId || ""}
            onChange={(v) => setForm({ ...form, nationalId: v })}
          />
          <Select
            label="وضعیت"
            value={form.status || "pending"}
            onChange={(v) => setForm({ ...form, status: v as any })}
            options={[
              { value: "pending", label: "در انتظار" },
              { value: "approved", label: "تأیید" },
              { value: "rejected", label: "رد" },
              { value: "suspended", label: "تعلیق" },
            ]}
          />
          <div className="flex gap-2 pt-2">
            <Btn onClick={add}>ذخیره</Btn>
            <Btn variant="ghost" onClick={() => setAddModal(false)}>
              انصراف
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DealerCard({
  dealer: d,
  onOpen,
  onApprove,
  onReject,
}: {
  dealer: DealerExt;
  onOpen: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <Card className="overflow-hidden p-0 transition-colors hover:border-amber-400">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full p-4 text-right"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Building2 size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">{d.name}</h3>
              {d.managerName && (
                <p className="mt-0.5 text-xs text-slate-500">{d.managerName}</p>
              )}
            </div>
          </div>
          <Badge color={STATUS_COLOR[d.status] || "gray"}>
            {STATUS_LABEL[d.status] || d.status}
          </Badge>
        </div>

        <div className="space-y-1.5 text-xs text-slate-500">
          <p className="flex items-center gap-1.5 font-mono">
            <Phone size={11} /> {d.phone}
          </p>
          {d.zone && (
            <p className="flex items-center gap-1.5">
              <MapPin size={11} /> {d.zone}
            </p>
          )}
          {d.nationalId && (
            <p className="flex items-center gap-1.5 font-mono">
              <IdCard size={11} /> {d.nationalId}
            </p>
          )}
          <p className="text-[11px] opacity-70">ثبت: {formatDate(d.createdAt)}</p>
        </div>

        {d.rejectReason && d.status === "rejected" && (
          <p className="mt-3 line-clamp-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-600">
            دلیل رد: {d.rejectReason}
          </p>
        )}
      </button>

      {d.status === "pending" && (
        <div className="flex gap-2 border-t border-slate-200 p-3">
          <Btn size="sm" variant="success" className="flex-1" onClick={onApprove}>
            <Check size={13} /> تأیید
          </Btn>
          <Btn size="sm" variant="danger" className="flex-1" onClick={onReject}>
            <X size={13} /> رد
          </Btn>
          <Btn size="sm" variant="ghost" onClick={onOpen}>
            <Eye size={13} />
          </Btn>
        </div>
      )}

      {d.status !== "pending" && (
        <div className="flex justify-end border-t border-slate-200 px-3 py-2">
          <Btn size="sm" variant="ghost" onClick={onOpen}>
            <Eye size={13} /> جزئیات
          </Btn>
        </div>
      )}
    </Card>
  );
}

function DealerDetail({
  dealer: d,
  onApprove,
  onReject,
  onSuspend,
  onDelete,
  onClose,
}: {
  dealer: DealerExt;
  onApprove: () => void;
  onReject: () => void;
  onSuspend: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const fields = [
    { icon: <Building2 size={14} />, label: "نام نمایشگاه", value: d.name },
    { icon: <User size={14} />, label: "مدیر", value: d.managerName || "—" },
    { icon: <Phone size={14} />, label: "موبایل", value: d.phone },
    { icon: <IdCard size={14} />, label: "کد ملی", value: d.nationalId || "—" },
    { icon: <MapPin size={14} />, label: "منطقه آزاد", value: d.zone || "—" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
          <Building2 size={22} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-800">{d.name}</h2>
          <Badge color={STATUS_COLOR[d.status] || "gray"}>
            {STATUS_LABEL[d.status] || d.status}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {fields.map((f) => (
          <div
            key={f.label}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div className="flex items-center gap-1.5 text-slate-500">
              {f.icon}
              <span className="text-[11px]">{f.label}</span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-800">{f.value}</p>
          </div>
        ))}
      </div>

      {d.employees && d.employees.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-medium text-slate-500">کارمندان</p>
          <div className="space-y-1">
            {d.employees.map((e, i) => (
              <p key={i} className="text-sm text-slate-800">
                {e.name || "—"} · {e.phone} · {e.role}
              </p>
            ))}
          </div>
        </div>
      )}

      {d.rejectReason && (
        <div className="rounded-xl bg-rose-50 p-4">
          <p className="text-xs font-medium text-rose-600">دلیل رد</p>
          <p className="mt-1 text-sm text-slate-800">{d.rejectReason}</p>
          {d.rejectedAt && (
            <p className="mt-1 text-[11px] text-slate-500">
              {formatDate(d.rejectedAt)}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
        <span>شناسه: {d.id}</span>
        <span>ثبت: {formatDate(d.createdAt)}</span>
        {d.approvedAt && <span>تأیید: {formatDate(d.approvedAt)}</span>}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {d.status === "pending" && (
          <>
            <Btn variant="success" onClick={onApprove}>
              <Check size={14} /> تأیید نمایشگاه
            </Btn>
            <Btn variant="danger" onClick={onReject}>
              <X size={14} /> رد با دلیل
            </Btn>
          </>
        )}
        {d.status === "rejected" && (
          <Btn variant="success" onClick={onApprove}>
            <Check size={14} /> تأیید مجدد
          </Btn>
        )}
        {d.status === "approved" && (
          <>
            <Btn variant="outline" onClick={onSuspend}>
              <Ban size={14} /> تعلیق
            </Btn>
            <Btn variant="danger" onClick={onReject}>
              <X size={14} /> رد
            </Btn>
          </>
        )}
        {d.status === "suspended" && (
          <Btn variant="success" onClick={onApprove}>
            <Check size={14} /> رفع تعلیق و تأیید
          </Btn>
        )}

        <div className="flex-1" />
        <Btn variant="danger" size="sm" onClick={onDelete}>
          <Trash2 size={13} /> حذف
        </Btn>
        <Btn variant="ghost" size="sm" onClick={onClose}>
          بستن
        </Btn>
      </div>
    </div>
  );
}
