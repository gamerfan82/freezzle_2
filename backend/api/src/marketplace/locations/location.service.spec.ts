import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { LocationParentImmutableError } from '../marketplace.errors';
import { LocationService } from './location.service';

/**
 * Unit tests for the location catalog rules.
 *
 * The Prisma client is a focused stub: the point is the service's own
 * decisions (parent existence, freeze rules, conflict translation, public
 * filtering), not SQL.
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
    province: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    city: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
    },
    freeZone: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    listing: { count: jest.fn() },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };

  return { prisma: prisma as unknown as PrismaService, tx };
}

describe('LocationService (unit)', () => {
  it('lists only active cities, optionally scoped to a province', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.city.findMany.mockResolvedValue([{ id: 'c1' }]);
    const service = new LocationService(prisma);

    const items = await service.listCities('province-1');

    expect(items).toEqual([{ id: 'c1' }]);
    expect(tx.city.findMany).toHaveBeenCalledWith({
      where: { isActive: true, provinceId: 'province-1' },
      orderBy: [{ name: 'asc' }],
      select: { id: true, provinceId: true, slug: true, name: true },
    });
  });

  it('lists only active free zones and never filters provinces (no active column)', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.freeZone.findMany.mockResolvedValue([]);
    tx.province.findMany.mockResolvedValue([]);
    const service = new LocationService(prisma);

    await service.listFreeZones();
    await service.listProvinces();

    expect(tx.freeZone.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ name: 'asc' }],
      select: { id: true, slug: true, name: true },
    });
    expect(tx.province.findMany).toHaveBeenCalledWith({
      orderBy: [{ name: 'asc' }],
      select: { id: true, slug: true, name: true },
    });
  });

  it('share-locks and accepts active listing locations', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.city.findUnique.mockResolvedValue({ id: 'city-1', isActive: true });
    tx.freeZone.findUnique.mockResolvedValue({ id: 'zone-1', isActive: true });
    const service = new LocationService(prisma);

    await service.assertListingLocations(tx as never, {
      cityId: 'city-1',
      freeZoneId: 'zone-1',
    });

    const locks = tx.$queryRawUnsafe.mock.calls.map(([sql]) => String(sql));
    const cityLock = locks.findIndex((sql) => sql.includes('"City"'));
    const zoneLock = locks.findIndex((sql) => sql.includes('"FreeZone"'));
    expect(cityLock).toBeGreaterThanOrEqual(0);
    expect(zoneLock).toBeGreaterThan(cityLock);
  });

  it('rejects an inactive city and an unknown free zone for a new listing', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.city.findUnique.mockResolvedValue({ id: 'city-1', isActive: false });
    const service = new LocationService(prisma);

    await expect(
      service.assertListingLocations(tx as never, { cityId: 'city-1' }),
    ).rejects.toMatchObject({ code: 'CITY_INACTIVE', field: 'cityId' });

    tx.city.findUnique.mockResolvedValue({ id: 'city-1', isActive: true });
    tx.freeZone.findUnique.mockResolvedValue(null);

    await expect(
      service.assertListingLocations(tx as never, {
        cityId: 'city-1',
        freeZoneId: 'missing',
      }),
    ).rejects.toMatchObject({ code: 'FREE_ZONE_NOT_FOUND', field: 'freeZoneId' });
  });

  it('does not lock anything when no location is supplied', async () => {
    const { prisma, tx } = createPrismaStub();
    const service = new LocationService(prisma);

    await service.assertListingLocations(tx as never, {});

    expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('refuses to create a city without an existing province', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue(null);
    const service = new LocationService(prisma);

    await expect(
      service.createCity({ provinceId: 'missing', slug: 'qeshm', name: 'قشم' }),
    ).rejects.toMatchObject({ code: 'PROVINCE_NOT_FOUND' });
    expect(tx.city.create).not.toHaveBeenCalled();
  });

  it('share-locks the province before creating a city', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue({ id: 'province-1' });
    tx.city.create.mockResolvedValue({ id: 'city-1' });
    const service = new LocationService(prisma);

    await service.createCity({ provinceId: 'province-1', slug: 'qeshm', name: 'قشم' });

    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FROM "Province"'),
      'province-1',
    );
  });

  it('translates a duplicate city slug into a stable conflict error', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue({ id: 'province-1' });
    tx.city.create.mockRejectedValue(uniqueViolation());
    const service = new LocationService(prisma);

    await expect(
      service.createCity({ provinceId: 'province-1', slug: 'qeshm', name: 'قشم' }),
    ).rejects.toMatchObject({ name: 'LocationConflictError', code: 'CITY_SLUG_TAKEN' });
  });

  it('freezes a province slug once a city belongs to it', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue({ id: 'province-1', slug: 'hormozgan' });
    tx.city.count.mockResolvedValue(3);
    const service = new LocationService(prisma);

    await expect(
      service.updateProvince({ id: 'province-1', slug: 'hormozgan-new' }),
    ).rejects.toBeInstanceOf(LocationParentImmutableError);
    expect(tx.province.update).not.toHaveBeenCalled();
  });

  it('still allows renaming a province that has cities', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue({ id: 'province-1', slug: 'hormozgan' });
    tx.city.count.mockResolvedValue(1);
    tx.province.update.mockResolvedValue({ id: 'province-1', name: 'هرمزگان' });
    const service = new LocationService(prisma);

    await service.updateProvince({ id: 'province-1', name: 'هرمزگان' });

    expect(tx.province.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { slug: undefined, name: 'هرمزگان' },
      }),
    );
  });

  it('freezes a city province change once a listing references it', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.province.findUnique.mockResolvedValue({ id: 'province-2' });
    tx.city.findUnique.mockResolvedValue({
      id: 'city-1',
      slug: 'qeshm',
      provinceId: 'province-1',
    });
    tx.listing.count.mockResolvedValue(2);
    const service = new LocationService(prisma);

    await expect(
      service.updateCity({ id: 'city-1', provinceId: 'province-2' }),
    ).rejects.toMatchObject({ field: 'City.provinceId' });
  });

  it('deactivates a free zone without touching referenced listings', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.freeZone.findUnique.mockResolvedValue({ id: 'zone-1', slug: 'qeshm' });
    tx.freeZone.update.mockResolvedValue({ id: 'zone-1', isActive: false });
    const service = new LocationService(prisma);

    await service.updateFreeZone({ id: 'zone-1', isActive: false });

    expect(tx.listing.count).not.toHaveBeenCalled();
    expect(tx.freeZone.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { slug: undefined, name: undefined, isActive: false } }),
    );
  });

  it('freezes a free-zone slug once listings reference it', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.freeZone.findUnique.mockResolvedValue({ id: 'zone-1', slug: 'qeshm' });
    tx.listing.count.mockResolvedValue(1);
    const service = new LocationService(prisma);

    await expect(
      service.updateFreeZone({ id: 'zone-1', slug: 'qeshm-new' }),
    ).rejects.toBeInstanceOf(LocationParentImmutableError);
  });

  it('maps a duplicate free-zone slug on creation', async () => {
    const { prisma, tx } = createPrismaStub();
    tx.freeZone.create.mockRejectedValue(uniqueViolation());
    const service = new LocationService(prisma);

    await expect(service.createFreeZone({ slug: 'qeshm', name: 'قشم' })).rejects.toMatchObject({
      name: 'LocationConflictError',
      code: 'FREE_ZONE_SLUG_TAKEN',
    });
  });
});
