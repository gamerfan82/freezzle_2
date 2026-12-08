"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";

import { Badge } from "@/components/admin/ui";
import type { AdminListingDetail, AdminMedia } from "@/lib/api/adminModeration";
import {
  formatDimensions,
  formatMediaSize,
  formatModerationTimestamp,
  isMediaPreviewable,
  mediaStatusLabel,
} from "@/lib/admin/moderationModel";
import { ModerationDialog } from "./ModerationDialog";
import { useMediaObjectUrl } from "./useMediaObjectUrl";

const STATUS_COLOR = {
  PENDING: "gold",
  APPROVED: "green",
  REJECTED: "red",
} as const;

/**
 * The photos of the listing under review.
 *
 * Read-only on purpose (P4-UNIFIED): a photo is never approved or rejected on
 * its own. The moderator inspects the whole gallery here and makes one decision
 * about the listing, which publishes or rejects every attached photo with it.
 */
export function ModerationMediaGrid({
  detail,
  onUnavailable,
}: {
  detail: AdminListingDetail;
  /** Reports a photo whose file could not be rendered, so approval can wait. */
  onUnavailable?: (mediaId: string) => void;
}) {
  const active = detail.mediaList.filter((media) => !media.purged);

  return (
    <section aria-labelledby="media-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="media-heading" className="text-sm font-bold text-slate-900">
          تصاویر ({detail.media.total})
        </h2>
        <p className="text-xs text-slate-500">
          همهٔ تصاویر آپلودشده در یک تصمیم بررسی می‌شوند. با تأیید آگهی، همین
          تصاویر عمومی می‌شوند؛ تصمیم جداگانه‌ای برای هر تصویر وجود ندارد.
        </p>
      </div>

      {active.length === 0 ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
          این آگهی تصویری ندارد؛ بدون تصویر قابل تأیید نیست.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {detail.mediaList.map((media) => (
            <MediaCard
              key={media.id}
              media={media}
              onUnavailable={onUnavailable}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function MediaCard({
  media,
  onUnavailable,
}: {
  media: AdminMedia;
  onUnavailable?: (mediaId: string) => void;
}) {
  const inspectable = isMediaPreviewable(media);
  const preview = useMediaObjectUrl(media.id, inspectable);
  const [open, setOpen] = useState(false);
  const dimensions = formatDimensions(media);
  const notified = useRef(false);
  const handler = useRef(onUnavailable);
  handler.current = onUnavailable;

  // A row can pass the metadata check and still have a vanished file. Either
  // way the moderator must not be able to pretend it was reviewed, so the
  // failure is reported upwards and rendered as an explicit error.
  const failed = !inspectable || preview.error !== null;
  useEffect(() => {
    if (!failed || notified.current) return;
    notified.current = true;
    handler.current?.(media.id);
  }, [failed, media.id]);

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="relative flex h-44 items-center justify-center bg-slate-100">
        {!inspectable ? (
          <div className="flex flex-col items-center gap-2 px-3 text-center text-rose-700">
            <ImageOff size={24} />
            <span className="text-xs leading-5">
              {media.purged
                ? "فایل این تصویر پاک شده است و قابل بررسی نیست."
                : "فایل این تصویر در دسترس نیست و قابل بررسی نیست."}
            </span>
          </div>
        ) : preview.loading ? (
          <span className="text-xs text-slate-500">در حال بارگذاری تصویر…</span>
        ) : preview.url ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-full w-full"
            aria-label="نمایش بزرگ تصویر"
          >
            <img
              src={preview.url}
              alt={`تصویر ${media.sortOrder + 1} آگهی`}
              className="h-full w-full object-contain"
            />
          </button>
        ) : (
          <span className="flex flex-col items-center gap-2 px-3 text-center text-xs leading-5 text-rose-700">
            <ImageOff size={24} />
            {preview.error ?? "پیش‌نمایش تصویر ممکن نشد."}
          </span>
        )}
      </div>

      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge color={STATUS_COLOR[media.status]}>{mediaStatusLabel(media.status)}</Badge>
          {media.isPrimary && <Badge color="blue">تصویر اصلی</Badge>}
          {media.purged && <Badge color="gray">پاک‌شده</Badge>}
        </div>

        <dl className="space-y-1 text-xs text-slate-500">
          <div className="flex justify-between gap-2">
            <dt>نوع</dt>
            <dd dir="ltr">{media.mimeType}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>ابعاد</dt>
            <dd dir="ltr">{dimensions ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>حجم</dt>
            <dd>{formatMediaSize(media.byteSize)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>بارگذاری</dt>
            <dd>{formatModerationTimestamp(media.uploadedAt) ?? "—"}</dd>
          </div>
        </dl>

        {failed && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs leading-5 text-rose-800">
            این تصویر بررسی نشده است. تا زمانی که فایل آن قابل نمایش نباشد، تأیید
            کل آگهی غیرفعال است.
          </p>
        )}
      </div>

      <ModerationDialog
        open={open && preview.url !== null}
        title={`پیش‌نمایش تصویر ${media.sortOrder + 1}`}
        onClose={() => setOpen(false)}
        wide
      >
        {preview.url && (
          <img
            src={preview.url}
            alt={`تصویر ${media.sortOrder + 1} آگهی`}
            className="mx-auto max-h-[70dvh] w-auto max-w-full object-contain"
          />
        )}
        <p className="mt-3 text-xs leading-5 text-slate-600">
          تصمیم دربارهٔ این تصویر جداگانه نیست؛ تأیید یا رد آگهی، همهٔ تصاویر آن
          را با هم شامل می‌شود.
        </p>
      </ModerationDialog>
    </article>
  );
}
