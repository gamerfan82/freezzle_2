import type { Listing, ListingMedia } from '@prisma/client';

import { toPublicListingDetail, type ListingSellerSource } from './listing.mapper';

/**
 * Seller privacy contract.
 *
 * Only `SellerProfile.displayName` may become public. `User.name` is the
 * account name (potentially a full legal name) and is not public product data,
 * so it must never be used as a fallback — even if a caller supplies it.
 */
function listingRow(
  seller: ListingSellerSource & { name?: string | null },
  media: ListingMedia[] = [],
): Listing & { media: ListingMedia[]; seller: typeof seller } {
  const now = new Date('2026-11-15T10:00:00.000Z');

  return {
    id: '0b6f8a9e-1e6a-4f5c-9d1a-2b3c4d5e6f70',
    sellerId: '5f0e3c2b-1a09-48f7-8e6d-4c3b2a190807',
    slug: 'peugeot-206-1402',
    title: 'پژو 206',
    searchTitle: 'پژو 206',
    description: 'توضیحات آگهی',
    status: 'PUBLISHED',
    condition: 'USED',
    categoryId: '7c6b5a49-3827-4615-8493-728160594837',
    typeId: null,
    makeId: '1a2b3c4d-5e6f-4708-9a1b-2c3d4e5f6071',
    modelId: '2b3c4d5e-6f70-4819-a2b3-c4d5e6f70812',
    bodyTypeId: null,
    year: 1402,
    mileageKm: 40_000,
    transmission: 'AUTOMATIC',
    fuelType: 'PETROL',
    color: 'سفید',
    priceAtomicUnits: 12_500_000n,
    priceCurrency: 'TOMAN',
    priceNegotiable: false,
    cityId: null,
    freeZoneId: null,
    attributes: {},
    viewsCount: 0,
    publishedAt: now,
    expiresAt: new Date('2026-12-15T10:00:00.000Z'),
    soldAt: null,
    archivedAt: null,
    archiveReason: null,
    rejectionReason: null,
    rejectionReasonAt: null,
    contentUpdatedAt: now,
    contentApprovedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    media,
    seller,
  };
}

const API_PREFIX = 'api/v1';

/** Detail mapping always needs the configured route prefix for media URLs. */
const publicDetail = (row: Parameters<typeof toPublicListingDetail>[0]) =>
  toPublicListingDetail(row, API_PREFIX);

describe('toPublicListingDetail — seller projection', () => {
  it('uses the seller profile display name when present', () => {
    const payload = publicDetail(listingRow({ sellerProfile: { displayName: 'نمایشگاه آزادی' } }));

    expect(payload.seller).toEqual({ displayName: 'نمایشگاه آزادی' });
  });

  it('returns null when the seller has no profile, without using the account name', () => {
    const payload = publicDetail(listingRow({ sellerProfile: null, name: 'علی رضایی' }));

    expect(payload.seller).toEqual({ displayName: null });
    expect(JSON.stringify(payload)).not.toContain('علی رضایی');
  });

  it('returns null when the profile display name is null', () => {
    const payload = publicDetail(listingRow({ sellerProfile: { displayName: null } }));

    expect(payload.seller).toEqual({ displayName: null });
  });

  it('exposes only the display name under seller and no other seller field', () => {
    const payload = publicDetail(
      listingRow({ sellerProfile: { displayName: 'Dealer' }, name: 'Account Name' }),
    );

    expect(Object.keys(payload.seller)).toEqual(['displayName']);

    // Nothing account-scoped may appear under `seller`.
    for (const forbidden of ['name', 'email', 'id', 'role', 'status', 'sellerId', 'userId']) {
      expect(payload.seller).not.toHaveProperty(forbidden);
    }
    // Nor may account or moderation data ride along on the listing itself.
    for (const forbidden of [
      'name',
      'email',
      'sellerId',
      'archiveReason',
      'contentApprovedAt',
      'purgedAt',
      'storageKey',
    ]) {
      expect(payload).not.toHaveProperty(forbidden);
    }
  });

  it('keeps the public listing shape free of internal and moderation fields', () => {
    const payload = publicDetail(listingRow({ sellerProfile: null }));

    expect(Object.keys(payload).sort()).toEqual([
      'attributes',
      'bodyTypeId',
      'categoryId',
      'cityId',
      'color',
      'condition',
      'description',
      'expiresAt',
      'freeZoneId',
      'fuelType',
      'id',
      'makeId',
      'media',
      'mileageKm',
      'modelId',
      'price',
      'publishedAt',
      'seller',
      'slug',
      'status',
      'title',
      'transmission',
      'typeId',
      'viewsCount',
      'year',
    ]);
    expect(payload.price.amount).toBe('12500000');
    expect(typeof payload.price.amount).toBe('string');
  });
});
