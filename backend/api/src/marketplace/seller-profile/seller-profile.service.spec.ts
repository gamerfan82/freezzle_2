import { Prisma, type SellerProfile } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { SellerProfileService } from './seller-profile.service';

/**
 * Unit tests for the seller-profile rules.
 *
 * Prisma is a focused stub: the subject here is the service's own decisions
 * (trimming, code-point bounds, control characters, enum and mobile format,
 * active-city validation, token scoping and the unique-conflict retry), not SQL.
 */

const USER_ID = 'user-1';
const CITY_ID = '11111111-2222-4333-8444-555555555555';

function uniqueViolation(target: string[]): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target },
  });
}

function profileRow(overrides: Partial<SellerProfile> = {}): SellerProfile {
  return {
    id: 'profile-1',
    userId: USER_ID,
    displayName: 'نمایشگاه آزادی',
    bio: null,
    kind: 'INDIVIDUAL',
    phone: null,
    showPhone: false,
    cityId: null,
    avatarKey: null,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

function createPrismaStub() {
  const tx = {
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
    sellerProfile: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
    },
    city: { findUnique: jest.fn().mockResolvedValue({ id: CITY_ID, isActive: true }) },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };

  return { prisma: prisma as unknown as PrismaService, tx };
}

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toMatchObject({ name: 'SellerProfileValidationError', code });
}

describe('SellerProfileService (unit)', () => {
  describe('read — scoped to the authenticated user', () => {
    it('queries by the authenticated user id and returns null when absent', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      await expect(service.findForUser(USER_ID)).resolves.toBeNull();

      expect(tx.sellerProfile.findUnique).toHaveBeenCalledWith({ where: { userId: USER_ID } });
      // Reading never creates a row.
      expect(tx.sellerProfile.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('returns only the profile of the requested user', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      const profile = await service.findForUser(USER_ID);

      expect(profile?.userId).toBe(USER_ID);
      expect(tx.sellerProfile.findUnique).toHaveBeenCalledTimes(1);
    });
  });

  describe('display name', () => {
    it('trims surrounding whitespace before persisting', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: '   نمایشگاه آزادی   ' });

      expect(tx.sellerProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: USER_ID, displayName: 'نمایشگاه آزادی' }),
      });
    });

    it('accepts the 2 and 120 code-point boundaries after trimming', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: ' آب ' });
      expect(tx.sellerProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ displayName: 'آب' }),
      });

      const maxName = '🚗'.repeat(120);
      await service.upsert(USER_ID, { displayName: ` ${maxName} ` });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ displayName: maxName }),
      });
    });

    it('rejects values below 2 and above 120 code points', async () => {
      const { prisma } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      await expectCode(service.upsert(USER_ID, { displayName: 'a' }), 'INVALID_DISPLAY_NAME');
      await expectCode(
        service.upsert(USER_ID, { displayName: 'x'.repeat(121) }),
        'INVALID_DISPLAY_NAME',
      );
      // 121 emoji are 121 code points even though they are 242 UTF-16 units.
      await expectCode(
        service.upsert(USER_ID, { displayName: '🚗'.repeat(121) }),
        'INVALID_DISPLAY_NAME',
      );
    });

    it('rejects blank values and control characters', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      for (const displayName of ['', '   ', 'a\u0000b', 'ab\ncd', 'ab\tcd']) {
        await expectCode(service.upsert(USER_ID, { displayName }), 'INVALID_DISPLAY_NAME');
      }
      expect(tx.sellerProfile.create).not.toHaveBeenCalled();
    });
  });

  describe('bio', () => {
    it('accepts 600 code points, stores null, and rejects 601', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'نمایشگاه', bio: '🚗'.repeat(600) });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ bio: '🚗'.repeat(600) }),
      });

      await service.upsert(USER_ID, { displayName: 'نمایشگاه', bio: null });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ bio: null }),
      });

      await expectCode(
        service.upsert(USER_ID, { displayName: 'نمایشگاه', bio: 'x'.repeat(601) }),
        'INVALID_BIO',
      );
    });

    it('keeps an existing bio when it is omitted', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique.mockResolvedValue(profileRow({ bio: 'درباره ما' }));
      tx.sellerProfile.update.mockResolvedValue(profileRow({ bio: 'درباره ما' }));
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'نام تازه' });

      expect(tx.sellerProfile.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: expect.objectContaining({ bio: 'درباره ما' }),
      });
    });
  });

  describe('kind', () => {
    it('defaults to INDIVIDUAL and accepts DEALER', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'فروشنده' });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ kind: 'INDIVIDUAL' }),
      });

      await service.upsert(USER_ID, { displayName: 'نمایشگاه', kind: 'DEALER' });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ kind: 'DEALER' }),
      });
    });

    it('rejects a value outside the SellerKind enum', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      for (const kind of ['ADMIN', 'SELLER', 'individual', '']) {
        await expectCode(service.upsert(USER_ID, { displayName: 'فروشنده', kind }), 'INVALID_KIND');
      }
      expect(tx.sellerProfile.create).not.toHaveBeenCalled();
    });
  });

  describe('phone and showPhone', () => {
    it('accepts a normalized Iranian mobile and rejects everything else', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'فروشنده', phone: '09123456789' });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ phone: '09123456789' }),
      });

      for (const phone of [
        '0912345678',
        '091234567890',
        '+989123456789',
        '989123456789',
        '۰۹۱۲۳۴۵۶۷۸۹',
        '0912 345 6789',
        ' 09123456789',
      ]) {
        await expectCode(
          service.upsert(USER_ID, { displayName: 'فروشنده', phone }),
          'INVALID_PHONE',
        );
      }
    });

    it('requires a phone before showPhone can be true', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      await expectCode(
        service.upsert(USER_ID, { displayName: 'فروشنده', showPhone: true }),
        'PHONE_REQUIRED',
      );
      expect(tx.sellerProfile.create).not.toHaveBeenCalled();

      tx.sellerProfile.create.mockResolvedValue(profileRow({ phone: '09123456789' }));
      await service.upsert(USER_ID, {
        displayName: 'فروشنده',
        phone: '09123456789',
        showPhone: true,
      });
      expect(tx.sellerProfile.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ phone: '09123456789', showPhone: true }),
      });
    });

    it('accepts showPhone=true when a phone is already stored', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique.mockResolvedValue(profileRow({ phone: '09121234567' }));
      tx.sellerProfile.update.mockResolvedValue(
        profileRow({ phone: '09121234567', showPhone: true }),
      );
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'فروشنده', showPhone: true });

      expect(tx.sellerProfile.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: expect.objectContaining({ phone: '09121234567', showPhone: true }),
      });
    });
  });

  describe('city', () => {
    it('accepts an existing active city and share-locks it', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow({ cityId: CITY_ID }));
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'فروشنده', cityId: CITY_ID });

      expect(tx.city.findUnique).toHaveBeenCalledWith({
        where: { id: CITY_ID },
        select: { id: true, isActive: true },
      });
      expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('FROM "City"'),
        CITY_ID,
      );
      expect(tx.sellerProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ cityId: CITY_ID }),
      });
    });

    it('rejects an inactive or unknown city without writing', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      tx.city.findUnique.mockResolvedValue({ id: CITY_ID, isActive: false });
      await expectCode(
        service.upsert(USER_ID, { displayName: 'فروشنده', cityId: CITY_ID }),
        'INVALID_CITY',
      );

      tx.city.findUnique.mockResolvedValue(null);
      await expectCode(
        service.upsert(USER_ID, { displayName: 'فروشنده', cityId: CITY_ID }),
        'INVALID_CITY',
      );

      expect(tx.sellerProfile.create).not.toHaveBeenCalled();
      expect(tx.sellerProfile.update).not.toHaveBeenCalled();
    });

    it('rejects a malformed city id before any query', async () => {
      const { prisma, tx } = createPrismaStub();
      const service = new SellerProfileService(prisma);

      await expectCode(
        service.upsert(USER_ID, { displayName: 'فروشنده', cityId: 'not-a-uuid' }),
        'INVALID_CITY',
      );

      expect(tx.city.findUnique).not.toHaveBeenCalled();
      expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
    });

    it('clears the city with an explicit null', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique.mockResolvedValue(profileRow({ cityId: CITY_ID }));
      tx.sellerProfile.update.mockResolvedValue(profileRow({ cityId: null }));
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'فروشنده', cityId: null });

      expect(tx.city.findUnique).not.toHaveBeenCalled();
      expect(tx.sellerProfile.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: expect.objectContaining({ cityId: null }),
      });
    });
  });

  describe('scoping and persistence', () => {
    it('creates the profile for the authenticated user only', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockResolvedValue(profileRow());
      const service = new SellerProfileService(prisma);

      await service.upsert(USER_ID, { displayName: 'نمایشگاه' });

      const [args] = tx.sellerProfile.create.mock.calls[0] as [{ data: Record<string, unknown> }];
      expect(args.data.userId).toBe(USER_ID);
      // Server-owned columns are never taken from the body.
      for (const forbidden of ['id', 'avatarKey', 'createdAt', 'updatedAt']) {
        expect(args.data).not.toHaveProperty(forbidden);
      }
    });

    it('updates the existing row instead of creating another one', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique.mockResolvedValue(profileRow());
      tx.sellerProfile.update.mockResolvedValue(profileRow({ displayName: 'نام تازه' }));
      const service = new SellerProfileService(prisma);

      const updated = await service.upsert(USER_ID, { displayName: 'نام تازه' });

      expect(updated.displayName).toBe('نام تازه');
      expect(tx.sellerProfile.create).not.toHaveBeenCalled();
      expect(tx.sellerProfile.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: expect.objectContaining({ displayName: 'نام تازه' }),
      });
    });

    it('retries once after a concurrent first save wins the userId index', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.findUnique
        // First attempt: no profile yet, so it tries to insert...
        .mockResolvedValueOnce(null)
        // ...and the retry sees the row the other request created.
        .mockResolvedValueOnce(profileRow());
      tx.sellerProfile.create.mockRejectedValueOnce(uniqueViolation(['userId']));
      tx.sellerProfile.update.mockResolvedValue(profileRow({ displayName: 'نمایشگاه' }));
      const service = new SellerProfileService(prisma);

      const profile = await service.upsert(USER_ID, { displayName: 'نمایشگاه' });

      expect(profile.userId).toBe(USER_ID);
      expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      expect(tx.sellerProfile.create).toHaveBeenCalledTimes(1);
      expect(tx.sellerProfile.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: expect.objectContaining({ displayName: 'نمایشگاه' }),
      });
    });

    it('does not swallow an unrelated unique violation', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockRejectedValue(uniqueViolation(['email']));
      const service = new SellerProfileService(prisma);

      await expect(service.upsert(USER_ID, { displayName: 'نمایشگاه' })).rejects.toBeInstanceOf(
        Prisma.PrismaClientKnownRequestError,
      );
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('does not turn an unrelated failure into success', async () => {
      const { prisma, tx } = createPrismaStub();
      tx.sellerProfile.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );
      const service = new SellerProfileService(prisma);

      await expect(service.upsert(USER_ID, { displayName: 'نمایشگاه' })).rejects.toMatchObject({
        code: 'P2003',
      });
    });
  });
});
