import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import {
  TaxonomyConflictError,
  TaxonomyNotFoundError,
  TaxonomyParentImmutableError,
  TaxonomyValidationError,
} from '../marketplace.errors';
import { TaxonomyService } from './taxonomy.service';

/**
 * Unit tests for the admin-facing creation rules added in P4-04.3.
 *
 * The stub Prisma client lets each test assert the service's own decisions:
 * parent validation, the documented lock call, conflict translation and the
 * freeze rules that protect existing listings.
 */

function uniqueViolation(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: ['slug'] },
  });
}

function createPrismaStub() {
  const tx = {
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
    $queryRaw: jest.fn().mockResolvedValue([]),
    vehicleCategory: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    vehicleType: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    vehicleMake: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    vehicleModel: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    vehicleBodyType: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    vehicleAttributeDefinition: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    vehicleAttributeOption: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    listing: { count: jest.fn() },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };

  return { prisma: prisma as unknown as PrismaService, tx };
}

describe('TaxonomyService admin writes (unit)', () => {
  describe('categories', () => {
    it('creates with documented defaults and returns the narrow projection', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.create.mockResolvedValue({ id: 'c1', slug: 'sedan' });
      const service = new TaxonomyService(prisma);

      await service.createVehicleCategory({ slug: 'sedan', name: 'سواری' });

      expect(tx.vehicleCategory.create).toHaveBeenCalledWith({
        data: { slug: 'sedan', name: 'سواری', sortOrder: 0, isActive: true },
        select: { id: true, slug: true, name: true, sortOrder: true, isActive: true },
      });
    });

    it('translates a duplicate slug into CATEGORY_SLUG_TAKEN', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.create.mockRejectedValue(uniqueViolation());
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleCategory({ slug: 'sedan', name: 'سواری' }),
      ).rejects.toBeInstanceOf(TaxonomyConflictError);
    });

    it('freezes the slug once a listing references the category', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.findUnique.mockResolvedValue({ id: 'c1', slug: 'sedan' });
      tx.listing.count.mockResolvedValue(4);
      const service = new TaxonomyService(prisma);

      await expect(
        service.updateVehicleCategory({ id: 'c1', slug: 'sedan-new' }),
      ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
      expect(tx.vehicleCategory.update).not.toHaveBeenCalled();
    });

    it('allows a slug change while nothing references the category', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.findUnique.mockResolvedValue({ id: 'c1', slug: 'sedan' });
      tx.listing.count.mockResolvedValue(0);
      tx.vehicleCategory.update.mockResolvedValue({ id: 'c1', slug: 'sedan-new' });
      const service = new TaxonomyService(prisma);

      await service.updateVehicleCategory({ id: 'c1', slug: 'sedan-new' });

      expect(tx.vehicleCategory.update).toHaveBeenCalled();
    });
  });

  describe('types', () => {
    it('requires an existing parent category and share-locks it first', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.findUnique.mockResolvedValue(null);
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleType({ categoryId: 'missing', slug: 'sedan', name: 'سواری' }),
      ).rejects.toMatchObject({ code: 'CATEGORY_NOT_FOUND' });
      expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('FROM "VehicleCategory"'),
        'missing',
      );
      expect(tx.vehicleType.create).not.toHaveBeenCalled();
    });

    it('translates a duplicate per-category slug', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleCategory.findUnique.mockResolvedValue({ id: 'c1' });
      tx.vehicleType.create.mockRejectedValue(uniqueViolation());
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleType({ categoryId: 'c1', slug: 'sedan', name: 'سواری' }),
      ).rejects.toMatchObject({ code: 'TYPE_SLUG_TAKEN' });
    });
  });

  describe('makes and models', () => {
    it('rejects a model whose make does not exist', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleMake.findUnique.mockResolvedValue(null);
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleModel({ makeId: 'missing', slug: 'camry', name: 'کمری' }),
      ).rejects.toMatchObject({ code: 'MAKE_NOT_FOUND' });
      expect(tx.vehicleModel.create).not.toHaveBeenCalled();
    });

    it('freezes a make slug once listings reference it', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleMake.findUnique.mockResolvedValue({ id: 'm1', slug: 'toyota' });
      tx.listing.count.mockResolvedValue(1);
      const service = new TaxonomyService(prisma);

      await expect(
        service.updateVehicleMake({ id: 'm1', slug: 'toyota-new' }),
      ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
    });

    it('allows renaming a referenced make', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleMake.findUnique.mockResolvedValue({ id: 'm1', slug: 'toyota' });
      tx.vehicleMake.update.mockResolvedValue({ id: 'm1', name: 'تویوتا' });
      const service = new TaxonomyService(prisma);

      await service.updateVehicleMake({ id: 'm1', name: 'تویوتا' });

      expect(tx.listing.count).not.toHaveBeenCalled();
      expect(tx.vehicleMake.update).toHaveBeenCalled();
    });
  });

  describe('attributes', () => {
    it('rejects options on a non-ENUM definition', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleAttributeDefinition({
          key: 'seats',
          label: 'صندلی',
          dataType: 'NUMBER',
          options: [{ value: 'yes', label: 'بله' }],
        }),
      ).rejects.toMatchObject({ code: 'ATTRIBUTE_TYPE_MISMATCH' });
      expect(tx.vehicleAttributeDefinition.create).not.toHaveBeenCalled();
    });

    it('translates a duplicate key', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeDefinition.create.mockRejectedValue(uniqueViolation());
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleAttributeDefinition({
          key: 'color_family',
          label: 'خانواده رنگ',
          dataType: 'ENUM',
          options: [{ value: 'white', label: 'سفید' }],
        }),
      ).rejects.toMatchObject({ code: 'ATTRIBUTE_KEY_TAKEN' });
    });

    it('refuses an option for a missing definition', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeDefinition.findUnique.mockResolvedValue(null);
      const service = new TaxonomyService(prisma);

      await expect(
        service.createVehicleAttributeOption({
          attributeId: 'missing',
          value: 'white',
          label: 'سفید',
        }),
      ).rejects.toBeInstanceOf(TaxonomyNotFoundError);
    });

    it('freezes an option value once a listing stores the attribute key', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeOption.findUnique
        .mockResolvedValueOnce({ attributeId: 'a1' })
        .mockResolvedValueOnce({ id: 'o1', attributeId: 'a1', value: 'yes' });
      tx.vehicleAttributeDefinition.findUnique.mockResolvedValue({
        id: 'a1',
        key: 'color_family',
      });
      tx.$queryRaw.mockResolvedValue([{ count: 2n }]);
      const service = new TaxonomyService(prisma);

      await expect(
        service.updateVehicleAttributeOption({ attributeId: 'a1', id: 'o1', value: 'no' }),
      ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
      expect(tx.vehicleAttributeOption.update).not.toHaveBeenCalled();
    });

    it('allows a label change on a referenced option', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeOption.findUnique
        .mockResolvedValueOnce({ attributeId: 'a1' })
        .mockResolvedValueOnce({ id: 'o1', attributeId: 'a1', value: 'yes' });
      tx.vehicleAttributeDefinition.findUnique.mockResolvedValue({
        id: 'a1',
        key: 'color_family',
      });
      tx.vehicleAttributeOption.update.mockResolvedValue({ id: 'o1', label: 'بله' });
      const service = new TaxonomyService(prisma);

      await service.updateVehicleAttributeOption({ attributeId: 'a1', id: 'o1', label: 'بله' });

      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.vehicleAttributeOption.update).toHaveBeenCalled();
    });

    it('refuses an option that does not belong to the parent named by the route', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeOption.findUnique.mockResolvedValue({ attributeId: 'other-attribute' });
      const service = new TaxonomyService(prisma);

      await expect(
        service.updateVehicleAttributeOption({ attributeId: 'a1', id: 'o1', label: 'x' }),
      ).rejects.toBeInstanceOf(TaxonomyNotFoundError);
      expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
      expect(tx.vehicleAttributeOption.update).not.toHaveBeenCalled();
    });

    it('locks the parent definition before the option', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.vehicleAttributeOption.findUnique
        .mockResolvedValueOnce({ attributeId: 'a1' })
        .mockResolvedValueOnce({ id: 'o1', attributeId: 'a1', value: 'yes' });
      tx.vehicleAttributeDefinition.findUnique.mockResolvedValue({
        id: 'a1',
        key: 'color_family',
      });
      tx.vehicleAttributeOption.update.mockResolvedValue({ id: 'o1' });
      const service = new TaxonomyService(prisma);

      await service.updateVehicleAttributeOption({ attributeId: 'a1', id: 'o1', label: 'x' });

      const locks = tx.$queryRawUnsafe.mock.calls.map(([sql]) => String(sql));
      const definitionLock = locks.findIndex((sql) => sql.includes('"VehicleAttributeDefinition"'));
      const optionLock = locks.findIndex((sql) => sql.includes('"VehicleAttributeOption"'));
      expect(definitionLock).toBeGreaterThanOrEqual(0);
      expect(optionLock).toBeGreaterThan(definitionLock);
    });
  });

  it('rejects an unknown type on update', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.vehicleType.findUnique.mockResolvedValue(null);
    const service = new TaxonomyService(prisma);

    await expect(service.updateVehicleType({ id: 'missing', name: 'x' })).rejects.toBeInstanceOf(
      TaxonomyNotFoundError,
    );
  });

  it('keeps TaxonomyValidationError extensible for parent validation codes', () => {
    const error = new TaxonomyValidationError('TYPE_NOT_FOUND', 'missing', 'typeId');
    expect(error.code).toBe('TYPE_NOT_FOUND');
  });
});
