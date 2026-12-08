import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import type { Currency, Listing, ListingCondition, MediaStatus } from '@prisma/client';

import type { PrismaService } from '../src/database/prisma.service';
import { buildSearchTitle } from '../src/marketplace/search/persian-normalizer';

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

export function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A real 1x1 PNG: enough bytes for the delivery endpoint to stream. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** Absolute path of a storage key inside the isolated test storage root. */
export function mediaStoragePath(storageKey: string): string {
  const configured = process.env.MEDIA_STORAGE_DIR;
  if (!configured) {
    throw new Error('MEDIA_STORAGE_DIR must be set by the test setup');
  }
  return join(resolve(configured), ...storageKey.split('/'));
}

export interface TaxonomySet {
  category: { id: string; slug: string };
  otherCategory: { id: string; slug: string };
  type: { id: string; slug: string };
  make: { id: string; slug: string };
  model: { id: string; slug: string };
  bodyType: { id: string; slug: string };
  attributeKey: string;
  attributeId: string;
}

export interface ListingSeed {
  sellerId: string;
  taxonomy: TaxonomySet;
  title?: string;
  slug?: string;
  status?: Listing['status'];
  priceAtomicUnits?: bigint | null;
  priceCurrency?: Currency;
  year?: number;
  mileageKm?: number | null;
  viewsCount?: number;
  publishedAt?: Date | null;
  expiresAt?: Date | null;
  contentUpdatedAt?: Date;
  contentApprovedAt?: Date | null;
  archiveReason?: Listing['archiveReason'];
  archivedAt?: Date | null;
  /** Defaults are supplied for REJECTED rows so the CHECK constraint holds. */
  rejectionReason?: string;
  rejectionReasonAt?: Date;
  soldAt?: Date | null;
  deletedAt?: Date | null;
  cityId?: string | null;
  attributes?: Record<string, unknown>;
  condition?: ListingCondition;
}

/** Creates and tracks rows so each suite can delete exactly what it created. */
export class MarketplaceFixtures {
  readonly userIds: string[] = [];
  readonly listingIds: string[] = [];
  readonly categoryIds: string[] = [];
  readonly typeIds: string[] = [];
  readonly makeIds: string[] = [];
  readonly modelIds: string[] = [];
  readonly bodyTypeIds: string[] = [];
  readonly definitionIds: string[] = [];
  readonly provinceIds: string[] = [];
  readonly cityIds: string[] = [];
  readonly freeZoneIds: string[] = [];
  readonly storageKeys: string[] = [];
  readonly mediaFiles: string[] = [];

  constructor(readonly prisma: PrismaService) {}

  async user(options: { role?: 'USER' | 'ADMIN'; name?: string } = {}): Promise<string> {
    const user = await this.prisma.user.create({
      data: {
        email: `marketplace-it-${randomUUID()}@example.test`,
        passwordHash: 'not-a-real-argon2-hash',
        name: options.name ?? null,
        role: options.role ?? 'USER',
      },
      select: { id: true },
    });

    this.userIds.push(user.id);
    return user.id;
  }

  async taxonomy(): Promise<TaxonomySet> {
    const suffix = randomUUID().slice(0, 8);

    const category = await this.prisma.vehicleCategory.create({
      data: { slug: `category-${suffix}`, name: `Category ${suffix}` },
      select: { id: true, slug: true },
    });
    const otherCategory = await this.prisma.vehicleCategory.create({
      data: { slug: `category-other-${suffix}`, name: `Other ${suffix}` },
      select: { id: true, slug: true },
    });
    const type = await this.prisma.vehicleType.create({
      data: { categoryId: category.id, slug: `type-${suffix}`, name: `Type ${suffix}` },
      select: { id: true, slug: true },
    });
    const make = await this.prisma.vehicleMake.create({
      data: { slug: `make-${suffix}`, name: `Make ${suffix}` },
      select: { id: true, slug: true },
    });
    const model = await this.prisma.vehicleModel.create({
      data: {
        makeId: make.id,
        categoryId: category.id,
        slug: `model-${suffix}`,
        name: `Model ${suffix}`,
      },
      select: { id: true, slug: true },
    });
    const bodyType = await this.prisma.vehicleBodyType.create({
      data: { slug: `body-${suffix}`, name: `Body ${suffix}` },
      select: { id: true, slug: true },
    });

    const attributeKey = `attr_${suffix}`;
    const attribute = await this.prisma.vehicleAttributeDefinition.create({
      data: {
        key: attributeKey,
        label: `Attribute ${suffix}`,
        dataType: 'ENUM',
        categoryId: category.id,
        options: {
          create: [
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ],
        },
      },
      select: { id: true },
    });

    this.categoryIds.push(category.id, otherCategory.id);
    this.typeIds.push(type.id);
    this.makeIds.push(make.id);
    this.modelIds.push(model.id);
    this.bodyTypeIds.push(bodyType.id);
    this.definitionIds.push(attribute.id);

    return {
      category,
      otherCategory,
      type,
      make,
      model,
      bodyType,
      attributeKey,
      attributeId: attribute.id,
    };
  }

  /**
   * One province + city + free zone, tracked for cleanup.
   * Slugs are suffixed so parallel suites never collide.
   */
  async location(): Promise<{
    province: { id: string; slug: string };
    city: { id: string; slug: string };
    freeZone: { id: string; slug: string };
  }> {
    const suffix = randomUUID().slice(0, 8);

    const province = await this.prisma.province.create({
      data: { slug: `province-${suffix}`, name: `Province ${suffix}` },
      select: { id: true, slug: true },
    });
    const city = await this.prisma.city.create({
      data: {
        provinceId: province.id,
        slug: `city-${suffix}`,
        name: `City ${suffix}`,
      },
      select: { id: true, slug: true },
    });
    const freeZone = await this.prisma.freeZone.create({
      data: { slug: `zone-${suffix}`, name: `Zone ${suffix}` },
      select: { id: true, slug: true },
    });

    this.provinceIds.push(province.id);
    this.cityIds.push(city.id);
    this.freeZoneIds.push(freeZone.id);

    return { province, city, freeZone };
  }

  async listing(seed: ListingSeed): Promise<Listing> {
    const slug = seed.slug ?? `listing-${randomUUID()}`;
    const title = seed.title ?? 'پژو 206';
    const now = new Date();

    const listing = await this.prisma.listing.create({
      data: {
        sellerId: seed.sellerId,
        slug,
        title,
        searchTitle: buildSearchTitle(title).value,
        description: 'توضیحات آگهی',
        status: seed.status ?? 'DRAFT',
        condition: seed.condition ?? 'USED',
        categoryId: seed.taxonomy.category.id,
        typeId: seed.taxonomy.type.id,
        makeId: seed.taxonomy.make.id,
        modelId: seed.taxonomy.model.id,
        bodyTypeId: seed.taxonomy.bodyType.id,
        year: seed.year ?? 1402,
        mileageKm: seed.mileageKm === undefined ? 40_000 : seed.mileageKm,
        priceAtomicUnits: seed.priceAtomicUnits === undefined ? 12_500_000n : seed.priceAtomicUnits,
        // Price and currency are a pair: no price means no currency.
        priceCurrency:
          seed.priceCurrency === undefined
            ? seed.priceAtomicUnits === null
              ? null
              : 'TOMAN'
            : seed.priceCurrency,
        cityId: seed.cityId ?? null,
        viewsCount: seed.viewsCount ?? 0,
        attributes: (seed.attributes ?? {}) as object,
        publishedAt: seed.publishedAt ?? null,
        expiresAt: seed.expiresAt ?? null,
        contentUpdatedAt: seed.contentUpdatedAt ?? now,
        contentApprovedAt: seed.contentApprovedAt ?? null,
        archiveReason: seed.archiveReason ?? null,
        archivedAt: seed.archivedAt ?? null,
        // Rejection fields are a pair and exist only while REJECTED (CHECK).
        rejectionReason:
          seed.status === 'REJECTED'
            ? (seed.rejectionReason ?? 'Listing does not meet the publication requirements')
            : null,
        rejectionReasonAt: seed.status === 'REJECTED' ? (seed.rejectionReasonAt ?? now) : null,
        soldAt: seed.soldAt ?? null,
        deletedAt: seed.deletedAt ?? null,
      },
    });

    this.listingIds.push(listing.id);
    return listing;
  }

  async media(
    listingId: string,
    options: {
      status?: MediaStatus;
      isPrimary?: boolean;
      sortOrder?: number;
      purgedAt?: Date | null;
      /** Set to false to model a row whose file is missing from disk. */
      writeFile?: boolean;
    } = {},
  ): Promise<string> {
    // Mirrors the real key layout so storage validation and delivery work.
    const storageKey = `listings/${listingId}/${randomUUID()}.jpg`;
    const row = await this.prisma.listingMedia.create({
      data: {
        listingId,
        storageKey,
        mimeType: 'image/jpeg',
        byteSize: 1024,
        sortOrder: options.sortOrder ?? 0,
        isPrimary: options.isPrimary ?? false,
        status: options.status ?? 'PENDING',
        uploadedAt: new Date(),
        purgedAt: options.purgedAt ?? null,
      },
      select: { id: true },
    });

    this.storageKeys.push(storageKey);

    if (options.writeFile !== false) {
      const absolutePath = mediaStoragePath(storageKey);
      mkdirSync(dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, TINY_PNG);
      this.mediaFiles.push(absolutePath);
    }

    return row.id;
  }

  /** Deletes only rows created by this fixture, in FK-safe order. */
  async cleanup(): Promise<void> {
    // Listings created through the Prisma client directly are not tracked, so
    // the seller ids are used as a second safety net.
    const owned =
      this.userIds.length > 0
        ? await this.prisma.listing.findMany({
            where: { sellerId: { in: this.userIds } },
            select: { id: true },
          })
        : [];
    const listingIds = [...new Set([...this.listingIds, ...owned.map((row) => row.id)])];

    if (listingIds.length > 0) {
      await this.prisma.moderationAction.deleteMany({
        where: { listingId: { in: listingIds } },
      });
      await this.prisma.listingReport.deleteMany({ where: { listingId: { in: listingIds } } });
      await this.prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    }

    if (this.definitionIds.length > 0) {
      await this.prisma.vehicleAttributeDefinition.deleteMany({
        where: { id: { in: this.definitionIds } },
      });
    }
    if (this.bodyTypeIds.length > 0) {
      await this.prisma.vehicleBodyType.deleteMany({ where: { id: { in: this.bodyTypeIds } } });
    }
    // Cities reference provinces; delete children first. Listings were removed
    // above, so the RESTRICT foreign keys from Listing are already clear.
    if (this.cityIds.length > 0) {
      await this.prisma.city.deleteMany({ where: { id: { in: this.cityIds } } });
    }
    if (this.provinceIds.length > 0) {
      await this.prisma.province.deleteMany({ where: { id: { in: this.provinceIds } } });
    }
    if (this.freeZoneIds.length > 0) {
      await this.prisma.freeZone.deleteMany({ where: { id: { in: this.freeZoneIds } } });
    }
    if (this.modelIds.length > 0) {
      await this.prisma.vehicleModel.deleteMany({ where: { id: { in: this.modelIds } } });
    }
    if (this.typeIds.length > 0) {
      await this.prisma.vehicleType.deleteMany({ where: { id: { in: this.typeIds } } });
    }
    if (this.makeIds.length > 0) {
      await this.prisma.vehicleMake.deleteMany({ where: { id: { in: this.makeIds } } });
    }
    if (this.categoryIds.length > 0) {
      await this.prisma.vehicleCategory.deleteMany({
        where: { id: { in: this.categoryIds } },
      });
    }
    if (this.userIds.length > 0) {
      await this.prisma.user.deleteMany({ where: { id: { in: this.userIds } } });
    }

    // Files created by this fixture live in the isolated test storage root.
    for (const file of this.mediaFiles) {
      try {
        rmSync(file, { force: true });
      } catch {
        // Cleanup must never fail a suite.
      }
    }
  }
}
