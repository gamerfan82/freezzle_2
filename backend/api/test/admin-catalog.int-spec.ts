import { randomUUID } from 'node:crypto';

import { PrismaService } from '../src/database/prisma.service';
import { LocationService } from '../src/marketplace/locations/location.service';
import { ListingService } from '../src/marketplace/listings/listing.service';
import {
  LocationParentImmutableError,
  TaxonomyConflictError,
  TaxonomyParentImmutableError,
} from '../src/marketplace/marketplace.errors';
import { TaxonomyService } from '../src/marketplace/taxonomy/taxonomy.service';
import { deferred, MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';

/**
 * Admin taxonomy/location writes against the real test database.
 *
 * Covers the guarantees that only a real database can prove: concurrent
 * natural-key creation, row locks, freeze-after-reference and deactivation
 * behaviour. Every row is created by a fixture and removed afterwards.
 */

const prisma = new PrismaService();
const taxonomy = new TaxonomyService(prisma);
const locations = new LocationService(prisma);
const listings = new ListingService(prisma, taxonomy, locations);

let fixtures: MarketplaceFixtures;
let sellerId: string;
let set: TaxonomySet;
let place: Awaited<ReturnType<MarketplaceFixtures['location']>>;

jest.setTimeout(60_000);

const suffix = (): string => randomUUID().slice(0, 8);

function draftInput(overrides: Record<string, unknown> = {}) {
  return {
    sellerId,
    slug: `catalog-it-${randomUUID()}`,
    title: 'پژو 206',
    description: 'توضیحات',
    condition: 'USED' as const,
    categoryId: set.category.id,
    typeId: set.type.id,
    makeId: set.make.id,
    modelId: set.model.id,
    bodyTypeId: set.bodyType.id,
    year: 1402,
    cityId: place.city.id,
    freeZoneId: place.freeZone.id,
    priceAtomicUnits: 12_500_000n,
    priceCurrency: 'TOMAN' as const,
    ...overrides,
  };
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  fixtures = new MarketplaceFixtures(prisma);
  sellerId = await fixtures.user();
  set = await fixtures.taxonomy();
  place = await fixtures.location();
});

afterEach(async () => {
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('concurrent natural-key creation', () => {
  it('creates exactly one category when the same slug races', async () => {
    const slug = `race-category-${suffix()}`;

    const results = await Promise.allSettled([
      taxonomy.createVehicleCategory({ slug, name: 'First' }),
      taxonomy.createVehicleCategory({ slug, name: 'Second' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.status === 'rejected' ? rejected[0].reason : null).toBeInstanceOf(
      TaxonomyConflictError,
    );

    for (const result of fulfilled) {
      if (result.status === 'fulfilled') fixtures.categoryIds.push(result.value.id);
    }
    expect(await prisma.vehicleCategory.count({ where: { slug } })).toBe(1);
  });

  it('creates exactly one make when the same slug races', async () => {
    const slug = `race-make-${suffix()}`;

    const results = await Promise.allSettled([
      taxonomy.createVehicleMake({ slug, name: 'First' }),
      taxonomy.createVehicleMake({ slug, name: 'Second' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);

    for (const result of fulfilled) {
      if (result.status === 'fulfilled') fixtures.makeIds.push(result.value.id);
    }
    expect(await prisma.vehicleMake.count({ where: { slug } })).toBe(1);
  });

  it('creates exactly one city when the same slug races inside a province', async () => {
    const slug = `race-city-${suffix()}`;

    const results = await Promise.allSettled([
      locations.createCity({ provinceId: place.province.id, slug, name: 'First' }),
      locations.createCity({ provinceId: place.province.id, slug, name: 'Second' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);

    for (const result of fulfilled) {
      if (result.status === 'fulfilled') fixtures.cityIds.push(result.value.id);
    }
    expect(await prisma.city.count({ where: { provinceId: place.province.id, slug } })).toBe(1);
  });

  it('creates exactly one ENUM option when the same value races', async () => {
    const results = await Promise.allSettled([
      taxonomy.createVehicleAttributeOption({
        attributeId: set.attributeId,
        value: 'maybe',
        label: 'Maybe',
      }),
      taxonomy.createVehicleAttributeOption({
        attributeId: set.attributeId,
        value: 'maybe',
        label: 'Maybe again',
      }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(
      await prisma.vehicleAttributeOption.count({
        where: { attributeId: set.attributeId, value: 'maybe' },
      }),
    ).toBe(1);
  });
});

describe('freeze rules after a listing references the row', () => {
  async function referencedListing(overrides: Record<string, unknown> = {}) {
    const listing = await listings.createDraft(
      draftInput({
        attributes: { [set.attributeKey]: 'yes' },
        ...overrides,
      }),
    );
    fixtures.listingIds.push(listing.id);
    return listing;
  }

  it('freezes the category, make and type slugs', async () => {
    await referencedListing();

    await expect(
      taxonomy.updateVehicleCategory({ id: set.category.id, slug: `${set.category.slug}-x` }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);

    await expect(
      taxonomy.updateVehicleMake({ id: set.make.id, slug: `${set.make.slug}-x` }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);

    await expect(
      taxonomy.updateVehicleType({ id: set.type.id, slug: `${set.type.slug}-x` }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('freezes the referenced attribute option value', async () => {
    const option = await prisma.vehicleAttributeOption.findFirstOrThrow({
      where: { attributeId: set.attributeId, value: 'yes' },
      select: { id: true },
    });
    await referencedListing();

    await expect(
      taxonomy.updateVehicleAttributeOption({
        attributeId: set.attributeId,
        id: option.id,
        value: 'yep',
      }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);

    const row = await prisma.vehicleAttributeOption.findUniqueOrThrow({ where: { id: option.id } });
    expect(row.value).toBe('yes');
  });

  it('freezes the province, city and free-zone slugs', async () => {
    await referencedListing();

    await expect(
      locations.updateProvince({
        id: place.province.id,
        slug: `${place.province.slug}-x`,
      }),
    ).rejects.toBeInstanceOf(LocationParentImmutableError);

    await expect(
      locations.updateCity({ id: place.city.id, slug: `${place.city.slug}-x` }),
    ).rejects.toBeInstanceOf(LocationParentImmutableError);

    await expect(
      locations.updateFreeZone({
        id: place.freeZone.id,
        slug: `${place.freeZone.slug}-x`,
      }),
    ).rejects.toBeInstanceOf(LocationParentImmutableError);
  });

  it('allows cosmetic updates and deactivation of referenced rows', async () => {
    await referencedListing();

    const renamed = await taxonomy.updateVehicleMake({ id: set.make.id, name: 'Renamed make' });
    expect(renamed.name).toBe('Renamed make');

    const retired = await taxonomy.updateVehicleMake({ id: set.make.id, isActive: false });
    expect(retired.isActive).toBe(false);

    const city = await locations.updateCity({ id: place.city.id, isActive: false });
    expect(city.isActive).toBe(false);
  });
});

describe('deactivation and public pickers', () => {
  it('hides deactivated rows from public pickers while the listing stays valid', async () => {
    const listing = await listings.createDraft(draftInput());
    fixtures.listingIds.push(listing.id);

    await taxonomy.updateVehicleBodyType({ id: set.bodyType.id, isActive: false });
    await taxonomy.updateVehicleType({ id: set.type.id, isActive: false });
    await taxonomy.updateVehicleAttributeDefinition({
      id: set.attributeId,
      isActive: false,
    });
    await locations.updateCity({ id: place.city.id, isActive: false });
    await locations.updateFreeZone({ id: place.freeZone.id, isActive: false });

    const bodyTypes = await taxonomy.listPickerBodyTypes(set.category.id);
    const types = await taxonomy.listPickerTypes(set.category.id);
    const attributes = await taxonomy.listPickerAttributes(set.category.id);
    const cities = await locations.listCities(place.province.id);
    const zones = await locations.listFreeZones();

    expect(bodyTypes.map((row) => row.id)).not.toContain(set.bodyType.id);
    expect(types.map((row) => row.id)).not.toContain(set.type.id);
    expect(attributes.map((row) => row.id)).not.toContain(set.attributeId);
    expect(cities.map((row) => row.id)).not.toContain(place.city.id);
    expect(zones.map((row) => row.id)).not.toContain(place.freeZone.id);

    // Existing inventory remains readable and editable; only new selections are blocked.
    const updated = await listings.updateCommercial(listing.id, sellerId, {
      priceAtomicUnits: 11_000_000n,
    });
    expect(updated.priceAtomicUnits).toBe(11_000_000n);
  });

  it('still exposes active rows after a deactivated sibling exists', async () => {
    await locations.updateCity({ id: place.city.id, isActive: false });

    const cities = await locations.listCities(place.province.id);
    expect(cities).toEqual([]);
    const provinces = await locations.listProvinces();
    expect(provinces.map((row) => row.id)).toContain(place.province.id);
    const zones = await locations.listFreeZones();
    expect(zones.map((row) => row.id)).toContain(place.freeZone.id);
  });
});

describe('location selection on listing creation', () => {
  it('accepts active locations and omitted locations', async () => {
    const withLocations = await listings.createDraft(draftInput());
    fixtures.listingIds.push(withLocations.id);
    expect(withLocations.cityId).toBe(place.city.id);
    expect(withLocations.freeZoneId).toBe(place.freeZone.id);

    const withoutLocations = await listings.createDraft(
      draftInput({ cityId: null, freeZoneId: null }),
    );
    fixtures.listingIds.push(withoutLocations.id);
    expect(withoutLocations.cityId).toBeNull();
    expect(withoutLocations.freeZoneId).toBeNull();
  });

  it('rejects inactive and unknown locations with stable codes', async () => {
    await locations.updateCity({ id: place.city.id, isActive: false });
    await expect(listings.createDraft(draftInput())).rejects.toMatchObject({
      code: 'CITY_INACTIVE',
      field: 'cityId',
    });

    await expect(listings.createDraft(draftInput({ cityId: randomUUID() }))).rejects.toMatchObject({
      code: 'CITY_NOT_FOUND',
      field: 'cityId',
    });

    await locations.updateFreeZone({ id: place.freeZone.id, isActive: false });
    await expect(listings.createDraft(draftInput({ cityId: null }))).rejects.toMatchObject({
      code: 'FREE_ZONE_INACTIVE',
      field: 'freeZoneId',
    });

    await expect(
      listings.createDraft(draftInput({ cityId: null, freeZoneId: randomUUID() })),
    ).rejects.toMatchObject({ code: 'FREE_ZONE_NOT_FOUND', field: 'freeZoneId' });
  });

  it('keeps an existing listing readable and editable after its city is deactivated', async () => {
    const listing = await listings.createDraft(draftInput());
    fixtures.listingIds.push(listing.id);

    await locations.updateCity({ id: place.city.id, isActive: false });

    const updated = await listings.updateContent(listing.id, sellerId, {
      description: 'توضیحات تازه',
    });
    expect(updated.cityId).toBe(place.city.id);

    const stored = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      select: { cityId: true, deletedAt: true },
    });
    expect(stored).toEqual({ cityId: place.city.id, deletedAt: null });
  });

  it('cannot be bypassed by a concurrent city deactivation', async () => {
    const locked = deferred<void>();
    const release = deferred<void>();

    const deactivation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "City" WHERE "id" = ${place.city.id}::uuid FOR UPDATE`;
      locked.resolve();
      await release.promise;

      return tx.city.update({ where: { id: place.city.id }, data: { isActive: false } });
    });

    await locked.promise;

    const create = listings.createDraft(draftInput());

    release.resolve();
    await deactivation;

    // The creation waits for the deactivation's row lock, re-reads the city and
    // refuses to store an inactive reference.
    await expect(create).rejects.toMatchObject({ code: 'CITY_INACTIVE', field: 'cityId' });
    expect(
      await prisma.listing.count({
        where: { sellerId, city: { isActive: false } },
      }),
    ).toBe(0);
  });
});
