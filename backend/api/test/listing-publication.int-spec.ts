import { randomUUID } from 'node:crypto';

import type { Listing } from '@prisma/client';

import type { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { LocationService } from '../src/marketplace/locations/location.service';
import { ListingMediaStorageService } from '../src/marketplace/media/listing-media-storage.service';
import { ListingMediaService } from '../src/marketplace/listings/listing-media.service';
import { ListingPublicationService } from '../src/marketplace/listings/listing-publication.service';
import { ListingQueryService } from '../src/marketplace/listings/listing-query.service';
import { ListingService } from '../src/marketplace/listings/listing.service';
import { emptyListingFilter } from '../src/marketplace/listings/listing-cursor';
import { toPublicListing } from '../src/marketplace/listings/listing.mapper';
import { TaxonomyService } from '../src/marketplace/taxonomy/taxonomy.service';
import {
  ListingStateError,
  MediaPolicyViolationError,
  RenewalNotAllowedError,
} from '../src/marketplace/marketplace.errors';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';

const prisma = new PrismaService();
const taxonomy = new TaxonomyService(prisma);
const locations = new LocationService(prisma);
const listingService = new ListingService(prisma, taxonomy, locations);
const storage = new ListingMediaStorageService({
  mediaStorageDir: process.env.MEDIA_STORAGE_DIR as string,
} as unknown as AppConfigService);
const publication = new ListingPublicationService(prisma, storage);
const mediaService = new ListingMediaService(prisma);
const queryService = new ListingQueryService(prisma, {
  apiPrefix: 'api/v1',
} as unknown as AppConfigService);

let fixtures: MarketplaceFixtures;
let sellerId: string;
let adminId: string;
let set: TaxonomySet;

jest.setTimeout(30_000);

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  fixtures = new MarketplaceFixtures(prisma);
  sellerId = await fixtures.user();
  adminId = await fixtures.user({ role: 'ADMIN' });
  set = await fixtures.taxonomy();
});

afterEach(async () => {
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function seedListing(overrides: Partial<Parameters<typeof fixtures.listing>[0]> = {}) {
  return fixtures.listing({ sellerId, taxonomy: set, ...overrides });
}

async function publishNewListing(): Promise<Listing> {
  const listing = await seedListing();
  // Photos are never approved on their own: the listing approval publishes them.
  await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });

  await prisma.listing.update({ where: { id: listing.id }, data: { status: 'PENDING_REVIEW' } });
  return publication.approve(listing.id, {
    adminUserId: adminId,
    expectedContentUpdatedAt: listing.contentUpdatedAt.toISOString(),
    reason: 'ok',
  });
}

describe('publication path', () => {
  it('stamps publishedAt and a future expiry on approval', async () => {
    const listing = await publishNewListing();

    expect(listing.status).toBe('PUBLISHED');
    expect(listing.publishedAt).not.toBeNull();
    expect(listing.expiresAt).not.toBeNull();
    expect((listing.expiresAt as Date).getTime()).toBeGreaterThan(
      (listing.publishedAt as Date).getTime(),
    );
    expect(listing.contentApprovedAt).not.toBeNull();

    const action = await prisma.moderationAction.findFirstOrThrow({
      where: { listingId: listing.id },
    });
    expect(action.action).toBe('APPROVE');
    expect(action.fromStatus).toBe('PENDING_REVIEW');
    expect(action.toStatus).toBe('PUBLISHED');
    expect(action.adminUserId).toBe(adminId);
  });

  it('refuses self-moderation', async () => {
    const listing = await seedListing();
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
    await prisma.listing.update({ where: { id: listing.id }, data: { status: 'PENDING_REVIEW' } });

    await expect(
      publication.approve(listing.id, {
        adminUserId: sellerId,
        expectedContentUpdatedAt: listing.contentUpdatedAt.toISOString(),
      }),
    ).rejects.toMatchObject({ code: 'SELF_MODERATION_FORBIDDEN' });
  });
});

describe('published expiry invariant', () => {
  it('rejects a database-level publish without an expiry', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`
        UPDATE "Listing"
        SET status = 'PUBLISHED', "publishedAt" = now(), "expiresAt" = NULL
        WHERE id = ${listing.id}::uuid
      `,
    ).rejects.toThrow(/Listing_published_requires_expiry/);
  });

  it('rejects a database-level publish with an expiry before publication', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`
        UPDATE "Listing"
        SET status = 'PUBLISHED',
            "publishedAt" = now(),
            "expiresAt" = now() - interval '1 day'
        WHERE id = ${listing.id}::uuid
      `,
    ).rejects.toThrow(/Listing_published_requires_expiry/);
  });

  it('rejects an archive reason on a non-archived listing', async () => {
    const listing = await seedListing({
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-1),
      expiresAt: daysFromNow(10),
    });

    await expect(
      prisma.$executeRaw`
        UPDATE "Listing" SET "archiveReason" = 'SELLER' WHERE id = ${listing.id}::uuid
      `,
    ).rejects.toThrow(/Listing_archive_reason_matches_status/);
  });

  it('keeps an expired listing out of the public feed', async () => {
    const live = await publishNewListing();
    const expired = await seedListing({
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-40),
      expiresAt: daysFromNow(-10),
    });

    const { items } = await queryPage({ visibilityScope: 'PUBLIC' });

    const ids = items.map((item) => item.id);
    expect(ids).toContain(live.id);
    expect(ids).not.toContain(expired.id);
  });

  it('rejects negative prices and mileage at the database level', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`UPDATE "Listing" SET "priceAtomicUnits" = -1 WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/Listing_price_atomic_units_non_negative/);

    await expect(
      prisma.$executeRaw`UPDATE "Listing" SET "mileageKm" = -5 WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/Listing_mileage_km_non_negative/);
  });

  it('rejects a non-object attributes document', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`UPDATE "Listing" SET "attributes" = '[]'::jsonb WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/Listing_attributes_is_object/);
  });
});

describe('renewal authorization', () => {
  async function withApprovedPrimary(listing: Listing): Promise<Listing> {
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
    return listing;
  }

  it('renews an expired but still published listing', async () => {
    const listing = await withApprovedPrimary(
      await seedListing({
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-40),
        expiresAt: daysFromNow(-1),
        contentUpdatedAt: new Date(Date.now() - 40 * DAY),
        contentApprovedAt: new Date(Date.now() - 40 * DAY),
      }),
    );

    const renewed = await publication.renew(listing.id, sellerId);

    expect(renewed.status).toBe('PUBLISHED');
    expect((renewed.expiresAt as Date).getTime()).toBeGreaterThan(Date.now());
    expect(renewed.publishedAt?.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('renews an auto-expired archive with unchanged approved content', async () => {
    const approvedAt = new Date(Date.now() - 40 * DAY);
    const listing = await withApprovedPrimary(
      await seedListing({
        status: 'ARCHIVED',
        archiveReason: 'AUTO_EXPIRED',
        publishedAt: daysFromNow(-70),
        expiresAt: daysFromNow(-40),
        contentUpdatedAt: approvedAt,
        contentApprovedAt: approvedAt,
      }),
    );

    const renewed = await publication.renew(listing.id, sellerId);

    expect(renewed.status).toBe('PUBLISHED');
    expect(renewed.archiveReason).toBeNull();
  });

  it('refuses renewal when content changed after approval', async () => {
    const approvedAt = new Date(Date.now() - 40 * DAY);
    const listing = await withApprovedPrimary(
      await seedListing({
        status: 'ARCHIVED',
        archiveReason: 'AUTO_EXPIRED',
        publishedAt: daysFromNow(-70),
        expiresAt: daysFromNow(-40),
        contentUpdatedAt: new Date(),
        contentApprovedAt: approvedAt,
      }),
    );

    await expect(publication.renew(listing.id, sellerId)).rejects.toMatchObject({
      reason: 'CONTENT_NOT_APPROVED',
    });
  });

  it('refuses renewal of a seller archive', async () => {
    const listing = await publishNewListing();
    await publication.archiveBySeller(listing.id, sellerId);

    await expect(publication.renew(listing.id, sellerId)).rejects.toBeInstanceOf(
      RenewalNotAllowedError,
    );
    await expect(publication.renew(listing.id, sellerId)).rejects.toMatchObject({
      reason: 'SELLER_ARCHIVED',
    });
  });

  it('refuses renewal of an administrative archive', async () => {
    const listing = await publishNewListing();
    await publication.archiveByAdmin(listing.id, { adminUserId: adminId, reason: 'policy' });

    await expect(publication.renew(listing.id, sellerId)).rejects.toMatchObject({
      reason: 'ADMIN_ARCHIVED',
    });
  });

  it.each(['REJECTED', 'SUSPENDED', 'SOLD', 'PENDING_REVIEW', 'DRAFT'] as const)(
    'refuses renewal of a %s listing',
    async (status) => {
      const listing = await withApprovedPrimary(await seedListing({ status }));

      await expect(publication.renew(listing.id, sellerId)).rejects.toMatchObject({
        reason: 'STATUS_NOT_RENEWABLE',
      });
    },
  );

  it('refuses renewal by a different seller', async () => {
    const otherSeller = await fixtures.user();
    const listing = await withApprovedPrimary(await seedListing({ status: 'DRAFT' }));

    await expect(publication.renew(listing.id, otherSeller)).rejects.toMatchObject({
      code: 'NOT_OWNED',
    });
  });

  it('allows a commercial price edit to keep the listing renewable', async () => {
    const listing = await publishNewListing();
    // The CHECK constraint requires expiresAt > publishedAt even when expired,
    // so the publication timestamp moves back with the expiry.
    await prisma.listing.update({
      where: { id: listing.id },
      data: { publishedAt: daysFromNow(-40), expiresAt: daysFromNow(-1) },
    });

    const edited = await listingService.updateCommercial(listing.id, sellerId, {
      priceAtomicUnits: 13_000_000n,
    });
    expect(edited.contentUpdatedAt.getTime()).toBe(listing.contentUpdatedAt.getTime());

    const renewed = await publication.renew(listing.id, sellerId);
    expect(renewed.status).toBe('PUBLISHED');
  });

  it('hides a published listing whose review-gated content changed', async () => {
    const listing = await publishNewListing();

    const edited = await listingService.updateContent(listing.id, sellerId, {
      title: 'پژو 207',
    });

    expect(edited.status).toBe('PENDING_REVIEW');
    expect(edited.contentUpdatedAt.getTime()).toBeGreaterThan(
      (listing.contentApprovedAt as Date).getTime(),
    );
  });

  it('refuses to edit an archived listing and preserves its provenance', async () => {
    const archivedAt = new Date(Date.now() - 5 * DAY);
    const listing = await seedListing({
      status: 'ARCHIVED',
      archiveReason: 'SELLER',
      archivedAt,
      title: 'archived title',
    });
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    // Editing must fail in the domain, not by tripping an archive CHECK.
    await expect(
      listingService.updateContent(listing.id, sellerId, { title: 'relist attempt' }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    await expect(
      listingService.updateCommercial(listing.id, sellerId, {
        priceAtomicUnits: 1n,
        priceCurrency: 'TOMAN',
        priceNegotiable: true,
        mileageKm: 1,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.status).toBe('ARCHIVED');
    expect(after.archiveReason).toBe('SELLER');
    expect(after.archivedAt?.getTime()).toBe(archivedAt.getTime());
    expect(after.title).toBe(before.title);
    expect(after.priceAtomicUnits).toBe(before.priceAtomicUnits);
    expect(after.mileageKm).toBe(before.mileageKm);
    expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
    expect(after.contentApprovedAt?.getTime()).toBe(
      before.contentApprovedAt?.getTime() ?? undefined,
    );
  });

  it('freezes a sold listing against commercial edits', async () => {
    const listing = await seedListing({ status: 'SOLD' });
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    await expect(
      listingService.updateCommercial(listing.id, sellerId, {
        priceAtomicUnits: 1n,
        priceCurrency: 'USD',
        priceNegotiable: true,
        mileageKm: 1,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.status).toBe('SOLD');
    expect(after.priceAtomicUnits).toBe(before.priceAtomicUnits);
    expect(after.priceCurrency).toBe(before.priceCurrency);
    expect(after.priceNegotiable).toBe(before.priceNegotiable);
    expect(after.mileageKm).toBe(before.mileageKm);
    expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
  });

  it('archives an expired published listing with AUTO_EXPIRED provenance', async () => {
    const listing = await seedListing({
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-40),
      expiresAt: daysFromNow(-1),
    });

    const archived = await publication.archiveExpired(listing.id);

    expect(archived.status).toBe('ARCHIVED');
    expect(archived.archiveReason).toBe('AUTO_EXPIRED');
    expect(archived.archivedAt).not.toBeNull();
  });

  it('refuses to auto-archive a listing that is not expired', async () => {
    const listing = await publishNewListing();

    await expect(publication.archiveExpired(listing.id)).rejects.toBeInstanceOf(ListingStateError);
  });
});

describe('media approval rules', () => {
  it('requires at least one image to submit', async () => {
    const listing = await seedListing();

    await expect(publication.submitForReview(listing.id, sellerId)).rejects.toMatchObject({
      code: 'NO_MEDIA',
    });
  });

  it('submits a listing whose only photo is still pending', async () => {
    const listing = await seedListing();
    await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });

    const submitted = await publication.submitForReview(listing.id, sellerId);
    expect(submitted.status).toBe('PENDING_REVIEW');
  });

  it('submits a listing with several pending photos', async () => {
    const listing = await seedListing();
    await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

    const submitted = await publication.submitForReview(listing.id, sellerId);
    expect(submitted.status).toBe('PENDING_REVIEW');
  });

  it('allows a pending photo to become the primary image', async () => {
    const listing = await seedListing();
    const mediaId = await fixtures.media(listing.id, { status: 'PENDING' });

    const updated = await mediaService.setPrimary(listing.id, sellerId, mediaId);
    expect(updated.isPrimary).toBe(true);
  });

  it('switches the primary image', async () => {
    const listing = await seedListing();
    const first = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    const second = await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });

    const updated = await mediaService.setPrimary(listing.id, sellerId, second);

    expect(updated.isPrimary).toBe(true);
    const previous = await prisma.listingMedia.findUniqueOrThrow({ where: { id: first } });
    expect(previous.isPrimary).toBe(false);
    // A draft stays a draft.
    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe('DRAFT');
  });

  it('takes a published listing back to review when its primary image changes', async () => {
    const listing = await publishNewListing();
    const approvedAt = listing.contentApprovedAt as Date;
    const secondaryId = await fixtures.media(listing.id, {
      status: 'PENDING',
      sortOrder: 1,
    });

    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    const updated = await mediaService.setPrimary(listing.id, sellerId, secondaryId);
    expect(updated.isPrimary).toBe(true);

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.status).toBe('PENDING_REVIEW');
    expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
    expect(after.contentApprovedAt?.getTime()).toBe(approvedAt.getTime());
    expect(after.publishedAt?.getTime()).toBe(before.publishedAt?.getTime());

    // The new hero is not public under the previous approval.
    const page = await queryService.findPage(emptyListingFilter('PUBLIC'), 'newest', {
      limit: 50,
    });
    expect(page.items.map((item) => item.id)).not.toContain(listing.id);
    expect(await queryService.findPublicDetail(listing.slug)).toBeNull();
  });

  it.each(['SUSPENDED', 'SOLD', 'ARCHIVED'] as const)(
    'refuses a primary image change on a %s listing',
    async (status) => {
      const listing = await seedListing({
        status,
        ...(status === 'ARCHIVED'
          ? { archiveReason: 'SELLER' as const, archivedAt: new Date(Date.now() - DAY) }
          : {}),
      });
      const primary = await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });
      const other = await fixtures.media(listing.id, { status: 'APPROVED', sortOrder: 1 });

      await expect(mediaService.setPrimary(listing.id, sellerId, other)).rejects.toMatchObject({
        code: 'INVALID_TRANSITION',
      });

      const primaryRow = await prisma.listingMedia.findUniqueOrThrow({ where: { id: primary } });
      const otherRow = await prisma.listingMedia.findUniqueOrThrow({ where: { id: other } });
      expect(primaryRow.isPrimary).toBe(true);
      expect(otherRow.isPrimary).toBe(false);

      const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(row.status).toBe(status);
      expect(row.contentUpdatedAt.getTime()).toBe(listing.contentUpdatedAt.getTime());
    },
  );

  it('leaves the listing untouched when the new primary image is invalid', async () => {
    const listing = await seedListing();
    const primary = await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    // A purged row has no object left to show, so it cannot be the hero.
    const unavailable = await fixtures.media(listing.id, {
      status: 'PENDING',
      purgedAt: new Date(),
    });
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    await expect(
      mediaService.setPrimary(listing.id, sellerId, unavailable),
    ).rejects.toMatchObject({
      code: 'MEDIA_UNAVAILABLE',
    });

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.status).toBe(before.status);
    expect(after.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
    expect(after.contentApprovedAt?.getTime()).toBe(
      before.contentApprovedAt?.getTime() ?? undefined,
    );

    const primaryRow = await prisma.listingMedia.findUniqueOrThrow({ where: { id: primary } });
    const unavailableRow = await prisma.listingMedia.findUniqueOrThrow({
      where: { id: unavailable },
    });
    expect(primaryRow.isPrimary).toBe(true);
    expect(unavailableRow.isPrimary).toBe(false);

    // A seller who does not own the listing changes nothing either.
    const otherSeller = await fixtures.user();
    await expect(mediaService.setPrimary(listing.id, otherSeller, primary)).rejects.toMatchObject({
      code: 'NOT_OWNED',
    });
    const afterForeign = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(afterForeign.contentUpdatedAt.getTime()).toBe(before.contentUpdatedAt.getTime());
    expect(
      (await prisma.listingMedia.findUniqueOrThrow({ where: { id: primary } })).isPrimary,
    ).toBe(true);
  });

  it('rejecting the listing leaves its photos undecided and hides them publicly', async () => {
    const listing = await seedListing();
    await fixtures.media(listing.id, { status: 'PENDING', isPrimary: true });
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: 'PENDING_REVIEW' },
    });

    const rejected = await publication.reject(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: listing.contentUpdatedAt.toISOString(),
      reason: 'not eligible',
    });

    expect(rejected.status).toBe('REJECTED');
    const rows = await prisma.listingMedia.findMany({ where: { listingId: listing.id } });
    expect(rows.map((row) => row.status)).toEqual(['PENDING']);
    expect(await queryService.findPublicDetail(listing.slug)).toBeNull();
  });

  it('never exposes non-approved media in the public payload', async () => {
    const listing = await publishNewListing();
    await fixtures.media(listing.id, { status: 'PENDING', sortOrder: 1 });
    await fixtures.media(listing.id, { status: 'REJECTED', sortOrder: 2 });

    const row = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      include: { media: true },
    });
    const payload = toPublicListing(row, 'api/v1');

    expect(row.media).toHaveLength(3);
    expect(payload.media).toHaveLength(1);
    expect(payload.media[0]?.isPrimary).toBe(true);
  });
});

describe('money serialization in responses', () => {
  it('serializes a toman price as a decimal string', async () => {
    const listing = await publishNewListing();
    const row = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      include: { media: true },
    });

    const payload = toPublicListing(row, 'api/v1');

    expect(payload.price).toEqual({ amount: '12500000', currency: 'TOMAN', negotiable: false });
    expect(() => JSON.stringify(payload)).not.toThrow();
  });

  it('keeps usd cents exact and nullable prices null', async () => {
    const priced = await seedListing({ priceCurrency: 'USD', priceAtomicUnits: 125_000n });
    const unpriced = await seedListing({ priceAtomicUnits: null });

    const [pricedRow, unpricedRow] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: priced.id } }),
      prisma.listing.findUniqueOrThrow({ where: { id: unpriced.id } }),
    ]);

    expect(toPublicListing(pricedRow, 'api/v1').price).toEqual({
      amount: '125000',
      currency: 'USD',
      negotiable: false,
    });
    expect(toPublicListing(unpricedRow, 'api/v1').price.amount).toBeNull();
  });
});

async function queryPage(filter: {
  visibilityScope: 'PUBLIC' | 'OWNER';
  statuses?: string[];
}): Promise<{ items: Array<{ id: string }> }> {
  return queryService.findPage(
    {
      visibilityScope: filter.visibilityScope,
      q: null,
      categoryId: null,
      typeId: null,
      makeId: null,
      modelId: null,
      bodyTypeId: null,
      cityId: null,
      provinceId: null,
      freeZoneId: null,
      condition: null,
      transmission: [],
      fuelType: [],
      yearMin: null,
      yearMax: null,
      priceMin: null,
      priceMax: null,
      currency: null,
      negotiableOnly: false,
      hasPhotos: false,
      sellerId: null,
      statuses: (filter.statuses ?? []) as never,
    },
    'newest',
    { limit: 100 },
  );
}

describe('archive reason invariant', () => {
  it('rejects an archived listing without a reason', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`
        UPDATE "Listing"
        SET status = 'ARCHIVED', "archiveReason" = NULL, "archivedAt" = now()
        WHERE id = ${listing.id}::uuid
      `,
    ).rejects.toThrow(/Listing_archive_reason_matches_status/);
  });

  it('accepts an archived listing that carries a reason', async () => {
    const listing = await seedListing();

    await prisma.$executeRaw`
      UPDATE "Listing"
      SET status = 'ARCHIVED', "archiveReason" = 'SELLER', "archivedAt" = now()
      WHERE id = ${listing.id}::uuid
    `;

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe('ARCHIVED');
    expect(row.archiveReason).toBe('SELLER');
  });

  it('keeps every service transition compliant', async () => {
    const sellerArchived = await publication.archiveBySeller(
      (await publishNewListing()).id,
      sellerId,
    );
    expect(sellerArchived.status).toBe('ARCHIVED');
    expect(sellerArchived.archiveReason).toBe('SELLER');

    const adminTarget = await publishNewListing();
    const adminArchived = await publication.archiveByAdmin(adminTarget.id, {
      adminUserId: adminId,
      reason: 'policy',
    });
    expect(adminArchived.archiveReason).toBe('ADMIN');

    const expiredTarget = await seedListing({
      status: 'PUBLISHED',
      publishedAt: daysFromNow(-40),
      expiresAt: daysFromNow(-1),
    });
    const autoArchived = await publication.archiveExpired(expiredTarget.id);
    expect(autoArchived.archiveReason).toBe('AUTO_EXPIRED');

    // Restoring clears the reason together with the archive state.
    const restored = await publication.restore(adminTarget.id, { adminUserId: adminId });
    expect(restored.status).toBe('PUBLISHED');
    expect(restored.archiveReason).toBeNull();
    expect(restored.archivedAt).toBeNull();
  });
});

describe('price and currency pair', () => {
  it('rejects a price without a currency at the database level', async () => {
    const listing = await seedListing();

    await expect(
      prisma.$executeRaw`UPDATE "Listing" SET "priceCurrency" = NULL WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/Listing_price_and_currency_pair/);
  });

  it('rejects a currency without a price at the database level', async () => {
    const listing = await seedListing({ priceAtomicUnits: null });

    await expect(
      prisma.$executeRaw`UPDATE "Listing" SET "priceCurrency" = 'USD' WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/Listing_price_and_currency_pair/);
  });

  it('accepts both valid combinations', async () => {
    const listing = await seedListing();

    await prisma.$executeRaw`
      UPDATE "Listing" SET "priceAtomicUnits" = NULL, "priceCurrency" = NULL
      WHERE id = ${listing.id}::uuid
    `;
    const cleared = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(cleared.priceAtomicUnits).toBeNull();
    expect(cleared.priceCurrency).toBeNull();

    await prisma.$executeRaw`
      UPDATE "Listing" SET "priceAtomicUnits" = 750, "priceCurrency" = 'AED'
      WHERE id = ${listing.id}::uuid
    `;
    const priced = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(priced.priceAtomicUnits).toBe(750n);
    expect(priced.priceCurrency).toBe('AED');
  });

  it('refuses a price without a currency in the service', async () => {
    await expect(
      listingService.createDraft({
        sellerId,
        slug: `pair-${randomUUID()}`,
        title: 'پژو 206',
        description: 'توضیحات',
        condition: 'USED',
        categoryId: set.category.id,
        typeId: set.type.id,
        makeId: set.make.id,
        modelId: set.model.id,
        year: 1402,
        priceAtomicUnits: 1_000n,
        priceCurrency: null,
      }),
    ).rejects.toMatchObject({ code: 'PRICE_CURRENCY_REQUIRED' });
  });

  it('refuses a currency without a price in the service', async () => {
    await expect(
      listingService.createDraft({
        sellerId,
        slug: `pair-${randomUUID()}`,
        title: 'پژو 206',
        description: 'توضیحات',
        condition: 'USED',
        categoryId: set.category.id,
        typeId: set.type.id,
        makeId: set.make.id,
        modelId: set.model.id,
        year: 1402,
        priceAtomicUnits: null,
        priceCurrency: 'USD',
      }),
    ).rejects.toMatchObject({ code: 'PRICE_CURRENCY_REQUIRED' });
  });

  it('accepts a listing with neither price nor currency', async () => {
    const listing = await listingService.createDraft({
      sellerId,
      slug: `pair-${randomUUID()}`,
      title: 'پژو 206',
      description: 'توضیحات',
      condition: 'USED',
      categoryId: set.category.id,
      typeId: set.type.id,
      makeId: set.make.id,
      modelId: set.model.id,
      year: 1402,
      priceAtomicUnits: null,
      priceCurrency: null,
    });
    fixtures.listingIds.push(listing.id);

    expect(listing.priceAtomicUnits).toBeNull();
    expect(listing.priceCurrency).toBeNull();
  });

  it('refuses clearing only the price of an existing listing', async () => {
    const listing = await seedListing();

    await expect(
      listingService.updateCommercial(listing.id, sellerId, { priceAtomicUnits: null }),
    ).rejects.toMatchObject({ code: 'PRICE_CURRENCY_REQUIRED' });

    const cleared = await listingService.updateCommercial(listing.id, sellerId, {
      priceAtomicUnits: null,
      priceCurrency: null,
    });
    expect(cleared.priceAtomicUnits).toBeNull();
    expect(cleared.priceCurrency).toBeNull();
  });
});

describe('content approval timestamps', () => {
  function addMedia(listingId: string) {
    return mediaService.addMedia(listingId, sellerId, {
      storageKey: `test/added-${randomUUID()}.jpg`,
      mimeType: 'image/jpeg',
      byteSize: 2048,
    });
  }

  it('marks a media addition on a non-published listing as a content change', async () => {
    const listing = await seedListing({ status: 'PENDING_REVIEW' });
    const approvedAt = listing.contentApprovedAt?.getTime() ?? null;

    await addMedia(listing.id);

    const row = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(row.status).toBe('PENDING_REVIEW');
    expect(row.contentUpdatedAt.getTime()).toBeGreaterThan(listing.contentUpdatedAt.getTime());
    expect(row.contentApprovedAt?.getTime() ?? null).toBe(approvedAt);
  });

  it('takes a published listing back to review when a photo is added', async () => {
    const listing = await publishNewListing();
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    const added = await addMedia(listing.id);
    expect(added.isPrimary).toBe(false);

    // A photo is only public through the listing approval, so a new one must be
    // reviewed with the listing instead of staying invisible or leaking out.
    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.status).toBe('PENDING_REVIEW');
    expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
    expect(after.contentApprovedAt?.getTime()).toBe(before.contentApprovedAt?.getTime());
  });

  it('marks a primary-image switch as a content change', async () => {
    const listing = await publishNewListing();
    const secondaryId = await fixtures.media(listing.id, {
      status: 'PENDING',
      sortOrder: 1,
    });
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    await mediaService.setPrimary(listing.id, sellerId, secondaryId);

    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.contentUpdatedAt.getTime()).toBeGreaterThan(before.contentUpdatedAt.getTime());
    expect(after.contentApprovedAt?.getTime()).toBe(before.contentApprovedAt?.getTime());
  });

  it('blocks renewal after a media change until the content is approved again', async () => {
    const approvedAt = new Date(Date.now() - 40 * DAY);
    const listing = await seedListing({
      status: 'ARCHIVED',
      archiveReason: 'AUTO_EXPIRED',
      publishedAt: daysFromNow(-70),
      expiresAt: daysFromNow(-40),
      contentUpdatedAt: approvedAt,
      contentApprovedAt: approvedAt,
    });
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

    // Archived listings cannot receive new images any more (P3-05); the media
    // change itself is simulated by moving `contentUpdatedAt` past the approval,
    // which is exactly what adding an image used to do.
    await prisma.listing.update({
      where: { id: listing.id },
      data: { contentUpdatedAt: new Date() },
    });

    await expect(publication.renew(listing.id, sellerId)).rejects.toMatchObject({
      reason: 'CONTENT_NOT_APPROVED',
    });
  });

  it('stamps approval over the latest content version', async () => {
    const listing = await seedListing({ status: 'PENDING_REVIEW' });
    await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

    const approved = await publication.approve(listing.id, {
      adminUserId: adminId,
      expectedContentUpdatedAt: listing.contentUpdatedAt.toISOString(),
    });

    expect(approved.contentApprovedAt?.getTime()).toBe(approved.contentUpdatedAt.getTime());
  });
});
