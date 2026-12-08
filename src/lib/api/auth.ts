import {
  apiRequest,
  refreshSession,
  setAccessToken,
  type ApiError,
  type RefreshOutcome,
} from "./client";

/** Exactly the fields `AuthResponseDto` / `MeResponseDto` return. */
export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}

/** Backend policy (`password-policy.ts`). */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export function loginRequest(email: string, password: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    auth: false,
    json: { email, password },
  });
}

export function registerRequest(
  email: string,
  password: string,
  name?: string,
): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    auth: false,
    json: name ? { email, password, name } : { email, password },
  });
}

export function meRequest(): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/me");
}

/** Idempotent: revokes the session and clears the HttpOnly cookie. */
export function logoutRequest(): Promise<void> {
  return apiRequest<void>("/auth/logout", { method: "POST", auth: false });
}

/**
 * Restores a session on load: rotate the refresh cookie, then read `/auth/me`.
 * Returns `null` for any failure (no cookie, expired/revoked session, offline).
 */
export async function restoreSession(): Promise<AuthUser | null> {
  return (await restoreSessionDetailed()).user;
}

export interface SessionRestoreResult {
  user: AuthUser | null;
  /** `unknown` means the session could not be checked, not that it expired. */
  outcome: RefreshOutcome;
}

/**
 * Like {@link restoreSession}, but keeps the verdict.
 *
 * A `401`/`403` from the refresh endpoint (or from `/auth/me`) means the session
 * is gone. A network/5xx failure or an unusable payload proves nothing about
 * the session and is reported as `unknown` instead.
 */
export async function restoreSessionDetailed(): Promise<SessionRestoreResult> {
  const refreshed = await refreshSession();
  if (refreshed.outcome !== "restored" || !refreshed.token) {
    return { user: null, outcome: refreshed.outcome };
  }

  try {
    return { user: await meRequest(), outcome: "restored" };
  } catch (error) {
    setAccessToken(null);
    const status = typeof error === "object" && error !== null ? (error as ApiError).status : undefined;
    return {
      user: null,
      outcome: status === 401 || status === 403 ? "rejected" : "unknown",
    };
  }
}

/** Persian, field-aware message for login/registration failures. */
export function describeAuthError(error: unknown): {
  message: string;
  field?: "email" | "password" | "name";
} {
  const status = typeof error === "object" && error !== null ? (error as ApiError).status : undefined;
  const code = (error as ApiError | undefined)?.code;
  const raw = error instanceof Error ? error.message : "";

  if (status === 401) return { message: "ایمیل یا رمز عبور نادرست است" };
  if (status === 403) {
    return { message: "این حساب غیرفعال شده است. با پشتیبانی تماس بگیرید" };
  }
  if (status === 409) {
    return { message: "این ایمیل قبلاً ثبت شده است", field: "email" };
  }
  if (status === 429) {
    return { message: "تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره امتحان کنید" };
  }

  if (status === 400) {
    const field = (error as ApiError | undefined)?.field;
    if (code === "PASSWORD_TOO_SHORT" || /at least 8 characters/i.test(raw)) {
      return { message: `رمز عبور باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشد`, field: "password" };
    }
    if (code === "PASSWORD_TOO_LONG" || /at most 128 characters/i.test(raw)) {
      return { message: `رمز عبور نباید بیشتر از ${MAX_PASSWORD_LENGTH} کاراکتر باشد`, field: "password" };
    }
    if (code === "PASSWORD_MATCHES_EMAIL" || /same as the email/i.test(raw)) {
      return { message: "رمز عبور نباید با ایمیل یکسان باشد", field: "password" };
    }
    if (field === "email" || /email/i.test(raw)) {
      return { message: "ایمیل معتبر نیست", field: "email" };
    }
    return { message: "اطلاعات واردشده معتبر نیست" };
  }

  if (status !== undefined && status >= 500) {
    return { message: "سرور موقتاً در دسترس نیست؛ دوباره تلاش کنید" };
  }

  return { message: "خطا در ارتباط با سرور؛ اتصال خود را بررسی کنید" };
}
