"use client";

import { RefreshBtn, useAutoReload } from "../ui";

import { useEffect, useState, useMemo } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  faNum,
  formatDate,
  BANNER_ZONES,
  type BannerZone,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  Select,
  Checkbox,
  Badge,
  EmptyState,
  Modal,
  Card,
  TextArea,
} from "../ui";
import {
  Plus,
  Trash2,
  Eye,
  MousePointerClick,
  Calendar,
  Link2,
  Image as ImageIcon,
  Pencil,
} from "lucide-react";

const KEY = "freezzle_ad_banners";

type Placement = "listing_list" | "compare";

type BannerType = "image" | "video" | "text";

interface Banner {
  id: string;
  title: string;
  /** زیرعنوان برای بنر متنی */
  subtitle?: string;
  /** متن دکمه */
  cta?: string;
  image: string;
  link: string;
  placement: Placement;
  /** منطقه هدف — All یا شناسه منطقه آزاد */
  zone: BannerZone;
  type: BannerType;
  active: boolean;
  order: number;
  /** تاریخ شروع ISO */
  startAt?: string;
  /** تاریخ پایان ISO */
  endAt?: string;
  /** شمارنده کلیک */
  clicks: number;
  /** شمارنده نمایش (impression) */
  impressions: number;
  /** توضیح / alt */
  alt?: string;
  createdAt?: string;
}

/** فقط جایگاه‌هایی که واقعاً در سایت نشان داده می‌شوند */
const PLACEMENTS: { value: Placement; label: string; page: string }[] = [
  {
    value: "listing_list",
    label: "بین آگهی‌ها (صفحه اصلی / فیلتر منطقه)",
    page: "لیست",
  },
  {
    value: "compare",
    label: "صفحه مقایسه دو خودرو",
    page: "مقایسه",
  },
];

const TYPES: { value: BannerType; label: string }[] = [
  { value: "text", label: "متنی (بدون نیاز به عکس)" },
  { value: "image", label: "تصویری (با آدرس عکس)" },
  { value: "video", label: "ویدیو" },
];

/** حداکثر بنر فعال/ذخیره‌شده برای هر منطقه */
const MAX_BANNERS_PER_ZONE = 3;

const emptyForm = (): Partial<Banner> => ({
  title: "",
  subtitle: "",
  cta: "",
  image: "",
  link: "",
  placement: "listing_list",
  zone: "All",
  type: "text",
  active: true,
  order: 0,
  startAt: "",
  endAt: "",
  clicks: 0,
  impressions: 0,
  alt: "",
});

function isLive(b: Banner): boolean {
  if (!b.active) return false;
  const now = Date.now();
  if (b.startAt && new Date(b.startAt).getTime() > now) return false;
  if (b.endAt && new Date(b.endAt).getTime() < now) return false;
  return true;
}

function scheduleLabel(b: Banner): string {
  if (!b.startAt && !b.endAt) return "بدون محدودیت زمانی";
  const parts: string[] = [];
  if (b.startAt) parts.push(`از ${formatDate(b.startAt)}`);
  if (b.endAt) parts.push(`تا ${formatDate(b.endAt)}`);
  return parts.join(" ");
}

export default function BannersTab() {
  const [items, setItems] = useState<Banner[]>([]);
  const [filterPlacement, setFilterPlacement] = useState<string>("all");
  const [filterZone, setFilterZone] = useState<string>("all");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [form, setForm] = useState<Partial<Banner>>(emptyForm());
  const [detail, setDetail] = useState<Banner | null>(null);

  function reload() {
    const list = readAdminJson<Banner[]>(KEY) || [];
    // سازگاری با بنرهای قدیمی بدون type/clicks/impressions/zone
    setItems(
      list
        .filter((b) => !(b as Banner & { isSystem?: boolean }).isSystem)
        .map((b) => {
          const rawType = (b.type || "image") as string;
          const type: BannerType =
            rawType === "video" || rawType === "text" || rawType === "image"
              ? rawType
              : "text";
          const placement: Placement =
            b.placement === "compare" ? "compare" : "listing_list";
          return {
            ...b,
            type,
            placement,
            zone: (b.zone || "All") as BannerZone,
            clicks: typeof b.clicks === "number" ? b.clicks : 0,
            impressions:
              typeof b.impressions === "number" ? b.impressions : 0,
            order: typeof b.order === "number" ? b.order : 0,
          };
        })
    );
  }

  useEffect(() => {
    reload();
  }, []);

  useAutoReload(reload);

  function saveAll(next: Banner[]) {
    writeAdminJson(
      KEY,
      next.slice().sort((a, b) => a.order - b.order)
    );
    const sorted = next.slice().sort((a, b) => a.order - b.order);
    setItems(sorted);
    // مودال جزئیات همیشه آخرین داده را نشان دهد
    setDetail((d) => (d ? sorted.find((x) => x.id === d.id) || null : d));
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setModal(true);
  }

  function openEdit(b: Banner) {
    setDetail(null); // وگرنه مودال جزئیات روی فرم ویرایش می‌افتد
    setEditing(b);
    setForm({
      title: b.title,
      subtitle: b.subtitle || "",
      cta: b.cta || "",
      image: b.image,
      link: b.link,
      placement: b.placement === "compare" ? "compare" : "listing_list",
      zone: (b.zone || "All") as BannerZone,
      type: b.type === "video" || b.type === "text" ? b.type : "image",
      active: b.active,
      order: b.order,
      startAt: b.startAt || "",
      endAt: b.endAt || "",
      clicks: b.clicks,
      impressions: b.impressions || 0,
      alt: b.alt || "",
    });
    setModal(true);
  }

  function countInZone(zone: string, excludeId?: string): number {
    return items.filter(
      (b) => (b.zone || "All") === zone && (!excludeId || b.id !== excludeId)
    ).length;
  }

  function save() {
    if (!form.title?.trim()) {
      alert("عنوان الزامی است");
      return;
    }
    if (form.type === "video" && !form.image?.trim()) {
      alert("برای بنر ویدیو آدرس ویدیو الزامی است");
      return;
    }

    const targetZone = (form.zone as BannerZone) || "All";
    const zoneName =
      BANNER_ZONES.find((z) => z.value === targetZone)?.label || targetZone;
    const already = countInZone(
      targetZone,
      editing ? editing.id : undefined
    );
    if (already >= MAX_BANNERS_PER_ZONE) {
      alert(
        `برای منطقه «${zoneName}» حداکثر ${MAX_BANNERS_PER_ZONE} بنر مجاز است.\nیکی را حذف یا به منطقهٔ دیگر منتقل کنید.`
      );
      return;
    }

    // نوع تصویری بدون آدرس → متنی (استایل شیک بدون عکس)
    const resolvedType: BannerType =
      form.type === "image" && !form.image?.trim()
        ? "text"
        : (form.type as BannerType) || "text";

    if (editing) {
      const next = items.map((x) =>
        x.id === editing.id
          ? {
              ...x,
              title: form.title!,
              subtitle: form.subtitle || undefined,
              cta: form.cta || undefined,
              image: form.image || "",
              link: form.link || "",
              placement: (form.placement as Placement) || "listing_list",
              zone: targetZone,
              type: resolvedType,
              active: form.active ?? true,
              order: Number(form.order) || 0,
              startAt: form.startAt || undefined,
              endAt: form.endAt || undefined,
              alt: form.alt,
            }
          : x
      );
      saveAll(next);
      logAdminAction("banner_edit", `ویرایش بنر ${form.title}`);
    } else {
      const b: Banner = {
        id: uid(),
        title: form.title!,
        subtitle: form.subtitle || undefined,
        cta: form.cta || undefined,
        image: form.image || "",
        link: form.link || "",
        placement: (form.placement as Placement) || "listing_list",
        zone: targetZone,
        type: resolvedType,
        active: form.active ?? true,
        order: Number(form.order) || 0,
        startAt: form.startAt || undefined,
        endAt: form.endAt || undefined,
        clicks: 0,
        impressions: 0,
        alt: form.alt,
        createdAt: new Date().toISOString(),
      };
      saveAll([...items, b]);
      logAdminAction("banner_create", `بنر ${b.title}`);
    }
    setModal(false);
    setForm(emptyForm());
    setEditing(null);
  }

  function toggle(b: Banner) {
    const next = items.map((x) =>
      x.id === b.id ? { ...x, active: !x.active } : x
    );
    saveAll(next);
    logAdminAction("banner_toggle", `بنر ${b.id}`);
  }

  function remove(b: Banner) {
    if (!confirm(`بنر «${b.title}» حذف شود؟`)) return;
    saveAll(items.filter((x) => x.id !== b.id));
    logAdminAction("banner_delete", `حذف ${b.title}`);
    if (detail?.id === b.id) setDetail(null);
  }

  function resetStats(b: Banner) {
    if (!confirm("شمارنده کلیک و نمایش صفر شود؟")) return;
    const next = items.map((x) =>
      x.id === b.id ? { ...x, clicks: 0, impressions: 0 } : x
    );
    saveAll(next);
    logAdminAction("banner_reset_stats", b.id);
  }

  /** شبیه‌سازی ثبت کلیک */
  function simClick(b: Banner) {
    const next = items.map((x) =>
      x.id === b.id ? { ...x, clicks: (x.clicks || 0) + 1 } : x
    );
    saveAll(next);
  }

  const filtered = useMemo(() => {
    return items.filter((b) => {
      if (filterPlacement !== "all" && b.placement !== filterPlacement)
        return false;
      if (filterZone !== "all" && (b.zone || "All") !== filterZone) return false;
      return true;
    });
  }, [items, filterPlacement, filterZone]);

  const totalClicks = items.reduce((s, b) => s + (b.clicks || 0), 0);
  const totalImpressions = items.reduce(
    (s, b) => s + (b.impressions || 0),
    0
  );
  const liveCount = items.filter(isLive).length;

  const placementLabel = (p: string) =>
    PLACEMENTS.find((x) => x.value === p)?.label || p;

  const zoneLabel = (z: string) =>
    BANNER_ZONES.find((x) => x.value === z)?.label || z || "همه مناطق";

  const typeLabel = (t: string) =>
    TYPES.find((x) => x.value === t)?.label || t;

  return (
    <div>
      <TabHeader
        title="بنر تبلیغاتی"
        description="منطقه خاص: تا ۲ بنر محلی + ۱ بنر «همه مناطق» در هر صفحه. بنر کشوری با عوض‌شدن صفحه می‌چرخد. بدون فیلتر شهر: فقط بنرهای همه مناطق."
        actions={
          <>
          <RefreshBtn onRefresh={reload} />
          <Btn onClick={openCreate}>
            <Plus size={14} /> افزودن بنر
          </Btn>
          </>
        }
      />

      {/* خلاصه */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">کل بنرها</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-800">
            {faNum(items.length)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">در حال نمایش</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-600">
            {faNum(liveCount)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">کل نمایش‌ها</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#5B8DEF]">
            {faNum(totalImpressions)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">کل کلیک‌ها</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-700">
            {faNum(totalClicks)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">CTR میانگین</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-800">
            {totalImpressions > 0
              ? `${faNum(Math.round((totalClicks / totalImpressions) * 1000) / 10)}٪`
              : "—"}
          </p>
        </Card>
      </div>

      {/* فیلتر منطقه */}
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] text-slate-500">منطقه</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterZone("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              filterZone === "all"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            همه مناطق
          </button>
          {BANNER_ZONES.map((z) => (
            <button
              key={z.value}
              onClick={() => setFilterZone(z.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                filterZone === z.value
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-100 text-slate-500 hover:text-slate-900"
              }`}
            >
              {z.label}
              <span className="mr-1 opacity-60">
                {faNum(
                  items.filter((b) => (b.zone || "All") === z.value).length
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* فیلتر جایگاه */}
      <div className="mb-4">
        <p className="mb-1.5 text-[11px] text-slate-500">جایگاه</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterPlacement("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              filterPlacement === "all"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            همه
          </button>
          {PLACEMENTS.map((p) => (
            <button
              key={p.value}
              onClick={() => setFilterPlacement(p.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                filterPlacement === p.value
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-100 text-slate-500 hover:text-slate-900"
              }`}
            >
              {p.label}
              <span className="mr-1 opacity-60">
                {faNum(items.filter((b) => b.placement === p.value).length)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState text="بنری نیست. با «افزودن بنر» شروع کنید." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => (
            <Card
              key={b.id}
              className="overflow-hidden p-0 transition-colors hover:border-amber-400"
            >
              <div
                className="relative aspect-[2/1] cursor-pointer bg-slate-50"
                onClick={() => setDetail(b)}
              >
                {b.image && b.type !== "text" ? (
                  b.type === "video" ? (
                    <video
                      src={b.image}
                      className="h-full w-full object-cover"
                      muted
                      playsInline
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={b.image}
                      alt={b.alt || b.title}
                      className="h-full w-full object-cover"
                    />
                  )
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-300">
                    <ImageIcon size={28} />
                    <span className="text-xs">{b.title}</span>
                  </div>
                )}
                <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                  <Badge color={isLive(b) ? "green" : "gray"}>
                    {isLive(b) ? "در حال نمایش" : b.active ? "خارج از بازه" : "غیرفعال"}
                  </Badge>
                  <Badge color="blue">{typeLabel(b.type)}</Badge>
                </div>
              </div>

              <div className="p-4">
                <h3 className="truncate text-sm font-bold text-slate-800">
                  {b.title}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {zoneLabel(b.zone || "All")} · {placementLabel(b.placement)} ·
                  ترتیب {faNum(b.order)}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Eye size={11} /> {faNum(b.impressions || 0)} نمایش
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MousePointerClick size={11} /> {faNum(b.clicks || 0)} کلیک
                  </span>
                  {(b.impressions || 0) > 0 && (
                    <span className="inline-flex items-center gap-1">
                      CTR{" "}
                      {faNum(
                        Math.round(
                          ((b.clicks || 0) / (b.impressions || 1)) * 1000
                        ) / 10
                      )}
                      ٪
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={11} /> {scheduleLabel(b)}
                  </span>
                </div>
                {b.link && (
                  <p className="mt-1 truncate text-[11px] text-amber-700 dir-ltr text-left">
                    <Link2 size={10} className="inline" /> {b.link}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-1 border-t border-slate-200 p-2.5">
                <Btn size="sm" variant="outline" onClick={() => openEdit(b)}>
                  <Pencil size={12} /> ویرایش
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => toggle(b)}>
                  {b.active ? "غیرفعال" : "فعال"}
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => setDetail(b)}>
                  <Eye size={12} />
                </Btn>
                <Btn size="sm" variant="danger" onClick={() => remove(b)}>
                  <Trash2 size={12} />
                </Btn>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* فرم افزودن / ویرایش */}
      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? "ویرایش بنر" : "بنر جدید"}
        wide
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <Input
              label="عنوان *"
              value={form.title || ""}
              onChange={(v) => setForm({ ...form, title: v })}
            />
            <Select
              label="نوع بنر"
              value={form.type || "text"}
              onChange={(v) => setForm({ ...form, type: v as BannerType })}
              options={TYPES}
            />
            <Select
              label="منطقه — در کدام فیلتر دیده شود؟ *"
              value={form.zone || "All"}
              onChange={(v) => setForm({ ...form, zone: v as BannerZone })}
              options={BANNER_ZONES}
            />
            <Select
              label="جایگاه — کجای سایت؟"
              value={
                form.placement === "listing_list" || form.placement === "compare"
                  ? form.placement
                  : "listing_list"
              }
              onChange={(v) => setForm({ ...form, placement: v as Placement })}
              options={PLACEMENTS.map((p) => ({
                value: p.value,
                label: p.label,
              }))}
            />
            <Input
              label="ترتیب — ۰ = بنر اول، ۱ = دوم، ۲ = سوم"
              type="number"
              value={form.order ?? 0}
              onChange={(v) => setForm({ ...form, order: Number(v) })}
            />
            <Checkbox
              label="فعال باشد"
              checked={form.active ?? true}
              onChange={(v) => setForm({ ...form, active: v })}
            />
          </div>

          <div className="space-y-3">
            <Input
              label="آدرس تصویر (اختیاری — خالی بماند = بنر متنی شیک)"
              value={form.image || ""}
              onChange={(v) => setForm({ ...form, image: v })}
              placeholder="https://example.com/banner.jpg"
              dir="ltr"
            />
            <Input
              label="لینک بعد از کلیک"
              value={form.link || ""}
              onChange={(v) => setForm({ ...form, link: v })}
              placeholder="/panel یا https://..."
              dir="ltr"
            />
            <Input
              label="زیرعنوان"
              value={form.subtitle || ""}
              onChange={(v) => setForm({ ...form, subtitle: v })}
              placeholder="متن کوتاه زیر عنوان"
            />
            <Input
              label="متن دکمه"
              value={form.cta || ""}
              onChange={(v) => setForm({ ...form, cta: v })}
              placeholder="مثلاً: ثبت آگهی"
            />
            <Input
              label="توضیح تصویر (alt) — فقط اگر عکس دارید"
              value={form.alt || ""}
              onChange={(v) => setForm({ ...form, alt: v })}
            />
            <Input
              label="شروع نمایش"
              type="datetime-local"
              value={toLocalInput(form.startAt)}
              onChange={(v) =>
                setForm({ ...form, startAt: fromLocalInput(v) })
              }
            />
            <Input
              label="پایان نمایش"
              type="datetime-local"
              value={toLocalInput(form.endAt)}
              onChange={(v) =>
                setForm({ ...form, endAt: fromLocalInput(v) })
              }
            />
          </div>
        </div>

        {form.image && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={form.image}
              alt="preview"
              className="mx-auto max-h-40 object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <Btn onClick={save}>{editing ? "ذخیره تغییرات" : "افزودن بنر"}</Btn>
          <Btn variant="ghost" onClick={() => setModal(false)}>
            انصراف
          </Btn>
        </div>
      </Modal>

      {/* جزئیات + آمار کلیک */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title="جزئیات بنر"
        wide
      >
        {detail && (
          <div className="space-y-4">
            {detail.image && (
              <div className="overflow-hidden rounded-xl bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={detail.image}
                  alt=""
                  className="mx-auto max-h-48 object-contain"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Info label="عنوان" value={detail.title} />
              <Info label="نوع" value={typeLabel(detail.type)} />
              <Info label="منطقه" value={zoneLabel(detail.zone || "All")} />
              <Info label="جایگاه" value={placementLabel(detail.placement)} />
              <Info label="ترتیب" value={faNum(detail.order)} />
              <Info
                label="وضعیت"
                value={
                  isLive(detail)
                    ? "در حال نمایش"
                    : detail.active
                      ? "خارج از بازه زمانی"
                      : "غیرفعال"
                }
              />
              <Info label="نمایش‌ها" value={faNum(detail.impressions || 0)} />
              <Info label="کلیک‌ها" value={faNum(detail.clicks || 0)} />
              <Info
                label="CTR"
                value={
                  (detail.impressions || 0) > 0
                    ? `${faNum(
                        Math.round(
                          ((detail.clicks || 0) /
                            (detail.impressions || 1)) *
                            1000
                        ) / 10
                      )}٪`
                    : "—"
                }
              />
              <Info label="بازه زمانی" value={scheduleLabel(detail)} />
              <Info label="لینک" value={detail.link || "—"} />
              {detail.subtitle && (
                <Info label="زیرعنوان" value={detail.subtitle} />
              )}
              {detail.cta && <Info label="دکمه" value={detail.cta} />}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <Btn size="sm" variant="outline" onClick={() => openEdit(detail)}>
                <Pencil size={12} /> ویرایش
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => toggle(detail)}>
                {detail.active ? "غیرفعال" : "فعال"}
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => resetStats(detail)}>
                صفر کردن آمار
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => simClick(detail)}>
                <MousePointerClick size={12} /> شبیه‌سازی کلیک
              </Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(detail)}>
                <Trash2 size={12} /> حذف
              </Btn>
              <div className="flex-1" />
              <Btn size="sm" variant="ghost" onClick={() => setDetail(null)}>
                بستن
              </Btn>
            </div>

            <p className="text-[11px] text-slate-500">
              نمایش (impression) وقتی حداقل ۵۰٪ بنر در صفحه دیده شود یک‌بار در هر
              تب ثبت می‌شود. کلیک با recordBannerClick روی لینک بنر شمارش می‌شود.
              آمار در localStorage مرورگر ذخیره است.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="mt-1 break-all text-sm text-slate-800">{value}</p>
    </div>
  );
}

/** تبدیل ISO به مقدار datetime-local */
function toLocalInput(iso?: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function fromLocalInput(local: string): string {
  if (!local) return "";
  try {
    return new Date(local).toISOString();
  } catch {
    return local;
  }
}
