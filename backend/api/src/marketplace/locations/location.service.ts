import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import {
  LocationConflictError,
  type LocationConflictCode,
  LocationNotFoundError,
  LocationParentImmutableError,
  LocationValidationError,
} from '../marketplace.errors';

/**
 * Province / city / free-zone catalog.
 *
 * The same rules the taxonomy layer applies:
 * - creation only references parents that already exist (share-locked);
 * - natural keys are unique in the database and collisions become stable
 *   conflict errors;
 * - a slug or parent is frozen once listings reference the row, because the
 *   change would silently re-label existing inventory;
 * - retirement is deactivation, never deletion. `Province` has no active flag
 *   in the schema, so it cannot be retired — a schema change would be needed
 *   and is deliberately not part of this phase.
 *
 * Lock order is province → city; free zones have no parent. Location rows are
 * locked after taxonomy rows, matching `TAXONOMY_LOCK_SEQUENCE`, so a request
 * that touches both families can never invert the order.
 */

const PROVINCE_SELECT = { id: true, slug: true, name: true } as const;
const CITY_SELECT = {
  id: true,
  provinceId: true,
  slug: true,
  name: true,
  isActive: true,
} as const;
const CITY_PUBLIC_SELECT = {
  id: true,
  provinceId: true,
  slug: true,
  name: true,
} as const;
const FREE_ZONE_SELECT = {
  id: true,
  slug: true,
  name: true,
  isActive: true,
} as const;
const FREE_ZONE_PUBLIC_SELECT = { id: true, slug: true, name: true } as const;

@Injectable()
export class LocationService {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------------------
  // Public pickers — active rows only, stable ordering
  // -------------------------------------------------------------------------

  listProvinces() {
    return this.prisma.province.findMany({
      orderBy: [{ name: 'asc' }],
      select: PROVINCE_SELECT,
    });
  }

  listCities(provinceId: string | null) {
    return this.prisma.city.findMany({
      where: {
        isActive: true,
        ...(provinceId ? { provinceId } : {}),
      },
      orderBy: [{ name: 'asc' }],
      select: CITY_PUBLIC_SELECT,
    });
  }

  listFreeZones() {
    return this.prisma.freeZone.findMany({
      where: { isActive: true },
      orderBy: [{ name: 'asc' }],
      select: FREE_ZONE_PUBLIC_SELECT,
    });
  }

  // -------------------------------------------------------------------------
  // ADMIN reads — every row, including retired (inactive) ones
  // -------------------------------------------------------------------------
  //
  // The public pickers hide inactive cities and free zones. The admin panel
  // needs to see and reactivate them, so these projections include the flag and
  // the stable ids. They are read-only; writes stay in the guarded methods
  // above. `Province` has no active flag, so its admin list equals the public
  // one.

  listAdminProvinces() {
    return this.prisma.province.findMany({
      orderBy: [{ name: 'asc' }],
      select: PROVINCE_SELECT,
    });
  }

  listAdminCities(provinceId: string | null) {
    return this.prisma.city.findMany({
      where: provinceId ? { provinceId } : {},
      orderBy: [{ name: 'asc' }],
      select: CITY_SELECT,
    });
  }

  listAdminFreeZones() {
    return this.prisma.freeZone.findMany({
      orderBy: [{ name: 'asc' }],
      select: FREE_ZONE_SELECT,
    });
  }

  /**
   * Listing-side validation for the optional location references.
   *
   * Must run inside the transaction that writes the listing. The city and free
   * zone rows are share-locked in the documented location order (city, then
   * free zone), so a concurrent deactivation takes `FOR UPDATE` on the same
   * rows and is serialized: either the listing commits first, or it re-reads
   * the row after the deactivation and fails with `*_INACTIVE`.
   */
  async assertListingLocations(
    tx: Prisma.TransactionClient,
    input: { cityId?: string | null; freeZoneId?: string | null },
  ): Promise<void> {
    if (input.cityId) {
      await lockForShare(tx, 'City', [input.cityId]);
      const city = await tx.city.findUnique({
        where: { id: input.cityId },
        select: { id: true, isActive: true },
      });
      if (!city) {
        throw new LocationValidationError('CITY_NOT_FOUND', 'City not found', 'cityId');
      }
      if (!city.isActive) {
        throw new LocationValidationError(
          'CITY_INACTIVE',
          'The selected city is no longer available for new listings',
          'cityId',
        );
      }
    }

    if (input.freeZoneId) {
      await lockForShare(tx, 'FreeZone', [input.freeZoneId]);
      const freeZone = await tx.freeZone.findUnique({
        where: { id: input.freeZoneId },
        select: { id: true, isActive: true },
      });
      if (!freeZone) {
        throw new LocationValidationError(
          'FREE_ZONE_NOT_FOUND',
          'Free zone not found',
          'freeZoneId',
        );
      }
      if (!freeZone.isActive) {
        throw new LocationValidationError(
          'FREE_ZONE_INACTIVE',
          'The selected free zone is no longer available for new listings',
          'freeZoneId',
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // Provinces
  // -------------------------------------------------------------------------

  async createProvince(input: { slug: string; name: string }) {
    try {
      return await this.prisma.province.create({
        data: { slug: input.slug, name: input.name },
        select: PROVINCE_SELECT,
      });
    } catch (error) {
      translateUniqueViolation(
        error,
        'PROVINCE_SLUG_TAKEN',
        'That province slug is already in use',
        'slug',
      );
    }
  }

  async updateProvince(input: { id: string; slug?: string; name?: string }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'Province', input.id);
      const current = await tx.province.findUnique({
        where: { id: input.id },
        select: { id: true, slug: true },
      });
      if (!current) throw new LocationNotFoundError('Province');

      if (input.slug !== undefined && input.slug !== current.slug) {
        // Cities reference the province by id, so a slug rename cannot break a
        // foreign key — but it would change public URLs. Freeze it as soon as
        // the province is in use.
        const references = await tx.city.count({ where: { provinceId: input.id } });
        if (references > 0) {
          throw new LocationParentImmutableError('Province.slug', references);
        }
      }

      try {
        return await tx.province.update({
          where: { id: input.id },
          data: { slug: input.slug, name: input.name },
          select: PROVINCE_SELECT,
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'PROVINCE_SLUG_TAKEN',
          'That province slug is already in use',
          'slug',
        );
      }
    });
  }

  // -------------------------------------------------------------------------
  // Cities
  // -------------------------------------------------------------------------

  async createCity(input: { provinceId: string; slug: string; name: string; isActive?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForShare(tx, 'Province', [input.provinceId]);
      const province = await tx.province.findUnique({
        where: { id: input.provinceId },
        select: { id: true },
      });
      if (!province) {
        throw new LocationValidationError(
          'PROVINCE_NOT_FOUND',
          'Parent province not found',
          'provinceId',
        );
      }

      try {
        return await tx.city.create({
          data: {
            provinceId: input.provinceId,
            slug: input.slug,
            name: input.name,
            isActive: input.isActive ?? true,
          },
          select: CITY_SELECT,
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'CITY_SLUG_TAKEN',
          'That city slug is already in use in this province',
          'slug',
        );
      }
    });
  }

  async updateCity(input: {
    id: string;
    provinceId?: string;
    slug?: string;
    name?: string;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      // Province is locked before the city itself (documented lock order).
      if (input.provinceId !== undefined) {
        await lockForShare(tx, 'Province', [input.provinceId]);
        const province = await tx.province.findUnique({
          where: { id: input.provinceId },
          select: { id: true },
        });
        if (!province) {
          throw new LocationValidationError(
            'PROVINCE_NOT_FOUND',
            'Parent province not found',
            'provinceId',
          );
        }
      }

      await lockForUpdate(tx, 'City', input.id);
      const current = await tx.city.findUnique({
        where: { id: input.id },
        select: { id: true, slug: true, provinceId: true },
      });
      if (!current) throw new LocationNotFoundError('City');

      const provinceChanged =
        input.provinceId !== undefined && input.provinceId !== current.provinceId;
      const slugChanged = input.slug !== undefined && input.slug !== current.slug;

      if (provinceChanged || slugChanged) {
        const references = await tx.listing.count({ where: { cityId: input.id } });
        if (references > 0) {
          throw new LocationParentImmutableError(
            provinceChanged ? 'City.provinceId' : 'City.slug',
            references,
          );
        }
      }

      try {
        return await tx.city.update({
          where: { id: input.id },
          data: {
            provinceId: input.provinceId,
            slug: input.slug,
            name: input.name,
            isActive: input.isActive,
          },
          select: CITY_SELECT,
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'CITY_SLUG_TAKEN',
          'That city slug is already in use in this province',
          'slug',
        );
      }
    });
  }

  // -------------------------------------------------------------------------
  // Free zones
  // -------------------------------------------------------------------------

  async createFreeZone(input: { slug: string; name: string; isActive?: boolean }) {
    try {
      return await this.prisma.freeZone.create({
        data: {
          slug: input.slug,
          name: input.name,
          isActive: input.isActive ?? true,
        },
        select: FREE_ZONE_SELECT,
      });
    } catch (error) {
      translateUniqueViolation(
        error,
        'FREE_ZONE_SLUG_TAKEN',
        'That free-zone slug is already in use',
        'slug',
      );
    }
  }

  async updateFreeZone(input: { id: string; slug?: string; name?: string; isActive?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'FreeZone', input.id);
      const current = await tx.freeZone.findUnique({
        where: { id: input.id },
        select: { id: true, slug: true },
      });
      if (!current) throw new LocationNotFoundError('FreeZone');

      if (input.slug !== undefined && input.slug !== current.slug) {
        const references = await tx.listing.count({ where: { freeZoneId: input.id } });
        if (references > 0) {
          throw new LocationParentImmutableError('FreeZone.slug', references);
        }
      }

      try {
        return await tx.freeZone.update({
          where: { id: input.id },
          data: { slug: input.slug, name: input.name, isActive: input.isActive },
          select: FREE_ZONE_SELECT,
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'FREE_ZONE_SLUG_TAKEN',
          'That free-zone slug is already in use',
          'slug',
        );
      }
    });
  }
}

/** `FOR UPDATE` on one row; blocks concurrent writers of the same row. */
export async function lockForUpdate(
  tx: Prisma.TransactionClient,
  table: string,
  id: string,
): Promise<void> {
  await tx.$queryRawUnsafe(`SELECT "id" FROM "${table}" WHERE "id" = $1::uuid FOR UPDATE`, id);
}

/** `FOR SHARE` on the given rows in id order, matching the taxonomy layer. */
export async function lockForShare(
  tx: Prisma.TransactionClient,
  table: string,
  ids: string[],
): Promise<void> {
  const unique = [...new Set(ids)].sort();
  if (unique.length === 0) return;

  const placeholders = unique.map((_, index) => `$${index + 1}::uuid`).join(', ');
  await tx.$queryRawUnsafe(
    `SELECT "id" FROM "${table}" WHERE "id" IN (${placeholders}) ORDER BY "id" FOR SHARE`,
    ...unique,
  );
}

function translateUniqueViolation(
  error: unknown,
  code: LocationConflictCode,
  message: string,
  field: string,
): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new LocationConflictError(code, message, field);
  }
  throw error;
}
