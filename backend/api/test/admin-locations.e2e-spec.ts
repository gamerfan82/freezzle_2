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
 * ADMIN location management (P4-04.3).
 *
 * Real identity stack: accounts register through `/auth/register`, then the
 * test database promotes one to `ADMIN` exactly as the runbook describes. The
 * role is read from the database by the global guard, so a token claim cannot
 * grant it.
 */

describe('Admin location API (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let fixtures: MarketplaceFixtures;
  let admin: { id: string; token: string };
  let user: { id: string; token: string };

  jest.setTimeout(60_000);

  interface Account {
    id: string;
    token: string;
  }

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
      throw new Error(`Admin locations e2e must run against a *_test database`);
    }

    base = `/${config.apiPrefix}`;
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

  async function register(label: string): Promise<Account> {
    const email = `admin-loc-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const account = {
      id: response.body.user.id as string,
      token: response.body.accessToken as string,
    };
    fixtures.userIds.push(account.id);
    return account;
  }

  const auth = (account?: Account) => (account ? { Authorization: `Bearer ${account.token}` } : {});

  const post = (path: string, body: object, account?: Account) =>
    request(app.getHttpServer())
      .post(`${base}/admin/locations${path}`)
      .set(auth(account))
      .send(body);

  const patch = (path: string, body: object, account?: Account) =>
    request(app.getHttpServer())
      .patch(`${base}/admin/locations${path}`)
      .set(auth(account))
      .send(body);

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    admin = await register('admin');
    user = await register('user');
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  });

  afterEach(async () => {
    // Promotion is reversed before user cleanup, so no other suite sees an admin.
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'USER' } });
    await fixtures.cleanup();
  });

  function uniqueSlug(prefix: string): string {
    return `${prefix}-${RUN_ID}-${randomUUID().slice(0, 6)}`;
  }

  describe('authorization', () => {
    it('rejects anonymous requests', async () => {
      await post('/provinces', { slug: uniqueSlug('p'), name: 'Province' }).expect(401);
    });

    it('rejects a regular USER', async () => {
      const response = await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province' },
        user,
      ).expect(403);
      expect(response.body.code).toBe('FORBIDDEN');
    });

    it('never accepts a role or administrator id from the body', async () => {
      // The role is read from the database before validation runs, so claiming
      // ADMIN in the body cannot get a regular user past the guard.
      await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province', role: 'ADMIN', adminId: admin.id },
        user,
      ).expect(403);

      // An administrator still cannot smuggle fields that DTOs do not define.
      await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province', role: 'ADMIN', adminId: admin.id },
        admin,
      ).expect(400);
    });
  });

  describe('provinces', () => {
    it('creates, updates and rejects duplicates', async () => {
      const slug = uniqueSlug('province');
      const created = await post('/provinces', { slug, name: 'هرمزگان' }, admin).expect(201);

      expect(created.body).toMatchObject({ slug, name: 'هرمزگان' });
      fixtures.provinceIds.push(created.body.id as string);

      const duplicate = await post('/provinces', { slug, name: 'Other' }, admin).expect(409);
      expect(duplicate.body.code).toBe('PROVINCE_SLUG_TAKEN');

      const updated = await patch(
        `/provinces/${created.body.id}`,
        { name: 'هرمزگان جدید' },
        admin,
      ).expect(200);
      expect(updated.body.name).toBe('هرمزگان جدید');

      await patch(`/provinces/${created.body.id}`, { isActive: false }, admin).expect(400);

      const empty = await patch(`/provinces/${created.body.id}`, {}, admin).expect(400);
      expect(empty.body.code).toBe('EMPTY_UPDATE');
    });

    it('rejects an invalid slug and an unknown province', async () => {
      await post('/provinces', { slug: 'Not Valid', name: 'x' }, admin).expect(400);
      await patch('/provinces/00000000-0000-4000-8000-000000000000', { name: 'x' }, admin).expect(
        404,
      );
    });
  });

  describe('cities', () => {
    it('creates a city, rejects a missing parent and a duplicate slug', async () => {
      const province = await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province' },
        admin,
      ).expect(201);
      fixtures.provinceIds.push(province.body.id as string);

      const missing = await post(
        '/cities',
        { provinceId: '00000000-0000-4000-8000-000000000000', slug: uniqueSlug('c'), name: 'x' },
        admin,
      ).expect(400);
      expect(missing.body.code).toBe('PROVINCE_NOT_FOUND');

      const slug = uniqueSlug('city');
      const created = await post(
        '/cities',
        { provinceId: province.body.id, slug, name: 'قشم' },
        admin,
      ).expect(201);
      fixtures.cityIds.push(created.body.id as string);
      expect(created.body).toMatchObject({
        provinceId: province.body.id,
        slug,
        name: 'قشم',
        isActive: true,
      });

      const duplicate = await post(
        '/cities',
        { provinceId: province.body.id, slug, name: 'Other' },
        admin,
      ).expect(409);
      expect(duplicate.body.code).toBe('CITY_SLUG_TAKEN');
    });

    it('deactivation removes a city from the public picker', async () => {
      const province = await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province' },
        admin,
      ).expect(201);
      fixtures.provinceIds.push(province.body.id as string);

      const city = await post(
        '/cities',
        { provinceId: province.body.id, slug: uniqueSlug('c'), name: 'قشم' },
        admin,
      ).expect(201);
      fixtures.cityIds.push(city.body.id as string);

      await patch(`/cities/${city.body.id}`, { isActive: false }, admin).expect(200);

      const publicList = await request(app.getHttpServer())
        .get(`${base}/locations/cities?provinceId=${province.body.id}`)
        .expect(200);
      expect(publicList.body.items).toEqual([]);
    });

    it('forbids a regular USER from updating a city', async () => {
      const province = await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'Province' },
        admin,
      ).expect(201);
      fixtures.provinceIds.push(province.body.id as string);
      const city = await post(
        '/cities',
        { provinceId: province.body.id, slug: uniqueSlug('c'), name: 'قشم' },
        admin,
      ).expect(201);
      fixtures.cityIds.push(city.body.id as string);

      await patch(`/cities/${city.body.id}`, { name: 'Other' }, user).expect(403);
    });
  });

  describe('free zones', () => {
    it('creates, renames and deactivates a free zone', async () => {
      const slug = uniqueSlug('zone');
      const created = await post('/free-zones', { slug, name: 'قشم' }, admin).expect(201);
      fixtures.freeZoneIds.push(created.body.id as string);

      const duplicate = await post('/free-zones', { slug, name: 'Other' }, admin).expect(409);
      expect(duplicate.body.code).toBe('FREE_ZONE_SLUG_TAKEN');

      const renamed = await patch(
        `/free-zones/${created.body.id}`,
        { name: 'قشم آزاد' },
        admin,
      ).expect(200);
      expect(renamed.body.name).toBe('قشم آزاد');

      await patch(`/free-zones/${created.body.id}`, { isActive: false }, admin).expect(200);

      const publicList = await request(app.getHttpServer())
        .get(`${base}/locations/free-zones`)
        .expect(200);
      expect(publicList.body.items.map((item: { id: string }) => item.id)).not.toContain(
        created.body.id,
      );
    });
  });

  describe('admin reads', () => {
    it('rejects anonymous and regular-user reads', async () => {
      await request(app.getHttpServer()).get(`${base}/admin/locations/cities`).expect(401);

      const forbidden = await request(app.getHttpServer())
        .get(`${base}/admin/locations/cities`)
        .set(auth(user))
        .expect(403);
      expect(forbidden.body.code).toBe('FORBIDDEN');
    });

    it('lists retired cities and free zones and filters by province', async () => {
      const province = await post(
        '/provinces',
        { slug: uniqueSlug('p'), name: 'هرمزگان' },
        admin,
      ).expect(201);
      fixtures.provinceIds.push(province.body.id as string);

      const city = await post(
        '/cities',
        { provinceId: province.body.id, slug: uniqueSlug('c'), name: 'قشم' },
        admin,
      ).expect(201);
      fixtures.cityIds.push(city.body.id as string);
      await patch(`/cities/${city.body.id}`, { isActive: false }, admin).expect(200);

      const zone = await post(
        '/free-zones',
        { slug: uniqueSlug('zone'), name: 'کیش' },
        admin,
      ).expect(201);
      fixtures.freeZoneIds.push(zone.body.id as string);
      await patch(`/free-zones/${zone.body.id}`, { isActive: false }, admin).expect(200);

      const provinces = await request(app.getHttpServer())
        .get(`${base}/admin/locations/provinces`)
        .set(auth(admin))
        .expect(200);
      expect(provinces.body.items).toContainEqual(
        expect.objectContaining({ id: province.body.id, name: 'هرمزگان' }),
      );

      const cities = await request(app.getHttpServer())
        .get(`${base}/admin/locations/cities?provinceId=${province.body.id}`)
        .set(auth(admin))
        .expect(200);
      expect(cities.body.items).toEqual([
        expect.objectContaining({ id: city.body.id, provinceId: province.body.id, isActive: false }),
      ]);

      // The public picker hides the retired city.
      const publicCities = await request(app.getHttpServer())
        .get(`${base}/locations/cities?provinceId=${province.body.id}`)
        .expect(200);
      expect(publicCities.body.items).toEqual([]);

      const zones = await request(app.getHttpServer())
        .get(`${base}/admin/locations/free-zones`)
        .set(auth(admin))
        .expect(200);
      expect(zones.body.items).toContainEqual(
        expect.objectContaining({ id: zone.body.id, isActive: false }),
      );

      await request(app.getHttpServer())
        .get(`${base}/admin/locations/cities?provinceId=not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });
  });
});
