/**
 * Browser API client for the NestJS backend.
 *
 * Requests always use relative `/api/v1/*` URLs, which Next.js proxies to the
 * API origin (see `next.config.ts`). That keeps the refresh cookie first-party
 * and avoids CORS preflights, while the backend remains the only authority.
 *
 * The access token lives in memory only. The refresh token never touches
 * JavaScript: it stays in the backend's HttpOnly cookie and is rotated by
 * `POST /api/v1/auth/refresh`.
 */

const API_BASE = "/api/v1";

export interface ApiErrorBody {
  statusCode?: number;
  error?: string;
  message?: string | string[];
  code?: string;
  field?: string;
}

/** Normalized backend failure, keeping the machine-readable details. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly field?: string;
  readonly body?: unknown;

  constructor(status: number, message: string, options: { code?: string; field?: string; body?: unknown } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options.code;
    this.field = options.field;
    this.body = options.body;
  }
}

/**
 * Outcome of a refresh attempt, so a caller can tell "no session" from
 * "the session could not be checked".
 *
 * - `restored`: the backend issued a new access token;
 * - `rejected`: the backend answered `401`/`403` (or no token): the session is
 *   genuinely gone;
 * - `unknown`: the request never produced a verdict (offline, timeout, 5xx).
 */
export type RefreshOutcome = "restored" | "rejected" | "unknown";

export interface RefreshResult {
  token: string | null;
  outcome: RefreshOutcome;
}

let accessToken: string | null = null;
let refreshInFlight: Promise<RefreshResult> | null = null;
let onSessionLost: (() => void) | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** The session provider registers this so an unrecoverable 401 clears the UI. */
export function setSessionLostHandler(handler: (() => void) | null): void {
  onSessionLost = handler;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** JSON body; the content type is set automatically. */
  json?: unknown;
  /** Multipart body; the browser sets the boundary, so never set the header. */
  form?: FormData;
  /** Attach the access token and recover from a 401. Default: true. */
  auth?: boolean;
  /** Cancel the request (both the original attempt and the refresh retry). */
  signal?: AbortSignal;
}

function firstMessage(payload: ApiErrorBody | null, fallback: string): string {
  const message = payload?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}

async function readBody(response: Response): Promise<unknown> {
  const type = response.headers.get("content-type") ?? "";
  if (response.status === 204 || type === "") return undefined;
  if (type.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function toApiError(status: number, body: unknown): ApiError {
  const payload = body && typeof body === "object" ? (body as ApiErrorBody) : null;
  return new ApiError(status, firstMessage(payload, `HTTP ${status}`), {
    code: payload?.code,
    field: payload?.field,
    body,
  });
}

interface RawResponse {
  response: Response;
  body: unknown;
}

async function perform(path: string, options: ApiRequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form) {
    // Deliberately no Content-Type: the browser must add the boundary.
    body = options.form;
  }

  if (options.auth !== false && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body,
    credentials: "include",
    cache: "no-store",
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

async function send(path: string, options: ApiRequestOptions): Promise<RawResponse> {
  const response = await perform(path, options);

  return { response, body: await readBody(response) };
}

/**
 * Rotates the refresh cookie and stores the new access token.
 *
 * All callers share one in-flight promise, so concurrent 401 responses trigger
 * exactly one rotation. Returns `null` when the session cannot be restored.
 */
export function refreshAccessToken(): Promise<string | null> {
  return refreshSession().then((result) => result.token);
}

/**
 * Same single-flight rotation as {@link refreshAccessToken}, plus a verdict so
 * the UI never presents an unverifiable session as an expired one.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (!refreshInFlight) {
    refreshInFlight = (async (): Promise<RefreshResult> => {
      try {
        const { response, body } = await send("/auth/refresh", {
          method: "POST",
          auth: false,
        });

        if (!response.ok) {
          accessToken = null;
          // Only an authentication answer proves the session is gone.
          const outcome: RefreshOutcome =
            response.status === 401 || response.status === 403 ? "rejected" : "unknown";
          return { token: null, outcome };
        }

        const token = (body as { accessToken?: unknown } | undefined)?.accessToken;
        accessToken = typeof token === "string" && token ? token : null;
        // A 2xx without a usable token is a rejected session, not a network gap.
        return { token: accessToken, outcome: accessToken ? "restored" : "rejected" };
      } catch {
        accessToken = null;
        return { token: null, outcome: "unknown" };
      } finally {
        refreshInFlight = null;
      }
    })();
  }

  return refreshInFlight;
}

const NO_REFRESH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/logout-all",
]);

/**
 * Performs an API request, retrying once through the refresh endpoint on 401.
 * Never loops: the retried request is not retried again.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  let result = await send(path, options);

  if (
    result.response.status === 401 &&
    options.auth !== false &&
    !NO_REFRESH_PATHS.has(path)
  ) {
    const token = await refreshAccessToken();
    if (!token) {
      onSessionLost?.();
      throw toApiError(401, result.body);
    }

    result = await send(path, options);
    if (result.response.status === 401) {
      accessToken = null;
      onSessionLost?.();
      throw toApiError(401, result.body);
    }
  }

  if (!result.response.ok) {
    throw toApiError(result.response.status, result.body);
  }

  return result.body as T;
}

/** Image MIME types the authenticated media endpoint may return. */
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface ApiBlobResult {
  blob: Blob;
  contentType: string;
}

/**
 * Authenticated binary request (P4-09.2).
 *
 * Shares the bearer token and the single-flight refresh-on-401 behavior with
 * JSON requests, but never sends the token in the URL. The response type is
 * validated before the bytes are trusted as an image.
 */
export async function apiRequestBlob(
  path: string,
  options: Omit<ApiRequestOptions, "json" | "form"> = {},
): Promise<ApiBlobResult> {
  let response = await perform(path, options);

  if (response.status === 401 && options.auth !== false && !NO_REFRESH_PATHS.has(path)) {
    const token = await refreshAccessToken();
    if (!token) {
      onSessionLost?.();
      throw toApiError(401, await readBody(response));
    }

    // The shared refresh has done its job, but this caller may have been
    // cancelled while waiting. Never start the retry or resolve a late result
    // for a component that already unmounted.
    if (options.signal?.aborted) {
      throw new DOMException("The preview request was cancelled", "AbortError");
    }

    response = await perform(path, options);
    if (response.status === 401) {
      accessToken = null;
      onSessionLost?.();
      throw toApiError(401, await readBody(response));
    }
  }

  if (!response.ok) {
    throw toApiError(response.status, await readBody(response));
  }

  const contentType = (response.headers.get("content-type") ?? "")
    .split(";", 1)[0]!
    .trim()
    .toLowerCase();

  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new ApiError(response.status, "The server did not return a supported image", {
      code: "INVALID_MEDIA_CONTENT_TYPE",
    });
  }

  return { blob: await response.blob(), contentType };
}
