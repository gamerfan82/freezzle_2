import type { SellerKind, SellerProfile } from '@prisma/client';

/**
 * Owner-facing representation of a seller profile.
 *
 * Everything here belongs to the authenticated user. `userId`, email, role,
 * session data and `User.name` are deliberately absent: the profile is keyed by
 * the access token, so the response never needs to repeat an identity, and
 * nothing on this shape can be echoed into a public projection.
 */
export interface SellerProfileView {
  displayName: string;
  bio: string | null;
  kind: SellerKind;
  cityId: string | null;
  /** The owner's own contact number; never part of a public listing response. */
  phone: string | null;
  showPhone: boolean;
  /** Reserved for a later avatar phase; no upload path exists yet. */
  avatarKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toSellerProfileView(profile: SellerProfile): SellerProfileView {
  return {
    displayName: profile.displayName,
    bio: profile.bio,
    kind: profile.kind,
    cityId: profile.cityId,
    phone: profile.phone,
    showPhone: profile.showPhone,
    avatarKey: profile.avatarKey,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}
