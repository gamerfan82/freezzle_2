import { PrismaService } from '../src/database/prisma.service';
import { SellerProfileService } from '../src/marketplace/seller-profile/seller-profile.service';
import { MarketplaceFixtures } from './marketplace.fixtures';

/**
 * Seller profile persistence against a real PostgreSQL test database.
 *
 * These cases need actual transactions and the `SellerProfile_userId_key`
 * unique index, so they cannot be covered by the unit stub: the point is that
 * concurrent first saves still leave exactly one row and that a later save
 * updates instead of inserting.
 */
const prisma = new PrismaService();
const service = new SellerProfileService(prisma);

let fixtures: MarketplaceFixtures;
let userId: string;
let otherUserId: string;

jest.setTimeout(30_000);

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  fixtures = new MarketplaceFixtures(prisma);
  userId = await fixtures.user();
  otherUserId = await fixtures.user();
});

afterEach(async () => {
  // Deleting the fixture users cascades to their seller profiles.
  await fixtures.cleanup();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seller profile persistence', () => {
  it('keeps exactly one row when two first saves run concurrently', async () => {
    const results = await Promise.all([
      service.upsert(userId, { displayName: 'اولین فروشنده' }),
      service.upsert(userId, { displayName: 'دومین فروشنده' }),
    ]);

    const rows = await prisma.sellerProfile.findMany({ where: { userId } });
    expect(rows).toHaveLength(1);
    expect(await prisma.sellerProfile.count({ where: { userId } })).toBe(1);

    // Both callers resolved against the same stored row.
    for (const result of results) expect(result.id).toBe(rows[0]?.id);
  });

  it('updates the same row on a later save and never inserts a duplicate', async () => {
    const created = await service.upsert(userId, {
      displayName: 'نمایشگاه آزادی',
      bio: 'درباره ما',
      phone: '09123456789',
    });
    const updated = await service.upsert(userId, { displayName: 'نمایشگاه آزادی ۲' });

    expect(updated.id).toBe(created.id);
    expect(updated.displayName).toBe('نمایشگاه آزادی ۲');
    // Omitted fields are kept.
    expect(updated.bio).toBe('درباره ما');
    expect(updated.phone).toBe('09123456789');
    expect(await prisma.sellerProfile.count({ where: { userId } })).toBe(1);
  });

  it('stores an active city reference and clears it with null', async () => {
    const location = await fixtures.location();

    const created = await service.upsert(userId, {
      displayName: 'نمایشگاه',
      cityId: location.city.id,
    });
    expect(created.cityId).toBe(location.city.id);

    const cleared = await service.upsert(userId, { displayName: 'نمایشگاه', cityId: null });
    expect(cleared.cityId).toBeNull();
  });

  it('reads only the requested user profile', async () => {
    await service.upsert(userId, { displayName: 'فروشنده الف' });

    await expect(service.findForUser(otherUserId)).resolves.toBeNull();
    expect(await prisma.sellerProfile.count({ where: { userId: otherUserId } })).toBe(0);

    const found = await service.findForUser(userId);
    expect(found?.displayName).toBe('فروشنده الف');
    expect(found?.userId).toBe(userId);
  });
});
