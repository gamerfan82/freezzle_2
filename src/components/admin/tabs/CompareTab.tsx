"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  faNum,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  Card,
  Badge,
  EmptyState,
  Modal,
  TextArea,
  Checkbox,
} from "../ui";
import {
  Plus,
  Trash2,
  Save,
  Pencil,
  ArrowLeftRight,
  Image as ImageIcon,
  RefreshCw,
  Eye,
  EyeOff,
} from "lucide-react";

const KEY = "freezzle_compare_pairs";

/** یک سمت مقایسه */
export interface CompareSide {
  brand: string;
  model: string;
  year?: string;
  trim?: string;
  image?: string;
  /** گالری تصاویر (اختیاری) */
  images?: string[];
  /** مشخصات فنی کلیدی */
  specs?: Record<string, string>;
}

export interface ComparePair {
  id: string;
  left: CompareSide;
  right: CompareSide;
  active: boolean;
  order: number;
  /** عنوان کارت در صفحه اصلی */
  title?: string;
}

const DEFAULT_SPEC_KEYS = [
  "برند",
  "مدل",
  "سال",
  "موتور",
  "قدرت",
  "گشتاور",
  "گیربکس",
  "مصرف سوخت",
  "شتاب ۰ تا ۱۰۰",
  "حداکثر سرعت",
  "نوع بدنه",
  "ظرفیت سرنشین",
  "حجم صندوق",
  "قیمت تقریبی",
];

const SAMPLE: ComparePair[] = [
  {
    id: "sample-1",
    order: 0,
    active: true,
    left: {
      brand: "لکسوس",
      model: "LX",
      year: "2024",
      image: "",
      specs: { برند: "لکسوس", مدل: "LX" },
    },
    right: {
      brand: "لندروور",
      model: "رنج روور",
      year: "2024",
      image: "",
      specs: { برند: "لندروور", مدل: "رنج روور" },
    },
  },
  {
    id: "sample-2",
    order: 1,
    active: true,
    left: {
      brand: "بی‌ام‌و",
      model: "X5",
      year: "2026",
      image: "",
      specs: { برند: "بی‌ام‌و", مدل: "X5" },
    },
    right: {
      brand: "مرسدس‌بنز",
      model: "GLE",
      year: "2026",
      image: "",
      specs: { برند: "مرسدس‌بنز", مدل: "GLE" },
    },
  },
  {
    id: "sample-3",
    order: 2,
    active: true,
    left: {
      brand: "تویوتا",
      model: "لندکروزر",
      year: "2024",
      image: "",
      specs: { برند: "تویوتا", مدل: "لندکروزر" },
    },
    right: {
      brand: "نیسان",
      model: "پاترول",
      year: "2024",
      image: "",
      specs: { برند: "نیسان", مدل: "پاترول" },
    },
  },
];

function emptySide(): CompareSide {
  return {
    brand: "",
    model: "",
    year: "",
    trim: "",
    image: "",
    images: [],
    specs: Object.fromEntries(DEFAULT_SPEC_KEYS.map((k) => [k, ""])),
  };
}

function emptyPair(): ComparePair {
  return {
    id: uid(),
    left: emptySide(),
    right: emptySide(),
    active: true,
    order: 0,
    title: "",
  };
}

export default function CompareTab() {
  const [pairs, setPairs] = useState<ComparePair[]>([]);
  const [edit, setEdit] = useState<ComparePair | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saved, setSaved] = useState(false);

  function reload() {
    const data = readAdminJson<ComparePair[]>(KEY);
    if (data && Array.isArray(data) && data.length > 0) {
      setPairs([...data].sort((a, b) => a.order - b.order));
    } else {
      setPairs([]);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  function saveAll(next: ComparePair[]) {
    const sorted = next
      .map((p, i) => ({ ...p, order: i }))
      .sort((a, b) => a.order - b.order);
    writeAdminJson(KEY, sorted);
    setPairs(sorted);
    logAdminAction("compare", `ذخیره ${sorted.length} جفت مقایسه`);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function openNew() {
    setIsNew(true);
    setEdit({ ...emptyPair(), order: pairs.length });
  }

  function openEdit(p: ComparePair) {
    setIsNew(false);
    setEdit(JSON.parse(JSON.stringify(p)));
  }

  function persistEdit() {
    if (!edit) return;
    if (!edit.left.brand || !edit.left.model || !edit.right.brand || !edit.right.model) {
      alert("برند و مدل هر دو سمت الزامی است.");
      return;
    }
    // همگام‌سازی برند/مدل در specs
    const left = {
      ...edit.left,
      specs: {
        ...(edit.left.specs || {}),
        برند: edit.left.brand,
        مدل: edit.left.model,
        سال: edit.left.year || edit.left.specs?.["سال"] || "",
      },
    };
    const right = {
      ...edit.right,
      specs: {
        ...(edit.right.specs || {}),
        برند: edit.right.brand,
        مدل: edit.right.model,
        سال: edit.right.year || edit.right.specs?.["سال"] || "",
      },
    };
    const row = { ...edit, left, right };
    let next: ComparePair[];
    if (isNew) {
      next = [...pairs, row];
    } else {
      next = pairs.map((p) => (p.id === row.id ? row : p));
    }
    saveAll(next);
    setEdit(null);
  }

  function remove(id: string) {
    if (!confirm("این جفت مقایسه حذف شود؟")) return;
    saveAll(pairs.filter((p) => p.id !== id));
  }

  function toggleActive(id: string) {
    saveAll(
      pairs.map((p) => (p.id === id ? { ...p, active: !p.active } : p))
    );
  }

  function move(id: string, dir: -1 | 1) {
    const idx = pairs.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const j = idx + dir;
    if (j < 0 || j >= pairs.length) return;
    const next = [...pairs];
    [next[idx], next[j]] = [next[j], next[idx]];
    saveAll(next);
  }

  function loadSamples() {
    if (pairs.length && !confirm("نمونه‌ها جایگزین لیست فعلی شوند؟")) return;
    saveAll(SAMPLE.map((s, i) => ({ ...s, id: uid(), order: i })));
  }

  function setSide(
    side: "left" | "right",
    patch: Partial<CompareSide>
  ) {
    if (!edit) return;
    setEdit({ ...edit, [side]: { ...edit[side], ...patch } });
  }

  function setSpec(side: "left" | "right", key: string, value: string) {
    if (!edit) return;
    const s = edit[side];
    setEdit({
      ...edit,
      [side]: {
        ...s,
        specs: { ...(s.specs || {}), [key]: value },
      },
    });
  }

  function imagesStr(side: CompareSide): string {
    const imgs = side.images?.length
      ? side.images
      : side.image
        ? [side.image]
        : [];
    return imgs.join("\n");
  }

  function parseImages(text: string): string[] {
    return text
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const activeCount = pairs.filter((p) => p.active).length;

  return (
    <div>
      <TabHeader
        title="مقایسه خودرو"
        description="جفت‌های مقایسه صفحه اصلی و صفحه /compare — برند، مدل، عکس و مشخصات فنی قابل ویرایش."
        actions={
          <div className="flex flex-wrap gap-2">
            {saved && (
              <span className="self-center text-xs text-emerald-600">ذخیره شد ✓</span>
            )}
            <RefreshBtn onRefresh={reload} />
            <Btn variant="outline" onClick={loadSamples}>
              نمونه پیش‌فرض
            </Btn>
            <Btn onClick={openNew}>
              <Plus size={14} /> جفت جدید
            </Btn>
          </div>
        }
      />

      <div className="mb-4 flex gap-3 text-xs text-slate-500">
        <span>کل: {faNum(pairs.length)}</span>
        <span>فعال در سایت: {faNum(activeCount)}</span>
        <span className="font-mono text-amber-700">freezzle_compare_pairs</span>
      </div>

      {pairs.length === 0 ? (
        <EmptyState text="جفت مقایسه‌ای نیست. «جفت جدید» یا «نمونه پیش‌فرض» را بزنید." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pairs.map((p, idx) => (
            <Card key={p.id} className={`overflow-hidden p-0 ${!p.active ? "opacity-60" : ""}`}>
              <div className="flex items-stretch">
                <SidePreview side={p.left} />
                <div className="flex w-10 shrink-0 flex-col items-center justify-center bg-slate-100 text-[10px] font-bold text-amber-700">
                  VS
                </div>
                <SidePreview side={p.right} />
              </div>
              <div className="space-y-2 border-t border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs text-slate-800">
                    {p.left.brand} {p.left.model}
                    <span className="mx-1 text-slate-500">در برابر</span>
                    {p.right.brand} {p.right.model}
                  </p>
                  <Badge color={p.active ? "green" : "gray"}>
                    {p.active ? "فعال" : "خاموش"}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Btn size="sm" variant="outline" onClick={() => openEdit(p)}>
                    <Pencil size={12} /> ویرایش
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => toggleActive(p.id)}>
                    {p.active ? <EyeOff size={12} /> : <Eye size={12} />}
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => move(p.id, -1)} disabled={idx === 0}>
                    ↑
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => move(p.id, 1)} disabled={idx === pairs.length - 1}>
                    ↓
                  </Btn>
                  <Btn size="sm" variant="danger" onClick={() => remove(p.id)}>
                    <Trash2 size={12} />
                  </Btn>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={isNew ? "جفت مقایسه جدید" : "ویرایش جفت مقایسه"}
        wide
      >
        {edit && (
          <div className="space-y-5">
            <Checkbox
              label="نمایش در سایت (فعال)"
              checked={edit.active}
              onChange={(v) => setEdit({ ...edit, active: v })}
            />
            <Input
              label="عنوان اختیاری کارت"
              value={edit.title || ""}
              onChange={(v) => setEdit({ ...edit, title: v })}
              placeholder="مثلاً مقایسه شاسی‌بلند لوکس"
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <SideEditor
                label="سمت چپ"
                side={edit.left}
                onChange={(patch) => setSide("left", patch)}
                onSpec={(k, v) => setSpec("left", k, v)}
                imagesStr={imagesStr(edit.left)}
                onImages={(t) => {
                  const imgs = parseImages(t);
                  setSide("left", {
                    images: imgs,
                    image: imgs[0] || "",
                  });
                }}
              />
              <SideEditor
                label="سمت راست"
                side={edit.right}
                onChange={(patch) => setSide("right", patch)}
                onSpec={(k, v) => setSpec("right", k, v)}
                imagesStr={imagesStr(edit.right)}
                onImages={(t) => {
                  const imgs = parseImages(t);
                  setSide("right", {
                    images: imgs,
                    image: imgs[0] || "",
                  });
                }}
              />
            </div>

            {/* پیش‌نمایش جدول مشخصات */}
            <div>
              <p className="mb-2 text-xs font-medium text-slate-500">
                پیش‌نمایش جدول مشخصات فنی
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-500">
                      <th className="px-3 py-2 text-right">مشخصه</th>
                      <th className="px-3 py-2 text-right">
                        {edit.left.brand} {edit.left.model}
                      </th>
                      <th className="px-3 py-2 text-right">
                        {edit.right.brand} {edit.right.model}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(
                      new Set([
                        ...Object.keys(edit.left.specs || {}),
                        ...Object.keys(edit.right.specs || {}),
                      ])
                    ).map((key) => (
                      <tr key={key} className="border-t border-slate-200">
                        <td className="px-3 py-2 text-slate-500">{key}</td>
                        <td className="px-3 py-2 text-slate-800">
                          {edit.left.specs?.[key] || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-800">
                          {edit.right.specs?.[key] || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex gap-2 border-t border-slate-200 pt-4">
              <Btn onClick={persistEdit}>
                <Save size={14} /> ذخیره
              </Btn>
              <Btn variant="ghost" onClick={() => setEdit(null)}>
                انصراف
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <Card className="mt-5 p-4">
        <p className="text-[11px] leading-6 text-slate-500">
          <ArrowLeftRight size={12} className="ml-1 inline text-amber-700" />
          در صفحه اصلی از{" "}
          <code className="text-amber-700">getActiveComparePairs()</code> فقط
          موارد <b className="text-slate-800">active</b> را به ترتیب{" "}
          <code className="text-amber-700">order</code> نشان دهید. صفحه{" "}
          <code className="text-amber-700">/compare</code> از query یا همین داده
          برای جدول مشخصات استفاده کند.
        </p>
      </Card>
    </div>
  );
}

function SidePreview({ side }: { side: CompareSide }) {
  const img = side.image || side.images?.[0];
  return (
    <div className="min-w-0 flex-1 bg-slate-50 p-3 text-center">
      <div className="mx-auto mb-2 flex h-16 w-full items-center justify-center overflow-hidden rounded-lg bg-white">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="h-full max-h-16 object-contain" />
        ) : (
          <ImageIcon size={22} className="text-slate-300" />
        )}
      </div>
      <p className="truncate text-[10px] text-slate-500">{side.brand || "—"}</p>
      <p className="truncate text-xs font-medium text-slate-800">
        {side.model || "—"}
      </p>
    </div>
  );
}

function SideEditor({
  label,
  side,
  onChange,
  onSpec,
  imagesStr,
  onImages,
}: {
  label: string;
  side: CompareSide;
  onChange: (p: Partial<CompareSide>) => void;
  onSpec: (key: string, value: string) => void;
  imagesStr: string;
  onImages: (t: string) => void;
}) {
  const [newKey, setNewKey] = useState("");
  const specKeys = useMemo(() => {
    const keys = new Set([
      ...DEFAULT_SPEC_KEYS,
      ...Object.keys(side.specs || {}),
    ]);
    return Array.from(keys);
  }, [side.specs]);

  return (
    <Card className="space-y-3 p-4">
      <p className="text-sm font-bold text-amber-700">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <Input
          label="برند *"
          value={side.brand}
          onChange={(v) => onChange({ brand: v })}
        />
        <Input
          label="مدل *"
          value={side.model}
          onChange={(v) => onChange({ model: v })}
        />
        <Input
          label="سال"
          value={side.year || ""}
          onChange={(v) => onChange({ year: v })}
        />
        <Input
          label="تریم"
          value={side.trim || ""}
          onChange={(v) => onChange({ trim: v })}
        />
      </div>
      <TextArea
        label="آدرس تصاویر (هر خط یک URL)"
        value={imagesStr}
        onChange={onImages}
        rows={3}
      />
      {side.image && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={side.image}
            alt=""
            className="mx-auto max-h-28 object-contain"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
      )}
      <p className="text-xs font-medium text-slate-500">مشخصات فنی</p>
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {specKeys.map((key) => (
          <Input
            key={key}
            label={key}
            value={side.specs?.[key] || ""}
            onChange={(v) => onSpec(key, v)}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          label="کلید مشخصه جدید"
          value={newKey}
          onChange={setNewKey}
          placeholder="مثلاً فاصله محوری"
        />
        <Btn
          size="sm"
          variant="outline"
          className="mt-6"
          onClick={() => {
            if (!newKey.trim()) return;
            onSpec(newKey.trim(), "");
            setNewKey("");
          }}
        >
          افزودن
        </Btn>
      </div>
    </Card>
  );
}
