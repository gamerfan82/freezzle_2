"use client";

import { useEffect, useState, useRef } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  uid,
  formatDate,
  storyExpiresAt,
  purgeExpiredStories,
  type Story,
} from "@/lib/adminConfig";
import {
  TabHeader,
  Btn,
  Input,
  Checkbox,
  Badge,
  EmptyState,
  Modal,
  Card,
} from "../ui";
import {
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  Video,
  X,
  Play,
} from "lucide-react";

const KEY = "freezzle_stories";
const MAX_IMAGE_MB = 3;
const MAX_VIDEO_MB = 8;

type MediaType = "image" | "video";

interface StoryForm {
  dealerName: string;
  caption: string;
  active: boolean;
  mediaUrl: string;
  mediaType: MediaType;
  fileName?: string;
}

const emptyForm = (): StoryForm => ({
  dealerName: "",
  caption: "",
  active: true,
  mediaUrl: "",
  mediaType: "image",
});

export default function StoriesTab() {
  const [items, setItems] = useState<Story[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<StoryForm>(emptyForm());
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  function reload() {
    // استوری‌های منقضی (بیش از ۲۴ ساعت) حذف می‌شوند
    setItems(purgeExpiredStories());
  }

  useEffect(() => {
    reload();
    // هر دقیقه یک‌بار استوری‌های منقضی را پاک کن
    const id = setInterval(reload, 60_000);
    return () => clearInterval(id);
  }, []);

  function saveAll(next: Story[]) {
    writeAdminJson(KEY, next);
    setItems(next);
  }

  function toggle(s: Story) {
    const next = items.map((x) =>
      x.id === s.id ? { ...x, active: !x.active } : x
    );
    saveAll(next);
    logAdminAction("story_toggle", `استوری ${s.id}`);
  }

  function remove(s: Story) {
    if (!confirm("استوری حذف شود؟")) return;
    saveAll(items.filter((x) => x.id !== s.id));
    logAdminAction("story_delete", `حذف استوری ${s.id}`);
    if (previewId === s.id) setPreviewId(null);
  }

  async function handleFile(file: File) {
    setError("");
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      setError("فقط عکس یا ویدیو مجاز است");
      return;
    }

    const sizeMb = file.size / (1024 * 1024);
    const limit = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
    if (sizeMb > limit) {
      setError(
        `حجم فایل ${sizeMb.toFixed(1)} مگابایت است. حداکثر ${limit} مگابایت مجاز است.`
      );
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readFileAsDataURL(file);
      setForm((f) => ({
        ...f,
        mediaUrl: dataUrl,
        mediaType: isVideo ? "video" : "image",
        fileName: file.name,
      }));
    } catch {
      setError("خطا در خواندن فایل");
    } finally {
      setUploading(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function add() {
    if (!form.dealerName.trim()) {
      setError("نام نمایشگاه را وارد کنید");
      return;
    }
    if (!form.mediaUrl) {
      setError("عکس یا ویدیو انتخاب کنید");
      return;
    }
    const createdAt = new Date().toISOString();
    const name = form.dealerName.trim();
    // انقضا همیشه ۲۴ ساعت بعد از انتشار (مثل اینستاگرام)
    const s: Story & { mediaType?: MediaType } = {
      id: uid(),
      dealerId: name,
      dealerName: name,
      image: form.mediaUrl,
      caption: form.caption.trim(),
      active: form.active,
      expiresAt: storyExpiresAt(createdAt),
      createdAt,
      mediaType: form.mediaType,
    };
    saveAll([...items, s]);
    logAdminAction(
      "story_create",
      `استوری ${form.mediaType} — ${name} — انقضا ۲۴س`
    );
    setModal(false);
    setForm(emptyForm());
    setError("");
  }

  const previewStory = items.find((s) => s.id === previewId) as
    | (Story & { mediaType?: MediaType })
    | undefined;
  const previewIsVideo =
    previewStory?.mediaType === "video" ||
    previewStory?.image?.startsWith("data:video") ||
    false;

  return (
    <div>
      <TabHeader
        title="استوری"
        description="مثل اینستاگرام — آپلود عکس و ویدیو با درگ‌اند‌دراپ یا انتخاب فایل."
        actions={
          <Btn
            onClick={() => {
              setForm(emptyForm());
              setError("");
              setModal(true);
            }}
          >
            <Plus size={14} /> استوری جدید
          </Btn>
        }
      />

      {items.length === 0 ? (
        <EmptyState text="استوری‌ای نیست. روی «استوری جدید» بزنید." />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {items.map((s) => {
            const isVid =
              (s as any).mediaType === "video" ||
              s.image?.startsWith("data:video");
            return (
              <Card key={s.id} className="group relative overflow-hidden p-0">
                <button
                  type="button"
                  className="block w-full"
                  onClick={() => {
                    setPreviewId(s.id);
                    setPlaying(false);
                  }}
                >
                  <div className="relative aspect-[9/16] bg-slate-50">
                    {isVid ? (
                      <>
                        <video
                          src={s.image}
                          className="h-full w-full object-cover"
                          muted
                          playsInline
                          preload="metadata"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <div className="rounded-full bg-black/50 p-2">
                            <Play size={20} className="text-white" />
                          </div>
                        </div>
                      </>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={s.image}
                        alt={s.caption || ""}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <div
                      className={`pointer-events-none absolute inset-1 rounded-xl border-2 ${
                        s.active ? "border-amber-500" : "border-slate-300"
                      }`}
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
                      <p className="truncate text-xs font-medium text-white">
                        {s.dealerName || s.dealerId}
                      </p>
                      {s.caption && (
                        <p className="mt-0.5 truncate text-[10px] text-white/70">
                          {s.caption}
                        </p>
                      )}
                    </div>
                    {!s.active && (
                      <div className="absolute left-2 top-2">
                        <Badge color="gray">غیرفعال</Badge>
                      </div>
                    )}
                    {isVid && (
                      <div className="absolute right-2 top-2">
                        <Badge color="blue">ویدیو</Badge>
                      </div>
                    )}
                  </div>
                </button>
                <div className="flex items-center justify-between gap-1 border-t border-slate-200 px-2 py-2">
                  <Btn size="sm" variant="ghost" onClick={() => toggle(s)}>
                    {s.active ? "غیرفعال" : "فعال"}
                  </Btn>
                  <Btn size="sm" variant="danger" onClick={() => remove(s)}>
                    <Trash2 size={12} />
                  </Btn>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* مودال ساخت */}
      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="استوری جدید"
        wide
      >
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 transition-colors ${
                dragOver
                  ? "border-amber-500 bg-amber-50/60"
                  : "border-slate-200 bg-slate-50 hover:border-amber-400"
              }`}
            >
              {form.mediaUrl ? (
                <div className="relative w-full">
                  {form.mediaType === "video" ? (
                    <video
                      src={form.mediaUrl}
                      className="mx-auto max-h-64 rounded-xl"
                      controls
                      playsInline
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.mediaUrl}
                      alt="preview"
                      className="mx-auto max-h-64 rounded-xl object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setForm((f) => ({
                        ...f,
                        mediaUrl: "",
                        fileName: undefined,
                      }));
                    }}
                    className="absolute left-2 top-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
                  >
                    <X size={14} />
                  </button>
                  {form.fileName && (
                    <p className="mt-2 truncate text-center text-[11px] text-slate-500">
                      {form.fileName}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-3 flex gap-3 text-slate-500">
                    <Upload size={28} />
                    <ImageIcon size={28} />
                    <Video size={28} />
                  </div>
                  <p className="text-sm font-medium text-slate-800">
                    {uploading
                      ? "در حال بارگذاری..."
                      : "عکس یا ویدیو را بکشید اینجا"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    یا کلیک کنید · عکس تا {MAX_IMAGE_MB}MB · ویدیو تا{" "}
                    {MAX_VIDEO_MB}MB
                  </p>
                </>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = "";
                }}
              />
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              استوری ۲۴ ساعت بعد از انتشار به‌صورت خودکار حذف می‌شود
            </p>
          </div>

          <div className="space-y-3">
            <Input
              label="نام نمایشگاه / کاربر"
              value={form.dealerName}
              onChange={(v) => setForm((f) => ({ ...f, dealerName: v }))}
              placeholder="مثلاً قشم"
            />
            <Input
              label="کپشن"
              value={form.caption}
              onChange={(v) => setForm((f) => ({ ...f, caption: v }))}
              placeholder="متن استوری (اختیاری)..."
            />
            <Checkbox
              label="فعال باشد"
              checked={form.active}
              onChange={(v) => setForm((f) => ({ ...f, active: v }))}
            />

            {error && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
                {error}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Btn
                onClick={add}
                disabled={uploading || !form.mediaUrl || !form.dealerName.trim()}
              >
                انتشار استوری
              </Btn>
              <Btn variant="ghost" onClick={() => setModal(false)}>
                انصراف
              </Btn>
            </div>
          </div>
        </div>
      </Modal>

      {/* پیش‌نمایش تمام‌صفحه شبیه اینستا */}
      {previewStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => {
            setPreviewId(null);
            setPlaying(false);
          }}
        >
          <button
            type="button"
            className="absolute left-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setPreviewId(null)}
          >
            <X size={20} />
          </button>

          <div
            className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-black"
            onClick={(e) => e.stopPropagation()}
            style={{ aspectRatio: "9/16", maxHeight: "85vh" }}
          >
            <div className="absolute left-3 right-3 top-3 z-10 h-0.5 overflow-hidden rounded-full bg-white/30">
              <div className="h-full w-full bg-white" />
            </div>

            <div className="absolute left-3 right-3 top-6 z-10 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-slate-950">
                {(previewStory.dealerName || "؟").charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">
                  {previewStory.dealerName || previewStory.dealerId}
                </p>
                <p className="text-[10px] text-white/60">
                  {formatDate(previewStory.createdAt)}
                </p>
              </div>
            </div>

            {previewIsVideo ? (
              <div className="relative h-full w-full">
                <video
                  ref={videoRef}
                  src={previewStory.image}
                  className="h-full w-full object-contain"
                  playsInline
                  loop
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    if (v.paused) {
                      v.play();
                      setPlaying(true);
                    } else {
                      v.pause();
                      setPlaying(false);
                    }
                  }}
                />
                {!playing && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="rounded-full bg-black/40 p-4">
                      <Play size={32} className="text-white" />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewStory.image}
                alt=""
                className="h-full w-full object-contain"
              />
            )}

            {previewStory.caption && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-12">
                <p className="text-sm text-white">{previewStory.caption}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


