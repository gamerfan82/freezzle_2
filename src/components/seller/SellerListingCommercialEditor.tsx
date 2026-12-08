"use client";

/**
 * P4-06.8.5 — the server commercial editor (price, negotiability, mileage).
 *
 * A dedicated form, separate from the content editor on purpose: it has no
 * title, description, taxonomy, attribute, location or media control, so none
 * of those can be written from here. The payload is built by
 * `buildSellerCommercialPatch`, which emits only changed commercial fields and
 * never mixes the nested and top-level negotiable forms.
 *
 * Amounts stay exact: what the seller types is parsed into atomic units by
 * string operations with `BigInt` used only for the range check, and the form
 * shows the exact atomic string that will be sent. Nothing here converts
 * currencies or rounds an amount.
 *
 * A successful save hands the server's own response back to the detail page; an
 * ambiguous save is verified by re-reading the listing before anything is
 * reported as done, and a second PATCH is never issued blindly.
 */
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import {
  fetchSellerListing,
  updateSellerListingCommercial,
  type SellerListing,
} from "@/lib/api/sellerListings";
import {
  CURRENCY_LABELS,
} from "@/lib/money";
import { toPersianDigits } from "@/lib/persianDigits";
import { isSellerListingDetailPayload } from "@/lib/seller/sellerListingDetailModel";
import {
  SELLER_COMMERCIAL_CURRENCIES,
  SELLER_COMMERCIAL_FIELD_LABELS,
  SELLER_COMMERCIAL_MILEAGE_MAX,
  buildSellerCommercialPatch,
  clearSellerCommercialValidationForControl,
  describeSellerCommercialPrice,
  describeSellerCommercialSubmitError,
  reconcileSellerCommercialUpdate,
  sellerCommercialBaselineMatches,
  sellerCommercialControlErrors,
  sellerCommercialFormErrors,
  toSellerAtomicAmount,
  toSellerCommercialFormValues,
  type SellerCommercialControl,
  type SellerCommercialErrorCode,
  type SellerCommercialField,
  type SellerCommercialFormValues,
  type SellerCommercialSubmitError,
  type SellerCommercialValidationIssue,
} from "@/lib/seller/sellerListingCommercialEditModel";

const FIELD_ERROR_MESSAGES: Record<SellerCommercialErrorCode, string> = {
  AMOUNT_REQUIRED: "برای قیمت ثابت، مبلغ الزامی است.",
  INVALID_AMOUNT: "مبلغ باید عدد باشد؛ بدون حروف، علامت یا جداکننده نامعتبر.",
  TOO_MANY_DECIMALS: "تعداد رقم اعشار برای این واحد پول بیش از حد مجاز است.",
  AMOUNT_OUT_OF_RANGE: "این مبلغ از حداکثر مجاز بیشتر است.",
  CURRENCY_REQUIRED: "واحد پول را انتخاب کنید.",
  INVALID_CURRENCY: "واحد پول انتخاب‌شده پشتیبانی نمی‌شود.",
  INVALID_MILEAGE: "کارکرد باید عدد کامل باشد.",
  MILEAGE_OUT_OF_RANGE: "کارکرد وارد‌شده خارج از محدوده مجاز است.",
};

const INPUT_CLASS =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-[13px] text-[var(--text)] outline-none transition-colors focus:border-[var(--green-text)] disabled:cursor-not-allowed disabled:bg-[var(--paper)] disabled:text-[var(--muted)]";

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

export function SellerListingCommercialEditor({
  baseline,
  notice,
  onCancel,
  onSaved,
  onReload,
}: {
  baseline: SellerListing;
  /** Confirmed consequence of the edit (e.g. a published listing stays live). */
  notice?: string | null;
  onCancel: () => void;
  /** Receives a server-confirmed listing; the page then shows it. */
  onSaved: (dto: SellerListing) => void;
  /** Re-reads the detail from the server (never re-sends the PATCH). */
  onReload: () => void;
}) {
  const [values, setValues] = useState<SellerCommercialFormValues>(() =>
    toSellerCommercialFormValues(baseline),
  );
  const [formErrors, setFormErrors] = useState<
    Partial<Record<SellerCommercialControl, SellerCommercialErrorCode>>
  >({});
  const [submitError, setSubmitError] = useState<SellerCommercialSubmitError | null>(null);
  // Each backend validation message, kept with the path it named, so it is
  // shown on that control — or at form level — and nowhere else.
  const [validation, setValidation] = useState<SellerCommercialValidationIssue[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const storedPrice = useMemo(() => describeSellerCommercialPrice(baseline.price), [baseline.price]);
  const storedMileage =
    typeof baseline.mileageKm === "number" && Number.isFinite(baseline.mileageKm)
      ? baseline.mileageKm
      : null;

  const storedPriceText =
    storedPrice.formattedAmount && storedPrice.currencyLabel
      ? `${toPersianDigits(storedPrice.formattedAmount)} ${storedPrice.currencyLabel}`
      : storedPrice.label;

  /** Exact atomic units that will be sent, computed without floating point. */
  const atomicPreview = useMemo(() => {
    if (values.priceMode === "none") return null;
    const amount = values.amount.trim();
    if (amount === "" || values.currency === "") return null;
    if (!Object.prototype.hasOwnProperty.call(CURRENCY_LABELS, values.currency)) return null;
    return toSellerAtomicAmount(amount, values.currency as keyof typeof CURRENCY_LABELS);
  }, [values.priceMode, values.amount, values.currency]);

  const changedPreview = useMemo(() => {
    const built = buildSellerCommercialPatch(baseline, values);
    return built.ok ? built.changed : [];
  }, [baseline, values]);

  const backendControlErrors = useMemo(() => sellerCommercialControlErrors(validation), [validation]);
  const formLevelIssues = useMemo(() => sellerCommercialFormErrors(validation), [validation]);

  const update = useCallback((field: keyof SellerCommercialFormValues, value: string) => {
    const control: SellerCommercialControl =
      field === "priceMode"
        ? "priceMode"
        : field === "amount"
          ? "amount"
          : field === "currency"
            ? "currency"
            : "mileageKm";

    setValues((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => {
      if (!current[control]) return current;
      const next = { ...current };
      delete next[control];
      return next;
    });
    // Editing a field clears only its own server message; every other message
    // (including a different field's failure) stays until it is addressed.
    setValidation((current) => clearSellerCommercialValidationForControl(current, control));
    setHint(null);
  }, []);

  const finishReconcile = useCallback(
    (outcome: Awaited<ReturnType<typeof reconcileSellerCommercialUpdate>>) => {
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
              "قیمت یا کارکرد این آگهی روی سرور تغییر کرده است. برای دیدن جدیدترین مقدار، صفحه آگهی را دوباره بارگذاری کنید.",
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

    const built = buildSellerCommercialPatch(baseline, values);
    if (!built.ok) {
      if (built.reason === "no-changes") {
        setFormErrors({});
        setValidation([]);
        setSubmitError(null);
        setHint("تغییری برای ذخیره وجود ندارد.");
        return;
      }
      const errors: Partial<Record<SellerCommercialControl, SellerCommercialErrorCode>> = {};
      for (const error of built.errors) {
        if (!errors[error.field]) errors[error.field] = error.code;
      }
      setFormErrors(errors);
      setValidation([]);
      setSubmitError(null);
      setHint(null);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormErrors({});
    setValidation([]);
    setSubmitError(null);
    setHint(null);

    const { payload, intended } = built;

    try {
      // The form's baseline must still be the server's current commercial state.
      // With no concurrency token, this read is the only guard against
      // overwriting a price change made elsewhere, so a failure sends nothing.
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

      if (!sellerCommercialBaselineMatches(current, baseline)) {
        setSubmitError({
          kind: "conflict",
          message:
            "قیمت یا کارکرد این آگهی از زمانی که فرم باز شده تغییر کرده است. برای دیدن مقدار تازه، صفحه آگهی را دوباره بارگذاری کنید؛ تغییری ارسال نشد.",
          field: null,
          action: "reload",
        });
        return;
      }

      const patched = await updateSellerListingCommercial(baseline.id, payload);

      if (!isSellerListingDetailPayload(patched, baseline.id)) {
        finishReconcile(
          await reconcileSellerCommercialUpdate({
            listingId: baseline.id,
            intended,
          }),
        );
        return;
      }

      // Read the listing again so the page renders the server's own values.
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
      const described = describeSellerCommercialSubmitError(error);
      if (described.action === "reconcile") {
        finishReconcile(
          await reconcileSellerCommercialUpdate({
            listingId: baseline.id,
            intended,
          }),
        );
        return;
      }
      setSubmitError(described);
      // Field messages come from the response's own paths. Nothing is assigned
      // to a control the backend did not name, and no local wording is invented
      // for a field that did not fail.
      setValidation(described.validation ?? []);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [baseline, values, finishReconcile, onSaved]);

  const errorFor = (control: SellerCommercialControl): string | null => {
    const code = formErrors[control];
    if (code) return FIELD_ERROR_MESSAGES[code];
    return backendControlErrors[control] ?? null;
  };

  const mode = values.priceMode;
  const priceControlsDisabled = submitting || mode === "none";

  return (
    <form
      dir="rtl"
      data-origin="server"
      data-editor="seller-commercial"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3.5"
    >
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
        <h2 className="text-[15px] font-bold text-[var(--text)]">ویرایش قیمت و کارکرد</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
          فقط فیلدهایی که تغییر می‌دهید ارسال می‌شود؛ محتوا، تصاویر، وضعیت و محل آگهی از این فرم
          تغییر نمی‌کنند.
        </p>
        {notice && (
          <p
            data-edit-notice="commercial"
            className="mt-2 rounded-xl bg-[var(--brass-pale)] p-2.5 text-[11.5px] leading-relaxed font-semibold text-[var(--brass)]"
          >
            {notice}
          </p>
        )}

        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[11.5px] sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">قیمت ثبت‌شده</dt>
            <dd data-current-price={storedPrice.kind} className="font-semibold text-[var(--text)]">
              {storedPriceText}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">وضعیت مذاکره</dt>
            <dd className="font-semibold text-[var(--text)]">
              {storedPrice.negotiable ? "قابل مذاکره" : "مبلغ قطعی"}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">کارکرد ثبت‌شده</dt>
            <dd data-current-mileage className="font-semibold text-[var(--text)]">
              {storedMileage === null
                ? "ثبت نشده"
                : `${toPersianDigits(storedMileage.toLocaleString("en-US"))} کیلومتر`}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">مقدار دقیق ذخیره‌شده (واحد خرد)</dt>
            <dd data-current-atomic className="font-semibold text-[var(--text)]" dir="ltr">
              {storedPrice.amount ?? "—"}
              {storedPrice.currency ? ` ${storedPrice.currency}` : ""}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:grid-cols-2 sm:p-5">
        <FieldRow
          id="commercial-price-mode"
          label="وضعیت قیمت"
          error={errorFor("priceMode")}
          hint="«قابل مذاکره» می‌تواند با مبلغ یا بدون مبلغ باشد."
        >
          <select
            id="commercial-price-mode"
            name="priceMode"
            value={mode}
            onChange={(event) => update("priceMode", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          >
            <option value="none">بدون قیمت</option>
            <option value="fixed">قیمت ثابت</option>
            <option value="negotiable">قابل مذاکره</option>
          </select>
        </FieldRow>

        <FieldRow
          id="commercial-currency"
          label="واحد پول"
          error={errorFor("currency")}
        >
          <select
            id="commercial-currency"
            name="currency"
            value={values.currency}
            onChange={(event) => update("currency", event.target.value)}
            disabled={priceControlsDisabled}
            className={INPUT_CLASS}
          >
            <option value="">انتخاب کنید</option>
            {SELLER_COMMERCIAL_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {CURRENCY_LABELS[code]} ({code})
              </option>
            ))}
          </select>
        </FieldRow>

        <div className="sm:col-span-2">
          <FieldRow
            id="commercial-amount"
            label="مبلغ"
            error={errorFor("amount")}
            hint={
              mode === "negotiable"
                ? "اگر مبلغ را خالی بگذارید، آگهی به‌صورت «قابل مذاکره بدون مبلغ» ثبت می‌شود."
                : "مبلغ را به واحد اصلی همان پول وارد کنید (مثلاً تومان یا دلار)."
            }
          >
            <input
              id="commercial-amount"
              name="amount"
              type="text"
              dir="ltr"
              inputMode="decimal"
              value={values.amount}
              onChange={(event) => update("amount", event.target.value)}
              disabled={priceControlsDisabled}
              placeholder={mode === "fixed" ? "850000000" : "اختیاری"}
              className={INPUT_CLASS}
            />
          </FieldRow>
        </div>

        {mode !== "none" && atomicPreview && (
          <p data-atomic-preview={atomicPreview.ok ? "ok" : "invalid"} className="text-[11px] text-[var(--muted)] sm:col-span-2">
            {atomicPreview.ok
              ? `مبلغ ارسالی (واحد خرد): ${atomicPreview.amount}`
              : "این مبلغ قابل تبدیل دقیق به واحد خرد نیست؛ مقدار را اصلاح کنید."}
          </p>
        )}

        <FieldRow
          id="commercial-mileage"
          label="کارکرد (کیلومتر)"
          error={errorFor("mileageKm")}
          hint={`برای حفظ کارکرد فعلی، فیلد را تغییر ندهید؛ خالی گذاشتن آن کارکرد را حذف می‌کند. حداکثر ${toPersianDigits(
            SELLER_COMMERCIAL_MILEAGE_MAX.toLocaleString("en-US"),
          )} کیلومتر.`}
        >
          <input
            id="commercial-mileage"
            name="mileageKm"
            type="text"
            dir="ltr"
            inputMode="numeric"
            value={values.mileageKm}
            onChange={(event) => update("mileageKm", event.target.value)}
            disabled={submitting}
            className={INPUT_CLASS}
          />
        </FieldRow>
      </div>

      {hint && (
        <p role="status" className="text-[12px] text-[var(--muted)]">
          {hint}
        </p>
      )}

      {changedPreview.length > 0 && (
        <p className="text-[11.5px] text-[var(--muted)]">
          فیلدهای تغییرکرده:{" "}
          {changedPreview.map((field: SellerCommercialField) => SELLER_COMMERCIAL_FIELD_LABELS[field]).join("، ")}
        </p>
      )}

      {submitError && (
        <div
          role="alert"
          data-commercial-error={submitError.kind}
          className="rounded-2xl border border-[var(--line)] bg-[var(--red-pale)] p-3.5"
        >
          <p className="text-[12.5px] leading-relaxed font-semibold text-[var(--red-text)]">
            {submitError.message}
          </p>
          {formLevelIssues.length > 0 && (
            <ul
              data-commercial-field-errors
              className="mt-2 flex list-disc flex-col gap-1 pr-4 text-[11.5px] leading-relaxed text-[var(--red-text)]"
            >
              {formLevelIssues.map((issue, index) => (
                <li
                  key={`${issue.path ?? "unresolved"}-${index}`}
                  data-field={issue.path ?? "unresolved"}
                  data-backend-message={issue.backendMessage}
                >
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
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
          // Kept enabled with no changes so pressing it explains the state.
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
