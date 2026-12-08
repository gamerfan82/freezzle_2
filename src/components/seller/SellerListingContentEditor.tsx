"use client";

/**
 * P4-06.8.4 — the server content editor.
 *
 * A dedicated form for the eleven content fields the backend accepts on
 * `PATCH /seller/listings/:id/content`. It deliberately is not the creation
 * wizard: there is no slug, no price, no mileage, no city/free zone, no media
 * and no attribute bag, so none of those can be written from here. The payload
 * is built by `buildSellerContentPatch`, which emits only changed fields.
 *
 * The baseline is the freshly fetched detail. A successful save hands the
 * server's own response back to the detail page, which re-renders confirmed
 * values; an ambiguous save is verified by re-reading the listing before
 * anything is reported as done, and a second PATCH is never issued blindly.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type {
  TaxonomyBodyType,
  TaxonomyCategory,
  TaxonomyMake,
  TaxonomyModel,
} from "@/lib/api/taxonomy";
import {
  fetchSellerListing,
  updateSellerListingContent,
  type SellerListing,
} from "@/lib/api/sellerListings";
import { getBodyTypes, getCategories, getMakes, getModels } from "@/lib/catalogData";
import { toPersianDigits } from "@/lib/persianDigits";
import {
  SELLER_CONDITION_LABELS,
  SELLER_FUEL_LABELS,
  SELLER_TRANSMISSION_LABELS,
  isSellerListingDetailPayload,
} from "@/lib/seller/sellerListingDetailModel";
import {
  SELLER_CONTENT_CLEAR,
  SELLER_CONTENT_FIELD_LABELS,
  SELLER_CONTENT_KEEP,
  SELLER_CONTENT_SUPPORTED_CONDITIONS,
  SELLER_CONTENT_SUPPORTED_FUEL_TYPES,
  SELLER_CONTENT_SUPPORTED_TRANSMISSIONS,
  buildSellerContentPatch,
  describeSellerContentBodyTypeReview,
  describeSellerContentSubmitError,
  reconcileSellerContentUpdate,
  sellerContentBaselineMatches,
  sellerContentCategoryLockNotice,
  toSellerContentFormValues,
  type SellerContentField,
  type SellerContentFieldErrorCode,
  type SellerContentFormValues,
  type SellerContentSubmitError,
} from "@/lib/seller/sellerListingContentEditModel";
import { toSellerListingPriceView } from "@/lib/seller/sellerListingListModel";

// ---------------------------------------------------------------------------
// Catalogue helper
// ---------------------------------------------------------------------------

interface CatalogState {
  categories: TaxonomyCategory[];
  makes: TaxonomyMake[];
  models: TaxonomyModel[];
  bodyTypes: TaxonomyBodyType[];
  /** The make/category the loaded children belong to. */
  modelsFor: string | null;
  bodyTypesFor: string | null;
  /**
   * Whether the body-type rows belong to a finished, successful read. A failed
   * read is not the same as an empty catalogue, so it is never used as evidence
   * that a stored body type is invalid.
   */
  bodyTypesStatus: "idle" | "loading" | "ready" | "failed";
}

const EMPTY_CATALOG: CatalogState = {
  categories: [],
  makes: [],
  models: [],
  bodyTypes: [],
  modelsFor: null,
  bodyTypesFor: null,
  bodyTypesStatus: "idle",
};

/** A catalogue failure only costs an option; it never blocks the form. */
async function safeList<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}

const FIELD_ERROR_MESSAGES: Record<SellerContentFieldErrorCode, string> = {
  REQUIRED: "این مقدار الزامی است.",
  TOO_LONG: "طول این مقدار بیش از حد مجاز است.",
  OUT_OF_RANGE: "این مقدار خارج از محدوده مجاز است.",
  INVALID_NUMBER: "عدد معتبر وارد کنید.",
  UNSUPPORTED_VALUE: "این مقدار در این مرحله پشتیبانی نمی‌شود. مقدار فعلی سرور حفظ می‌شود.",
  INVALID_UUID: "شناسه انتخاب‌شده معتبر نیست.",
  TYPE_LOCKED: "این آگهی نوع خودروی ثبت‌شده دارد؛ تغییر دسته‌بندی در این مرحله ممکن نیست.",
  BODY_TYPE_CATEGORY_MISMATCH:
    "نوع بدنه فعلی با دسته‌بندی جدید سازگار نیست؛ یک نوع بدنه معتبر انتخاب کنید یا آن را صریحاً حذف کنید.",
  BODY_TYPE_UNVERIFIED:
    "سازگاری نوع بدنه با دسته‌بندی جدید بررسی نشد؛ فهرست نوع بدنه باید بارگذاری شود.",
};

function idOptions(
  rows: readonly { id: string; name: string }[],
  value: string,
  labels: { empty?: string; unavailable?: string } = {},
): Array<{ id: string; label: string }> {
  const listed = rows.map((row) => ({ id: row.id, label: row.name }));
  if (value === "") return [{ id: "", label: labels.empty ?? "انتخاب کنید" }, ...listed];
  if (!rows.some((row) => row.id === value)) {
    // The stored id stays selectable and therefore stays in the payload-free
    // "unchanged" state; it is never replaced by another option or by null.
    return [{ id: value, label: labels.unavailable ?? "مقدار فعلی (در فهرست نیست)" }, ...listed];
  }
  return listed;
}

function enumLabel(labels: Record<string, string>, value: string): string {
  return Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : value;
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function FieldRow({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string | null;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12.5px] font-semibold text-[var(--text)]">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-[var(--muted)]">{hint}</p>}
      {error && (
        <p role="alert" data-field-error={id} className="text-[11px] font-semibold text-[var(--red-text)]">
          {error}
        </p>
      )}
    </div>
  );
}

const INPUT_CLASS =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-[13px] text-[var(--text)] outline-none transition-colors focus:border-[var(--green-text)] disabled:cursor-not-allowed disabled:bg-[var(--paper)] disabled:text-[var(--muted)]";

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export function SellerListingContentEditor({
  baseline,
  notice,
  onCancel,
  onSaved,
  onReload,
}: {
  baseline: SellerListing;
  /** Status consequence of saving (e.g. a PUBLISHED listing returns to review). */
  notice?: string | null;
  onCancel: () => void;
  /** Receives a server-confirmed listing; the page then shows it. */
  onSaved: (dto: SellerListing) => void;
  /** Re-reads the detail from the server (never re-sends the PATCH). */
  onReload: () => void;
}) {
  const [values, setValues] = useState<SellerContentFormValues>(() =>
    toSellerContentFormValues(baseline),
  );
  const [formErrors, setFormErrors] = useState<
    Partial<Record<SellerContentField, SellerContentFieldErrorCode>>
  >({});
  const [submitError, setSubmitError] = useState<SellerContentSubmitError | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [catalog, setCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const submittingRef = useRef(false);

  const categoryLock = sellerContentCategoryLockNotice(baseline);

  // The price and mileage are read-only context here: they belong to endpoints
  // this form never calls.
  const price = toSellerListingPriceView(baseline.price);
  const priceText =
    price.formattedAmount && price.currencyLabel
      ? `${toPersianDigits(price.formattedAmount)} ${price.currencyLabel}`
      : price.negotiable
        ? "توافقی"
        : "قیمت ثبت نشده";

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [categories, makes] = await Promise.all([
        safeList(getCategories),
        safeList(getMakes),
      ]);
      if (!cancelled) setCatalog((current) => ({ ...current, categories, makes }));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const makeId = values.makeId;
    if (makeId === "") {
      setCatalog((current) => ({ ...current, models: [], modelsFor: null }));
      return;
    }

    let cancelled = false;
    setCatalog((current) => ({ ...current, models: [], modelsFor: makeId }));
    void safeList(() => getModels(makeId)).then((rows) => {
      if (!cancelled) {
        setCatalog((current) => (current.modelsFor === makeId ? { ...current, models: rows } : current));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [values.makeId]);

  useEffect(() => {
    const categoryId = values.categoryId;
    if (categoryId === "") {
      setCatalog((current) => ({
        ...current,
        bodyTypes: [],
        bodyTypesFor: null,
        bodyTypesStatus: "idle",
      }));
      return;
    }

    let cancelled = false;
    setCatalog((current) => ({
      ...current,
      bodyTypes: [],
      bodyTypesFor: categoryId,
      bodyTypesStatus: "loading",
    }));

    // A failure is kept distinct from an empty list: only a finished read is
    // allowed to say that the stored body type is not offered here.
    getBodyTypes(categoryId)
      .then((rows) => {
        if (cancelled) return;
        setCatalog((current) =>
          current.bodyTypesFor === categoryId
            ? { ...current, bodyTypes: rows, bodyTypesStatus: "ready" }
            : current,
        );
      })
      .catch(() => {
        if (cancelled) return;
        setCatalog((current) =>
          current.bodyTypesFor === categoryId
            ? { ...current, bodyTypes: [], bodyTypesStatus: "failed" }
            : current,
        );
      });

    return () => {
      cancelled = true;
    };
  }, [values.categoryId]);

  /** Ids the selected category offers, or `undefined` while that is unknown. */
  const bodyTypeIds = useMemo<readonly string[] | undefined>(() => {
    if (catalog.bodyTypesFor !== values.categoryId) return undefined;
    if (catalog.bodyTypesStatus !== "ready") return undefined;
    return catalog.bodyTypes.map((row) => row.id);
  }, [catalog.bodyTypes, catalog.bodyTypesFor, catalog.bodyTypesStatus, values.categoryId]);

  const bodyTypeContext = useMemo(() => ({ bodyTypeIds }), [bodyTypeIds]);

  /** A pending category change that the stored body type does not survive. */
  const bodyTypeReview = useMemo(
    () => describeSellerContentBodyTypeReview(baseline, values, bodyTypeContext),
    [baseline, values, bodyTypeContext],
  );

  const bodyTypeOptions = useMemo(
    () =>
      idOptions(
        catalog.bodyTypes,
        values.bodyTypeId === SELLER_CONTENT_CLEAR ? "" : values.bodyTypeId,
        { empty: "بدون نوع بدنه", unavailable: "حفظ مقدار فعلی (در فهرست فعلی نیست)" },
      ),
    [catalog.bodyTypes, values.bodyTypeId],
  );

  const changedPreview = useMemo(() => {
    const built = buildSellerContentPatch(baseline, values, bodyTypeContext);
    return built.ok ? built.changed : [];
  }, [baseline, values, bodyTypeContext]);

  const update = useCallback((field: SellerContentField, value: string) => {
    setValues((current) => {
      const next: SellerContentFormValues = { ...current, [field]: value };
      // A new make invalidates the stored model, so it is reset visibly and
      // becomes a required choice instead of being carried into a rejected
      // write. The body type is deliberately *not* touched here: a category
      // change can neither clear it nor decide it. `bodyTypeReview` reports the
      // conflict and the seller clears or replaces the value explicitly.
      if (field === "makeId" || field === "categoryId") next.modelId = "";
      return next;
    });
    setFormErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setHint(null);
  }, []);

  const modelOptions = useMemo(
    () =>
      catalog.models.filter(
        (row) => row.categoryId === null || values.categoryId === "" || row.categoryId === values.categoryId,
      ),
    [catalog.models, values.categoryId],
  );

  /**
   * Puts the category selection back to the fetched values, so abandoning a
   * category change also brings back the body type (and model) it would have
   * invalidated. Nothing is written until the seller saves explicitly.
   */
  const restoreCategory = useCallback(() => {
    const seed = toSellerContentFormValues(baseline);
    setValues((current) => ({
      ...current,
      categoryId: seed.categoryId,
      // The stored model only belongs to the stored make; a changed make must
      // still be resolved by the seller.
      modelId: current.makeId === seed.makeId ? seed.modelId : current.modelId,
      bodyTypeId: seed.bodyTypeId,
    }));
    setFormErrors((current) => {
      const next = { ...current };
      delete next.categoryId;
      delete next.modelId;
      delete next.bodyTypeId;
      return next;
    });
    setHint(null);
  }, [baseline]);

  const finishReconcile = useCallback(
    (outcome: Awaited<ReturnType<typeof reconcileSellerContentUpdate>>) => {
      switch (outcome.state) {
        case "applied":
          onSaved(outcome.dto);
          return;
        case "not-applied":
          setSubmitError({
            kind: "ambiguous",
            message: "سرور تغییرات را اعمال نکرده است. می‌توانید یک بار دیگر ذخیره کنید.",
            field: null,
            action: "retry",
          });
          return;
        case "conflict":
          setSubmitError({
            kind: "conflict",
            message:
              "محتوای این آگهی روی سرور تغییر کرده است. برای دیدن جدیدترین مقدار، صفحه آگهی را دوباره بارگذاری کنید.",
            field: null,
            action: "reload",
          });
          return;
        default:
          setSubmitError({
            kind: "ambiguous",
            message:
              "نتیجه ذخیره مشخص نشد و بررسی خودکار هم ممکن نشد. تغییرات دوباره ارسال نمی‌شوند؛ صفحه آگهی را دوباره بارگذاری کنید.",
            field: null,
            action: "reload",
          });
      }
    },
    [onSaved],
  );

  const submit = useCallback(async () => {
    // One submission at a time: a second click while the first is in flight is
    // ignored, so no duplicate PATCH can be issued.
    if (submittingRef.current) return;

    const built = buildSellerContentPatch(baseline, values, bodyTypeContext);
    if (!built.ok) {
      if (built.reason === "no-changes") {
        setFormErrors({});
        setSubmitError(null);
        setHint("تغییری برای ذخیره وجود ندارد.");
        return;
      }
      const errors: Partial<Record<SellerContentField, SellerContentFieldErrorCode>> = {};
      for (const error of built.errors) {
        if (!errors[error.field]) errors[error.field] = error.code;
      }
      setFormErrors(errors);
      setSubmitError(null);
      setHint(null);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormErrors({});
    setSubmitError(null);
    setHint(null);

    const payload = built.payload;

    try {
      // The form's baseline must still be the server's current content. With no
      // concurrency token, this read is the only guard against overwriting an
      // edit made in another tab, so a failure here sends nothing at all.
      let current: SellerListing;
      try {
        current = await fetchSellerListing(baseline.id);
      } catch {
        setSubmitError({
          kind: "ambiguous",
          message:
            "بررسی تازه آگهی ممکن نشد؛ برای جلوگیری از بازنویسی، تغییری ارسال نشد. دوباره تلاش کنید.",
          field: null,
          action: "retry",
        });
        return;
      }

      if (!isSellerListingDetailPayload(current, baseline.id)) {
        setSubmitError({
          kind: "conflict",
          message: "پاسخ سرور برای این آگهی قابل خواندن نبود. صفحه آگهی را دوباره بارگذاری کنید.",
          field: null,
          action: "reload",
        });
        return;
      }

      if (!sellerContentBaselineMatches(current, baseline)) {
        setSubmitError({
          kind: "conflict",
          message:
            "محتوای این آگهی از زمانی که فرم باز شده تغییر کرده است. برای دیدن مقدار تازه، صفحه آگهی را دوباره بارگذاری کنید؛ تغییری ارسال نشد.",
          field: null,
          action: "reload",
        });
        return;
      }

      const patched = await updateSellerListingContent(baseline.id, payload);

      if (!isSellerListingDetailPayload(patched, baseline.id)) {
        // The reply cannot be trusted, so verify instead of reporting success.
        finishReconcile(
          await reconcileSellerContentUpdate({ listingId: baseline.id, payload }),
        );
        return;
      }

      // Read the listing again so the page renders the server's own values and
      // the status that follows from the edit.
      try {
        const fresh = await fetchSellerListing(baseline.id);
        if (isSellerListingDetailPayload(fresh, baseline.id)) {
          onSaved(fresh);
          return;
        }
      } catch {
        // The PATCH response is still server-confirmed; fall back to it.
      }
      onSaved(patched);
    } catch (error) {
      const described = describeSellerContentSubmitError(error);
      if (described.action === "reconcile") {
        finishReconcile(
          await reconcileSellerContentUpdate({ listingId: baseline.id, payload }),
        );
        return;
      }
      setSubmitError(described);
      if (described.field) {
        setFormErrors((current) => ({ ...current, [described.field as SellerContentField]: "UNSUPPORTED_VALUE" }));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [baseline, values, bodyTypeContext, finishReconcile, onSaved]);

  const errorFor = (field: SellerContentField): string | null => {
    const code = formErrors[field];
    return code ? FIELD_ERROR_MESSAGES[code] : null;
  };

  return (
    <form
      dir="rtl"
      data-origin="server"
      data-editor="seller-content"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3.5"
    >
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <h2 className="text-[15px] font-bold text-[var(--text)]">ویرایش محتوای آگهی</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
          فقط فیلدهایی که تغییر می‌دهید برای سرور ارسال می‌شود؛ بقیه مقادیر دست‌نخورده می‌مانند.
        </p>
        {notice && (
          <p
            data-edit-notice="status"
            className="mt-2 rounded-xl bg-[var(--brass-pale)] p-2.5 text-[11.5px] leading-relaxed font-semibold text-[var(--brass)]"
          >
            {notice}
          </p>
        )}
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[11.5px] sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">قیمت (بدون تغییر در این فرم)</dt>
            <dd className="font-semibold text-[var(--text)]">{priceText}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">کارکرد (بدون تغییر در این فرم)</dt>
            <dd className="font-semibold text-[var(--text)]">
              {typeof baseline.mileageKm === "number"
                ? `${toPersianDigits(baseline.mileageKm.toLocaleString("en-US"))} کیلومتر`
                : "ثبت نشده"}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">
          قیمت، کارکرد، تصاویر، وضعیت، شهر و منطقه آزاد از این فرم تغییر نمی‌کنند.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:grid-cols-2 sm:p-5">
        <FieldRow id="content-title" label="عنوان" error={errorFor("title")}>
          <input
            id="content-title"
            name="title"
            type="text"
            value={values.title}
            onChange={(event) => update("title", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          />
        </FieldRow>

        <FieldRow id="content-year" label="سال ساخت" error={errorFor("year")}>
          <input
            id="content-year"
            name="year"
            type="text"
            inputMode="numeric"
            value={values.year}
            onChange={(event) => update("year", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          />
        </FieldRow>

        <div className="sm:col-span-2">
          <FieldRow id="content-description" label="توضیحات" error={errorFor("description")}>
            <textarea
              id="content-description"
              name="description"
              rows={5}
              value={values.description}
              onChange={(event) => update("description", event.target.value)}
              disabled={submitting}
              className={`${INPUT_CLASS} leading-relaxed`}
            />
          </FieldRow>
        </div>

        <FieldRow id="content-condition" label="وضعیت خودرو" error={errorFor("condition")}>
          <select
            id="content-condition"
            name="condition"
            value={values.condition}
            onChange={(event) => update("condition", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            {!(SELLER_CONTENT_SUPPORTED_CONDITIONS as readonly string[]).includes(values.condition) &&
              values.condition !== "" && (
                <option value={SELLER_CONTENT_KEEP}>
                  حفظ مقدار فعلی ({enumLabel(SELLER_CONDITION_LABELS, values.condition)})
                </option>
              )}
            {values.condition === "" && <option value="">انتخاب کنید</option>}
            {SELLER_CONTENT_SUPPORTED_CONDITIONS.map((value) => (
              <option key={value} value={value}>
                {SELLER_CONDITION_LABELS[value]}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow id="content-transmission" label="گیربکس" error={errorFor("transmission")}>
          <select
            id="content-transmission"
            name="transmission"
            value={values.transmission}
            onChange={(event) => update("transmission", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            {values.transmission === SELLER_CONTENT_KEEP && (
              <option value={SELLER_CONTENT_KEEP}>
                حفظ مقدار فعلی ({String(baseline.transmission)})
              </option>
            )}
            <option value={SELLER_CONTENT_CLEAR}>بدون مقدار</option>
            {SELLER_CONTENT_SUPPORTED_TRANSMISSIONS.map((value) => (
              <option key={value} value={value}>
                {SELLER_TRANSMISSION_LABELS[value]}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow id="content-fuel" label="سوخت" error={errorFor("fuelType")}>
          <select
            id="content-fuel"
            name="fuelType"
            value={values.fuelType}
            onChange={(event) => update("fuelType", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            {values.fuelType === SELLER_CONTENT_KEEP && (
              <option value={SELLER_CONTENT_KEEP}>حفظ مقدار فعلی ({String(baseline.fuelType)})</option>
            )}
            <option value={SELLER_CONTENT_CLEAR}>بدون مقدار</option>
            {SELLER_CONTENT_SUPPORTED_FUEL_TYPES.map((value) => (
              <option key={value} value={value}>
                {SELLER_FUEL_LABELS[value]}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow id="content-color" label="رنگ بدنه" error={errorFor("color")}>
          <input
            id="content-color"
            name="color"
            type="text"
            value={values.color}
            onChange={(event) => update("color", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          />
        </FieldRow>

        <FieldRow
          id="content-category"
          label="دسته‌بندی"
          hint={categoryLock}
          error={errorFor("categoryId")}
        >
          <select
            id="content-category"
            name="categoryId"
            value={values.categoryId}
            onChange={(event) => update("categoryId", event.target.value)}
            disabled={submitting || categoryLock !== null}
            className={INPUT_CLASS}
          >
            {idOptions(catalog.categories, values.categoryId).map((option) => (
              <option key={option.id || "empty"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow id="content-make" label="برند" error={errorFor("makeId")}>
          <select
            id="content-make"
            name="makeId"
            value={values.makeId}
            onChange={(event) => update("makeId", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            {idOptions(catalog.makes, values.makeId).map((option) => (
              <option key={option.id || "empty"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow
          id="content-model"
          label="مدل"
          hint="با تغییر برند، مدل باید دوباره انتخاب شود."
          error={errorFor("modelId")}
        >
          <select
            id="content-model"
            name="modelId"
            value={values.modelId}
            onChange={(event) => update("modelId", event.target.value)}
            disabled={submitting || values.makeId === ""}
            className={INPUT_CLASS}
          >
            {idOptions(modelOptions, values.modelId).map((option) => (
              <option key={option.id || "empty"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </FieldRow>

        <FieldRow
          id="content-body-type"
          label="نوع بدنه"
          hint="مقدار فعلی حفظ می‌شود مگر اینکه خودتان آن را تغییر دهید یا حذف کنید."
          error={errorFor("bodyTypeId")}
        >
          <select
            id="content-body-type"
            name="bodyTypeId"
            value={values.bodyTypeId}
            onChange={(event) => update("bodyTypeId", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            {bodyTypeOptions.map((option) => (
              <option key={option.id || "empty"} value={option.id === "" ? SELLER_CONTENT_CLEAR : option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </FieldRow>
      </div>

      {bodyTypeReview.required && bodyTypeReview.message && (
        <div
          role="alert"
          data-body-type-review={bodyTypeReview.reason ?? "required"}
          className="rounded-2xl border border-[var(--line)] bg-[var(--brass-pale)] p-3.5"
        >
          <p className="text-[12px] leading-relaxed font-semibold text-[var(--brass)]">
            {bodyTypeReview.message}
          </p>
          <button
            type="button"
            onClick={restoreCategory}
            data-action="restore-category"
            className="mt-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]"
          >
            بازگردانی دسته‌بندی قبلی
          </button>
        </div>
      )}

      {hint && (
        <p role="status" className="text-[12px] text-[var(--muted)]">
          {hint}
        </p>
      )}

      {changedPreview.length > 0 && (
        <p className="text-[11.5px] text-[var(--muted)]">
          فیلدهای تغییرکرده: {changedPreview.map((field) => SELLER_CONTENT_FIELD_LABELS[field]).join("، ")}
        </p>
      )}

      {submitError && (
        <div
          role="alert"
          data-submit-error={submitError.kind}
          className="rounded-2xl border border-[var(--line)] bg-[var(--red-pale)] p-3.5"
        >
          <p className="text-[12.5px] leading-relaxed font-semibold text-[var(--red-text)]">
            {submitError.message}
          </p>
          {submitError.action === "retry" && (
            <button
              type="button"
              onClick={() => void submit()}
              className="mt-2.5 rounded-xl bg-[var(--green)] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-[var(--green-light)]"
            >
              تلاش دوباره
            </button>
          )}
          {submitError.action === "reload" && (
            <button
              type="button"
              onClick={onReload}
              className="mt-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)]"
            >
              بارگذاری دوباره آگهی
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="submit"
          // Kept enabled with no changes so pressing it explains the state and
          // field-level validation can still be reported.
          disabled={submitting}
          className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--green-light)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)] disabled:opacity-60"
        >
          انصراف
        </button>
      </div>
    </form>
  );
}
