import { Injectable } from '@nestjs/common';
import { Prisma, type SellerKind, type SellerProfile } from '@prisma/client';

import { countCodePoints } from '../../common/utils/code-points';
import { PrismaService } from '../../database/prisma.service';
import { lockForShare } from '../locations/location.service';
import { SellerProfileValidationError } from '../marketplace.errors';

/**
 * Seller profile (P4-10.2).
 *
 * A seller profile is presentation data attached to an existing `User`; it is
 * never a role and grants no capability. Deliberately absent:
 * - no profile-required gate: listings are unaffected by a missing profile;
 * - no phone exposure: `phone` is stored for a later phase and is only ever
 *   returned to its owner through this endpoint;
 * - no `User` write: the account name, email and identifiers are never read or
 *   copied here, so nothing can leak into a public projection.
 *
 * The authenticated user id is the only scope: every query filters by it and no
 * input can select another row.
 */

/** Display name bounds, measured in Unicode code points (PostgreSQL counts characters). */
export const SELLER_DISPLAY_NAME_MIN_LENGTH = 2;
export const SELLER_DISPLAY_NAME_MAX_LENGTH = 120;

/** Bio bound, measured in Unicode code points. */
export const SELLER_BIO_MAX_LENGTH = 600;

/** A normalized Iranian mobile number: `09` plus nine digits, nothing else. */
export const IRAN_MOBILE_PATTERN = /^09\d{9}$/;

const SELLER_KINDS: readonly SellerKind[] = ['INDIVIDUAL', 'DEALER'];

/** C0/C1 controls: rejected in a display name because they cannot be rendered. */
const CONTROL_CHARACTER = /\p{Cc}/u;

/** Pre-check so a malformed id never reaches a `uuid` cast (which would be a 500). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UpsertSellerProfileInput {
  displayName: string;
  bio?: string | null;
  kind?: SellerKind | string;
  cityId?: string | null;
  phone?: string | null;
  showPhone?: boolean;
}

@Injectable()
export class SellerProfileService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The authenticated user's profile, or `null`.
   *
   * Read-only: it never creates a row as a side effect, and the row is selected
   * by `userId` only, so another user's profile is unreachable from here.
   */
  async findForUser(userId: string): Promise<SellerProfile | null> {
    return this.prisma.sellerProfile.findUnique({ where: { userId } });
  }

  /**
   * Idempotent create-or-update of the authenticated user's profile.
   *
   * Merge semantics: an omitted optional field keeps its stored value (or its
   * default on first save) and an explicit `null` clears it. Replaying the same
   * body therefore always converges on the same row.
   */
  async upsert(userId: string, input: UpsertSellerProfileInput): Promise<SellerProfile> {
    try {
      return await this.prisma.$transaction((tx) => this.write(tx, userId, input));
    } catch (error) {
      if (!isUserIdUniqueViolation(error)) throw error;

      // Two first saves raced and the other one won the unique index. The row
      // now exists, so the exact same input is applied again; that second
      // attempt takes the update path and cannot collide on `userId`.
      // A genuine failure of the retry is reported, never swallowed.
      return this.prisma.$transaction((tx) => this.write(tx, userId, input));
    }
  }

  private async write(
    tx: Prisma.TransactionClient,
    userId: string,
    input: UpsertSellerProfileInput,
  ): Promise<SellerProfile> {
    const existing = await tx.sellerProfile.findUnique({ where: { userId } });

    const displayName = normalizeDisplayName(input.displayName);
    const bio = normalizeBio(input.bio === undefined ? (existing?.bio ?? null) : input.bio);
    const kind = normalizeKind(
      input.kind === undefined ? (existing?.kind ?? 'INDIVIDUAL') : input.kind,
    );
    const cityId = input.cityId === undefined ? (existing?.cityId ?? null) : input.cityId;
    const phone = normalizePhone(
      input.phone === undefined ? (existing?.phone ?? null) : input.phone,
    );
    const showPhone =
      input.showPhone === undefined ? (existing?.showPhone ?? false) : input.showPhone;

    if (showPhone && phone === null) {
      throw new SellerProfileValidationError(
        'PHONE_REQUIRED',
        'A phone number is required before it can be shown',
        'showPhone',
      );
    }

    if (cityId !== null) {
      await this.assertActiveCity(tx, cityId);
    }

    const data = { displayName, bio, kind, cityId, phone, showPhone };

    // The unique `userId` and every server-owned column (id, timestamps,
    // avatarKey) are set by the database or a later phase, never by the body.
    if (existing) {
      return tx.sellerProfile.update({ where: { userId }, data });
    }

    return tx.sellerProfile.create({ data: { userId, ...data } });
  }

  /**
   * The city reference must be an existing, active city.
   *
   * The row is share-locked inside the writing transaction, so a concurrent
   * deactivation is serialized: either this commit lands first, or the
   * re-read sees the new state and the profile is refused.
   */
  private async assertActiveCity(tx: Prisma.TransactionClient, cityId: string): Promise<void> {
    if (!UUID_PATTERN.test(cityId)) {
      throw new SellerProfileValidationError('INVALID_CITY', 'City not found', 'cityId');
    }

    await lockForShare(tx, 'City', [cityId]);

    const city = await tx.city.findUnique({
      where: { id: cityId },
      select: { id: true, isActive: true },
    });

    if (!city) {
      throw new SellerProfileValidationError('INVALID_CITY', 'City not found', 'cityId');
    }
    if (!city.isActive) {
      throw new SellerProfileValidationError(
        'INVALID_CITY',
        'The selected city is no longer available',
        'cityId',
      );
    }
  }
}

/** Trims, then validates the trimmed value: 2–120 code points, no controls. */
export function normalizeDisplayName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new SellerProfileValidationError(
      'INVALID_DISPLAY_NAME',
      'displayName must be a string',
      'displayName',
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    throw new SellerProfileValidationError(
      'INVALID_DISPLAY_NAME',
      'displayName must not be blank',
      'displayName',
    );
  }
  if (CONTROL_CHARACTER.test(trimmed)) {
    throw new SellerProfileValidationError(
      'INVALID_DISPLAY_NAME',
      'displayName must not contain control characters',
      'displayName',
    );
  }

  const length = countCodePoints(trimmed);
  if (length < SELLER_DISPLAY_NAME_MIN_LENGTH || length > SELLER_DISPLAY_NAME_MAX_LENGTH) {
    throw new SellerProfileValidationError(
      'INVALID_DISPLAY_NAME',
      `displayName must be between ${SELLER_DISPLAY_NAME_MIN_LENGTH} and ${SELLER_DISPLAY_NAME_MAX_LENGTH} characters`,
      'displayName',
    );
  }

  return trimmed;
}

/** `null` clears the bio; otherwise at most 600 code points are accepted as-is. */
function normalizeBio(value: unknown): string | null {
  if (value === null) return null;

  if (typeof value !== 'string') {
    throw new SellerProfileValidationError('INVALID_BIO', 'bio must be a string', 'bio');
  }
  if (countCodePoints(value) > SELLER_BIO_MAX_LENGTH) {
    throw new SellerProfileValidationError(
      'INVALID_BIO',
      `bio must be at most ${SELLER_BIO_MAX_LENGTH} characters`,
      'bio',
    );
  }

  return value;
}

/** `DEALER` is a self-declared label only; it never affects authorization. */
function normalizeKind(value: unknown): SellerKind {
  if (typeof value !== 'string' || !SELLER_KINDS.includes(value as SellerKind)) {
    throw new SellerProfileValidationError(
      'INVALID_KIND',
      'kind must be INDIVIDUAL or DEALER',
      'kind',
    );
  }

  return value as SellerKind;
}

/** Only an already-normalized Iranian mobile is accepted; nothing is rewritten. */
function normalizePhone(value: unknown): string | null {
  if (value === null) return null;

  if (typeof value !== 'string' || !IRAN_MOBILE_PATTERN.test(value)) {
    throw new SellerProfileValidationError(
      'INVALID_PHONE',
      'phone must be a normalized Iranian mobile number (09xxxxxxxxx)',
      'phone',
    );
  }

  return value;
}

/** A `userId` unique conflict is the only failure the caller retries. */
function isUserIdUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }

  const target = error.meta?.target;
  const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];

  return fields.includes('userId');
}
