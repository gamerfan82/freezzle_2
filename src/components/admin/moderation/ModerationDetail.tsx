"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useSession } from "@/components/SessionProvider";
import { Badge, Btn, Card, Spinner } from "@/components/admin/ui";
import { ApiError } from "@/lib/api/client";
import {
  approveAdminListing,
  rejectAdminListing,
  type AdminListingDetail,
} from "@/lib/api/adminModeration";
import {
  contentChangedSince,
  formatModerationPrice,
  formatModerationTimestamp,
  isMediaPreviewable,
  isOwnListing,
  moderationErrorMessage,
  shortId,
  statusLabel,
} from "@/lib/admin/moderationModel";
import { ModerationAudit } from "./ModerationAudit";
import { ModerationDialog } from "./ModerationDialog";
import { ModerationMediaGrid } from "./ModerationMediaGrid";
import { RejectDialog } from "./RejectDialog";
import { useCatalogNames } from "./useCatalogNames";
import { useModerationDetail } from "./useModerationDetail";

const STATUS_COLOR = {
  DRAFT: "gray",
  PENDING_REVIEW: "gold",
  PUBLISHED: "green",
  REJECTED: "red",
  SUSPENDED: "orange",
  SOLD: "blue",
  ARCHIVED: "gray",
} as const;

/** A mutation whose outcome is unknown; only listing decisions exist now. */
interface Uncertain {
  kind: "approve" | "reject";
}

export function ModerationDetail({
  listingId,
  onBack,
}: {
  listingId: string;
  /** Present when the detail is rendered inside the admin panel tab. */
  onBack?: () => void;
}) {
  const { user } = useSession();
  const { detail, phase, error, forbidden, reload, setDetail } = useModerationDetail(listingId);
  const names = useCatalogNames(detail);

  const [reviewedVersion, setReviewedVersion] = useState<string | null>(null);
  const [needsReload, setNeedsReload] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [failedMedia, setFailedMedia] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<Uncertain | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  useEffect(() => {
    if (detail) {
      setReviewedVersion(detail.contentUpdatedAt);
      setNeedsReload(false);
      setFailedMedia(new Set());
    }
    // A reload that keeps the same content version must not clear a
    // CONTENT_CHANGED block; only a new version does that.
  }, [detail?.contentUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const own = detail ? isOwnListing(detail, user?.id ?? null) : false;
  const stale = detail !== null && reviewedVersion !== null &&
    contentChangedSince(detail, reviewedVersion);

  /**
   * Approval covers the whole gallery, so it needs all of it to be viewable.
   * A purged row or a vanished file is not a decision input — it is a blocker,
   * surfaced explicitly instead of being approved unseen.
   */
  const photos = detail ? detail.mediaList.filter((media) => !media.purged) : [];
  const unavailablePhotos = detail
    ? photos.filter(
        (media) => !isMediaPreviewable(media) || failedMedia.has(media.id),
      ).length
    : 0;
  const photosReady = photos.length > 0 && unavailablePhotos === 0;

  const canAct =
    detail !== null &&
    reviewedVersion !== null &&
    detail.status === "PENDING_REVIEW" &&
    !own &&
    !stale &&
    !needsReload &&
    !actionBusy &&
    !refreshing &&
    uncertain === null;
  const canApprove = canAct && photosReady;

  const attributes = useMemo(() => {
    if (!detail) return [];
    return Object.entries(detail.attributes).map(([key, value]) => ({
      key,
      value:
        typeof value === "string" || typeof value === "number" || typeof value === "boolean"
          ? String(value)
          : JSON.stringify(value),
    }));
  }, [detail]);

  function applyDetail(next: AdminListingDetail) {
    setDetail(next);
    setReviewedVersion(next.contentUpdatedAt);
    setNeedsReload(false);
  }

  /**
   * The single authoritative refresh path. A failed request keeps the current
   * detail and every block/conflict in place; it never re-enables a decision.
   */
  async function refreshDetail() {
    if (refreshing) return;
    setRefreshing(true);
    setActionError(null);
    const next = await reload({ silent: true });
    if (next) {
      applyDetail(next);
      setConflict(null);
    } else {
      setActionError("بازخوانی ممکن نشد؛ وضعیت فعلی و محدودیت تصمیم‌ها حفظ شد.");
    }
    setRefreshing(false);
  }

  async function refetchAndReconcile() {
    const next = await reload({ silent: true });
    if (next) {
      applyDetail(next);
      setConflict(null);
      setNeedsReload(false);
      return next;
    }
    return null;
  }

  async function approve() {
    if (!detail || !canApprove) return;
    setActionBusy(true);
    setActionError(null);
    setConflict(null);
    setNotice(null);
    try {
      const updated = await approveAdminListing(listingId, reviewedVersion!);
      applyDetail(updated);
      setConfirmApprove(false);
      setNotice("آگهی تأیید و منتشر شد و همهٔ تصاویر آن عمومی شدند.");
    } catch (failure) {
      setConfirmApprove(false);
      await handleMutationFailure(failure, "approve");
    } finally {
      setActionBusy(false);
    }
  }

  /** Rejection is one decision for the listing and its whole gallery. */
  async function rejectListing(reason: string) {
    if (!detail || !canAct) return;

    setActionBusy(true);
    setActionError(null);
    setConflict(null);
    setNotice(null);

    try {
      const updated = await rejectAdminListing(
        listingId,
        reason,
        reviewedVersion!,
      );
      applyDetail(updated);
      setNotice("آگهی به‌صورت یکجا رد شد و دلیل برای فروشنده ثبت شد.");
      setRejectOpen(false);
    } catch (failure) {
      await handleMutationFailure(failure, "reject");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleMutationFailure(failure: unknown, kind: Uncertain["kind"]) {
    if (failure instanceof ApiError) {
      if (failure.status === 403 && failure.code !== "SELF_MODERATION_FORBIDDEN") {
        setAccessDenied(true);
        setRejectOpen(false);
        return;
      }

      if (
        failure.status === 409 &&
        failure.code === "CONTENT_CHANGED"
      ) {
        setConflict(
          "محتوای آگهی پس از باز کردن شما تغییر کرده است. برای ادامه، نسخه تازه را بازخوانی کنید.",
        );
        setNeedsReload(true);
        setRejectOpen(false);
        return;
      }

      if (failure.status === 409 || failure.status === 404) {
        // The reason stays visible after the reconcile below: a successful
        // reload replaces the conflict/version banners, but the moderator still
        // needs to know why the decision was refused.
        setActionError(moderationErrorMessage(failure));
        setNeedsReload(true);
        setRejectOpen(false);
        await refetchAndReconcile();
        return;
      }

      setActionError(moderationErrorMessage(failure));
      setRejectOpen(false);
      return;
    }

    // No HTTP verdict: the mutation may have committed. Never retry blindly.
    setUncertain({ kind });
    setRejectOpen(false);
  }

  async function checkStatus() {
    const next = await refetchAndReconcile();
    if (!next) {
      setActionError("بررسی وضعیت ممکن نشد؛ دوباره تلاش کنید.");
      return;
    }

    if (uncertain?.kind === "approve" && next.status === "PUBLISHED") {
      setNotice("اقدام قبلی با موفقیت ثبت شده بود.");
    } else if (uncertain?.kind === "reject" && next.status === "REJECTED") {
      setNotice("رد آگهی قبلاً ثبت شده بود.");
    }
    setUncertain(null);
  }

  if (phase === "loading" && !detail) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-slate-500">
        <Spinner /> در حال دریافت آگهی…
      </div>
    );
  }

  if (phase === "error" && !detail) {
    if (forbidden) {
      return (
        <Card className="p-6 text-center">
          <p className="text-sm font-bold text-rose-700">دسترسی مدیر لازم است</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            حساب فعلی به این آگهی دسترسی ندارد. دسترسی دوباره تلاش نمی‌شود.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            بازگشت به سایت
          </Link>
        </Card>
      );
    }
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-rose-600">{error ?? "دریافت آگهی ممکن نشد."}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Btn onClick={() => void refreshDetail()}>تلاش دوباره</Btn>
          <Link
            href="/admin/moderation"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            بازگشت به صف
          </Link>
        </div>
      </Card>
    );
  }

  if (!detail) return null;

  if (accessDenied) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm font-bold text-rose-700">دسترسی مدیر لازم است</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          دسترسی این حساب به تصمیم‌های بازبینی تأیید نشد. این درخواست به‌طور خودکار تکرار نمی‌شود.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          بازگشت به سایت
        </Link>
      </Card>
    );
  }

  const backControl = onBack ? (
    <button
      type="button"
      onClick={onBack}
      className="text-xs text-blue-700 hover:underline"
    >
      ← بازگشت به صف بررسی
    </button>
  ) : (
    <Link href="/admin/moderation" className="text-xs text-blue-700 hover:underline">
      ← بازگشت به صف بررسی
    </Link>
  );

  return (
    <div className="space-y-5">
      {backControl}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge color={STATUS_COLOR[detail.status]}>{statusLabel(detail.status)}</Badge>
              <span className="text-xs text-slate-500" dir="ltr">
                {detail.slug}
              </span>
            </div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{detail.title}</h1>
            <p className="mt-1 text-xs text-slate-500" dir="ltr">
              {detail.seller.email}
              {detail.seller.displayName ? ` · ${detail.seller.displayName}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {detail.status === "PENDING_REVIEW" && (
              <>
                <Btn
                  variant="success"
                  disabled={!canApprove}
                  onClick={() => setConfirmApprove(true)}
                >
                  تأیید و انتشار
                </Btn>
                <Btn
                  variant="danger"
                  disabled={!canAct}
                  onClick={() => setRejectOpen(true)}
                >
                  رد آگهی
                </Btn>
              </>
            )}
            <Btn
              variant="outline"
              onClick={() => void refreshDetail()}
              disabled={actionBusy || refreshing}
            >
              {refreshing ? "در حال بازخوانی…" : "بازخوانی"}
            </Btn>
          </div>
        </div>

        {own && (
          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            این آگهی متعلق به حساب خود شماست؛ تصمیم‌گیری درباره آن مجاز نیست.
          </p>
        )}

        {detail.status === "PENDING_REVIEW" && !photosReady && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800">
            {photos.length === 0
              ? "این آگهی هیچ تصویری ندارد؛ تأیید آن ممکن نیست."
              : "فایل برخی تصاویر این آگهی قابل نمایش نیست. تا زمانی که همهٔ تصاویر بررسی نشوند، تأیید کل آگهی غیرفعال است."}
          </p>
        )}

        {stale && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            محتوای آگهی پس از نسخه‌ای که باز کردید تغییر کرده است. برای تصمیم‌گیری،
            «بازخوانی» را بزنید.
          </p>
        )}

        {needsReload && !stale && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            وضعیت یا نسخهٔ محتوا تغییر کرده است. تصمیم‌ها تا بازخوانی غیرفعال‌اند.
          </p>
        )}

        {conflict && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800">
            {conflict}
          </p>
        )}

        {uncertain && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            <p>نتیجهٔ این اقدام نامشخص است. برای جلوگیری از ثبت تکراری، آن را دوباره نفرستید.</p>
            <Btn size="sm" variant="outline" className="mt-2" onClick={() => void checkStatus()}>
              بررسی وضعیت
            </Btn>
          </div>
        )}

        {actionError && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800">
            {actionError}
          </p>
        )}

        {notice && (
          <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">
            {notice}
          </p>
        )}
      </Card>

      {detail.status === "REJECTED" && detail.rejection && (
        <Card className="border-rose-200 p-4">
          <h2 className="text-sm font-bold text-rose-800">دلیل رد فعلی</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
            {detail.rejection.reason}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatModerationTimestamp(detail.rejection.rejectedAt) ?? "—"}
          </p>
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900">مشخصات</h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="قیمت" value={formatModerationPrice(detail.price)} />
          <Field
            label="وضعیت خودرو"
            value={detail.condition === "NEW" ? "نو" : "کارکرده"}
          />
          <Field
            label="کارکرد"
            value={detail.mileageKm === null ? "—" : `${detail.mileageKm.toLocaleString("fa-IR")} کیلومتر`}
          />
          <Field label="سال" value={detail.year.toLocaleString("fa-IR")} />
          <Field label="دسته‌بندی" value={nameOrId(names.category, detail.categoryId)} />
          <Field label="نوع" value={nameOrId(names.type, detail.typeId)} />
          <Field label="برند" value={nameOrId(names.make, detail.makeId)} />
          <Field label="مدل" value={nameOrId(names.model, detail.modelId)} />
          <Field label="بدنه" value={nameOrId(names.bodyType, detail.bodyTypeId)} />
          <Field label="شهر" value={nameOrId(names.city, detail.cityId)} />
          <Field label="منطقه آزاد" value={nameOrId(names.freeZone, detail.freeZoneId)} />
          <Field
            label="گیربکس"
            value={detail.transmission === "AUTOMATIC" ? "اتوماتیک" : detail.transmission === "MANUAL" ? "دستی" : "—"}
          />
          <Field label="سوخت" value={fuelLabel(detail.fuelType)} />
          <Field label="رنگ" value={detail.color ?? "—"} />
          <Field label="بازدید" value={detail.viewsCount.toLocaleString("fa-IR")} />
          <Field label="ایجاد" value={formatModerationTimestamp(detail.createdAt) ?? "—"} />
          <Field label="آخرین تغییر" value={formatModerationTimestamp(detail.updatedAt) ?? "—"} />
          <Field
            label="آخرین تغییر محتوا"
            value={formatModerationTimestamp(detail.contentUpdatedAt) ?? "—"}
          />
          <Field label="انتشار" value={formatModerationTimestamp(detail.publishedAt) ?? "—"} />
          <Field label="انقضا" value={formatModerationTimestamp(detail.expiresAt) ?? "—"} />
        </dl>

        <div className="mt-4">
          <h3 className="text-xs font-medium text-slate-500">توضیحات</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {detail.description || "—"}
          </p>
        </div>

        <details className="mt-4 rounded-xl border border-slate-200">
          <summary className="cursor-pointer p-3 text-xs font-medium text-slate-600">
            ویژگی‌های خام ({attributes.length})
          </summary>
          {attributes.length === 0 ? (
            <p className="px-3 pb-3 text-xs text-slate-500">ویژگی ثبت نشده است.</p>
          ) : (
            <dl className="grid gap-2 border-t border-slate-200 p-3 text-xs sm:grid-cols-2">
              {attributes.map((row) => (
                <div key={row.key} className="flex justify-between gap-3 rounded-lg bg-slate-50 p-2">
                  <dt className="text-slate-500" dir="ltr">
                    {row.key}
                  </dt>
                  <dd className="break-all text-slate-800" dir="auto">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </details>
      </Card>

      <ModerationMediaGrid
        detail={detail}
        onUnavailable={(mediaId) =>
          setFailedMedia((current) =>
            current.has(mediaId) ? current : new Set([...current, mediaId]),
          )
        }
      />

      <ModerationAudit actions={detail.moderationActions} />

      <ModerationDialog
        open={confirmApprove}
        title="تأیید و انتشار آگهی"
        onClose={actionBusy ? () => undefined : () => setConfirmApprove(false)}
      >
        <p className="text-sm leading-6 text-slate-600">
          آگهی منتشر می‌شود و همهٔ تصاویر بررسی‌شدهٔ آن با همین یک تصمیم عمومی
          می‌شوند. تصمیم جداگانه‌ای برای تصاویر وجود ندارد. این تصمیم بر اساس
          نسخه‌ای است که باز کرده‌اید.
        </p>
        {!photosReady && (
          <p className="mt-2 text-xs leading-5 text-rose-700">
            تا زمانی که همهٔ تصاویر قابل بررسی نباشند، تأیید ممکن نیست.
          </p>
        )}
        {actionError && <p className="mt-3 text-xs text-rose-600">{actionError}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="outline" onClick={() => setConfirmApprove(false)} disabled={actionBusy}>
            انصراف
          </Btn>
          <Btn variant="success" onClick={() => void approve()} disabled={actionBusy || !photosReady}>
            {actionBusy ? "در حال ثبت…" : "تأیید و انتشار"}
          </Btn>
        </div>
      </ModerationDialog>

      <RejectDialog
        open={rejectOpen}
        title="رد آگهی"
        description="کل آگهی و تصاویر آن رد می‌شود و دلیل آن برای فروشنده نمایش داده می‌شود."
        busy={actionBusy}
        serverError={actionError}
        onCancel={() => setRejectOpen(false)}
        onConfirm={(reason) => void rejectListing(reason)}
      />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 pb-1.5">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-left text-slate-800">{value}</dd>
    </div>
  );
}

function nameOrId(name: string | null, id: string | null): string {
  if (name) return name;
  return id ? `شناسه: ${shortId(id)}` : "—";
}

function fuelLabel(value: AdminListingDetail["fuelType"]): string {
  switch (value) {
    case "PETROL":
      return "بنزینی";
    case "DIESEL":
      return "دیزلی";
    case "HYBRID":
      return "هیبریدی";
    case "ELECTRIC":
      return "برقی";
    case "CNG":
      return "CNG";
    case "LPG":
      return "LPG";
    default:
      return "—";
  }
}
