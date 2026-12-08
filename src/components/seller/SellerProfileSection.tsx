"use client";

/**
 * P4-10.3 — authenticated seller profile editor.
 *
 * Self-contained section for the existing panel: it reads and writes
 * `/api/v1/seller/profile` through the shared API client, so the access token
 * (and its refresh-on-401 behavior) is the only identity signal. It never
 * reads the legacy localStorage identity, never pre-fills from a stored phone
 * number, and never gates a listing workflow on profile completion.
 *
 * The legacy `ProfileView`/`VerifyView` tabs inside `PanelShell` are untouched:
 * this section only wraps the frozen local views.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { fetchCities, fetchProvinces, type City, type Province } from "@/lib/api/locations";
import {
  SELLER_KINDS,
  SELLER_KIND_LABELS,
  fetchSellerProfile,
  saveSellerProfile,
  type SellerProfile,
} from "@/lib/api/sellerProfile";
import {
  EMPTY_SELLER_PROFILE_FORM,
  SELLER_BIO_MAX_CODE_POINTS,
  SELLER_PROFILE_CITY_UNAVAILABLE_NOTICE,
  SELLER_PROFILE_EXISTING_NOTICE,
  SELLER_PROFILE_FIRST_TIME_NOTICE,
  SELLER_PROFILE_KIND_NOTICE,
  SELLER_PROFILE_PHONE_PRIVACY_NOTICE,
  SELLER_PROFILE_SHOW_PHONE_NOTICE,
  buildSellerProfilePayload,
  countProfileCodePoints,
  describeSellerProfileError,
  formatSellerProfileTimestamp,
  hasSellerProfileFormErrors,
  isSellerProfileComplete,
  isSellerProfileFormDirty,
  normalizePhoneInput,
  resolveCitySelection,
  toSellerProfileForm,
  validateSellerProfileForm,
  type SellerProfileFormErrors,
  type SellerProfileFormState,
} from "@/lib/seller/sellerProfileForm";

export interface SellerProfileSectionProps {
  /**
   * Session snapshot. Unauthenticated and still-initializing sessions render
   * nothing and issue no request, so an unauthenticated visitor never sees a
   * form that cannot save.
   */
  session: { status: string };
}

export function SellerProfileSection({ session }: SellerProfileSectionProps) {
  if (session.status !== "authenticated") return null;
  return <SellerProfileEditor />;
}

type LoadPhase = "loading" | "ready" | "error";

interface Banner {
  message: string;
  retryable: boolean;
}

/** Keeps the input from blocking a valid paste; the server bound still governs. */
const SELLER_DISPLAY_NAME_INPUT_MAX = 160;

const fieldClass =
  "w-full rounded-[10px] border border-(--line) bg-white px-3 py-2 text-sm text-(--text) outline-none transition focus:border-(--brass) disabled:cursor-not-allowed disabled:bg-(--paper) disabled:text-(--muted)";
const labelClass = "mb-1 block text-xs font-semibold text-(--text)";
const errorClass = "mt-1 text-xs text-(--red-text)";
const hintClass = "mt-1 text-xs text-(--muted)";

function SellerProfileEditor() {
  const [phase, setPhase] = useState<LoadPhase>("loading");
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [loadError, setLoadError] = useState<Banner | null>(null);

  const [form, setForm] = useState<SellerProfileFormState>(EMPTY_SELLER_PROFILE_FORM);
  const [baseline, setBaseline] = useState<SellerProfileFormState>(EMPTY_SELLER_PROFILE_FORM);
  const [fieldErrors, setFieldErrors] = useState<SellerProfileFormErrors>({});
  const [submitError, setSubmitError] = useState<Banner | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [provinces, setProvinces] = useState<Province[]>([]);
  const [provincesError, setProvincesError] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [citiesError, setCitiesError] = useState<string | null>(null);
  const [cityUnavailable, setCityUnavailable] = useState(false);

  const mountedRef = useRef(true);
  /** Guards against a second submit while the first `PUT` is in flight. */
  const savingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadProvinces = useCallback(async () => {
    setProvincesError(null);
    try {
      const rows = await fetchProvinces();
      if (!mountedRef.current) return;
      setProvinces(rows);
    } catch {
      if (!mountedRef.current) return;
      setProvincesError("فهرست استان‌ها دریافت نشد. برای انتخاب استان دوباره تلاش کنید.");
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setPhase("loading");
    setLoadError(null);
    setSubmitError(null);
    setSavedMessage(null);

    let loaded: SellerProfile | null;
    try {
      const response = await fetchSellerProfile();
      loaded = response.profile;
    } catch (error) {
      if (!mountedRef.current) return;
      const described = describeSellerProfileError(error);
      setLoadError({ message: described.message, retryable: described.retryable });
      setPhase("error");
      return;
    }
    if (!mountedRef.current) return;

    const base = toSellerProfileForm(loaded, "");
    setProfile(loaded);
    setForm(base);
    setBaseline(base);
    setFieldErrors({});
    setPhase("ready");

    if (!loaded?.cityId) {
      setCityUnavailable(false);
      setCities([]);
      setCitiesError(null);
      return;
    }

    // The province is not stored by the backend: derive it from the active
    // city catalog by id, without ever matching on a city label.
    setCitiesLoading(true);
    setCitiesError(null);
    try {
      const all = await fetchCities();
      if (!mountedRef.current) return;
      const resolution = resolveCitySelection(loaded.cityId, all);
      if (!resolution.available) {
        setCityUnavailable(true);
        setCities([]);
        return;
      }
      const resolvedProvinceId = resolution.provinceId ?? "";
      const withProvince: SellerProfileFormState = { ...base, provinceId: resolvedProvinceId };
      setCityUnavailable(false);
      setCities(all.filter((city) => city.provinceId === resolvedProvinceId));
      setForm(withProvince);
      setBaseline(withProvince);
    } catch {
      if (!mountedRef.current) return;
      setCitiesError("فهرست شهرها دریافت نشد. انتخاب استان و شهر موقتاً در دسترس نیست.");
    } finally {
      if (mountedRef.current) setCitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
    void loadProvinces();
    // The profile and the catalog are read once per mount; retries are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateField = useCallback(
    <K extends keyof SellerProfileFormState>(key: K, value: SellerProfileFormState[K]) => {
      setForm((current) => {
        const next = { ...current, [key]: value };
        // The backend refuses `showPhone: true` without a phone, so clearing the
        // number also clears the preference instead of leaving a stuck form.
        if (key === "phone" && String(value).trim() === "") next.showPhone = false;
        return next;
      });
      setSavedMessage(null);
      setFieldErrors((current) => {
        if (!(key in current)) return current;
        const next = { ...current };
        delete next[key as keyof SellerProfileFormErrors];
        return next;
      });
    },
    [],
  );

  const selectProvince = useCallback(async (provinceId: string) => {
    setForm((current) => ({ ...current, provinceId, cityId: "" }));
    setSavedMessage(null);
    setCityUnavailable(false);
    setCitiesError(null);
    setCities([]);
    if (provinceId === "") return;

    setCitiesLoading(true);
    try {
      const rows = await fetchCities(provinceId);
      if (!mountedRef.current) return;
      setCities(rows);
    } catch {
      if (!mountedRef.current) return;
      setCitiesError("فهرست شهرهای این استان دریافت نشد. دوباره تلاش کنید.");
    } finally {
      if (mountedRef.current) setCitiesLoading(false);
    }
  }, []);

  const clearCity = useCallback(() => {
    setForm((current) => ({ ...current, cityId: "" }));
    setCityUnavailable(false);
    setSavedMessage(null);
  }, []);

  const dirty = isSellerProfileFormDirty(form, baseline);
  const bioLength = countProfileCodePoints(form.bio);
  const phoneEntered = form.phone.trim() !== "";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;

    const errors = validateSellerProfileForm(form);
    if (hasSellerProfileFormErrors(errors)) {
      setFieldErrors(errors);
      setSubmitError({ message: "لطفاً خطاهای فرم را برطرف کنید.", retryable: false });
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSubmitError(null);
    setSavedMessage(null);
    setFieldErrors({});

    try {
      const response = await saveSellerProfile(buildSellerProfilePayload(form));
      const returned = response.profile;
      if (!returned) {
        setSubmitError({
          message: "سرور پروفایل ذخیره‌شده را برنگرداند. دوباره تلاش کنید.",
          retryable: true,
        });
        return;
      }
      if (!mountedRef.current) return;

      // The stored profile is the new source of truth, including normalization
      // the server applied (trimmed name, ordered fields, `null` clears).
      const next = toSellerProfileForm(returned, form.provinceId);
      const stillKnown = cities.some((city) => city.id === returned.cityId);
      setProfile(returned);
      setForm(next);
      setBaseline(next);
      setCityUnavailable(Boolean(returned.cityId) && !stillKnown);
      const stamp = formatSellerProfileTimestamp(returned.updatedAt);
      setSavedMessage(stamp ? `پروفایل ذخیره شد — آخرین به‌روزرسانی: ${stamp}` : "پروفایل ذخیره شد.");
    } catch (error) {
      if (!mountedRef.current) return;
      const described = describeSellerProfileError(error);
      setSubmitError({ message: described.message, retryable: described.retryable });
      if (described.field) {
        setFieldErrors({ [described.field]: described.message });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  }

  const sectionClass =
    "rounded-[var(--radius)] border border-(--line) bg-(--card) p-5 text-(--text) sm:p-6";

  if (phase === "loading") {
    return (
      <section aria-label="پروفایل فروشنده" data-seller-profile="loading" className={sectionClass}>
        <p role="status" className="text-sm text-(--muted)">
          در حال دریافت پروفایل فروشنده…
        </p>
      </section>
    );
  }

  if (phase === "error") {
    return (
      <section aria-label="پروفایل فروشنده" data-seller-profile="error" className={sectionClass}>
        <h2 className="text-base font-extrabold">پروفایل فروشنده</h2>
        <p role="alert" className="mt-2 text-sm text-(--red-text)">
          {loadError?.message ?? "دریافت پروفایل ممکن نشد."}
        </p>
        {loadError?.retryable ? (
          <button
            type="button"
            data-action="retry-profile"
            onClick={() => void loadProfile()}
            className="mt-3 rounded-[10px] border border-(--line) bg-white px-3 py-2 text-xs font-semibold"
          >
            تلاش دوباره
          </button>
        ) : null}
      </section>
    );
  }

  return (
    <section aria-label="پروفایل فروشنده" data-seller-profile="ready" className={sectionClass}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold">پروفایل فروشنده</h2>
          <p className="mt-1 text-xs text-(--muted)">
            {profile ? SELLER_PROFILE_EXISTING_NOTICE : SELLER_PROFILE_FIRST_TIME_NOTICE}
          </p>
        </div>
        <span
          data-profile-state={isSellerProfileComplete(form) ? "complete" : "incomplete"}
          className="rounded-full border border-(--line) bg-(--paper) px-3 py-1 text-[11px] text-(--muted)"
        >
          {isSellerProfileComplete(form) ? "نام نمایشی ثبت شده" : "در انتظار نام نمایشی"}
        </span>
      </header>

      <form className="mt-5 grid gap-4" onSubmit={onSubmit} noValidate>
        <div>
          <label className={labelClass} htmlFor="seller-profile-display-name">
            نام نمایشی <span className="text-(--red-text)">*</span>
          </label>
          <input
            id="seller-profile-display-name"
            data-field="displayName"
            className={fieldClass}
            value={form.displayName}
            maxLength={SELLER_DISPLAY_NAME_INPUT_MAX}
            onChange={(event) => updateField("displayName", event.target.value)}
            aria-invalid={Boolean(fieldErrors.displayName)}
            aria-describedby={
              fieldErrors.displayName ? "seller-profile-display-name-error" : undefined
            }
          />
          {fieldErrors.displayName ? (
            <p id="seller-profile-display-name-error" data-error-for="displayName" className={errorClass}>
              {fieldErrors.displayName}
            </p>
          ) : (
            <p className={hintClass}>این نام در صفحه آگهی‌های شما نمایش داده می‌شود.</p>
          )}
        </div>

        <div>
          <label className={labelClass} htmlFor="seller-profile-bio">
            توضیحات
          </label>
          <textarea
            id="seller-profile-bio"
            data-field="bio"
            className={`${fieldClass} min-h-[96px]`}
            value={form.bio}
            onChange={(event) => updateField("bio", event.target.value)}
            aria-invalid={Boolean(fieldErrors.bio)}
            aria-describedby="seller-profile-bio-hint"
          />
          <p id="seller-profile-bio-hint" className={hintClass} data-bio-counter>
            {toFa(bioLength)} از {toFa(SELLER_BIO_MAX_CODE_POINTS)} نویسه
          </p>
          {fieldErrors.bio ? (
            <p data-error-for="bio" className={errorClass}>
              {fieldErrors.bio}
            </p>
          ) : null}
        </div>

        <fieldset>
          <legend className={labelClass}>نوع فروشنده</legend>
          <div className="flex flex-wrap gap-2">
            {SELLER_KINDS.map((kind) => (
              <label
                key={kind}
                className={`cursor-pointer rounded-[10px] border px-3 py-2 text-xs font-semibold ${
                  form.kind === kind
                    ? "border-(--green) bg-(--green-pale) text-(--green)"
                    : "border-(--line) bg-white text-(--muted)"
                }`}
              >
                <input
                  type="radio"
                  name="seller-kind"
                  data-field="kind"
                  data-kind={kind}
                  className="sr-only"
                  checked={form.kind === kind}
                  onChange={() => updateField("kind", kind)}
                />
                {SELLER_KIND_LABELS[kind]}
              </label>
            ))}
          </div>
          <p className={hintClass}>{SELLER_PROFILE_KIND_NOTICE}</p>
          {fieldErrors.kind ? (
            <p data-error-for="kind" className={errorClass}>
              {fieldErrors.kind}
            </p>
          ) : null}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="seller-profile-province">
              استان
            </label>
            <select
              id="seller-profile-province"
              data-field="provinceId"
              className={fieldClass}
              value={form.provinceId}
              onChange={(event) => void selectProvince(event.target.value)}
            >
              <option value="">انتخاب استان</option>
              {provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {province.name}
                </option>
              ))}
            </select>
            {provincesError ? (
              <p className={errorClass} data-error-for="provinceId">
                {provincesError}
              </p>
            ) : null}
          </div>

          <div>
            <label className={labelClass} htmlFor="seller-profile-city">
              شهر
            </label>
            <select
              id="seller-profile-city"
              data-field="cityId"
              className={fieldClass}
              value={cities.some((city) => city.id === form.cityId) ? form.cityId : ""}
              disabled={form.provinceId === "" || citiesLoading}
              onChange={(event) => updateField("cityId", event.target.value)}
              aria-invalid={Boolean(fieldErrors.cityId)}
            >
              <option value="">انتخاب شهر</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
            {citiesLoading ? (
              <p role="status" className={hintClass} data-city-loading>
                در حال دریافت شهرها…
              </p>
            ) : null}
            {citiesError ? (
              <p className={errorClass} data-error-for="cityId">
                {citiesError}
              </p>
            ) : null}
            {fieldErrors.cityId ? (
              <p data-error-for="cityId" className={errorClass}>
                {fieldErrors.cityId}
              </p>
            ) : null}
          </div>
        </div>

        {cityUnavailable ? (
          <div
            data-city-unavailable
            className="rounded-[10px] border border-(--brass) bg-(--brass-pale) p-3 text-xs text-(--text)"
          >
            <p>{SELLER_PROFILE_CITY_UNAVAILABLE_NOTICE}</p>
            <button
              type="button"
              data-action="clear-city"
              onClick={clearCity}
              className="mt-2 rounded-[8px] border border-(--brass) bg-white px-3 py-1 text-[11px] font-semibold"
            >
              حذف شهر ذخیره‌شده
            </button>
          </div>
        ) : null}

        <div>
          <label className={labelClass} htmlFor="seller-profile-phone">
            شماره موبایل (خصوصی)
          </label>
          <input
            id="seller-profile-phone"
            data-field="phone"
            data-private="phone"
            className={fieldClass}
            value={form.phone}
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            onChange={(event) => updateField("phone", normalizePhoneInput(event.target.value))}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby="seller-profile-phone-hint"
          />
          <p id="seller-profile-phone-hint" className={hintClass} data-phone-privacy>
            {SELLER_PROFILE_PHONE_PRIVACY_NOTICE}
          </p>
          {fieldErrors.phone ? (
            <p data-error-for="phone" className={errorClass}>
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>

        <div>
          <label className="flex items-start gap-2 text-xs font-semibold text-(--text)">
            <input
              type="checkbox"
              data-field="showPhone"
              className="mt-0.5"
              checked={form.showPhone}
              disabled={!phoneEntered}
              onChange={(event) => updateField("showPhone", event.target.checked)}
            />
            <span>ترجیح می‌دهم شماره تماس من برای خریداران نمایش داده شود.</span>
          </label>
          <p className={hintClass}>{SELLER_PROFILE_SHOW_PHONE_NOTICE}</p>
          {!phoneEntered ? (
            <p className={hintClass} data-show-phone-unavailable>
              تا زمانی که شماره موبایل ثبت نشود، این گزینه در دسترس نیست.
            </p>
          ) : null}
          {fieldErrors.showPhone ? (
            <p data-error-for="showPhone" className={errorClass}>
              {fieldErrors.showPhone}
            </p>
          ) : null}
        </div>

        {submitError ? (
          <div role="alert" data-submit-error className="rounded-[10px] bg-(--red-pale) p-3 text-xs text-(--red-text)">
            <p>{submitError.message}</p>
            {submitError.retryable ? (
              <p className="mt-1">مقادیر واردشده حفظ شده‌اند؛ می‌توانید دوباره ذخیره کنید.</p>
            ) : null}
          </div>
        ) : null}

        <div role="status" aria-live="polite" className="text-xs text-(--green-text)">
          {savedMessage ? <span data-saved-message>{savedMessage}</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            data-action="save-profile"
            disabled={saving || !dirty}
            aria-busy={saving}
            className="rounded-[10px] bg-(--green) px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "در حال ذخیره…" : "ذخیره پروفایل"}
          </button>
          <button
            type="button"
            data-action="reset-profile"
            disabled={saving || !dirty}
            onClick={() => {
              setForm(baseline);
              setFieldErrors({});
              setSubmitError(null);
              setSavedMessage(null);
            }}
            className="rounded-[10px] border border-(--line) bg-white px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            بازگردانی
          </button>
        </div>
      </form>
    </section>
  );
}

function toFa(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)] ?? digit);
}
