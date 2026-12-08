import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import {
  TaxonomyConflictError,
  type TaxonomyConflictCode,
  TaxonomyNotFoundError,
  TaxonomyParentImmutableError,
  TaxonomyValidationError,
} from '../marketplace.errors';

/**
 * Tables locked by the taxonomy layer.
 *
 * Lock order is fixed (see `LOCK_SEQUENCE`) so listing writes and taxonomy
 * edits can never deadlock on each other.
 */
const TABLE_NAME = {
  category: 'VehicleCategory',
  type: 'VehicleType',
  make: 'VehicleMake',
  model: 'VehicleModel',
  bodyType: 'VehicleBodyType',
  attributeDefinition: 'VehicleAttributeDefinition',
  attributeOption: 'VehicleAttributeOption',
  province: 'Province',
  city: 'City',
  freeZone: 'FreeZone',
} as const;

type LockableEntity = keyof typeof TABLE_NAME;

/** Deterministic lock acquisition order shared by every transaction. */
const LOCK_SEQUENCE: readonly LockableEntity[] = [
  'category',
  'type',
  'make',
  'model',
  'bodyType',
  'attributeDefinition',
  'attributeOption',
  'province',
  'city',
  'freeZone',
];

const ATTRIBUTE_STRING_MAX_CODE_POINTS = 200;

export interface ListingTaxonomyInput {
  categoryId: string;
  typeId?: string | null;
  makeId: string;
  modelId: string;
  bodyTypeId?: string | null;
  attributes?: Record<string, unknown>;
}

export interface TaxonomyWriteOptions {
  /**
   * IDs that may still be referenced while inactive. Used when updating an
   * existing listing whose taxonomy rows were deactivated after it was created.
   */
  allowInactive?: ReadonlySet<string>;
  /**
   * Attribute bag already stored on the listing. A key present here may keep an
   * inactive definition as long as its value is unchanged, so unrelated content
   * edits never fail because an attribute was retired later.
   */
  preserveInactiveAttributes?: Readonly<Record<string, unknown>>;
}

/**
 * Owns taxonomy integrity.
 *
 * Two mechanisms work together:
 * - Listing writes take `FOR SHARE` row locks on every referenced taxonomy row
 *   inside their transaction, so a concurrent parent change waits.
 * - Taxonomy edits take `FOR UPDATE`, then count referencing listings. Because
 *   the lock and the count happen in the same transaction, a listing either
 *   commits before the count (and blocks the edit) or starts after the edit
 *   commits (and validates against the new parent).
 *
 * Row locks are why this cannot be done with service-only checks: without them
 * a listing could be validated against a parent that changes before the insert
 * commits.
 */
@Injectable()
export class TaxonomyService {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------------------
  // Listing-side validation
  // -------------------------------------------------------------------------

  /**
   * Locks the referenced taxonomy rows and validates every consistency rule
   * before a listing is written. Must be called with the transaction that will
   * insert/update the listing.
   */
  async assertListingTaxonomy(
    tx: Prisma.TransactionClient,
    input: ListingTaxonomyInput,
    options: TaxonomyWriteOptions = {},
  ): Promise<void> {
    const allowInactive = options.allowInactive ?? new Set<string>();

    await lockForShare(tx, 'category', [input.categoryId]);
    const category = await tx.vehicleCategory.findUnique({
      where: { id: input.categoryId },
      select: { id: true, isActive: true },
    });
    if (!category) {
      throw new TaxonomyValidationError(
        'CATEGORY_NOT_FOUND',
        'Vehicle category not found',
        'categoryId',
      );
    }
    assertActive(category.isActive, allowInactive, category.id, 'CATEGORY_INACTIVE', 'categoryId');

    if (input.typeId) {
      await lockForShare(tx, 'type', [input.typeId]);
      const type = await tx.vehicleType.findUnique({
        where: { id: input.typeId },
        select: { id: true, categoryId: true, isActive: true },
      });
      if (!type) {
        throw new TaxonomyValidationError('TYPE_NOT_FOUND', 'Vehicle type not found', 'typeId');
      }
      assertActive(type.isActive, allowInactive, type.id, 'TYPE_INACTIVE', 'typeId');
      if (type.categoryId !== input.categoryId) {
        throw new TaxonomyValidationError(
          'TYPE_CATEGORY_MISMATCH',
          'Vehicle type does not belong to the selected category',
          'typeId',
        );
      }
    }

    await lockForShare(tx, 'make', [input.makeId]);
    const make = await tx.vehicleMake.findUnique({
      where: { id: input.makeId },
      select: { id: true, isActive: true },
    });
    if (!make) {
      throw new TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found', 'makeId');
    }
    assertActive(make.isActive, allowInactive, make.id, 'MAKE_INACTIVE', 'makeId');

    await lockForShare(tx, 'model', [input.modelId]);
    const model = await tx.vehicleModel.findUnique({
      where: { id: input.modelId },
      select: { id: true, makeId: true, categoryId: true, isActive: true },
    });
    if (!model) {
      throw new TaxonomyValidationError('MODEL_NOT_FOUND', 'Vehicle model not found', 'modelId');
    }
    assertActive(model.isActive, allowInactive, model.id, 'MODEL_INACTIVE', 'modelId');
    if (model.makeId !== input.makeId) {
      throw new TaxonomyValidationError(
        'MODEL_MAKE_MISMATCH',
        'Vehicle model does not belong to the selected make',
        'modelId',
      );
    }
    if (model.categoryId !== null && model.categoryId !== input.categoryId) {
      throw new TaxonomyValidationError(
        'MODEL_CATEGORY_MISMATCH',
        'Vehicle model is not available in the selected category',
        'modelId',
      );
    }

    if (input.bodyTypeId) {
      await lockForShare(tx, 'bodyType', [input.bodyTypeId]);
      const bodyType = await tx.vehicleBodyType.findUnique({
        where: { id: input.bodyTypeId },
        select: { id: true, categoryId: true, isActive: true },
      });
      if (!bodyType) {
        throw new TaxonomyValidationError(
          'BODY_TYPE_NOT_FOUND',
          'Body type not found',
          'bodyTypeId',
        );
      }
      assertActive(
        bodyType.isActive,
        allowInactive,
        bodyType.id,
        'BODY_TYPE_INACTIVE',
        'bodyTypeId',
      );
      if (bodyType.categoryId !== null && bodyType.categoryId !== input.categoryId) {
        throw new TaxonomyValidationError(
          'BODY_TYPE_CATEGORY_MISMATCH',
          'Body type is not available in the selected category',
          'bodyTypeId',
        );
      }
    }

    await this.assertAttributes(
      tx,
      input.categoryId,
      input.attributes ?? {},
      options.preserveInactiveAttributes ?? {},
    );
  }

  /**
   * Validates the JSONB attribute bag against the definition catalog: keys must
   * exist, definitions must apply to the category, and values must match the
   * declared type (ENUM values must be listed options).
   */
  private async assertAttributes(
    tx: Prisma.TransactionClient,
    categoryId: string,
    attributes: Record<string, unknown>,
    preserved: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    const keys = Object.keys(attributes);
    if (keys.length === 0) return;

    // Two reads: the first discovers which rows to lock, the second (after the
    // lock) is the authoritative snapshot used for validation.
    const discovered = await tx.vehicleAttributeDefinition.findMany({
      where: { key: { in: keys } },
      select: { id: true },
    });
    await lockForShare(
      tx,
      'attributeDefinition',
      discovered.map((row) => row.id),
    );

    const definitions = await tx.vehicleAttributeDefinition.findMany({
      where: { id: { in: discovered.map((row) => row.id) } },
      include: { options: { select: { value: true } } },
    });
    const byKey = new Map(definitions.map((definition) => [definition.key, definition]));

    for (const key of keys) {
      const definition = byKey.get(key);
      if (!definition) {
        throw new TaxonomyValidationError(
          'ATTRIBUTE_UNKNOWN',
          `Unknown attribute "${key}"`,
          `attributes.${key}`,
        );
      }
      if (definition.categoryId !== null && definition.categoryId !== categoryId) {
        throw new TaxonomyValidationError(
          'ATTRIBUTE_CATEGORY_MISMATCH',
          `Attribute "${key}" does not apply to the selected category`,
          `attributes.${key}`,
        );
      }

      if (!definition.isActive) {
        // Retired definitions accept only the exact key/value already stored on
        // the listing. Introducing the key, or changing its value, is rejected.
        const kept =
          Object.prototype.hasOwnProperty.call(preserved, key) &&
          sameJsonValue(preserved[key], attributes[key]);
        if (!kept) {
          throw new TaxonomyValidationError(
            'ATTRIBUTE_INACTIVE',
            'The selected taxonomy entry is no longer available for new listings',
            `attributes.${key}`,
          );
        }
        continue;
      }

      assertAttributeValue(key, definition, attributes[key]);
    }
  }

  // -------------------------------------------------------------------------
  // Taxonomy edits (parent associations are frozen once referenced)
  // -------------------------------------------------------------------------

  /** The make slug is frozen once a listing references the make. */
  async updateVehicleMake(input: { id: string; slug?: string; name?: string; isActive?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'make', input.id);
      const current = await tx.vehicleMake.findUnique({
        where: { id: input.id },
        select: { id: true, slug: true },
      });
      if (!current) throw new TaxonomyNotFoundError('VehicleMake');

      if (input.slug !== undefined && input.slug !== current.slug) {
        const references = await tx.listing.count({ where: { makeId: input.id } });
        if (references > 0) {
          throw new TaxonomyParentImmutableError('VehicleMake.slug', references);
        }
      }

      try {
        return await tx.vehicleMake.update({
          where: { id: input.id },
          data: { slug: input.slug, name: input.name, isActive: input.isActive },
          select: { id: true, slug: true, name: true, isActive: true },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'MAKE_SLUG_TAKEN',
          'That make slug is already in use',
          'slug',
        );
      }
    });
  }

  async updateVehicleType(input: {
    id: string;
    categoryId?: string;
    slug?: string;
    name?: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'type', input.id);
      const current = await tx.vehicleType.findUnique({ where: { id: input.id } });
      if (!current) throw new TaxonomyNotFoundError('VehicleType');

      const parentChanged =
        input.categoryId !== undefined && input.categoryId !== current.categoryId;
      const slugChanged = input.slug !== undefined && input.slug !== current.slug;

      if (parentChanged || slugChanged) {
        const references = await tx.listing.count({ where: { typeId: input.id } });
        if (references > 0) {
          throw new TaxonomyParentImmutableError(
            parentChanged ? 'VehicleType.categoryId' : 'VehicleType.slug',
            references,
          );
        }
      }
      if (parentChanged) {
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId as string },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
        }
      }

      try {
        return await tx.vehicleType.update({
          where: { id: input.id },
          data: {
            categoryId: input.categoryId,
            slug: input.slug,
            name: input.name,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'TYPE_SLUG_TAKEN',
          'That type slug is already in use in this category',
          'slug',
        );
      }
    });
  }

  async updateVehicleModel(input: {
    id: string;
    makeId?: string;
    categoryId?: string | null;
    slug?: string;
    name?: string;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'model', input.id);
      const current = await tx.vehicleModel.findUnique({ where: { id: input.id } });
      if (!current) throw new TaxonomyNotFoundError('VehicleModel');

      const makeChanged = input.makeId !== undefined && input.makeId !== current.makeId;
      const categoryChanged =
        input.categoryId !== undefined && input.categoryId !== current.categoryId;
      const slugChanged = input.slug !== undefined && input.slug !== current.slug;

      if (makeChanged || categoryChanged || slugChanged) {
        const references = await tx.listing.count({ where: { modelId: input.id } });
        if (references > 0) {
          const field = makeChanged
            ? 'VehicleModel.makeId'
            : categoryChanged
              ? 'VehicleModel.categoryId'
              : 'VehicleModel.slug';
          throw new TaxonomyParentImmutableError(field, references);
        }
      }
      if (makeChanged) {
        const make = await tx.vehicleMake.findUnique({
          where: { id: input.makeId as string },
          select: { id: true },
        });
        if (!make) throw new TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found');
      }
      if (categoryChanged && input.categoryId !== null) {
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId as string },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
        }
      }

      try {
        return await tx.vehicleModel.update({
          where: { id: input.id },
          data: {
            makeId: input.makeId,
            categoryId: input.categoryId,
            slug: input.slug,
            name: input.name,
            isActive: input.isActive,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'MODEL_SLUG_TAKEN',
          'That model slug is already in use for this make',
          'slug',
        );
      }
    });
  }

  async updateVehicleBodyType(input: {
    id: string;
    categoryId?: string | null;
    slug?: string;
    name?: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'bodyType', input.id);
      const current = await tx.vehicleBodyType.findUnique({ where: { id: input.id } });
      if (!current) throw new TaxonomyNotFoundError('VehicleBodyType');

      const categoryChanged =
        input.categoryId !== undefined && input.categoryId !== current.categoryId;
      const slugChanged = input.slug !== undefined && input.slug !== current.slug;

      if (categoryChanged || slugChanged) {
        const references = await tx.listing.count({ where: { bodyTypeId: input.id } });
        if (references > 0) {
          throw new TaxonomyParentImmutableError(
            categoryChanged ? 'VehicleBodyType.categoryId' : 'VehicleBodyType.slug',
            references,
          );
        }
      }
      if (categoryChanged && input.categoryId !== null) {
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId as string },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
        }
      }

      try {
        return await tx.vehicleBodyType.update({
          where: { id: input.id },
          data: {
            categoryId: input.categoryId,
            slug: input.slug,
            name: input.name,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'BODY_TYPE_SLUG_TAKEN',
          'That body type slug is already in use',
          'slug',
        );
      }
    });
  }

  /**
   * Attribute definitions are frozen by `key` and `categoryId` once any stored
   * listing references the key, because `Listing.attributes` is keyed by it.
   */
  async updateVehicleAttributeDefinition(input: {
    id: string;
    key?: string;
    categoryId?: string | null;
    label?: string;
    unit?: string | null;
    isFilterable?: boolean;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'attributeDefinition', input.id);
      const current = await tx.vehicleAttributeDefinition.findUnique({ where: { id: input.id } });
      if (!current) throw new TaxonomyNotFoundError('VehicleAttributeDefinition');

      const keyChanged = input.key !== undefined && input.key !== current.key;
      const categoryChanged =
        input.categoryId !== undefined && input.categoryId !== current.categoryId;

      if (keyChanged || categoryChanged) {
        const references = await countListingsUsingAttribute(tx, current.key);
        if (references > 0) {
          throw new TaxonomyParentImmutableError(
            keyChanged ? 'VehicleAttributeDefinition.key' : 'VehicleAttributeDefinition.categoryId',
            references,
          );
        }
      }
      if (categoryChanged && input.categoryId !== null) {
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId as string },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError('CATEGORY_NOT_FOUND', 'Vehicle category not found');
        }
      }

      try {
        return await tx.vehicleAttributeDefinition.update({
          where: { id: input.id },
          data: {
            key: input.key,
            categoryId: input.categoryId,
            label: input.label,
            unit: input.unit,
            isFilterable: input.isFilterable,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'ATTRIBUTE_KEY_TAKEN',
          'That attribute key is already in use',
          'key',
        );
      }
    });
  }

  // -------------------------------------------------------------------------
  // Admin creation (P4-04.3)
  //
  // Creation is additive only: parents must already exist and are share-locked
  // in the documented order, so a concurrent deactivation or parent edit is
  // serialized. Natural-key uniqueness is enforced by the database indexes; a
  // collision is translated into a stable conflict error.
  // -------------------------------------------------------------------------

  async createVehicleCategory(input: {
    slug: string;
    name: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    try {
      return await this.prisma.vehicleCategory.create({
        data: {
          slug: input.slug,
          name: input.name,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        },
        select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
      });
    } catch (error) {
      translateUniqueViolation(
        error,
        'CATEGORY_SLUG_TAKEN',
        'That category slug is already in use',
        'slug',
      );
    }
  }

  async createVehicleType(input: {
    categoryId: string;
    slug: string;
    name: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForShare(tx, 'category', [input.categoryId]);
      const category = await tx.vehicleCategory.findUnique({
        where: { id: input.categoryId },
        select: { id: true },
      });
      if (!category) {
        throw new TaxonomyValidationError(
          'CATEGORY_NOT_FOUND',
          'Vehicle category not found',
          'categoryId',
        );
      }

      try {
        return await tx.vehicleType.create({
          data: {
            categoryId: input.categoryId,
            slug: input.slug,
            name: input.name,
            sortOrder: input.sortOrder ?? 0,
            isActive: input.isActive ?? true,
          },
          select: {
            id: true,
            categoryId: true,
            slug: true,
            name: true,
            sortOrder: true,
            isActive: true,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'TYPE_SLUG_TAKEN',
          'That type slug is already in use in this category',
          'slug',
        );
      }
    });
  }

  async createVehicleMake(input: { slug: string; name: string; isActive?: boolean }) {
    try {
      return await this.prisma.vehicleMake.create({
        data: {
          slug: input.slug,
          name: input.name,
          isActive: input.isActive ?? true,
        },
        select: { id: true, slug: true, name: true, isActive: true },
      });
    } catch (error) {
      translateUniqueViolation(
        error,
        'MAKE_SLUG_TAKEN',
        'That make slug is already in use',
        'slug',
      );
    }
  }

  async createVehicleModel(input: {
    makeId: string;
    categoryId?: string | null;
    slug: string;
    name: string;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      if (input.categoryId) {
        await lockForShare(tx, 'category', [input.categoryId]);
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError(
            'CATEGORY_NOT_FOUND',
            'Vehicle category not found',
            'categoryId',
          );
        }
      }

      await lockForShare(tx, 'make', [input.makeId]);
      const make = await tx.vehicleMake.findUnique({
        where: { id: input.makeId },
        select: { id: true },
      });
      if (!make) {
        throw new TaxonomyValidationError('MAKE_NOT_FOUND', 'Vehicle make not found', 'makeId');
      }

      try {
        return await tx.vehicleModel.create({
          data: {
            makeId: input.makeId,
            categoryId: input.categoryId ?? null,
            slug: input.slug,
            name: input.name,
            isActive: input.isActive ?? true,
          },
          select: {
            id: true,
            makeId: true,
            categoryId: true,
            slug: true,
            name: true,
            isActive: true,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'MODEL_SLUG_TAKEN',
          'That model slug is already in use for this make',
          'slug',
        );
      }
    });
  }

  async createVehicleBodyType(input: {
    slug: string;
    name: string;
    categoryId?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      if (input.categoryId) {
        await lockForShare(tx, 'category', [input.categoryId]);
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError(
            'CATEGORY_NOT_FOUND',
            'Vehicle category not found',
            'categoryId',
          );
        }
      }

      try {
        return await tx.vehicleBodyType.create({
          data: {
            slug: input.slug,
            name: input.name,
            categoryId: input.categoryId ?? null,
            sortOrder: input.sortOrder ?? 0,
            isActive: input.isActive ?? true,
          },
          select: {
            id: true,
            categoryId: true,
            slug: true,
            name: true,
            sortOrder: true,
            isActive: true,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'BODY_TYPE_SLUG_TAKEN',
          'That body type slug is already in use',
          'slug',
        );
      }
    });
  }

  async createVehicleAttributeDefinition(input: {
    key: string;
    label: string;
    dataType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'ENUM';
    categoryId?: string | null;
    unit?: string | null;
    isFilterable?: boolean;
    sortOrder?: number;
    isActive?: boolean;
    options?: Array<{ value: string; label: string; sortOrder?: number }>;
  }) {
    return this.prisma.$transaction(async (tx) => {
      if (input.categoryId) {
        await lockForShare(tx, 'category', [input.categoryId]);
        const category = await tx.vehicleCategory.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new TaxonomyValidationError(
            'CATEGORY_NOT_FOUND',
            'Vehicle category not found',
            'categoryId',
          );
        }
      }

      const options = input.options ?? [];
      if (options.length > 0 && input.dataType !== 'ENUM') {
        throw new TaxonomyValidationError(
          'ATTRIBUTE_TYPE_MISMATCH',
          'Options are only allowed for ENUM attributes',
          'options',
        );
      }

      // A duplicate inside the payload is an option-value conflict, not a key
      // conflict; catch it before the database reports the nested unique index.
      const seenValues = new Set<string>();
      for (const option of options) {
        if (seenValues.has(option.value)) {
          throw new TaxonomyConflictError(
            'ATTRIBUTE_OPTION_TAKEN',
            'That option value already exists for this attribute',
            'value',
          );
        }
        seenValues.add(option.value);
      }

      try {
        return await tx.vehicleAttributeDefinition.create({
          data: {
            key: input.key,
            label: input.label,
            dataType: input.dataType,
            categoryId: input.categoryId ?? null,
            unit: input.unit ?? null,
            isFilterable: input.isFilterable ?? false,
            sortOrder: input.sortOrder ?? 0,
            isActive: input.isActive ?? true,
            ...(options.length > 0
              ? {
                  options: {
                    create: options.map((option, index) => ({
                      value: option.value,
                      label: option.label,
                      sortOrder: option.sortOrder ?? index,
                    })),
                  },
                }
              : {}),
          },
          select: {
            id: true,
            key: true,
            label: true,
            dataType: true,
            unit: true,
            categoryId: true,
            isFilterable: true,
            sortOrder: true,
            isActive: true,
            options: {
              orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
              select: { id: true, attributeId: true, value: true, label: true, sortOrder: true },
            },
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const target = error.meta?.target;
          const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
          if (fields.includes('value')) {
            throw new TaxonomyConflictError(
              'ATTRIBUTE_OPTION_TAKEN',
              'That option value already exists for this attribute',
              'value',
            );
          }
        }
        translateUniqueViolation(
          error,
          'ATTRIBUTE_KEY_TAKEN',
          'That attribute key is already in use',
          'key',
        );
      }
    });
  }

  async createVehicleAttributeOption(input: {
    attributeId: string;
    value: string;
    label: string;
    sortOrder?: number;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForShare(tx, 'attributeDefinition', [input.attributeId]);
      const definition = await tx.vehicleAttributeDefinition.findUnique({
        where: { id: input.attributeId },
        select: { id: true, dataType: true },
      });
      if (!definition) {
        throw new TaxonomyNotFoundError('VehicleAttributeDefinition');
      }
      if (definition.dataType !== 'ENUM') {
        throw new TaxonomyValidationError(
          'ATTRIBUTE_TYPE_MISMATCH',
          'Options are only allowed for ENUM attributes',
          'attributeId',
        );
      }

      try {
        return await tx.vehicleAttributeOption.create({
          data: {
            attributeId: input.attributeId,
            value: input.value,
            label: input.label,
            sortOrder: input.sortOrder ?? 0,
          },
          select: {
            id: true,
            attributeId: true,
            value: true,
            label: true,
            sortOrder: true,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'ATTRIBUTE_OPTION_TAKEN',
          'That option value already exists for this attribute',
          'value',
        );
      }
    });
  }

  /**
   * Category slug is frozen once a listing references the category.
   * Child rows reference it by id, so renaming the slug never breaks them.
   */
  async updateVehicleCategory(input: {
    id: string;
    slug?: string;
    name?: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await lockForUpdate(tx, 'category', input.id);
      const current = await tx.vehicleCategory.findUnique({
        where: { id: input.id },
        select: { id: true, slug: true },
      });
      if (!current) throw new TaxonomyNotFoundError('VehicleCategory');

      if (input.slug !== undefined && input.slug !== current.slug) {
        const references = await tx.listing.count({ where: { categoryId: input.id } });
        if (references > 0) {
          throw new TaxonomyParentImmutableError('VehicleCategory.slug', references);
        }
      }

      try {
        return await tx.vehicleCategory.update({
          where: { id: input.id },
          data: {
            slug: input.slug,
            name: input.name,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
          select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'CATEGORY_SLUG_TAKEN',
          'That category slug is already in use',
          'slug',
        );
      }
    });
  }

  /**
   * An option value is a natural key stored inside `Listing.attributes`, so it
   * is frozen once any listing references the parent attribute key.
   */
  async updateVehicleAttributeOption(input: {
    /** Parent attribute named by the route; the option must belong to it. */
    attributeId: string;
    id: string;
    value?: string;
    label?: string;
    sortOrder?: number;
  }) {
    return this.prisma.$transaction(async (tx) => {
      // First read only locates the parent. It is not used for validation:
      // every decision below is taken after both `FOR UPDATE` locks are held.
      const located = await tx.vehicleAttributeOption.findUnique({
        where: { id: input.id },
        select: { attributeId: true },
      });
      if (!located || located.attributeId !== input.attributeId) {
        throw new TaxonomyNotFoundError('VehicleAttributeOption');
      }

      // Parent before child, matching LOCK_SEQUENCE. Holding the definition
      // `FOR UPDATE` also blocks listing writes, which share-lock it while they
      // validate the option values they are about to store.
      await lockForUpdate(tx, 'attributeDefinition', input.attributeId);
      const definition = await tx.vehicleAttributeDefinition.findUnique({
        where: { id: input.attributeId },
        select: { id: true, key: true },
      });
      if (!definition) throw new TaxonomyNotFoundError('VehicleAttributeDefinition');

      await lockForUpdate(tx, 'attributeOption', input.id);
      const current = await tx.vehicleAttributeOption.findUnique({
        where: { id: input.id },
        select: { id: true, attributeId: true, value: true },
      });
      if (!current || current.attributeId !== input.attributeId) {
        throw new TaxonomyNotFoundError('VehicleAttributeOption');
      }

      if (input.value !== undefined && input.value !== current.value) {
        const references = await countListingsUsingAttribute(tx, definition.key);
        if (references > 0) {
          throw new TaxonomyParentImmutableError('VehicleAttributeOption.value', references);
        }
      }

      try {
        return await tx.vehicleAttributeOption.update({
          where: { id: input.id },
          data: { value: input.value, label: input.label, sortOrder: input.sortOrder },
          select: {
            id: true,
            attributeId: true,
            value: true,
            label: true,
            sortOrder: true,
          },
        });
      } catch (error) {
        translateUniqueViolation(
          error,
          'ATTRIBUTE_OPTION_TAKEN',
          'That option value already exists for this attribute',
          'value',
        );
      }
    });
  }

  // -------------------------------------------------------------------------
  // Picker queries — inactive rows are hidden, existing listings are untouched
  // -------------------------------------------------------------------------

  listPickerCategories() {
    return this.prisma.vehicleCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, slug: true, name: true, sortOrder: true },
    });
  }

  /** Active types of an active category; a retired parent exposes no children. */
  listPickerTypes(categoryId: string) {
    return this.prisma.vehicleType.findMany({
      where: { categoryId, isActive: true, category: { isActive: true } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, slug: true, name: true, sortOrder: true },
    });
  }

  listPickerMakes() {
    return this.prisma.vehicleMake.findMany({
      where: { isActive: true },
      orderBy: [{ name: 'asc' }],
      select: { id: true, slug: true, name: true },
    });
  }

  /** Active models of an active make; a retired make exposes no children. */
  listPickerModels(makeId: string) {
    return this.prisma.vehicleModel.findMany({
      where: { makeId, isActive: true, make: { isActive: true } },
      orderBy: [{ name: 'asc' }],
      select: { id: true, slug: true, name: true, categoryId: true },
    });
  }

  /**
   * Active body types for a category: its own rows only while that category is
   * active, plus global rows, which do not belong to any category.
   */
  listPickerBodyTypes(categoryId: string) {
    return this.prisma.vehicleBodyType.findMany({
      where: {
        isActive: true,
        OR: [{ categoryId: null }, { categoryId, category: { isActive: true } }],
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, slug: true, name: true, sortOrder: true },
    });
  }

  /**
   * Active attribute definitions (with their allowed options) for the public
   * picker.
   *
   * With a category, both category-specific and global definitions are
   * returned — the same rule `assertListingTaxonomy` applies. Without one, the
   * caller gets the whole active catalog. Audit columns and the activation flag
   * are not selected: every row here is active and public.
   */
  listPickerAttributes(categoryId: string | null) {
    return this.prisma.vehicleAttributeDefinition.findMany({
      // With a category, only its own rows while it is active plus global rows.
      // Without one, the whole active catalog is preserved as before.
      where: {
        isActive: true,
        ...(categoryId
          ? { OR: [{ categoryId: null }, { categoryId, category: { isActive: true } }] }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      select: {
        id: true,
        key: true,
        label: true,
        dataType: true,
        unit: true,
        isFilterable: true,
        sortOrder: true,
        options: {
          orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
          select: { value: true, label: true, sortOrder: true },
        },
      },
    });
  }

  // -------------------------------------------------------------------------
  // ADMIN reads — every row, including retired (inactive) ones
  // -------------------------------------------------------------------------
  //
  // The public pickers above intentionally hide inactive rows. The admin panel
  // must still see and reactivate them, so these projections include the flags
  // and stable identifiers the management endpoints accept back. They are
  // read-only; every write still goes through the guarded methods above.

  listAdminCategories() {
    return this.prisma.vehicleCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
  }

  listAdminTypes(categoryId: string | null) {
    return this.prisma.vehicleType.findMany({
      where: categoryId ? { categoryId } : {},
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        categoryId: true,
        slug: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
  }

  listAdminMakes() {
    return this.prisma.vehicleMake.findMany({
      orderBy: [{ name: 'asc' }],
      select: { id: true, slug: true, name: true, isActive: true },
    });
  }

  listAdminModels(makeId: string | null) {
    return this.prisma.vehicleModel.findMany({
      where: makeId ? { makeId } : {},
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        makeId: true,
        categoryId: true,
        slug: true,
        name: true,
        isActive: true,
      },
    });
  }

  listAdminBodyTypes(categoryId: string | null) {
    return this.prisma.vehicleBodyType.findMany({
      where: categoryId ? { categoryId } : {},
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        categoryId: true,
        slug: true,
        name: true,
        sortOrder: true,
        isActive: true,
      },
    });
  }

  listAdminAttributes(categoryId: string | null) {
    return this.prisma.vehicleAttributeDefinition.findMany({
      where: categoryId ? { categoryId } : {},
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      select: {
        id: true,
        key: true,
        label: true,
        dataType: true,
        unit: true,
        categoryId: true,
        isFilterable: true,
        sortOrder: true,
        isActive: true,
        options: {
          orderBy: [{ sortOrder: 'asc' }, { value: 'asc' }],
          select: {
            id: true,
            attributeId: true,
            value: true,
            label: true,
            sortOrder: true,
          },
        },
      },
    });
  }
}

/** `FOR SHARE` on a set of row ids, always in id order (deadlock avoidance). */
async function lockForShare(
  tx: Prisma.TransactionClient,
  entity: LockableEntity,
  ids: string[],
): Promise<void> {
  const unique = [...new Set(ids)].sort();
  if (unique.length === 0) return;

  const placeholders = unique.map((_, index) => `$${index + 1}::uuid`).join(', ');
  await tx.$queryRawUnsafe(
    `SELECT "id" FROM "${TABLE_NAME[entity]}" WHERE "id" IN (${placeholders}) ORDER BY "id" FOR SHARE`,
    ...unique,
  );
}

/** `FOR UPDATE` on a single row: blocks concurrent listing writes that hold FOR SHARE. */
async function lockForUpdate(
  tx: Prisma.TransactionClient,
  entity: LockableEntity,
  id: string,
): Promise<void> {
  await tx.$queryRawUnsafe(
    `SELECT "id" FROM "${TABLE_NAME[entity]}" WHERE "id" = $1::uuid FOR UPDATE`,
    id,
  );
}

async function countListingsUsingAttribute(
  tx: Prisma.TransactionClient,
  key: string,
): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*)::bigint AS "count" FROM "Listing" WHERE "attributes" ? ${key}
  `;
  return Number(rows[0]?.count ?? 0n);
}

function assertActive(
  isActive: boolean,
  allowInactive: ReadonlySet<string>,
  id: string,
  code:
    | 'CATEGORY_INACTIVE'
    | 'TYPE_INACTIVE'
    | 'MAKE_INACTIVE'
    | 'MODEL_INACTIVE'
    | 'BODY_TYPE_INACTIVE'
    | 'ATTRIBUTE_INACTIVE',
  field: string,
): void {
  if (isActive || allowInactive.has(id)) return;

  throw new TaxonomyValidationError(
    code,
    'The selected taxonomy entry is no longer available for new listings',
    field,
  );
}

/** Compares two JSON attribute values by value, not by reference. */
function sameJsonValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

function assertAttributeValue(
  key: string,
  definition: {
    dataType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'ENUM';
    options: Array<{ value: string }>;
  },
  value: unknown,
): void {
  const field = `attributes.${key}`;
  const mismatch = () =>
    new TaxonomyValidationError(
      'ATTRIBUTE_TYPE_MISMATCH',
      `Attribute "${key}" does not match its declared ${definition.dataType} type`,
      field,
    );

  switch (definition.dataType) {
    case 'STRING':
      if (
        typeof value !== 'string' ||
        Array.from(value).length > ATTRIBUTE_STRING_MAX_CODE_POINTS
      ) {
        throw mismatch();
      }
      return;
    case 'NUMBER':
      if (typeof value !== 'number' || !Number.isFinite(value)) throw mismatch();
      return;
    case 'BOOLEAN':
      if (typeof value !== 'boolean') throw mismatch();
      return;
    case 'ENUM':
      if (
        typeof value !== 'string' ||
        !definition.options.some((option) => option.value === value)
      ) {
        throw new TaxonomyValidationError(
          'ATTRIBUTE_VALUE_NOT_ALLOWED',
          `"${String(value)}" is not an allowed value for attribute "${key}"`,
          field,
        );
      }
      return;
    default:
      throw mismatch();
  }
}

/**
 * Turns the database's unique-index violation into a stable domain conflict.
 * Anything else is rethrown unchanged so unexpected failures still surface as 500s.
 */
function translateUniqueViolation(
  error: unknown,
  code: TaxonomyConflictCode,
  message: string,
  field: string,
): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new TaxonomyConflictError(code, message, field);
  }
  throw error;
}

/** Exported for tests that need to assert the documented lock order. */
export const TAXONOMY_LOCK_SEQUENCE = LOCK_SEQUENCE;
