"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  formatDate,
  type Notification,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  TextArea,
  Select,
  Badge,
  Table,
  EmptyState,
  Modal,
} from "../ui";
import { Plus, Trash2 } from "lucide-react";

const KEY = "freezzle_notifications";

export default function NotificationsTab() {
  const [items, setItems] = useState<Notification[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<Partial<Notification>>({
    title: "",
    body: "",
    type: "info",
    target: "all",
  });

  function reload() {
    setItems(readAdminJson<Notification[]>(KEY) || []);
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  function add() {
    if (!form.title) return;
    const n: Notification = {
      id: uid(),
      title: form.title!,
      body: form.body || "",
      type: (form.type as Notification["type"]) || "info",
      read: false,
      createdAt: new Date().toISOString(),
      target: form.target || "all",
    };
    const next = [n, ...items];
    writeAdminJson(KEY, next);
    setItems(next);
    logAdminAction("notification", `اعلان: ${n.title}`);
    setModal(false);
    setForm({ title: "", body: "", type: "info", target: "all" });
  }

  function remove(n: Notification) {
    const next = items.filter((x) => x.id !== n.id);
    writeAdminJson(KEY, next);
    setItems(next);
    logAdminAction("notification_delete", n.id);
  }

  const typeColor: Record<string, any> = {
    info: "blue",
    warning: "orange",
    success: "green",
    error: "red",
  };

  return (
    <div>
      <TabHeader
        title="اعلان‌ها"
        description="اعلان‌های پنل برای کاربران یا ادمین."
        actions={
          <>
          <RefreshBtn onRefresh={reload} />
          <Btn onClick={() => setModal(true)}>
            <Plus size={14} /> اعلان جدید
          </Btn>
          </>
        }
      />

      {items.length === 0 ? (
        <EmptyState text="اعلانی نیست." />
      ) : (
        <Table headers={["عنوان", "نوع", "هدف", "تاریخ", "عملیات"]}>
          {items.map((n) => (
            <tr key={n.id} className="hover:bg-slate-100/50">
              <td className="px-4 py-3">
                <p className="text-sm text-slate-800">{n.title}</p>
                <p className="text-xs text-slate-500 max-w-[240px] truncate">
                  {n.body}
                </p>
              </td>
              <td className="px-4 py-3">
                <Badge color={typeColor[n.type] || "gray"}>{n.type}</Badge>
              </td>
              <td className="px-4 py-3 text-xs text-slate-500">
                {n.target || "all"}
              </td>
              <td className="px-4 py-3 text-xs text-slate-500">
                {formatDate(n.createdAt)}
              </td>
              <td className="px-4 py-3">
                <Btn size="sm" variant="danger" onClick={() => remove(n)}>
                  <Trash2 size={12} />
                </Btn>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="اعلان جدید">
        <div className="space-y-3">
          <Input
            label="عنوان"
            value={form.title || ""}
            onChange={(v) => setForm({ ...form, title: v })}
          />
          <TextArea
            label="متن"
            value={form.body || ""}
            onChange={(v) => setForm({ ...form, body: v })}
          />
          <Select
            label="نوع"
            value={form.type || "info"}
            onChange={(v) => setForm({ ...form, type: v as any })}
            options={[
              { value: "info", label: "اطلاع" },
              { value: "warning", label: "هشدار" },
              { value: "success", label: "موفق" },
              { value: "error", label: "خطا" },
            ]}
          />
          <Input
            label="هدف (all / admin / شماره)"
            value={form.target || "all"}
            onChange={(v) => setForm({ ...form, target: v })}
          />
          <div className="flex gap-2 pt-2">
            <Btn onClick={add}>ارسال</Btn>
            <Btn variant="ghost" onClick={() => setModal(false)}>
              انصراف
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
