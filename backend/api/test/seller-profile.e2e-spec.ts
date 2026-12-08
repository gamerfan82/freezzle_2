import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MarketplaceFixtures } from './marketplace.fixtures';

/**
 * Seller profile API (P4-10.2).
 *
 * Runs the real identity stack (register → access token → `JwtAuthGuard`) so the
 * authenticated-user scoping is exercised exactly as in production, and checks
 * the privacy contract: a profile never adds anything to a public listing.
 */
describe('Seller profile API (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);
  const DAY = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);

  interface Account {
    id: string;
    token: string;
    email: string;
  }

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let cookieName: string;

  let fixtures: MarketplaceFixtures;
  let seller: Account;
  let cityId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    const config = app.get(AppConfigService);

    const databaseName = decodeURIComponent(
      new URL(config.databaseUrl).pathname.replace(/^\//, ''),
    );
    if (!databaseName.endsWith('_test')) {
      throw new Error(
        `Seller profile e2e must run against a *_test database (got "${databaseName}")`,
      );
    }

    base = `/${config.apiPrefix}`;
    cookieName = config.auth.cookie.name;

    app.setGlobalPrefix(config.apiPrefix, {
      exclude: [{ path: 'health', method: RequestMethod.GET }],
    });
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  async function registerAccount(label: string): Promise<Account> {
    const email = `profile-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const id = response.body.user.id as string;
    fixtures.userIds.push(id);

    return { id, token: response.body.accessToken as string, email };
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const getProfile = (token: string) =>
    request(app.getHttpServer()).get(`${base}/seller/profile`).set(auth(token));
  const putProfile = (token: string, body: object) =>
    request(app.getHttpServer()).put(`${base}/seller/profile`).set(auth(token)).send(body);

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    const location = await fixtures.location();
    cityId = location.city.id;
    seller = await registerAccount('owner');
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  // -------------------------------------------------------------------------
  // Authentication
  // -------------------------------------------------------------------------

  describe('authentication', () => {
    it('rejects both routes without an access token', async () => {
      const read = await request(app.getHttpServer()).get(`${base}/seller/profile`).expect(401);
      expect(read.body.statusCode).toBe(401);

      const write = await request(app.getHttpServer())
        .put(`${base}/seller/profile`)
        .send({ displayName: 'نمایشگاه' })
        .expect(401);
      expect(write.body.statusCode).toBe(401);

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(0);
    });

    it('rejects a revoked access token', async () => {
      const login = await request(app.getHttpServer())
        .post(`${base}/auth/login`)
        .send({ email: seller.email, password: PASSWORD })
        .expect(200);

      const rawCookies = login.headers['set-cookie'] as unknown;
      const cookie = (Array.isArray(rawCookies) ? rawCookies : [String(rawCookies)])
        .find((entry) => entry.startsWith(`${cookieName}=`))
        ?.split(';')[0];
      expect(cookie).toBeDefined();

      await request(app.getHttpServer())
        .post(`${base}/auth/logout`)
        .set('Cookie', cookie as string)
        .set('Origin', 'http://localhost:3000')
        .expect(204);

      await getProfile(login.body.accessToken as string).expect(401);
    });
  });

  // -------------------------------------------------------------------------
  // Read
  // -------------------------------------------------------------------------

  describe('GET /seller/profile', () => {
    it('returns a null profile before creation and never creates a row', async () => {
      const first = await getProfile(seller.token).expect(200);
      expect(first.body).toEqual({ profile: null });

      const second = await getProfile(seller.token).expect(200);
      expect(second.body).toEqual({ profile: null });

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(0);
    });

    it('returns the owner view with no identity or session data', async () => {
      await putProfile(seller.token, {
        displayName: 'نمایشگاه آزادی',
        kind: 'DEALER',
        cityId,
        phone: '09123456789',
      }).expect(200);

      const response = await getProfile(seller.token).expect(200);

      expect(Object.keys(response.body)).toEqual(['profile']);
      expect(Object.keys(response.body.profile).sort()).toEqual([
        'avatarKey',
        'bio',
        'cityId',
        'createdAt',
        'displayName',
        'kind',
        'phone',
        'showPhone',
        'updatedAt',
      ]);
      expect(response.body.profile).toMatchObject({
        displayName: 'نمایشگاه آزادی',
        kind: 'DEALER',
        cityId,
        bio: null,
        phone: '09123456789',
        showPhone: false,
        avatarKey: null,
      });
      expect(new Date(response.body.profile.createdAt as string).toISOString()).toBe(
        response.body.profile.createdAt,
      );

      const payload = JSON.stringify(response.body);
      for (const forbidden of ['userId', 'email', 'role', 'passwordHash', 'accessToken']) {
        expect(payload).not.toContain(forbidden);
      }
    });
  });

  // -------------------------------------------------------------------------
  // Create and update
  // -------------------------------------------------------------------------

  describe('PUT /seller/profile', () => {
    it('creates exactly one profile and trims the display name', async () => {
      const response = await putProfile(seller.token, {
        displayName: '   نمایشگاه آزادی   ',
        bio: null,
        kind: 'INDIVIDUAL',
        cityId: null,
        phone: null,
        showPhone: false,
      }).expect(200);

      expect(response.body.profile.displayName).toBe('نمایشگاه آزادی');

      const rows = await prisma.sellerProfile.findMany({ where: { userId: seller.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        userId: seller.id,
        displayName: 'نمایشگاه آزادی',
        kind: 'INDIVIDUAL',
        cityId: null,
        phone: null,
        showPhone: false,
      });
    });

    it('updates that same profile on later saves and never duplicates it', async () => {
      const created = await putProfile(seller.token, { displayName: 'نام اول' }).expect(200);
      const before = await prisma.sellerProfile.findUniqueOrThrow({
        where: { userId: seller.id },
        select: { id: true },
      });

      const updated = await putProfile(seller.token, { displayName: 'نام دوم' }).expect(200);

      expect(updated.body.profile.displayName).toBe('نام دوم');
      expect(updated.body.profile.createdAt).toBe(created.body.profile.createdAt);

      const after = await prisma.sellerProfile.findUniqueOrThrow({
        where: { userId: seller.id },
        select: { id: true },
      });
      expect(after.id).toBe(before.id);
      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(1);
    });

    it('is idempotent for a repeated identical body', async () => {
      const body = {
        displayName: 'نمایشگاه ثابت',
        bio: 'توضیح',
        kind: 'DEALER',
        cityId,
        phone: '09121234567',
        showPhone: true,
      };

      const first = await putProfile(seller.token, body).expect(200);
      const second = await putProfile(seller.token, body).expect(200);

      // Same stored state; `updatedAt` legitimately advances on every write.
      expect(second.body.profile).toEqual({ ...first.body.profile, updatedAt: expect.any(String) });
      expect(second.body.profile.createdAt).toBe(first.body.profile.createdAt);
      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(1);
    });

    it('keeps omitted optional fields and clears them with an explicit null', async () => {
      await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        bio: 'درباره ما',
        cityId,
        phone: '09121234567',
      }).expect(200);

      const partial = await putProfile(seller.token, { displayName: 'نمایشگاه تازه' }).expect(200);
      expect(partial.body.profile).toMatchObject({
        bio: 'درباره ما',
        cityId,
        phone: '09121234567',
      });

      const cleared = await putProfile(seller.token, {
        displayName: 'نمایشگاه تازه',
        bio: null,
        cityId: null,
        phone: null,
      }).expect(200);
      expect(cleared.body.profile).toMatchObject({ bio: null, cityId: null, phone: null });
    });
  });

  // -------------------------------------------------------------------------
  // Isolation
  // -------------------------------------------------------------------------

  describe('ownership isolation', () => {
    it('never lets one account read or update another account’s profile', async () => {
      const other = await registerAccount('other');

      await putProfile(seller.token, { displayName: 'فروشنده الف' }).expect(200);
      await putProfile(other.token, { displayName: 'فروشنده ب' }).expect(200);

      const mine = await getProfile(seller.token).expect(200);
      const theirs = await getProfile(other.token).expect(200);

      expect(mine.body.profile.displayName).toBe('فروشنده الف');
      expect(theirs.body.profile.displayName).toBe('فروشنده ب');

      // No client-supplied identifier is accepted, so a cross-account write is
      // not even expressible; the seller's own row stays untouched.
      await putProfile(other.token, { displayName: 'فروشنده ب', userId: seller.id }).expect(400);

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(1);
      const stored = await prisma.sellerProfile.findUniqueOrThrow({
        where: { userId: seller.id },
        select: { displayName: true },
      });
      expect(stored.displayName).toBe('فروشنده الف');
    });

    it('reports the same null profile for an account that has none', async () => {
      const other = await registerAccount('empty');
      await putProfile(seller.token, { displayName: 'فروشنده الف' }).expect(200);

      const response = await getProfile(other.token).expect(200);
      expect(response.body).toEqual({ profile: null });
    });
  });

  // -------------------------------------------------------------------------
  // Validation
  // -------------------------------------------------------------------------

  describe('validation', () => {
    it('rejects unknown, inactive and malformed city references with INVALID_CITY', async () => {
      const unknown = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        cityId: randomUUID(),
      }).expect(400);
      expect(unknown.body).toMatchObject({ statusCode: 400, code: 'INVALID_CITY' });

      const malformed = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        cityId: 'not-a-uuid',
      }).expect(400);
      expect(malformed.body.code).toBe('INVALID_CITY');

      await prisma.city.update({ where: { id: cityId }, data: { isActive: false } });
      const inactive = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        cityId,
      }).expect(400);
      expect(inactive.body).toMatchObject({ code: 'INVALID_CITY', field: 'cityId' });

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(0);
    });

    it('validates the phone and the showPhone pair', async () => {
      const invalidPhone = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        phone: '0912345',
      }).expect(400);
      expect(invalidPhone.body.code).toBe('INVALID_PHONE');

      const persianDigits = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        phone: '۰۹۱۲۳۴۵۶۷۸۹',
      }).expect(400);
      expect(persianDigits.body.code).toBe('INVALID_PHONE');

      const missingPhone = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        showPhone: true,
      }).expect(400);
      expect(missingPhone.body).toMatchObject({ code: 'PHONE_REQUIRED', field: 'showPhone' });

      const accepted = await putProfile(seller.token, {
        displayName: 'نمایشگاه',
        phone: '09123456789',
        showPhone: true,
      }).expect(200);
      expect(accepted.body.profile).toMatchObject({ phone: '09123456789', showPhone: true });

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(1);
    });

    it('rejects display name, bio and kind violations with stable codes', async () => {
      const cases: Array<[Record<string, unknown>, string]> = [
        [{ displayName: '' }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: '   ' }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: 'a' }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: 'x'.repeat(121) }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: '🚗'.repeat(121) }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: 'نمایشگاه\nآزادی' }, 'INVALID_DISPLAY_NAME'],
        [{ displayName: 'نمایشگاه', bio: 'x'.repeat(601) }, 'INVALID_BIO'],
        [{ displayName: 'نمایشگاه', kind: 'ADMIN' }, 'INVALID_KIND'],
        [{ displayName: 'نمایشگاه', kind: 'SELLER' }, 'INVALID_KIND'],
      ];

      for (const [body, code] of cases) {
        const response = await putProfile(seller.token, body).expect(400);
        expect(response.body.code).toBe(code);
      }

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(0);
    });

    it('accepts the boundary lengths', async () => {
      const maxName = '🚗'.repeat(120);
      const response = await putProfile(seller.token, {
        displayName: ` ${maxName} `,
        bio: '🚗'.repeat(600),
      }).expect(200);

      expect(response.body.profile.displayName).toBe(maxName);
      expect(response.body.profile.bio).toBe('🚗'.repeat(600));
    });

    it('rejects server-owned and unknown properties', async () => {
      for (const forbidden of [
        { userId: seller.id },
        { id: randomUUID() },
        { avatarKey: 'avatars/x.jpg' },
        { createdAt: new Date().toISOString() },
        { updatedAt: new Date().toISOString() },
        { role: 'ADMIN' },
        { email: 'x@example.test' },
        { unknownField: true },
      ]) {
        const response = await putProfile(seller.token, {
          displayName: 'نمایشگاه',
          ...forbidden,
        }).expect(400);
        expect(response.body.statusCode).toBe(400);
      }

      expect(await prisma.sellerProfile.count({ where: { userId: seller.id } })).toBe(0);
    });
  });

  // -------------------------------------------------------------------------
  // Privacy
  // -------------------------------------------------------------------------

  describe('public listing privacy', () => {
    it('adds only the display name to a public listing and never the phone', async () => {
      const taxonomy = await fixtures.taxonomy();
      const listing = await fixtures.listing({
        sellerId: seller.id,
        taxonomy,
        status: 'PUBLISHED',
        publishedAt: daysFromNow(-1),
        expiresAt: daysFromNow(10),
      });
      await fixtures.media(listing.id, { status: 'APPROVED', isPrimary: true });

      await putProfile(seller.token, {
        displayName: 'نمایشگاه آزادی',
        phone: '09123456789',
        showPhone: true,
        cityId,
      }).expect(200);

      const detail = await request(app.getHttpServer())
        .get(`${base}/listings/${listing.slug}`)
        .expect(200);

      expect(Object.keys(detail.body.seller)).toEqual(['displayName']);
      expect(detail.body.seller.displayName).toBe('نمایشگاه آزادی');

      const payload = JSON.stringify(detail.body);
      for (const forbidden of ['09123456789', 'phone', 'showPhone', 'email', 'sellerId']) {
        expect(payload).not.toContain(forbidden);
      }
    });
  });
});
