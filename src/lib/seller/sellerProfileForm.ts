/**
 * P4-10.3 — view model and rules for the authenticated seller profile form.
 *
 * The backend is the only validator. This module mirrors its documented rules
 * so the seller gets immediate feedback, and it never relaxes them:
 *
 * - `displayName` is trimmed and then measured in Unicode code points,
 *   2..120, with control characters rejected (`seller-profile.service.ts`);
 * - `bio` is at most 600 code points, and clearing it sends `null`;
 * - `phone` is either `null` or an already-normalized Iranian mobile
 *   (`09` + 9 digits); `showPhone: true` without a phone is refused here and
 *   by the server (`PHONE_REQUIRED`);
 * - `cityId` is a backend UUID or `null` — a province/city label is never sent
 *   in its place;
 * - the payload always contains every editable field, so the merge-upsert
 *   cannot accidentally keep a value the seller just cleared.
 *
 * Nothing here reads or writes localStorage, the panel store or the legacy
 * dealer session: identity comes from the session's access token alone, and a
 * stored phone number is never used to address the profile.
 */
import { ApiError } from "../api/client";
import type { City } from "../api/locations";
import {
  INVALID_SELLER_PROFILE_RESPONSE,
  SELLER_KINDS,
  type SaveSellerProfileInput,
  type SellerKind,
  type SellerProfile,
} from "../api/sellerProfile";

// ---------------------------------------------------------------------------
// Backend limits (mirrored, never widened)
// ---------------------------------------------------------------------------

/** `SELLER_DISPLAY_NAME_MIN_LENGTH` in `seller-profile.service.ts`. */
export const SELLER_DISPLAY_NAME_MIN_CODE_POINTS = 2;
/** `SELLER_DISPLAY_NAME_MAX_LENGTH` in `seller-profile.service.ts`. */
export const SELLER_DISPLAY_NAME_MAX_CODE_POINTS = 120;
/** `SELLER_BIO_MAX_LENGTH` in `seller-profile.service.ts`. */
export const SELLER_BIO_MAX_CODE_POINTS = 600;
/** `IRAN_MOBILE_PATTERN` in `seller-profile.service.ts`. */
export const IRAN_MOBILE_PATTERN = /^09\d{9}$/;

const CONTROL_CHARACTER = /\p{Cc}/u;

/** Code points, not UTF-16 units: `"🚗".length` is 2 but one character. */
export function countProfileCodePoints(value: string): number {
  return Array.from(value).length;
}

// ---------------------------------------------------------------------------
// Copy shared by the UI and its tests
// ---------------------------------------------------------------------------

export const SELLER_PROFILE_PHONE_PRIVACY_NOTICE =
  "شماره موبایل شما خصوصی است و در پاسخ‌های عمومی آگهی نمایش داده نمی‌شود.";

export const SELLER_PROFILE_SHOW_PHONE_NOTICE =
  "این گزینه فقط یک ترجیح ذخیره‌شده است؛ در پاسخ‌های عمومی آگهی هیچ شماره‌ای درج نمی‌شود.";

export const SELLER_PROFILE_KIND_NOTICE =
  "انتخاب «نمایشگاه» فقط یک برچسب نمایشی است و دسترسی یا امکان بیشتری ایجاد نمی‌کند.";

export const SELLER_PROFILE_FIRST_TIME_NOTICE =
  "هنوز پروفایل فروشنده‌ای ثبت نکرده‌اید. تکمیل پروفایل برای ثبت و ارسال آگهی لازم نیست.";

export const SELLER_PROFILE_EXISTING_NOTICE =
  "این اطلاعات از حساب شما در سرور خوانده می‌شود و در صفحه آگهی فقط نام نمایشی شما دیده می‌شود.";

export const SELLER_PROFILE_CITY_UNAVAILABLE_NOTICE =
  "شهر ذخیره‌شده دیگر در فهرست شهرهای فعال نیست. تا زمانی که شهر تازه‌ای انتخاب کنید یا این شهر را حذف کنید، ذخیره پروفایل انجام نمی‌شود؛ اطلاعات فعلی شما حفظ می‌شود.";

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

export interface SellerProfileFormState {
  displayName: string;
  bio: string;
  kind: SellerKind;
  /** Kept normalized (`09xxxxxxxxx`) while typing; may be incomplete. */
  phone: string;
  showPhone: boolean;
  /** UI-only helper for the city selector; never sent to the server. */
  provinceId: string;
  /** Backend city UUID, or `""` for "no city". */
  cityId: string;
}

export const EMPTY_SELLER_PROFILE_FORM: SellerProfileFormState = Object.freeze({
  displayName: "",
  bio: "",
  kind: "INDIVIDUAL" as SellerKind,
  phone: "",
  showPhone: false,
  provinceId: "",
  cityId: "",
});

/**
 * Builds the form from a server profile.
 *
 * `provinceId` is not stored by the backend, so the caller resolves it from the
 * city catalog; passing `""` keeps the selection unknown rather than guessing.
 */
export function toSellerProfileForm(
  profile: SellerProfile | null,
  provinceId = "",
): SellerProfileFormState {
  if (!profile) return { ...EMPTY_SELLER_PROFILE_FORM, provinceId };

  return {
    displayName: profile.displayName,
    bio: profile.bio ?? "",
    kind: profile.kind,
    phone: profile.phone ?? "",
    showPhone: profile.showPhone,
    provinceId,
    cityId: profile.cityId ?? "",
  };
}

/** Only used for a non-blocking hint; it never gates any workflow. */
export function isSellerProfileComplete(form: SellerProfileFormState): boolean {
  return countProfileCodePoints(form.displayName.trim()) >= SELLER_DISPLAY_NAME_MIN_CODE_POINTS;
}

/** True when the six stored fields differ from the last server state. */
export function isSellerProfileFormDirty(
  form: SellerProfileFormState,
  baseline: SellerProfileFormState,
): boolean {
  return (
    form.displayName !== baseline.displayName ||
    form.bio !== baseline.bio ||
    form.kind !== baseline.kind ||
    form.phone !== baseline.phone ||
    form.showPhone !== baseline.showPhone ||
    form.cityId !== baseline.cityId
  );
}

// ---------------------------------------------------------------------------
// Input normalization and validation
// ---------------------------------------------------------------------------

/**
 * Digits only, Persian/Arabic digits mapped to ASCII, and a `+98`/`0098`
 * prefix rewritten to the domestic `0…` form.
 *
 * It never fabricates a value: an incomplete or malformed entry stays as typed
 * so {@link validateSellerProfileForm} can report it.
 */
export function normalizePhoneInput(value: string): string {
  let digits = value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\D/g, "");

  if (digits.startsWith("0098")) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith("98") && digits.length === 12) digits = `0${digits.slice(2)}`;

  return digits;
}

export interface SellerProfileFormErrors {
  displayName?: string;
  bio?: string;
  kind?: string;
  phone?: string;
  showPhone?: string;
  cityId?: string;
}

export type SellerProfileFieldName = keyof SellerProfileFormErrors;
/** Every field a backend error can be attached to. */
export const SELLER_PROFILE_FIELDS: readonly SellerProfileFieldName[] = [
  "displayName",
  "bio",
  "kind",
  "phone",
  "showPhone",
  "cityId",
];

/**
 * Mirrors the backend rules exactly (trim first, code-point bounds, controls).
 * Returning `{}` means "worth sending"; the server still has the final word.
 */
export function validateSellerProfileForm(
  form: SellerProfileFormState,
): SellerProfileFormErrors {
  const errors: SellerProfileFormErrors = {};

  const displayName = form.displayName.trim();
  if (displayName.length === 0) {
    errors.displayName = "نام نمایشی را وارد کنید.";
  } else if (CONTROL_CHARACTER.test(displayName)) {
    errors.displayName = "نام نمایشی نباید نویسه کنترلی داشته باشد.";
  } else {
    const length = countProfileCodePoints(displayName);
    if (
      length < SELLER_DISPLAY_NAME_MIN_CODE_POINTS ||
      length > SELLER_DISPLAY_NAME_MAX_CODE_POINTS
    ) {
      errors.displayName = `نام نمایشی باید بین ${toFa(
        SELLER_DISPLAY_NAME_MIN_CODE_POINTS,
      )} و ${toFa(SELLER_DISPLAY_NAME_MAX_CODE_POINTS)} نویسه باشد.`;
    }
  }

  if (countProfileCodePoints(form.bio) > SELLER_BIO_MAX_CODE_POINTS) {
    errors.bio = `توضیحات حداکثر ${toFa(SELLER_BIO_MAX_CODE_POINTS)} نویسه است.`;
  }

  const phone = form.phone.trim();
  if (phone !== "" && !IRAN_MOBILE_PATTERN.test(phone)) {
    errors.phone = "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.";
  }

  if (form.showPhone && phone === "") {
    errors.showPhone = "برای نمایش شماره، ابتدا شماره موبایل را وارد کنید.";
  }

  if (!SELLER_KINDS.includes(form.kind)) {
    errors.kind = "نوع فروشنده معتبر نیست.";
  }

  return errors;
}

export function hasSellerProfileFormErrors(errors: SellerProfileFormErrors): boolean {
  return Object.values(errors).some((value) => typeof value === "string" && value !== "");
}

/**
 * Builds the `PUT` body.
 *
 * Every editable field is explicit: a cleared optional field becomes `null`
 * (the server's documented clear), and `showPhone` can never be `true` without
 * a phone. The city is the backend UUID only — province and city labels are
 * never sent.
 */
export function buildSellerProfilePayload(
  form: SellerProfileFormState,
): SaveSellerProfileInput {
  const phone = form.phone.trim();
  const bio = form.bio.trim();

  return {
    displayName: form.displayName.trim(),
    bio: bio === "" ? null : bio,
    kind: form.kind,
    cityId: form.cityId === "" ? null : form.cityId,
    phone: phone === "" ? null : phone,
    showPhone: phone === "" ? false : form.showPhone,
  };
}

// ---------------------------------------------------------------------------
// Location selection
// ---------------------------------------------------------------------------

export interface CitySelectionResolution {
  /** Province the stored city belongs to, or `null` when unknown. */
  provinceId: string | null;
  city: City | null;
  /** `false` means the stored city is not in the active catalog. */
  available: boolean;
}

/**
 * Resolves a stored `cityId` against the active catalog.
 *
 * A city that is missing (deactivated or removed) is reported as unavailable;
 * it is never silently replaced by another city, and the stored id stays in the
 * form so an unrelated save preserves it.
 */
export function resolveCitySelection(
  cityId: string | null | undefined,
  cities: readonly City[],
): CitySelectionResolution {
  if (!cityId) return { provinceId: null, city: null, available: true };

  const city = cities.find((row) => row.id === cityId) ?? null;
  return city
    ? { provinceId: city.provinceId, city, available: true }
    : { provinceId: null, city: null, available: false };
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type SellerProfileErrorKind =
  | "unauthenticated"
  | "forbidden"
  | "validation"
  | "network"
  | "server"
  | "invalid-response"
  | "unknown";

export interface SellerProfileErrorInfo {
  kind: SellerProfileErrorKind;
  /** Persian message for the UI; the backend's English text is never shown. */
  message: string;
  /** Field to highlight, when the failure identifies one. */
  field: SellerProfileFieldName | null;
  code: string | null;
  retryable: boolean;
}

/**
 * Coarse classification of a profile failure, from the status and the stable
 * backend `code` only. An unverifiable failure is never labelled as an expired
 * session, so a network drop cannot look like a signed-out account.
 */
export function classifySellerProfileError(error: unknown): SellerProfileErrorKind {
  if (error instanceof ApiError) {
    if (error.code === INVALID_SELLER_PROFILE_RESPONSE) return "invalid-response";
    if (error.status === 401) return "unauthenticated";
    if (error.status === 403) return "forbidden";
    if (error.status === 400 || error.status === 409 || error.status === 422) return "validation";
    if (error.status >= 500) return "server";
    return "unknown";
  }
  if (error instanceof TypeError) return "network";
  return "unknown";
}

const FIELD_BY_CODE: Record<string, SellerProfileFieldName> = {
  INVALID_DISPLAY_NAME: "displayName",
  INVALID_BIO: "bio",
  INVALID_KIND: "kind",
  INVALID_PHONE: "phone",
  PHONE_REQUIRED: "showPhone",
  INVALID_CITY: "cityId",
};

const MESSAGE_BY_CODE: Record<string, string> = {
  INVALID_DISPLAY_NAME:
    "نام نمایشی معتبر نیست: باید بین ۲ تا ۱۲۰ نویسه باشد و نویسه کنترلی نداشته باشد.",
  INVALID_BIO: "توضیحات حداکثر ۶۰۰ نویسه است.",
  INVALID_KIND: "نوع فروشنده معتبر نیست.",
  INVALID_PHONE: "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.",
  PHONE_REQUIRED: "برای نمایش شماره، ابتدا شماره موبایل را ذخیره کنید.",
  INVALID_CITY: "شهر انتخاب‌شده فعال نیست؛ شهر دیگری انتخاب کنید.",
};

/**
 * Turns any failure into something the form can render.
 *
 * Only the backend's stable `code`/`field` are used (never string matching on
 * an English message), and an unverifiable failure is never reported as an
 * expired session.
 */
export function describeSellerProfileError(error: unknown): SellerProfileErrorInfo {
  const kind = classifySellerProfileError(error);
  const apiError = error instanceof ApiError ? error : null;
  const code = apiError?.code ?? null;
  const fieldFromCode = code ? (FIELD_BY_CODE[code] ?? null) : null;
  const fieldFromServer =
    apiError?.field && (SELLER_PROFILE_FIELDS as readonly string[]).includes(apiError.field)
      ? (apiError.field as SellerProfileFieldName)
      : null;

  if (kind === "unauthenticated") {
    return {
      kind,
      message: "نشست شما معتبر نیست. لطفاً دوباره وارد حساب خود شوید.",
      field: null,
      code,
      retryable: false,
    };
  }
  if (kind === "forbidden") {
    return {
      kind,
      message: "این حساب اجازه دسترسی به پروفایل فروشنده را ندارد.",
      field: null,
      code,
      retryable: false,
    };
  }
  if (kind === "validation") {
    const field = fieldFromCode ?? fieldFromServer;
    const message = (code ? MESSAGE_BY_CODE[code] : undefined) ?? "اطلاعات واردشده معتبر نیست.";
    return { kind, message, field, code, retryable: false };
  }
  if (kind === "network") {
    return {
      kind,
      message: "ارتباط با سرور برقرار نشد. اتصال خود را بررسی کنید و دوباره تلاش کنید.",
      field: null,
      code,
      retryable: true,
    };
  }
  if (kind === "server") {
    return {
      kind,
      message: "سرور موقتاً پاسخ نمی‌دهد. کمی بعد دوباره تلاش کنید.",
      field: null,
      code,
      retryable: true,
    };
  }

  return {
    kind,
    message: "دریافت پاسخ معتبر از سرور ممکن نشد. دوباره تلاش کنید.",
    field: null,
    code,
    retryable: true,
  };
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Gregorian ISO timestamp → Jalali date label, or `null` when unusable. */
export function formatSellerProfileTimestamp(iso: unknown): string | null {
  if (typeof iso !== "string" || iso === "") return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return TIMESTAMP_FORMAT.format(date);
  } catch {
    return null;
  }
}

function toFa(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)] ?? digit);
}

export { toFa as toPersianProfileDigits };
