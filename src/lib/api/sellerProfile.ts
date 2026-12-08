/**
 * Typed client for the authenticated seller profile endpoints (P4-10.3).
 *
 * Mirrors `apps/api/src/marketplace/http/seller-profile.controller.ts` and its
 * DTOs:
 *
 * - `GET  /seller/profile` → `{ profile: SellerProfile | null }`; a missing
 *   profile is an explicit `null`, never an error and never created by reading.
 * - `PUT  /seller/profile` → the same envelope after an idempotent merge-upsert.
 *
 * The profile belongs to the access token: this module never sends a user id,
 * an email or a phone-based identifier, and the response contains none of them
 * (there is no `userId` on the shape at all). `phone` is the owner's private
 * contact field and is never part of a public listing projection.
 *
 * Unknown or malformed payloads are rejected with a stable code instead of
 * being rendered as an empty profile, so a broken response can never look like
 * "this account has no profile".
 */
import { ApiError, apiRequest } from "./client";

export type SellerKind = "INDIVIDUAL" | "DEALER";

/** Exact `SellerKind` values accepted by the backend. */
export const SELLER_KINDS: readonly SellerKind[] = ["INDIVIDUAL", "DEALER"];

/** Display-only labels; `DEALER` is never an authorization. */
export const SELLER_KIND_LABELS: Record<SellerKind, string> = {
  INDIVIDUAL: "فروشنده شخصی",
  DEALER: "نمایشگاه",
};

/** Mirrors `SellerProfileDto`. No account identity is present by design. */
export interface SellerProfile {
  displayName: string;
  bio: string | null;
  kind: SellerKind;
  cityId: string | null;
  /** Owner-only contact number; never public. */
  phone: string | null;
  showPhone: boolean;
  /** Reserved for a later avatar phase; there is no upload flow yet. */
  avatarKey: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Mirrors `SellerProfileResponseDto`; `profile: null` means "not created yet". */
export interface SellerProfileResponse {
  profile: SellerProfile | null;
}

/**
 * Body of `PUT /seller/profile`.
 *
 * Merge semantics: an omitted optional key keeps the stored value and an
 * explicit `null` clears it. `kind` defaults to `INDIVIDUAL` on first save and
 * `showPhone: true` requires a phone.
 */
export interface SaveSellerProfileInput {
  displayName: string;
  bio?: string | null;
  kind?: SellerKind;
  cityId?: string | null;
  phone?: string | null;
  showPhone?: boolean;
}

export const SELLER_PROFILE_PATH = "/seller/profile";

/** Reported when the backend answered but the payload could not be trusted. */
export const INVALID_SELLER_PROFILE_RESPONSE = "INVALID_SELLER_PROFILE_RESPONSE";

export function isSellerKind(value: unknown): value is SellerKind {
  return typeof value === "string" && (SELLER_KINDS as readonly string[]).includes(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

/** True only for the complete documented profile shape. */
export function isSellerProfile(value: unknown): value is SellerProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Partial<SellerProfile>;

  return (
    typeof profile.displayName === "string" &&
    isNullableString(profile.bio) &&
    isSellerKind(profile.kind) &&
    isNullableString(profile.cityId) &&
    isNullableString(profile.phone) &&
    typeof profile.showPhone === "boolean" &&
    isNullableString(profile.avatarKey) &&
    typeof profile.createdAt === "string" &&
    typeof profile.updatedAt === "string"
  );
}

/**
 * `profile` must be present and be either `null` or a full profile. Extra keys
 * from a later backend version are ignored rather than rejected.
 */
export function isSellerProfileResponse(value: unknown): value is SellerProfileResponse {
  if (!value || typeof value !== "object") return false;
  const body = value as Partial<SellerProfileResponse>;
  if (!("profile" in body)) return false;
  return body.profile === null || isSellerProfile(body.profile);
}

function assertProfileResponse(body: unknown): SellerProfileResponse {
  if (!isSellerProfileResponse(body)) {
    throw new ApiError(200, "The seller profile response has an unexpected shape", {
      code: INVALID_SELLER_PROFILE_RESPONSE,
    });
  }
  return body;
}

/**
 * `GET /seller/profile` — the authenticated account's own profile.
 *
 * A network/5xx failure rejects; it is never flattened into `{ profile: null }`.
 */
export async function fetchSellerProfile(): Promise<SellerProfileResponse> {
  return assertProfileResponse(await apiRequest<unknown>(SELLER_PROFILE_PATH));
}

/** `PUT /seller/profile` — idempotent upsert; the reply is the stored profile. */
export async function saveSellerProfile(
  input: SaveSellerProfileInput,
): Promise<SellerProfileResponse> {
  return assertProfileResponse(
    await apiRequest<unknown>(SELLER_PROFILE_PATH, { method: "PUT", json: input }),
  );
}
