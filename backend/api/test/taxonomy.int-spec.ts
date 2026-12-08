import { randomUUID } from 'node:crypto';

import { PrismaService } from '../src/database/prisma.service';
import { LocationService } from '../src/marketplace/locations/location.service';
import { ListingService } from '../src/marketplace/listings/listing.service';
import { TaxonomyService } from '../src/marketplace/taxonomy/taxonomy.service';
import {
  TaxonomyParentImmutableError,
  TaxonomyValidationError,
} from '../src/marketplace/marketplace.errors';
import { MarketplaceFixtures, deferred, sleep, type TaxonomySet } from './marketplace.fixtures';

const prisma = new PrismaService();
const taxonomy = new TaxonomyService(prisma);
const locations = new LocationService(prisma);
const listingService = new ListingService(prisma, taxonomy, locations);

let fixtures: MarketplaceFixtures;
let sellerId: string;
let set: TaxonomySet;

jest.setTimeout(30_000);

function baseInput(overrides: Record<string, unknown> = {}) {
  return {
    sellerId,
    slug: `taxonomy-it-${randomUUID()}`,
    title: 'پژو 206',
    description: 'توضیحات',
    condition: 'USED' as const,
    categoryId: set.category.id,
    typeId: set.type.id,
    makeId: set.make.id,
    modelId: set.model.id,
    bodyTypeId: set.bodyType.id,
    year: 1402,
    priceCurrency: 'TOMAN' as const,
    priceAtomicUnits: 12_500_000n,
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
});

afterEach(async () => {
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('taxonomy validation on listing writes', () => {
  it('accepts a fully consistent taxonomy', async () => {
    const listing = await listingService.createDraft(baseInput());
    fixtures.listingIds.push(listing.id);

    expect(listing.categoryId).toBe(set.category.id);
    expect(listing.modelId).toBe(set.model.id);
    expect(listing.status).toBe('DRAFT');
  });

  it('rejects a type from another category', async () => {
    await expect(
      listingService.createDraft(
        baseInput({ categoryId: set.otherCategory.id, modelId: set.model.id }),
      ),
    ).rejects.toMatchObject({ code: 'TYPE_CATEGORY_MISMATCH' });
  });

  it('rejects a model from another make', async () => {
    const otherMake = await prisma.vehicleMake.create({
      data: { slug: `make-other-${randomUUID()}`, name: 'Other make' },
      select: { id: true },
    });
    fixtures.makeIds.push(otherMake.id);

    await expect(
      listingService.createDraft(baseInput({ makeId: otherMake.id })),
    ).rejects.toMatchObject({ code: 'MODEL_MAKE_MISMATCH' });
  });

  it('rejects a model scoped to another category', async () => {
    const scoped = await prisma.vehicleModel.create({
      data: {
        makeId: set.make.id,
        categoryId: set.otherCategory.id,
        slug: `model-scoped-${randomUUID()}`,
        name: 'Scoped model',
      },
      select: { id: true },
    });
    fixtures.modelIds.push(scoped.id);

    await expect(
      listingService.createDraft(baseInput({ modelId: scoped.id })),
    ).rejects.toMatchObject({ code: 'MODEL_CATEGORY_MISMATCH' });
  });

  it('rejects a body type scoped to another category', async () => {
    const scoped = await prisma.vehicleBodyType.create({
      data: {
        slug: `bs-${randomUUID().slice(0, 8)}`,
        name: 'Scoped body',
        categoryId: set.otherCategory.id,
      },
      select: { id: true },
    });
    fixtures.bodyTypeIds.push(scoped.id);

    await expect(
      listingService.createDraft(baseInput({ bodyTypeId: scoped.id })),
    ).rejects.toMatchObject({ code: 'BODY_TYPE_CATEGORY_MISMATCH' });
  });

  it('rejects an unknown attribute key', async () => {
    await expect(
      listingService.createDraft(baseInput({ attributes: { not_defined: 'yes' } })),
    ).rejects.toMatchObject({ code: 'ATTRIBUTE_UNKNOWN' });
  });

  it('rejects an attribute value outside the definition options', async () => {
    await expect(
      listingService.createDraft(baseInput({ attributes: { [set.attributeKey]: 'maybe' } })),
    ).rejects.toMatchObject({ code: 'ATTRIBUTE_VALUE_NOT_ALLOWED' });
  });

  it('accepts a valid attribute value and stores it as JSONB', async () => {
    const listing = await listingService.createDraft(
      baseInput({ attributes: { [set.attributeKey]: 'yes' } }),
    );
    fixtures.listingIds.push(listing.id);

    const stored = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      select: { attributes: true },
    });
    expect(stored.attributes).toEqual({ [set.attributeKey]: 'yes' });
  });

  it('normalizes the search title on write', async () => {
    const listing = await listingService.createDraft(baseInput({ title: 'پژو ۲۰۶ TU5' }));
    fixtures.listingIds.push(listing.id);

    expect(listing.searchTitle).toBe('پژو 206 tu5');
  });
});

describe('frozen taxonomy parent associations', () => {
  async function publishedListing(): Promise<string> {
    const listing = await listingService.createDraft(baseInput());
    fixtures.listingIds.push(listing.id);
    return listing.id;
  }

  it('blocks moving a referenced type to another category', async () => {
    const listingId = await publishedListing();

    await expect(
      taxonomy.updateVehicleType({ id: set.type.id, categoryId: set.otherCategory.id }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);

    const row = await prisma.vehicleType.findUniqueOrThrow({ where: { id: set.type.id } });
    expect(row.categoryId).toBe(set.category.id);
    expect(await prisma.listing.count({ where: { id: listingId, typeId: set.type.id } })).toBe(1);
  });

  it('blocks moving a referenced model to another make', async () => {
    await publishedListing();
    const otherMake = await prisma.vehicleMake.create({
      data: { slug: `make-unused-${randomUUID()}`, name: 'Unused' },
      select: { id: true },
    });
    fixtures.makeIds.push(otherMake.id);

    await expect(
      taxonomy.updateVehicleModel({ id: set.model.id, makeId: otherMake.id }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('blocks changing a referenced model category', async () => {
    await publishedListing();

    await expect(
      taxonomy.updateVehicleModel({ id: set.model.id, categoryId: set.otherCategory.id }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('blocks changing a referenced body type category', async () => {
    await publishedListing();

    await expect(
      taxonomy.updateVehicleBodyType({ id: set.bodyType.id, categoryId: set.otherCategory.id }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('blocks renaming the key of a referenced attribute definition', async () => {
    const listing = await listingService.createDraft(
      baseInput({ attributes: { [set.attributeKey]: 'yes' } }),
    );
    fixtures.listingIds.push(listing.id);

    await expect(
      taxonomy.updateVehicleAttributeDefinition({
        id: set.attributeId,
        key: `${set.attributeKey}_renamed`,
      }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('blocks changing a referenced slug', async () => {
    await publishedListing();

    await expect(
      taxonomy.updateVehicleType({ id: set.type.id, slug: `${set.type.slug}-renamed` }),
    ).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('allows cosmetic updates and deactivation of a referenced row', async () => {
    await publishedListing();

    const renamed = await taxonomy.updateVehicleType({ id: set.type.id, name: 'Renamed type' });
    expect(renamed.name).toBe('Renamed type');

    const deactivated = await taxonomy.updateVehicleType({ id: set.type.id, isActive: false });
    expect(deactivated.isActive).toBe(false);
  });

  it('allows a parent change while nothing references the row', async () => {
    const updated = await taxonomy.updateVehicleType({
      id: set.type.id,
      categoryId: set.otherCategory.id,
    });

    expect(updated.categoryId).toBe(set.otherCategory.id);
  });
});

describe('taxonomy deactivation', () => {
  it('hides inactive entries from pickers without invalidating listings', async () => {
    const listing = await listingService.createDraft(baseInput());
    fixtures.listingIds.push(listing.id);

    await prisma.vehicleBodyType.update({
      where: { id: set.bodyType.id },
      data: { isActive: false },
    });
    await prisma.vehicleType.update({ where: { id: set.type.id }, data: { isActive: false } });

    const bodyTypes = await taxonomy.listPickerBodyTypes(set.category.id);
    const types = await taxonomy.listPickerTypes(set.category.id);
    expect(bodyTypes.map((row) => row.id)).not.toContain(set.bodyType.id);
    expect(types.map((row) => row.id)).not.toContain(set.type.id);

    // The existing listing still validates and remains editable commercially.
    const updated = await listingService.updateCommercial(listing.id, sellerId, {
      priceAtomicUnits: 11_000_000n,
    });
    expect(updated.priceAtomicUnits).toBe(11_000_000n);

    // ...and content edits that keep the existing value are accepted.
    const contentUpdate = await listingService.updateContent(listing.id, sellerId, {
      description: 'توضیحات تازه',
    });
    expect(contentUpdate.bodyTypeId).toBe(set.bodyType.id);
  });

  it('refuses a new listing that selects an inactive entry', async () => {
    await prisma.vehicleBodyType.update({
      where: { id: set.bodyType.id },
      data: { isActive: false },
    });

    await expect(listingService.createDraft(baseInput())).rejects.toMatchObject({
      code: 'BODY_TYPE_INACTIVE',
    });
  });
});

describe('taxonomy concurrency', () => {
  function lockInput() {
    return {
      categoryId: set.category.id,
      typeId: set.type.id,
      makeId: set.make.id,
      modelId: set.model.id,
      bodyTypeId: set.bodyType.id,
    };
  }

  it('makes a concurrent parent change wait and then refuse', async () => {
    const held = deferred<void>();
    const release = deferred<void>();

    const createTransaction = prisma.$transaction(async (tx) => {
      await taxonomy.assertListingTaxonomy(tx, lockInput());
      held.resolve();

      await release.promise;

      return tx.listing.create({
        data: {
          sellerId,
          slug: `race-${randomUUID()}`,
          title: 'پژو 206',
          searchTitle: 'پژو 206',
          description: 'توضیحات',
          condition: 'USED',
          categoryId: set.category.id,
          typeId: set.type.id,
          makeId: set.make.id,
          modelId: set.model.id,
          bodyTypeId: set.bodyType.id,
          year: 1402,
          priceCurrency: 'TOMAN',
          priceAtomicUnits: 12_500_000n,
        },
      });
    });

    await held.promise;

    let settled = false;
    const parentChange = taxonomy
      .updateVehicleType({ id: set.type.id, categoryId: set.otherCategory.id })
      .finally(() => {
        settled = true;
      });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    const created = await createTransaction;
    fixtures.listingIds.push(created.id);

    await expect(parentChange).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('makes a concurrent listing write wait for a parent change and then fail validation', async () => {
    const locked = deferred<void>();
    const release = deferred<void>();

    const parentChange = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VehicleType" WHERE "id" = ${set.type.id}::uuid FOR UPDATE`;
      locked.resolve();
      await release.promise;

      return tx.vehicleType.update({
        where: { id: set.type.id },
        data: { categoryId: set.otherCategory.id },
      });
    });

    await locked.promise;

    let settled = false;
    const create = listingService.createDraft(baseInput()).finally(() => {
      settled = true;
    });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    await parentChange;

    await expect(create).rejects.toMatchObject({ code: 'TYPE_CATEGORY_MISMATCH' });
  });

  it('allows simultaneous listing writes for the same taxonomy', async () => {
    const [first, second] = await Promise.all([
      listingService.createDraft(baseInput()),
      listingService.createDraft(baseInput({ slug: `parallel-${randomUUID()}` })),
    ]);

    fixtures.listingIds.push(first.id, second.id);
    expect(first.id).not.toBe(second.id);
  });

  it('rejects an inactive row under concurrency too', async () => {
    await prisma.vehicleMake.update({ where: { id: set.make.id }, data: { isActive: false } });

    await expect(listingService.createDraft(baseInput())).rejects.toBeInstanceOf(
      TaxonomyValidationError,
    );
  });
});

describe('taxonomy concurrency — deactivation', () => {
  function lockInput() {
    return {
      categoryId: set.category.id,
      typeId: set.type.id,
      makeId: set.make.id,
      modelId: set.model.id,
      bodyTypeId: set.bodyType.id,
    };
  }

  function createData() {
    return {
      sellerId,
      slug: `race-${randomUUID()}`,
      title: 'پژو 206',
      searchTitle: 'پژو 206',
      description: 'توضیحات',
      condition: 'USED' as const,
      categoryId: set.category.id,
      typeId: set.type.id,
      makeId: set.make.id,
      modelId: set.model.id,
      bodyTypeId: set.bodyType.id,
      year: 1402,
      priceCurrency: 'TOMAN' as const,
      priceAtomicUnits: 12_500_000n,
    };
  }

  it('makes a deactivation wait for an in-flight listing write', async () => {
    const held = deferred<void>();
    const release = deferred<void>();

    const createTransaction = prisma.$transaction(async (tx) => {
      await taxonomy.assertListingTaxonomy(tx, lockInput());
      held.resolve();
      await release.promise;
      return tx.listing.create({ data: createData() });
    });

    await held.promise;

    let settled = false;
    const deactivation = taxonomy
      .updateVehicleType({ id: set.type.id, isActive: false })
      .finally(() => {
        settled = true;
      });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    const created = await createTransaction;
    fixtures.listingIds.push(created.id);

    const updated = await deactivation;
    expect(updated.isActive).toBe(false);

    // Deactivation hides the type from pickers but never invalidates the row
    // that was created while it was still active.
    expect(await prisma.listing.count({ where: { id: created.id } })).toBe(1);
    const picker = await taxonomy.listPickerTypes(set.category.id);
    expect(picker.map((row) => row.id)).not.toContain(set.type.id);
  });

  it('makes a listing write wait for a deactivation and then fail validation', async () => {
    const locked = deferred<void>();
    const release = deferred<void>();

    const deactivation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VehicleType" WHERE "id" = ${set.type.id}::uuid FOR UPDATE`;
      locked.resolve();
      await release.promise;
      return tx.vehicleType.update({
        where: { id: set.type.id },
        data: { isActive: false },
      });
    });

    await locked.promise;

    let settled = false;
    const create = listingService.createDraft(baseInput()).finally(() => {
      settled = true;
    });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    await deactivation;

    await expect(create).rejects.toMatchObject({ code: 'TYPE_INACTIVE' });
  });
});

describe('taxonomy concurrency — attribute definitions', () => {
  function lockInputWithAttribute() {
    return {
      categoryId: set.category.id,
      typeId: set.type.id,
      makeId: set.make.id,
      modelId: set.model.id,
      bodyTypeId: set.bodyType.id,
      attributes: { [set.attributeKey]: 'yes' },
    };
  }

  it('makes a definition key change wait for an in-flight listing write', async () => {
    const held = deferred<void>();
    const release = deferred<void>();

    const createTransaction = prisma.$transaction(async (tx) => {
      await taxonomy.assertListingTaxonomy(tx, lockInputWithAttribute());
      held.resolve();
      await release.promise;
      return tx.listing.create({
        data: {
          sellerId,
          slug: `race-attr-${randomUUID()}`,
          title: 'پژو 206',
          searchTitle: 'پژو 206',
          description: 'توضیحات',
          condition: 'USED' as const,
          categoryId: set.category.id,
          typeId: set.type.id,
          makeId: set.make.id,
          modelId: set.model.id,
          bodyTypeId: set.bodyType.id,
          year: 1402,
          priceCurrency: 'TOMAN' as const,
          priceAtomicUnits: 12_500_000n,
          attributes: { [set.attributeKey]: 'yes' },
        },
      });
    });

    await held.promise;

    let settled = false;
    const rename = taxonomy
      .updateVehicleAttributeDefinition({
        id: set.attributeId,
        key: `${set.attributeKey}_next`,
      })
      .finally(() => {
        settled = true;
      });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    const created = await createTransaction;
    fixtures.listingIds.push(created.id);

    await expect(rename).rejects.toBeInstanceOf(TaxonomyParentImmutableError);
  });

  it('makes a listing write wait for a definition change and then fail validation', async () => {
    const locked = deferred<void>();
    const release = deferred<void>();
    const renamedKey = `${set.attributeKey}_renamed`;

    const rename = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VehicleAttributeDefinition" WHERE "id" = ${set.attributeId}::uuid FOR UPDATE`;
      locked.resolve();
      await release.promise;
      return tx.vehicleAttributeDefinition.update({
        where: { id: set.attributeId },
        data: { key: renamedKey },
      });
    });

    await locked.promise;

    let settled = false;
    const create = listingService
      .createDraft(baseInput({ attributes: { [set.attributeKey]: 'yes' } }))
      .finally(() => {
        settled = true;
      });

    await sleep(250);
    expect(settled).toBe(false);

    release.resolve();
    await rename;

    await expect(create).rejects.toMatchObject({ code: 'ATTRIBUTE_UNKNOWN' });
  });
});

describe('taxonomy concurrency — attribute option values', () => {
  async function yesOption() {
    return prisma.vehicleAttributeOption.findFirstOrThrow({
      where: { attributeId: set.attributeId, value: 'yes' },
      select: { id: true },
    });
  }

  it('makes an option-value rename wait for an in-flight listing, then refuse it', async () => {
    const option = await yesOption();
    const held = deferred<void>();
    const release = deferred<void>();

    const createTransaction = prisma.$transaction(async (tx) => {
      await taxonomy.assertListingTaxonomy(tx, {
        categoryId: set.category.id,
        typeId: set.type.id,
        makeId: set.make.id,
        modelId: set.model.id,
        bodyTypeId: set.bodyType.id,
        attributes: { [set.attributeKey]: 'yes' },
      });
      held.resolve();
      await release.promise;

      return tx.listing.create({
        data: {
          sellerId,
          slug: `race-option-${randomUUID()}`,
          title: 'پژو 206',
          searchTitle: 'پژو 206',
          description: 'توضیحات',
          condition: 'USED' as const,
          categoryId: set.category.id,
          typeId: set.type.id,
          makeId: set.make.id,
          modelId: set.model.id,
          bodyTypeId: set.bodyType.id,
          year: 1402,
          priceCurrency: 'TOMAN' as const,
          priceAtomicUnits: 12_500_000n,
          attributes: { [set.attributeKey]: 'yes' },
        },
      });
    });

    await held.promise;

    const rename = taxonomy.updateVehicleAttributeOption({
      attributeId: set.attributeId,
      id: option.id,
      value: 'yep',
    });

    release.resolve();
    const created = await createTransaction;
    fixtures.listingIds.push(created.id);

    // The listing committed first, so the rename is refused as referenced.
    await expect(rename).rejects.toBeInstanceOf(TaxonomyParentImmutableError);

    const stored = await prisma.listing.findUniqueOrThrow({
      where: { id: created.id },
      select: { attributes: true },
    });
    expect(stored.attributes).toEqual({ [set.attributeKey]: 'yes' });
    const kept = await prisma.vehicleAttributeOption.findUniqueOrThrow({
      where: { id: option.id },
      select: { value: true },
    });
    expect(kept.value).toBe('yes');
  });

  it('makes a listing wait for an option rename and then reject the stale value', async () => {
    const option = await yesOption();
    const locked = deferred<void>();
    const release = deferred<void>();

    const rename = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VehicleAttributeDefinition" WHERE "id" = ${set.attributeId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "VehicleAttributeOption" WHERE "id" = ${option.id}::uuid FOR UPDATE`;
      locked.resolve();
      await release.promise;

      return tx.vehicleAttributeOption.update({
        where: { id: option.id },
        data: { value: 'yep' },
      });
    });

    await locked.promise;

    const create = listingService.createDraft(
      baseInput({ attributes: { [set.attributeKey]: 'yes' } }),
    );

    release.resolve();
    await rename;

    await expect(create).rejects.toMatchObject({ code: 'ATTRIBUTE_VALUE_NOT_ALLOWED' });

    // No committed listing may store a value that is no longer an option.
    const rows = await prisma.listing.findMany({
      where: { sellerId },
      select: { attributes: true },
    });
    expect(
      rows.some(
        (row) => (row.attributes as Record<string, unknown> | null)?.[set.attributeKey] === 'yes',
      ),
    ).toBe(false);
  });

  it('still renames an unreferenced option and reports duplicate values', async () => {
    const option = await yesOption();

    const relabeled = await taxonomy.updateVehicleAttributeOption({
      attributeId: set.attributeId,
      id: option.id,
      label: 'Yes please',
    });
    expect(relabeled.label).toBe('Yes please');

    await expect(
      taxonomy.updateVehicleAttributeOption({
        attributeId: set.attributeId,
        id: option.id,
        value: 'no',
      }),
    ).rejects.toMatchObject({ code: 'ATTRIBUTE_OPTION_TAKEN', field: 'value' });
  });
});

describe('listing attribute retirement', () => {
  async function listingWithAttribute() {
    const listing = await listingService.createDraft(
      baseInput({ attributes: { [set.attributeKey]: 'yes' } }),
    );
    fixtures.listingIds.push(listing.id);
    return listing;
  }

  it('keeps an unchanged inactive attribute through an unrelated edit', async () => {
    const listing = await listingWithAttribute();
    await prisma.vehicleAttributeDefinition.update({
      where: { id: set.attributeId },
      data: { isActive: false },
    });

    const updated = await listingService.updateContent(listing.id, sellerId, {
      description: 'توضیحات تازه',
    });

    expect(updated.attributes).toEqual({ [set.attributeKey]: 'yes' });
  });

  it('allows removing an inactive attribute', async () => {
    const listing = await listingWithAttribute();
    await prisma.vehicleAttributeDefinition.update({
      where: { id: set.attributeId },
      data: { isActive: false },
    });

    const updated = await listingService.updateContent(listing.id, sellerId, { attributes: {} });

    expect(updated.attributes).toEqual({});
  });

  it('rejects introducing or changing a value of an inactive attribute', async () => {
    const listing = await listingWithAttribute();
    const inactiveKey = `inactive_${randomUUID().slice(0, 8)}`;
    const inactive = await prisma.vehicleAttributeDefinition.create({
      data: {
        key: inactiveKey,
        label: 'Retired attribute',
        dataType: 'STRING',
        categoryId: null,
        isActive: false,
      },
      select: { id: true },
    });
    fixtures.definitionIds.push(inactive.id);
    await prisma.vehicleAttributeDefinition.update({
      where: { id: set.attributeId },
      data: { isActive: false },
    });

    await expect(
      listingService.updateContent(listing.id, sellerId, {
        attributes: { [set.attributeKey]: 'no' },
      }),
    ).rejects.toMatchObject({
      code: 'ATTRIBUTE_INACTIVE',
      field: `attributes.${set.attributeKey}`,
    });

    await expect(
      listingService.updateContent(listing.id, sellerId, {
        attributes: { [set.attributeKey]: 'yes', [inactiveKey]: 'text' },
      }),
    ).rejects.toMatchObject({ code: 'ATTRIBUTE_INACTIVE', field: `attributes.${inactiveKey}` });

    const stored = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      select: { attributes: true },
    });
    expect(stored.attributes).toEqual({ [set.attributeKey]: 'yes' });
  });

  it('keeps normal validation for active attributes', async () => {
    const listing = await listingWithAttribute();

    await expect(
      listingService.updateContent(listing.id, sellerId, {
        attributes: { [set.attributeKey]: 'not-an-option' },
      }),
    ).rejects.toMatchObject({ code: 'ATTRIBUTE_VALUE_NOT_ALLOWED' });

    const updated = await listingService.updateContent(listing.id, sellerId, {
      attributes: { [set.attributeKey]: 'no' },
    });
    expect(updated.attributes).toEqual({ [set.attributeKey]: 'no' });
  });
});
