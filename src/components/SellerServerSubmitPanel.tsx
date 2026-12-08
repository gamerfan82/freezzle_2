"use client";

/**
 * P4-06.7 / P4-06.7.1 — server-backed draft panel for the New Listing Wizard.
 *
 * This panel is the only place that talks to the seller API. It is offered
 * exclusively to an authenticated `USER` session that is neither a dealer nor
 * editing a local listing (see `resolveSellerFlow`); every other path keeps the
 * existing local-only publish flow untouched.
 *
 * Ordering enforced here, not just displayed:
 *
 *   create draft → persist server id → GET detail → show confirmed draft/media
 *   → (user starts) sequential upload → GET detail → show moderation → submit
 *
 * The persisted workflow record is never treated as server truth: media status,
 * ids, primary flags and even the empty collection come from
 * `GET /seller/listings/:id`. While that request has not succeeded the panel
 * marks the state unavailable rather than showing the stored snapshot.
 *
 * Other safety rules: the slug is persisted before `POST` and reused forever;
 * an ambiguous create resolves by exact-slug lookup, never by re-POSTing; the
 * negotiable-only patch is applied only after the draft exists; an ambiguous
 * upload asks the seller to pick a recovery action; submission is blocked until
 * the server confirms an approved primary image.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  classifySellerApiError,
  type SellerListingMedia,
} from "@/lib/api/sellerListings";
import { mapSellerListingForm } from "@/lib/seller/listingMapper";
import {
  acceptDuplicateRisk,
  applyPendingCommercialPatch,
  beginDraftWorkflow,
  createDraft,
  adoptAmbiguousMedia,
  evaluateDraftSubmit,
  inspectAmbiguousUpload,
  linkServerMedia,
  localImageRecoveryState,
  normalizeInterruptedAttempt,
  pendingImageIndexes,
  recoverDraftCreation,
  resolveServerActionPolicy,
  resolveUnknownOutcome,
  retryAmbiguousImage,
  sellerListingDetailPath,
  skipAmbiguousImage,
  submitDraft,
  syncServerState,
  unlinkedServerMedia,
  uploadBlockers,
  uploadMediaSequence,
  uploadSingleImage,
  type DraftSubmitReadiness,
  type ServerActionBlock,
  type SellerDraftWorkflowRecord,
  type UploadBlocker,
} from "@/lib/seller/draftWorkflow";
import {
  createDraftWorkflowContext,
  clearDraftWorkflow,
  loadDraftWorkflow,
} from "@/lib/seller/draftWorkflowStore";
import {
  SELLER_FIELD_LABELS,
  type SellerPreflightForm,
  type SellerPreflightResolvedIds,
  type SellerPreflightResult,
} from "@/lib/seller/wizardPreflight";

const copy = {
  title: "ثبت در سرور",
  hint: "این مسیر، مسیر فعال انتشار است: آگهی در سرور ساخته و برای بررسی ارسال می‌شود. تا زمانی که این گردش‌کار وجود دارد، «ثبت آگهی» محلی برای همین فرم اجرا نمی‌شود.",
  detailLink: "باز کردن آگهی در پنل",
  divergenceTitle: "تغییرهای این فرم در سرور ذخیره نمی‌شوند",
  divergenceHint:
    "پیش‌نویس سرور فقط همان مقادیری را دارد که هنگام ساخت ثبت شده است. هر تغییری که از این پس در ویزارد بدهید روی آگهی سرور اعمال نمی‌شود؛ ویرایش محتوا از صفحه آگهی در پنل انجام می‌شود.",
  recoveryTitle: "تصاویر محلی در دسترس نیستند",
  recoveryRequiredHint:
    "پیش‌نویس شما در سرور باقی مانده است، اما تصاویر انتخاب‌شده در این مرورگر ذخیره نمی‌شوند و پس از بارگذاری دوباره صفحه بازیابی نمی‌شوند. برای جلوگیری از بارگذاری یا اتصال اشتباه، هیچ درخواست تصویری ارسال نمی‌شود و شناسه‌های تأییدشده سرور دست‌نخورده می‌مانند. کار را از صفحه آگهی در پنل ادامه دهید.",
  localOnly: "ثبت آگهی به‌صورت محلی انجام می‌شود؛ ثبت در سرور برای این کاربر فعال نیست.",
  fieldsInvalid: "ابتدا خطاهای بالا را برطرف کنید تا پیش‌نویس سرور ساخته شود.",
  create: "ساخت پیش‌نویس در سرور",
  creating: "در حال ساخت پیش‌نویس...",
  syncing: "در حال دریافت پیش‌نویس از سرور...",
  patching: "در حال اعمال تنظیم قیمت توافقی...",
  uploading: (done: number, total: number) => `در حال بارگذاری تصویر ${done} از ${total}...`,
  submitting: "در حال ارسال برای بررسی...",
  draftCreated: "پیش‌نویس در سرور ساخته شد.",
  draftOnServer: "شناسه پیش‌نویس در سرور",
  serverStatusLabel: "وضعیت در سرور",
  recover: "بررسی نتیجه در سرور",
  recovering: "در حال جست‌وجوی پیش‌نویس...",
  pendingLookup: "ساخت پیش‌نویس نیمه‌کاره ماند. پیش از هر تلاش دوباره، وضعیت سرور را بررسی کنید.",
  createUncertain: "نتیجه ساخت پیش‌نویس نامشخص است. پیش از هر اقدام، وضعیت سرور بررسی می‌شود.",
  lookupFailed: "بررسی سرور ممکن نشد؛ اطلاعات شما حفظ شده است. بعداً دوباره بررسی کنید.",
  absent: "پیش‌نویس در سرور پیدا نشد. می‌توانید با همان شناسه قبلی دوباره تلاش کنید.",
  retrySameSlug: "تلاش دوباره با همان شناسه",
  patchFailed: "تنظیم قیمت توافقی اعمال نشد. فقط همین تنظیم دوباره ارسال می‌شود.",
  retryPatch: "اعمال دوباره تنظیم قیمت",
  serverMediaTitle: "تصاویر ثبت‌شده در سرور",
  serverNoMedia: "پیش‌نویس در سرور ساخته شد؛ هنوز هیچ تصویری بارگذاری نشده است.",
  serverUnavailable:
    "وضعیت سرور در دسترس نیست؛ تصاویر و وضعیت تأیید نمایش داده نمی‌شوند تا دوباره از سرور خوانده شوند.",
  serverStaleNotice: "وضعیت نمایش‌داده‌شده از سرور خوانده شده است.",
  uploadMedia: "بارگذاری تصاویر در سرور",
  continueUpload: "ادامه بارگذاری تصاویر",
  ambiguity: (index: number) =>
    `نتیجه بارگذاری تصویر ${index + 1} نامشخص است. برای جلوگیری از تکرار، وضعیت سرور را بررسی و یک تصویر را تأیید کنید.`,
  inspect: "بررسی تصاویر سرور",
  ambiguousUnknown: "تصویر ثبت‌شده در سرور که به این فرم متصل نیست:",
  adopt: "اتصال این تصویر",
  retryImage: "بارگذاری دوباره (ممکن است تکراری شود)",
  skipImage: "نادیده گرفتن این تصویر",
  noMedia: "برای ارسال به بررسی، سرور حداقل یک تصویر لازم دارد. یک تصویر اضافه کنید.",
  pending: "در انتظار تأیید مدیر",
  approved: "تأییدشده",
  rejected: "رد‌شده",
  moderationPending: "تصویر اصلی هنوز تأیید نشده است؛ آگهی پیش‌نویس می‌ماند تا بررسی مدیر.",
  moderationRejected: "تصویر اصلی رد شده است. تصویر اصلی دیگری انتخاب کنید.",
  primaryMissing: "تصویر اصلی مشخص نشده است؛ دوباره وضعیت را بررسی کنید.",
  ready: "تصویر اصلی تأیید شده است و آگهی آماده ارسال برای بررسی است.",
  submit: "ارسال برای بررسی",
  submitted: "آگهی برای بررسی ارسال شد و در انتظار تأیید مدیر است.",
  refresh: "به‌روزرسانی وضعیت از سرور",
  imageError: "این تصویر بارگذاری نشد.",
  imageTooLarge: "حجم این تصویر بیش از ۸ مگابایت است.",
  imageUnsupported: "فرمت این تصویر پشتیبانی نمی‌شود (JPEG، PNG یا WebP).",
  imageUnreadable: "این تصویر قابل خواندن نیست؛ آن را دوباره انتخاب کنید.",
  submitBlockedNoMedia: "ارسال انجام نشد: تصویری در سرور ثبت نشده است.",
  submitBlockedPrimary: "ارسال انجام نشد: تصویر اصلی تأیید نشده است.",
  submitBlockedStale: "ارسال انجام نشد: وضعیت سرور خوانده نشده است؛ ابتدا وضعیت را به‌روز کنید.",
  submitFailed: "ارسال برای بررسی انجام نشد؛ دوباره تلاش کنید.",
  discard: "شروع دوباره گردش‌کار",
  discardConfirmTitle: "تأیید شروع دوباره گردش‌کار",
  discardConfirmMessage:
    "با این کار فقط پیوند گردش‌کار در این مرورگر پاک می‌شود. پیش‌نویس سمت سرور حذف یا بایگانی نمی‌شود و روی سرور باقی می‌ماند، اما دیگر به ویزارد بازشده وصل نیست و به‌صورت خودکار با آن هم‌خوان نمی‌شود؛ بنابراین شروع دوباره ممکن است یک پیش‌نویس دیگر در سرور بسازد. برای ادامه همان پیش‌نویس، از صفحه آگهی در پنل استفاده کنید.",
  discardConfirm: "بله، پیوند محلی پاک شود",
  discardCancel: "انصراف",
  unlinkedTitle: "تصویر ثبت‌شده در سرور بدون اتصال به این فرم",
  unlinkedHint:
    "تا زمانی که این تصویر تعیین‌تکلیف نشود، بارگذاری تصاویر جدید متوقف است. برای جلوگیری از تکرار، فقط اگر مطمئن هستید تصویر را به همان تصویر محلی متصل کنید.",
  linkTo: "انتخاب تصویر محلی متناظر:",
  link: "اتصال به این تصویر",
  keepUnlinked: "بدون اتصال رها کن",
  keepUnlinkedDone: "این تصویر در سرور باقی می‌ماند و تا تعیین‌تکلیف، بارگذاری جدید انجام نمی‌شود.",
  acceptRisk: "بارگذاری دوباره با پذیرش ریسک تکرار",
  acceptRiskHint:
    "این کار ممکن است یک تصویر تکراری در سرور بسازد. اجازه فقط برای همین تصویر محلی و همین تصویر سروری، یک‌بار، صادر می‌شود و با هر تغییر در سرور از اعتبار خارج می‌شود.",
  acceptRiskDone: "ریسک تکرار برای همین تصویر ثبت شد؛ اجازه پس از همین یک بار مصرف می‌شود.",
  retryRiskHint:
    "اگر تصویر قبلی در سرور ثبت شده باشد، این تلاش یک تصویر تکراری می‌سازد. اجازه فقط یک‌بار و فقط برای همین تصویر اعمال می‌شود.",
  riskInvalidatedTitle: "اجازه ریسک تکرار باطل شد",
  riskInvalidatedHint:
    "وضعیت تصاویر در سرور پس از پذیرش ریسک تغییر کرده است؛ پیش از هر بارگذاری، وضعیت سرور دوباره خوانده می‌شود. اجازه قبلی باطل شد و هیچ تصویری بارگذاری نشد. وضعیت جدید را بررسی کنید و در صورت نیاز دوباره ریسک تکرار را تأیید کنید.",
  revalidateFailed:
    "پیش از بارگذاری، وضعیت سرور دوباره خوانده نشد؛ برای جلوگیری از تصویر تکراری هیچ درخواستی ارسال نشد. اتصال را بررسی و دوباره تلاش کنید.",
  storageUnavailable:
    "ذخیره‌سازی محلی انجام نشد؛ برای جلوگیری از بارگذاری تکراری هیچ درخواستی ارسال نشد. فضای مرورگر را بررسی کنید و دوباره تلاش کنید.",
  detailUntrusted:
    "پاسخ سرور ناقص یا نامعتبر بود؛ وضعیت بارگذاری همچنان نامعلوم است و تا دریافت پاسخ کامل، تلاش دوباره انجام نمی‌شود.",
  countMismatchTitle: "تعداد تصاویر محلی با گردش‌کار سرور هم‌خوان نیست",
  countMismatchHint:
    "برای جلوگیری از اتصال اشتباه شناسه‌های تصویر، بارگذاری و اتصال متوقف شده است. تصاویر محلی را به همان تعداد اولیه بازگردانید یا یک گردش‌کار جدید بسازید تا هیچ شناسه‌ای به تصویر دیگری نسبت داده نشود.",
  resolveAbsent: "تأیید نبود این تصویر در سرور",
  missingLinkedTitle: "تصویری که قبلاً متصل شده بود در سرور دیده نشد",
  missingLinkedHint:
    "به‌صورت خودکار دوباره بارگذاری نمی‌شود. وضعیت سرور را به‌روز کنید و اگر ناسازگاری باقی ماند، گردش‌کار را بررسی کنید.",
  blockedTitle: "بارگذاری متوقف است",
  blocker: {
    NO_LISTING: "پیش‌نویس سرور مشخص نیست.",
    SERVER_UNAVAILABLE: "وضعیت سرور خوانده نشده است.",
    COMMERCIAL_PENDING: "تنظیم قیمت توافقی هنوز اعمال نشده است.",
    PREVIOUS_UPLOAD_PENDING: "نتیجه یک بارگذاری قبلی نامشخص است.",
    UPLOAD_OUTCOME_UNKNOWN: "نتیجه بارگذاری قبلی نامشخص است.",
    UNLINKED_SERVER_MEDIA: "تصویری در سرور بدون اتصال به فرم وجود دارد.",
    MISSING_LINKED_MEDIA: "تصویر متصل‌شده در سرور پیدا نشد.",
    IMAGE_COUNT_MISMATCH: "تعداد تصاویر محلی با گردش‌کار سرور هم‌خوان نیست.",
    GRANT_STALE: "وضعیت سرور پس از پذیرش ریسک تکرار تغییر کرده است؛ دوباره بررسی و تأیید کنید.",
  } as Record<UploadBlocker, string>,
} as const;

const MEDIA_STATUS: Record<SellerListingMedia["status"], string> = {
  PENDING: copy.pending,
  APPROVED: copy.approved,
  REJECTED: copy.rejected,
};

const SERVER_STATUS_LABEL: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_REVIEW: "در انتظار بررسی",
  PUBLISHED: "منتشرشده",
  REJECTED: "رد‌شده",
  SUSPENDED: "تعلیق‌شده",
  SOLD: "فروخته‌شده",
  ARCHIVED: "بایگانی‌شده",
};

/** Why the confirmed server status forbids draft actions (never a backend rule). */
const STATUS_BLOCKED: Record<ServerActionBlock, string> = {
  STATUS_UNKNOWN:
    "وضعیت آگهی در سرور خوانده نشده است؛ تا خواندن دوباره، بارگذاری تصویر و ارسال برای بررسی انجام نمی‌شود.",
  PENDING_REVIEW:
    "این آگهی پیش‌تر برای بررسی ارسال شده است؛ بارگذاری تصویر یا ارسال دوباره در این وضعیت انجام نمی‌شود.",
  PUBLISHED:
    "این آگهی منتشر شده است؛ بارگذاری و ارسال دوباره‌ای وجود ندارد. تغییر محتوا از صفحه آگهی در پنل انجام می‌شود.",
  REJECTED:
    "این آگهی رد شده است؛ ویرایش و ارسال دوباره آگهی ردشده در این مرحله فعال نیست.",
  SUSPENDED: "این آگهی تعلیق شده است؛ در این وضعیت بارگذاری تصویر یا ارسال مجاز نیست.",
  SOLD: "این آگهی فروخته شده است؛ در این وضعیت بارگذاری تصویر یا ارسال مجاز نیست.",
  ARCHIVED: "این آگهی بایگانی شده است؛ در این وضعیت بارگذاری تصویر یا ارسال مجاز نیست.",
};

type Phase = "CREATE" | "PATCH" | "UPLOAD" | "SYNC" | "SUBMIT" | "LOOKUP" | null;

export default function SellerServerSubmitPanel({
  form,
  resolved,
  images,
  preflight,
  enabled,
  requireFreshStatus = false,
}: {
  form: SellerPreflightForm;
  resolved: SellerPreflightResolvedIds;
  images: string[];
  preflight: SellerPreflightResult;
  enabled: boolean;
  /**
   * P4-07.2.1 — a workflow reopened after a session was restored must not act
   * on the stored snapshot: the status is treated as unknown until the detail
   * request for this session answers.
   */
  requireFreshStatus?: boolean;
}) {
  const [record, setRecord] = useState<SellerDraftWorkflowRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [unknownMedia, setUnknownMedia] = useState<SellerListingMedia[] | null>(null);
  const [uploadedNow, setUploadedNow] = useState(0);
  /** Local image chosen for each unlinked server row (explicit, never inferred). */
  const [linkChoices, setLinkChoices] = useState<Record<string, number>>({});

  const ctx = useMemo(() => createDraftWorkflowContext(), []);
  const busy = phase !== null;
  /** Server-status policy and local-image availability, recomputed each render. */
  const actionPolicy = record ? resolveServerActionPolicy(record) : null;
  const localImagesMissing = localImageRecoveryState(record, images.length) === "MISSING";
  const canUploadMedia = actionPolicy?.upload === true && !localImagesMissing;
  const canSubmitDraft = actionPolicy?.submit === true && !localImagesMissing;
  const detailHref = record?.serverListingId
    ? sellerListingDetailPath(record.serverListingId)
    : null;
  // A ref guard closes the window between a click and the next render, so a
  // double click can never start two create/upload sequences.
  const running = useRef(false);

  /** P4-07.6.1 — restarting the workflow asks first; it never clears silently. */
  const [discardConfirming, setDiscardConfirming] = useState(false);
  const discardTriggerRef = useRef<HTMLButtonElement | null>(null);
  const discardConfirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (discardConfirming) discardConfirmRef.current?.focus();
  }, [discardConfirming]);

  /** Cancelling writes nothing: the stored record stays exactly as it was. */
  const cancelDiscard = useCallback(() => {
    setDiscardConfirming(false);
    discardTriggerRef.current?.focus();
  }, []);

  /**
   * The confirmed restart drops the local record — and nothing else. No request
   * is made: the server draft keeps existing, it is just no longer linked to
   * this wizard, and it is never deleted or archived from here.
   */
  const confirmDiscard = useCallback(() => {
    clearDraftWorkflow();
    setRecord(null);
    setUnknownMedia(null);
    setMessage(null);
    setDiscardConfirming(false);
  }, []);

  const run = useCallback(
    async (nextPhase: Phase, action: () => Promise<void>) => {
      if (running.current) return;
      running.current = true;
      setPhase(nextPhase);
      setMessage(null);
      try {
        await action();
      } catch (error) {
        setMessage(
          classifySellerApiError(error) === "unauthenticated"
            ? "نشست شما منقضی شده است؛ دوباره وارد شوید."
            : "عملیات انجام نشد؛ اتصال خود را بررسی کنید.",
        );
      } finally {
        running.current = false;
        setPhase(null);
      }
    },
    [],
  );

  /** Fetches the server detail and reports whether it became authoritative. */
  const syncFromServer = useCallback(
    async (source: SellerDraftWorkflowRecord): Promise<SellerDraftWorkflowRecord> => {
      setPhase("SYNC");
      const synced = await syncServerState(source, ctx);
      setRecord(synced);
      setMessage(synced.serverStatus === "CONFIRMED" ? null : copy.serverUnavailable);
      return synced;
    },
    [ctx],
  );

  /**
   * Reopening a workflow always re-reads the server before any media status is
   * shown, so a stored snapshot can never be mistaken for current state.
   */
  useEffect(() => {
    // An attempt persisted just before the page unloaded is an unknown outcome,
    // not a reason to retry: normalize it first, then read the server.
    const stored = loadDraftWorkflow();
    const normalized = stored ? normalizeInterruptedAttempt(stored, ctx) : null;
    // Never present a pre-session snapshot as current: only a fresh read may.
    const initial =
      normalized && requireFreshStatus && normalized.serverStatus === "CONFIRMED"
        ? { ...normalized, serverStatus: "UNKNOWN" as const, serverListingStatus: null }
        : normalized;
    setRecord(initial);
    setLoaded(true);

    if (!initial?.serverListingId) return;
    let active = true;
    void run("SYNC", async () => {
      if (!active) return;
      await syncFromServer(initial);
    });
    return () => {
      active = false;
    };
  }, [ctx, run, syncFromServer, requireFreshStatus]);

  const buildInput = useCallback(
    (slug: string) => {
      const result = mapSellerListingForm({
        slug,
        title: form.title,
        description: form.description,
        condition: form.condition,
        year: form.year,
        categoryId: resolved.categoryId ?? null,
        makeId: resolved.makeId ?? null,
        modelId: resolved.modelId ?? null,
        bodyType: resolved.bodyType ?? null,
        bodyTypeId: resolved.bodyTypeId ?? null,
        cityId: resolved.cityId ?? null,
        km: form.km,
        gear: form.gear,
        fuel: form.fuel,
        color: form.color,
        priceInput: form.priceInput,
        priceCurrency: form.priceCurrency,
      });
      return result.ok ? result : null;
    },
    [form, resolved],
  );

  const runCreate = useCallback(
    () =>
      run("CREATE", async () => {
        if (record?.serverListingId) return;

        const started = beginDraftWorkflow(ctx, {
          imageCount: images.length,
          commercialPatch: null,
          existing: record,
        });
        setRecord(started);

        const mapping = buildInput(started.slug);
        if (!mapping) {
          setMessage(copy.fieldsInvalid);
          return;
        }

        const withPatch: SellerDraftWorkflowRecord = {
          ...started,
          pendingCommercialPatch: mapping.commercialPatch,
        };
        ctx.save(withPatch);
        setRecord(withPatch);

        const created = await createDraft(withPatch, mapping.input, ctx);
        // The server id is persisted by the engine before this render happens.
        setRecord(created);

        if (!created.serverListingId) {
          if (created.stage === "CREATE_UNCERTAIN") setMessage(copy.createUncertain);
          else if (created.stage === "DRAFT_ABSENT") setMessage(copy.absent);
          else if (created.stage === "FAILED") setMessage(copy.lookupFailed);
          return;
        }

        // Nothing is uploaded before the server's own view of the draft exists.
        const synced = await syncFromServer(created);
        if (synced.serverStatus !== "CONFIRMED") return;

        setMessage(synced.serverMedia.length === 0 ? copy.serverNoMedia : copy.draftCreated);

        if (synced.pendingCommercialPatch) {
          setPhase("PATCH");
          const patched = await applyPendingCommercialPatch(synced, ctx);
          setRecord(patched);
          if (patched.pendingCommercialPatch) setMessage(copy.patchFailed);
        }
      }),
    [buildInput, ctx, images.length, record, run, syncFromServer],
  );

  const runRecover = useCallback(
    () =>
      run("LOOKUP", async () => {
        if (!record) return;
        const recovered = await recoverDraftCreation(record, ctx);
        setRecord(recovered);
        if (recovered.serverListingId) {
          const synced = await syncFromServer(recovered);
          if (synced.serverStatus === "CONFIRMED") setMessage(copy.draftCreated);
        } else if (recovered.stage === "DRAFT_ABSENT") setMessage(copy.absent);
        else setMessage(copy.lookupFailed);
      }),
    [ctx, record, run, syncFromServer],
  );

  const runRetryPatch = useCallback(
    () =>
      run("PATCH", async () => {
        if (!record) return;
        const patched = await applyPendingCommercialPatch(record, ctx);
        setRecord(patched);
        setMessage(patched.pendingCommercialPatch ? copy.patchFailed : null);
      }),
    [ctx, record, run],
  );

  const runUploads = useCallback(
    () =>
      run("UPLOAD", async () => {
        if (!record) return;
        if (!canUploadMedia) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        if (record.serverStatus !== "CONFIRMED") {
          setMessage(copy.serverUnavailable);
          return;
        }

        const uploaded = await uploadMediaSequence(record, images, ctx);
        setRecord(uploaded.record);
        setUploadedNow(uploaded.record.uploadedMedia.length);
        if (uploaded.record.ambiguousImageIndex !== null) {
          setMessage(copy.ambiguity(uploaded.record.ambiguousImageIndex));
          return;
        }
        if (uploaded.record.lastError) {
          describeMediaError(uploaded.record, setMessage);
          return;
        }

        const synced = await syncFromServer(uploaded.record);
        if (synced.serverStatus !== "CONFIRMED") return;
        setMessage(
          evaluateDraftSubmit(synced) === "READY" ? copy.ready : copy.moderationPending,
        );
      }),
    [ctx, images, record, run, syncFromServer, actionPolicy, canUploadMedia],
  );

  const runRefresh = useCallback(
    () =>
      run("SYNC", async () => {
        if (!record) return;
        const synced = await syncFromServer(record);
        if (synced.serverStatus === "CONFIRMED") setUnknownMedia(null);
      }),
    [ctx, record, run, syncFromServer],
  );

  const runSubmit = useCallback(
    () =>
      run("SUBMIT", async () => {
        if (!record) return;
        if (!canSubmitDraft) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        if (record.serverStatus !== "CONFIRMED") {
          setMessage(copy.submitBlockedStale);
          return;
        }
        const readiness = evaluateDraftSubmit(record);
        if (readiness === "NO_MEDIA") {
          setMessage(copy.submitBlockedNoMedia);
          return;
        }
        if (readiness !== "READY") {
          setMessage(copy.submitBlockedPrimary);
          return;
        }
        const result = await submitDraft(record, ctx);
        setRecord(result.record);
        if (result.ok) setMessage(copy.submitted);
        else if (result.reason === "SERVER_UNAVAILABLE") setMessage(copy.submitBlockedStale);
        else setMessage(copy.submitFailed);
      }),
    [ctx, record, run, actionPolicy, canSubmitDraft],
  );

  const runInspect = useCallback(
    () =>
      run("LOOKUP", async () => {
        if (!record) return;
        try {
          const candidates = await inspectAmbiguousUpload(record, ctx);
          setUnknownMedia(candidates.unknown);
          setMessage(candidates.unknown.length === 0 ? copy.absent : copy.ambiguousUnknown);
        } catch {
          setMessage(copy.lookupFailed);
        }
      }),
    [ctx, record, run],
  );

  const runAdopt = useCallback(
    (mediaId: string) =>
      run("LOOKUP", async () => {
        if (!record) return;
        if (!canUploadMedia) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        const adopted = await adoptAmbiguousMedia(record, mediaId, ctx);
        setRecord(adopted);
        setUnknownMedia(null);
        setMessage(
          adopted.ambiguousImageIndex === null ? null : copy.ambiguity(adopted.ambiguousImageIndex),
        );
      }),
    [ctx, record, run, actionPolicy, canUploadMedia],
  );

  const runRetryImage = useCallback(
    () =>
      run("UPLOAD", async () => {
        if (!record || record.ambiguousImageIndex === null) return;
        if (!canUploadMedia) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        if (record.serverStatus !== "CONFIRMED") {
          setMessage(copy.serverUnavailable);
          return;
        }
        const index = record.ambiguousImageIndex;
        // The override is persisted first; without it the engine refuses.
        const accepted = acceptDuplicateRisk(record, index, null, ctx);
        const retried = retryAmbiguousImage(accepted, ctx);
        setRecord(retried);
        const uploaded = await uploadSingleImage(retried, index, images, ctx);
        setRecord(uploaded.record);
        if (uploaded.blocked) {
          setMessage(copy.blocker[uploaded.blocked.blockers[0] as UploadBlocker] ?? copy.serverUnavailable);
          return;
        }
        await syncFromServer(uploaded.record);
      }),
    [ctx, images, record, run, syncFromServer, actionPolicy, canUploadMedia],
  );

  const runResolveUnknown = useCallback(
    () =>
      run("LOOKUP", async () => {
        if (!record) return;
        const resolved = await resolveUnknownOutcome(record, ctx);
        setRecord(resolved);
        if (resolved.ambiguousImageIndex !== null) {
          setMessage(copy.unlinkedHint);
          return;
        }
        await syncFromServer(resolved);
      }),
    [ctx, record, run, syncFromServer],
  );

  /** Explicit link of one unlinked server row to one chosen local image. */
  const runLinkMedia = useCallback(
    (mediaId: string) =>
      run("LOOKUP", async () => {
        if (!record) return;
        if (!canUploadMedia) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        const choice = linkChoices[mediaId];
        if (choice === undefined) {
          setMessage(copy.linkTo);
          return;
        }
        const linked = await linkServerMedia(record, mediaId, choice, ctx, images.length);
        setRecord(linked);
        if (linked.lastError?.code === "MEDIA_LINK_REJECTED") {
          setMessage(copy.lookupFailed);
          return;
        }
        const synced = await syncFromServer(linked);
        if (synced.serverStatus === "CONFIRMED") setUnknownMedia(null);
      }),
    [ctx, images, linkChoices, record, run, syncFromServer, actionPolicy, canUploadMedia],
  );

  /** Explicit duplicate-risk upload of one chosen image against one row. */
  const runAcceptRisk = useCallback(
    (mediaId: string) =>
      run("UPLOAD", async () => {
        if (!record) return;
        if (!canUploadMedia) {
          setMessage(
            actionPolicy?.block
              ? STATUS_BLOCKED[actionPolicy.block]
              : copy.recoveryRequiredHint,
          );
          return;
        }
        const choice = linkChoices[mediaId];
        if (choice === undefined) {
          setMessage(copy.linkTo);
          return;
        }
        const accepted = acceptDuplicateRisk(record, choice, mediaId, ctx);
        setRecord(accepted);
        setMessage(copy.acceptRiskDone);
        const uploaded = await uploadSingleImage(accepted, choice, images, ctx);
        setRecord(uploaded.record);
        if (uploaded.blocked) {
          setMessage(
            copy.blocker[uploaded.blocked.blockers[0] as UploadBlocker] ?? copy.serverUnavailable,
          );
          return;
        }
        await syncFromServer(uploaded.record);
      }),
    [ctx, images, linkChoices, record, run, syncFromServer, actionPolicy, canUploadMedia],
  );

  const runSkipImage = useCallback(
    () =>
      run("LOOKUP", async () => {
        if (!record) return;
        // Skips the local image only; the unknown outcome stays unresolved.
        const skipped = skipAmbiguousImage(record, ctx);
        setRecord(skipped);
        setMessage(copy.keepUnlinkedDone);
      }),
    [ctx, record, run],
  );

  if (!enabled) {
    return (
      <div
        data-server-flow-state="local"
        className="rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-[12.5px] leading-relaxed text-[var(--muted)]"
      >
        {copy.localOnly}
      </div>
    );
  }

  if (!loaded) return null;

  const stage = record?.stage ?? "IDLE";
  const readiness = record ? evaluateDraftSubmit(record) : "NO_MEDIA";
  const remaining = record ? pendingImageIndexes(record, images.length) : [];
  const total = images.length;
  const canCreate = preflight.ok && preflight.blockers.includes("slug");
  const confirmed = record?.serverStatus === "CONFIRMED";
  const unavailable = record?.serverStatus === "UNAVAILABLE";
  const serverMedia = record?.serverMedia ?? [];
  const unlinked = record ? unlinkedServerMedia(record) : [];
  const missingLinked = record?.missingLinkedMediaIds ?? [];
  const firstPending = remaining[0];
  const countMismatch = !!record && record.imageCount !== images.length;
  const blockersNow =
    record && firstPending !== undefined && record.ambiguousImageIndex === null
      ? uploadBlockers(record, firstPending, images.length)
      : [];

  return (
    <section
      dir="rtl"
      data-server-flow-state={stage.toLowerCase()}
      data-draft-stage={stage}
      data-server-status={record?.serverStatus ?? "UNKNOWN"}
      className="rounded-xl border border-[var(--line)] bg-white px-4 py-4"
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <h3 className="text-[14px] font-extrabold text-[var(--text)]">{copy.title}</h3>
        {record && (
          <span className="text-[11.5px] text-[var(--muted)] font-mono" dir="ltr">
            {record.slug}
          </span>
        )}
      </div>
      <p className="text-[12.5px] leading-relaxed text-[var(--muted)] mb-3">{copy.hint}</p>

      {message && (
        <p role="status" data-server-message className="mb-3 text-[12.5px] font-semibold text-[var(--text)]">
          {message}
        </p>
      )}

      {phase === "UPLOAD" && total > 0 && (
        <p role="status" data-upload-progress className="mb-3 text-[12.5px] text-[var(--muted)]">
          {copy.uploading(Math.min(uploadedNow + 1, total), total)}
        </p>
      )}
      {phase === "CREATE" && <p role="status" className="mb-3 text-[12.5px] text-[var(--muted)]">{copy.creating}</p>}
      {phase === "SYNC" && <p role="status" className="mb-3 text-[12.5px] text-[var(--muted)]">{copy.syncing}</p>}
      {phase === "PATCH" && <p role="status" className="mb-3 text-[12.5px] text-[var(--muted)]">{copy.patching}</p>}
      {phase === "SUBMIT" && <p role="status" className="mb-3 text-[12.5px] text-[var(--muted)]">{copy.submitting}</p>}
      {phase === "LOOKUP" && <p role="status" className="mb-3 text-[12.5px] text-[var(--muted)]">{copy.recovering}</p>}

      {!record && (
        <div className="space-y-2">
          {!preflight.ok && (
            <p className="text-[12.5px] text-[#6b4e2e]">
              {copy.fieldsInvalid}
              {preflight.errors.length > 0 && (
                <span className="block mt-1">
                  {preflight.errors.map((error) => SELLER_FIELD_LABELS[error.field]).join("، ")}
                </span>
              )}
            </p>
          )}
          <button
            type="button"
            onClick={runCreate}
            disabled={busy || !canCreate}
            data-action="create-draft"
            className="px-4 py-2.5 rounded-lg bg-[var(--green)] text-white text-[13px] font-bold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {copy.create}
          </button>
        </div>
      )}

      {record && !record.serverListingId && (stage === "CREATE_UNCERTAIN" || stage === "DRAFT_PENDING") && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-[#6b4e2e]">
            {stage === "CREATE_UNCERTAIN" ? copy.createUncertain : copy.pendingLookup}
          </p>
          {stage === "CREATE_UNCERTAIN" && (
            <p className="text-[12.5px] text-[var(--muted)]">{copy.lookupFailed}</p>
          )}
          <button
            type="button"
            onClick={runRecover}
            disabled={busy}
            data-action="recover-create"
            className="px-4 py-2.5 rounded-lg border border-[var(--line)] text-[13px] font-bold disabled:opacity-50"
          >
            {copy.recover}
          </button>
        </div>
      )}

      {record && !record.serverListingId && stage === "DRAFT_ABSENT" && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-[#6b4e2e]">{copy.absent}</p>
          <button
            type="button"
            onClick={runCreate}
            disabled={busy || !preflight.ok}
            data-action="retry-create"
            className="px-4 py-2.5 rounded-lg bg-[var(--green)] text-white text-[13px] font-bold disabled:opacity-50"
          >
            {copy.retrySameSlug}
          </button>
        </div>
      )}

      {record && !record.serverListingId && stage === "FAILED" && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-[var(--red-text)]">{copy.lookupFailed}</p>
          <button
            type="button"
            onClick={runCreate}
            disabled={busy || !preflight.ok}
            data-action="retry-create"
            className="px-4 py-2.5 rounded-lg border border-[var(--line)] text-[13px] font-bold disabled:opacity-50"
          >
            {copy.retrySameSlug}
          </button>
        </div>
      )}

      {record?.serverListingId && (
        <div
          data-server-draft
          className="mb-3 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-[12px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">{copy.draftOnServer}</span>
            <span dir="ltr" className="font-mono text-[11.5px] text-[var(--text)]" data-server-id>
              {record.serverListingId}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span className="text-[var(--muted)]">{copy.serverStatusLabel}</span>
            <span data-server-listing-status className="font-bold text-[var(--text)]">
              {confirmed
                ? SERVER_STATUS_LABEL[record.serverListingStatus ?? ""] ?? record.serverListingStatus ?? "—"
                : "—"}
            </span>
          </div>
          {confirmed && record.serverSyncedAt && (
            <p className="mt-1 text-[11px] text-[var(--muted)]">{copy.serverStaleNotice}</p>
          )}
        </div>
      )}

      {record?.serverListingId && confirmed && actionPolicy?.block && (
        <div
          data-server-status-blocked={actionPolicy.block}
          role="status"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
        >
          <p>{STATUS_BLOCKED[actionPolicy.block]}</p>
          {detailHref && (
            <a
              href={detailHref}
              data-detail-link
              className="mt-2 inline-block px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-[12px] font-bold"
            >
              {copy.detailLink}
            </a>
          )}
        </div>
      )}

      {record?.serverListingId && (
        <div
          data-server-form-divergence
          role="note"
          className="mb-3 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-[12px] leading-relaxed text-[#6b4e2e]"
        >
          <p className="font-bold">{copy.divergenceTitle}</p>
          <p className="mt-1">{copy.divergenceHint}</p>
          {detailHref && (
            <a
              href={detailHref}
              data-detail-link
              className="mt-2 inline-block px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-[12px] font-bold"
            >
              {copy.detailLink}
            </a>
          )}
        </div>
      )}

      {record?.serverListingId && unavailable && (
        <div
          data-server-unavailable
          role="status"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
        >
          <p>{copy.serverUnavailable}</p>
          <button
            type="button"
            onClick={runRefresh}
            disabled={busy}
            data-action="refresh-media"
            className="mt-2 px-3 py-2 rounded-lg border border-[var(--line)] text-[12px] font-bold disabled:opacity-50"
          >
            {copy.refresh}
          </button>
        </div>
      )}

      {confirmed && (
        <div className="mb-3" data-media-source="server">
          <p className="text-[12px] font-bold text-[var(--text)] mb-1">{copy.serverMediaTitle}</p>
          {serverMedia.length === 0 ? (
            <p data-server-media-empty className="text-[12px] text-[#6b4e2e]">
              {copy.serverNoMedia}
            </p>
          ) : (
            <ul className="space-y-1" data-server-media>
              {serverMedia.map((media) => (
                <li
                  key={media.id}
                  data-server-media-id={media.id}
                  data-media-status={media.status}
                  data-media-primary={media.isPrimary ? "true" : "false"}
                  className="flex items-center justify-between text-[12px] text-[var(--text)]"
                >
                  <span>
                    تصویر {media.sortOrder + 1}
                    {media.isPrimary ? " (اصلی)" : ""}
                  </span>
                  <span
                    className={
                      media.status === "APPROVED"
                        ? "text-[var(--green)] font-bold"
                        : media.status === "REJECTED"
                          ? "text-[var(--red-text)] font-bold"
                          : "text-[var(--muted)]"
                    }
                  >
                    {MEDIA_STATUS[media.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {confirmed && missingLinked.length > 0 && (
        <div
          data-missing-linked
          role="alert"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
        >
          <p className="font-bold">{copy.missingLinkedTitle}</p>
          <p className="mt-1">{copy.missingLinkedHint}</p>
          <ul className="mt-1">
            {missingLinked.map((mediaId) => (
              <li key={mediaId} dir="ltr" className="font-mono text-[11px]">
                {mediaId}
              </li>
            ))}
          </ul>
        </div>
      )}

      {record && countMismatch && (
        <div
          data-image-count-mismatch
          role="alert"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
          data-local-images-missing={localImagesMissing ? "true" : "false"}
        >
          {localImagesMissing ? (
            <>
              <p className="font-bold" data-recovery-required>
                {copy.recoveryTitle}
              </p>
              <p className="mt-1">{copy.recoveryRequiredHint}</p>
              {detailHref && (
                <a
                  href={detailHref}
                  data-detail-link
                  className="mt-2 inline-block px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-[12px] font-bold"
                >
                  {copy.detailLink}
                </a>
              )}
            </>
          ) : (
            <>
              <p className="font-bold">{copy.countMismatchTitle}</p>
              <p className="mt-1">{copy.countMismatchHint}</p>
            </>
          )}
          <p className="mt-1 text-[11.5px]" dir="ltr">
            {record.imageCount} → {images.length}
          </p>
        </div>
      )}

      {record && record.lastError?.code === "RISK_GRANT_STALE" && (
        <div
          data-risk-invalidated
          role="alert"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
        >
          <p className="font-bold">{copy.riskInvalidatedTitle}</p>
          <p className="mt-1">{copy.riskInvalidatedHint}</p>
        </div>
      )}

      {confirmed && unlinked.length > 0 && !localImagesMissing && (
        <div
          data-unlinked-media
          role="alert"
          className="mb-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2.5 text-[12.5px] text-[#6b4e2e]"
        >
          <p className="font-bold">{copy.unlinkedTitle}</p>
          <p className="mt-1">{copy.unlinkedHint}</p>
          {unlinked.map((media) => (
            <div
              key={media.id}
              data-unlinked-id={media.id}
              className="mt-2 rounded border border-[var(--line)] bg-white p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span dir="ltr" className="font-mono text-[11px]">
                  {media.id}
                </span>
                <span data-media-status={media.status}>{MEDIA_STATUS[media.status]}</span>
              </div>
              <p className="mt-2">{copy.linkTo}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {images.map((src, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() =>
                      setLinkChoices((choices) => ({ ...choices, [media.id]: index }))
                    }
                    data-link-image={index}
                    data-selected={linkChoices[media.id] === index ? "true" : "false"}
                    className={`rounded border p-0.5 ${
                      linkChoices[media.id] === index
                        ? "border-[var(--green)] ring-1 ring-[var(--green)]"
                        : "border-[var(--line)]"
                    }`}
                  >
                    {/* A thumbnail of the wizard's own image; no bytes are stored. */}
                    <img src={src} alt="" className="h-10 w-10 object-cover rounded" />
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => runLinkMedia(media.id)}
                  disabled={busy || countMismatch || linkChoices[media.id] === undefined}
                  data-action="link-media"
                  data-media-id={media.id}
                  className="px-3 py-1.5 rounded-lg bg-[var(--green)] text-white text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.link}
                </button>
                <button
                  type="button"
                  onClick={() => runAcceptRisk(media.id)}
                  disabled={busy || countMismatch || linkChoices[media.id] === undefined}
                  data-action="accept-duplicate-risk"
                  data-media-id={media.id}
                  className="px-3 py-1.5 rounded-lg border border-[#e8c99a] text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.acceptRisk}
                </button>
                <p className="w-full text-[11.5px] leading-relaxed text-[#6b4e2e]" data-risk-consequence>
                  {copy.acceptRiskHint}
                </p>
                <button
                  type="button"
                  onClick={() => setMessage(copy.keepUnlinkedDone)}
                  disabled={busy}
                  data-action="keep-unlinked"
                  className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.keepUnlinked}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmed && !localImagesMissing && blockersNow.length > 0 && (
        <p role="status" data-upload-blocked className="mb-2 text-[12px] text-[#6b4e2e]">
          {copy.blockedTitle}: {blockersNow.map((blocker) => copy.blocker[blocker]).join(" ")}
        </p>
      )}

      {record?.serverListingId && record.stage === "COMMERCIAL_PENDING" && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-[#6b4e2e]">{copy.patchFailed}</p>
          <button
            type="button"
            onClick={runRetryPatch}
            disabled={busy}
            data-action="retry-commercial"
            className="px-4 py-2.5 rounded-lg bg-[var(--green)] text-white text-[13px] font-bold disabled:opacity-50"
          >
            {copy.retryPatch}
          </button>
        </div>
      )}

      {record?.serverListingId && record.ambiguousImageIndex !== null && !localImagesMissing && (
        <div className="space-y-2 mb-3">
          <p className="text-[12.5px] text-[#6b4e2e]">{copy.ambiguity(record.ambiguousImageIndex)}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={runInspect}
              disabled={busy}
              data-action="inspect-upload"
              className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12.5px] font-bold disabled:opacity-50"
            >
              {copy.inspect}
            </button>
            <button
              type="button"
              onClick={runRetryImage}
              disabled={busy || !confirmed || !canUploadMedia}
              data-action="retry-image"
              className="px-3 py-2 rounded-lg border border-[#e8c99a] text-[12.5px] font-bold text-[#6b4e2e] disabled:opacity-50"
            >
              {copy.retryImage}
            </button>
            <p className="w-full text-[11.5px] leading-relaxed text-[#6b4e2e]" data-risk-consequence>
              {copy.retryRiskHint}
            </p>
            <button
              type="button"
              onClick={runSkipImage}
              disabled={busy}
              data-action="skip-image"
              className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12.5px] font-bold disabled:opacity-50"
            >
              {copy.skipImage}
            </button>
            <button
              type="button"
              onClick={runResolveUnknown}
              disabled={busy}
              data-action="resolve-unknown"
              className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12.5px] font-bold disabled:opacity-50"
            >
              {copy.resolveAbsent}
            </button>
          </div>
          {unknownMedia && unknownMedia.length > 0 && (
            <div data-unknown-media className="rounded-lg border border-[var(--line)] p-2 space-y-1">
              <p className="text-[12px] text-[var(--muted)]">{copy.ambiguousUnknown}</p>
              {unknownMedia.map((media) => (
                <button
                  key={media.id}
                  type="button"
                  onClick={() => runAdopt(media.id)}
                  disabled={busy}
                  data-action="adopt-media"
                  data-media-id={media.id}
                  className="block w-full text-right px-2 py-1.5 rounded border border-[var(--line)] text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.adopt} — <span dir="ltr" className="font-mono">{media.id.slice(0, 8)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {record?.serverListingId && record.ambiguousImageIndex === null && (
        <div className="flex flex-wrap gap-2 mb-2">
          {confirmed &&
            canUploadMedia &&
            remaining.length > 0 &&
            record.stage !== "COMMERCIAL_PENDING" &&
            blockersNow.length === 0 && (
              <button
                type="button"
                onClick={runUploads}
                disabled={busy}
                data-action="upload-media"
                className="px-3 py-2 rounded-lg bg-[var(--green)] text-white text-[12.5px] font-bold disabled:opacity-50"
              >
                {record.uploadedMedia.length > 0 ? copy.continueUpload : copy.uploadMedia} ({remaining.length})
              </button>
            )}
          <button
            type="button"
            onClick={runRefresh}
            disabled={busy}
            data-action="refresh-media"
            className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12.5px] font-bold disabled:opacity-50"
          >
            {copy.refresh}
          </button>
        </div>
      )}

      {record?.serverListingId &&
        confirmed &&
        !localImagesMissing &&
        serverMedia.length === 0 &&
        images.length === 0 && (
        <p className="text-[12.5px] text-[#6b4e2e]">{copy.noMedia}</p>
      )}

      {record?.serverListingId &&
        confirmed &&
        serverMedia.length > 0 &&
        record.ambiguousImageIndex === null &&
        !localImagesMissing && (
        <div className="mt-2">
          <ReadinessNote readiness={readiness} />
          {canSubmitDraft && readiness === "READY" && stage !== "SUBMITTED" && (
            <button
              type="button"
              onClick={runSubmit}
              disabled={busy}
              data-action="submit-listing"
              className="mt-2 px-4 py-2.5 rounded-lg bg-[var(--green)] text-white text-[13px] font-bold disabled:opacity-50"
            >
              {copy.submit}
            </button>
          )}
        </div>
      )}

      {stage === "SUBMITTED" && (
        <p role="status" data-submitted className="mt-2 text-[12.5px] font-bold text-[var(--green)]">
          {copy.submitted}
        </p>
      )}

      {record && stage !== "SUBMITTED" && (
        <div className="mt-3">
          <button
            ref={discardTriggerRef}
            type="button"
            onClick={() => {
              if (busy) return;
              if (discardConfirming) cancelDiscard();
              else setDiscardConfirming(true);
            }}
            disabled={busy}
            aria-haspopup="dialog"
            aria-expanded={discardConfirming}
            data-action="discard-workflow"
            className="text-[11.5px] text-[var(--muted)] underline disabled:opacity-50"
          >
            {copy.discard}
          </button>

          {discardConfirming && (
            <div
              role="alertdialog"
              aria-labelledby="seller-discard-confirm-title"
              aria-describedby="seller-discard-confirm-message"
              data-discard-confirm="pending"
              onKeyDown={(event) => {
                if (event.key === "Escape" && !busy) {
                  event.stopPropagation();
                  cancelDiscard();
                }
              }}
              className="mt-2 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2.5 text-[12px] leading-relaxed text-[#6b4e2e]"
            >
              <p id="seller-discard-confirm-title" className="font-bold">
                {copy.discardConfirmTitle}
              </p>
              <p id="seller-discard-confirm-message" className="mt-1">
                {copy.discardConfirmMessage}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  ref={discardConfirmRef}
                  type="button"
                  onClick={confirmDiscard}
                  disabled={busy}
                  data-action="discard-workflow-confirm"
                  className="px-3 py-1.5 rounded-lg bg-[var(--green)] text-white text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.discardConfirm}
                </button>
                <button
                  type="button"
                  onClick={cancelDiscard}
                  disabled={busy}
                  data-action="discard-workflow-cancel"
                  className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-[12px] font-bold disabled:opacity-50"
                >
                  {copy.discardCancel}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ReadinessNote({ readiness }: { readiness: DraftSubmitReadiness }) {
  if (readiness === "READY") {
    return (
      <p data-readiness="ready" className="text-[12.5px] font-semibold text-[var(--green)]">
        {copy.ready}
      </p>
    );
  }
  if (readiness === "NO_MEDIA") {
    return (
      <p data-readiness="no-media" className="text-[12.5px] text-[#6b4e2e]">
        {copy.noMedia}
      </p>
    );
  }
  if (readiness === "PRIMARY_REJECTED") {
    return (
      <p data-readiness="primary-rejected" className="text-[12.5px] text-[var(--red-text)]">
        {copy.moderationRejected}
      </p>
    );
  }
  if (readiness === "PRIMARY_MISSING") {
    return (
      <p data-readiness="primary-missing" className="text-[12.5px] text-[#6b4e2e]">
        {copy.primaryMissing}
      </p>
    );
  }
  return (
    <p data-readiness="moderation-pending" className="text-[12.5px] text-[#6b4e2e]">
      {copy.moderationPending}
    </p>
  );
}

function describeMediaError(
  record: SellerDraftWorkflowRecord,
  setMessage: (value: string) => void,
): void {
  const code = record.lastError?.code;
  if (code === "MEDIA_LOCAL_TOO_LARGE") setMessage(copy.imageTooLarge);
  else if (code === "MEDIA_LOCAL_UNSUPPORTED") setMessage(copy.imageUnsupported);
  else if (code === "MEDIA_LOCAL_UNREADABLE") setMessage(copy.imageUnreadable);
  else if (code === "MEDIA_UPLOAD_AMBIGUOUS") {
    setMessage(copy.ambiguity(record.lastError?.imageIndex ?? 0));
  }   else if (code === "MEDIA_UPLOAD_REJECTED") setMessage(copy.imageError);
  else if (code === "STORAGE_UNAVAILABLE") setMessage(copy.storageUnavailable);
  else if (code === "DETAIL_UNTRUSTED") setMessage(copy.detailUntrusted);
  else if (code === "RISK_GRANT_STALE") setMessage(copy.riskInvalidatedHint);
  else if (code === "LOOKUP_FAILED") setMessage(copy.revalidateFailed);
}
