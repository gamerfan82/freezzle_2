import type { PrismaService } from '../../database/prisma.service';
import type { ListingMediaStorageService } from '../media/listing-media-storage.service';
import { ListingPublicationService, normalizeRejectionReason } from './listing-publication.service';

function serviceThatMustNotOpenTransactions(): ListingPublicationService {
  const prisma = {
    $transaction: jest.fn(() => {
      throw new Error('an invalid reason must not open a transaction');
    }),
  } as unknown as PrismaService;

  // Reject never touches storage: it must fail before any file inspection.
  const storage = {} as unknown as ListingMediaStorageService;
  return new ListingPublicationService(prisma, storage);
}

const LISTING_ID = '0b6f8a9e-1e6a-4f5c-9d1a-2b3c4d5e6f70';
const ADMIN_ID = '99999999-8888-4777-8666-555555555555';
const CONTENT_VERSION = '2026-01-01T00:00:00.000Z';

describe('rejection reason validation', () => {
  it('trims a valid reason', () => {
    expect(normalizeRejectionReason('  price does not match  ')).toBe('price does not match');
  });

  it.each([undefined, '', '   ', '\n\t '])('rejects a blank reason (%p)', async (reason) => {
    const service = serviceThatMustNotOpenTransactions();

    await expect(
      service.reject(LISTING_ID, {
        adminUserId: ADMIN_ID,
        expectedContentUpdatedAt: CONTENT_VERSION,
        reason: reason as string,
      }),
    ).rejects.toMatchObject({ code: 'REJECTION_REASON_REQUIRED' });
  });

  it('rejects a reason longer than 1000 characters', async () => {
    const service = serviceThatMustNotOpenTransactions();

    await expect(
      service.reject(LISTING_ID, {
        adminUserId: ADMIN_ID,
        expectedContentUpdatedAt: CONTENT_VERSION,
        reason: 'x'.repeat(1001),
      }),
    ).rejects.toMatchObject({ code: 'REJECTION_REASON_TOO_LONG' });
  });

  it('accepts a 1000-character reason at the domain boundary', () => {
    expect(normalizeRejectionReason('x'.repeat(1000))).toHaveLength(1000);
  });
});
