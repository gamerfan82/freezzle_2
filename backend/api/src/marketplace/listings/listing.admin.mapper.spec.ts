import type { Listing, ListingMedia, ModerationAction } from '@prisma/client';

import {
  toAdminListingDetail,
  toAdminListingSummary,
  type AdminListingDetailRow,
} from './listing.admin.mapper';

const API_PREFIX = 'api/v1';
const NOW = new Date('2026-11-16T10:00:00.000Z');
const SELLER_ID = '5f0e3c2b-1a09-48f7-8e6d-4c3b2a190807';

function media(overrides: Partial<ListingMedia> = {}): ListingMedia {
  return {
    id: '9b7e2c1a-3d4f-4a5b-8c6d-7e8f9a0b1c2d',
    listingId: '0b6f8a9e-1e6a-4f5c-9d1a-2b3c4d5e6f70',
    storageKey: 'listings/0b6f8a9e/9b7e2c1a.jpg',
    mimeType: 'image/jpeg',
    byteSize: 2048,
    width: 1200,
    height: 800,
    sortOrder: 0,
    isPrimary: true,
    status: 'APPROVED',
    uploadedAt: NOW,
    purgedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  } as ListingMedia;
}

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: '0b6f8a9e-1e6a-4f5c-9d1a-2b3c4d5e6f70',
    sellerId: SELLER_ID,
    slug: 'peugeot-206-1402',
    title: 'پژو 206',
    searchTitle: 'پژو 206',
    description: 'توضیحات آگهی',
    status: 'PENDING_REVIEW',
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
    viewsCount: 3,
    publishedAt: null,
    expiresAt: null,
    soldAt: null,
    archivedAt: null,
    archiveReason: null,
    rejectionReason: null,
    rejectionReasonAt: null,
    contentUpdatedAt: NOW,
    contentApprovedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<AdminListingDetailRow> = {}): AdminListingDetailRow {
  return {
    ...listing(),
    seller: {
      id: SELLER_ID,
      email: 'seller@example.test',
      sellerProfile: { displayName: 'نمایشگاه آزادی' },
    },
    media: [media()],
    moderationActions: [
      {
        id: '11111111-2222-4333-8444-555555555555',
        listingId: '0b6f8a9e-1e6a-4f5c-9d1a-2b3c4d5e6f70',
        adminUserId: '99999999-8888-4777-8666-555555555555',
        action: 'REJECT',
        fromStatus: 'PENDING_REVIEW',
        toStatus: 'REJECTED',
        mediaId: null,
        reportId: null,
        reason: 'blurry photos',
        createdAt: NOW,
      } as ModerationAction,
    ],
    ...overrides,
  };
}

describe('admin listing mapper', () => {
  it('never serializes storage keys or filesystem paths', () => {
    const payload = toAdminListingDetail(row(), API_PREFIX);
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain('storageKey');
    expect(serialized).not.toContain('listings/0b6f8a9e');
    expect(serialized).not.toContain(':\\');
    expect(payload.mediaList[0]).not.toHaveProperty('storageKey');
    expect(payload.mediaList[0]?.url).toBe(
      `/${API_PREFIX}/admin/media/9b7e2c1a-3d4f-4a5b-8c6d-7e8f9a0b1c2d/file`,
    );
  });

  it('counts only non-purged media and reports the primary approval state', () => {
    const summary = toAdminListingSummary(
      row({
        media: [
          media(),
          media({
            id: '22222222-3333-4444-8555-666666666666',
            status: 'PENDING',
            isPrimary: false,
          }),
          media({
            id: '33333333-4444-4555-8666-777777777777',
            status: 'REJECTED',
            isPrimary: false,
            sortOrder: 2,
          }),
          media({
            id: '44444444-5555-4666-8777-888888888888',
            status: 'APPROVED',
            isPrimary: false,
            sortOrder: 3,
            purgedAt: NOW,
            storageKey: null,
          }),
        ],
      }),
    );

    expect(summary.media).toEqual({
      total: 3,
      approved: 1,
      pending: 1,
      rejected: 1,
      primaryApproved: true,
    });
  });

  it('omits the admin image URL for purged rows', () => {
    const detail = toAdminListingDetail(
      row({
        media: [
          media({
            purgedAt: NOW,
            storageKey: null,
            status: 'REJECTED',
          }),
        ],
      }),
      API_PREFIX,
    );

    expect(detail.mediaList).toHaveLength(1);
    expect(detail.mediaList[0]).toMatchObject({ purged: true, url: null });
  });

  it('exposes the current rejection only while the listing is REJECTED', () => {
    const pending = toAdminListingSummary(row());
    expect(pending.rejection).toBeNull();

    const rejected = toAdminListingSummary({
      ...row(),
      status: 'REJECTED',
      rejectionReason: 'price mismatch',
      rejectionReasonAt: NOW,
    });

    expect(rejected.rejection).toEqual({
      reason: 'price mismatch',
      rejectedAt: NOW.toISOString(),
    });
  });

  it('maps the moderation history newest-first payload fields', () => {
    const detail = toAdminListingDetail(row(), API_PREFIX);

    expect(detail.moderationActions).toEqual([
      {
        id: '11111111-2222-4333-8444-555555555555',
        action: 'REJECT',
        fromStatus: 'PENDING_REVIEW',
        toStatus: 'REJECTED',
        reason: 'blurry photos',
        mediaId: null,
        administratorId: '99999999-8888-4777-8666-555555555555',
        createdAt: NOW.toISOString(),
      },
    ]);
  });

  it('serializes money as an atomic-unit string', () => {
    const summary = toAdminListingSummary(row());
    expect(summary.price.amount).toBe('12500000');
    expect(typeof summary.price.amount).toBe('string');
  });
});
