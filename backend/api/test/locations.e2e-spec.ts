import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MarketplaceFixtures } from './marketplace.fixtures';

/**
 * Public location catalog (P4-04.3).
 *
 * Exercises the anonymous routes exactly as the frontend will call them: a
 * province/city/free-zone list with no audit fields and active-row filtering,
 * plus a regression check that the public taxonomy endpoints are unchanged.
 */

describe('Public location catalog (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let fixtures: MarketplaceFixtures;
  let place: Awaited<ReturnType<MarketplaceFixtures['location']>>;

  jest.setTimeout(60_000);

  const get = (path: string) => request(app.getHttpServer()).get(`${base}${path}`);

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
      throw new Error(`Locations e2e must run against a *_test database (got "${databaseName}")`);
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

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    place = await fixtures.location();
  });

  afterEach(async () => {
    await fixtures.cleanup();
  });

  it('serves provinces anonymously with only id, slug and name', async () => {
    const response = await get('/locations/provinces').expect(200);

    expect(response.body.items).toEqual(
      expect.arrayContaining([
        { id: place.province.id, slug: place.province.slug, name: expect.any(String) },
      ]),
    );
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(['id', 'name', 'slug']);
    }
  });

  it('serves only active cities and honours the province filter', async () => {
    const inactive = await prisma.city.create({
      data: {
        provinceId: place.province.id,
        slug: `${place.city.slug}-inactive`,
        name: 'Hidden city',
        isActive: false,
      },
      select: { id: true },
    });
    fixtures.cityIds.push(inactive.id);

    const response = await get(`/locations/cities?provinceId=${place.province.id}`).expect(200);
    const ids = response.body.items.map((item: { id: string }) => item.id);

    expect(ids).toContain(place.city.id);
    expect(ids).not.toContain(inactive.id);
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(['id', 'name', 'provinceId', 'slug']);
    }
  });

  it('serves the whole active city catalog when no filter is given', async () => {
    const response = await get('/locations/cities').expect(200);
    const ids = response.body.items.map((item: { id: string }) => item.id);

    expect(ids).toContain(place.city.id);
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(['id', 'name', 'provinceId', 'slug']);
    }
  });

  it('returns an empty city list for an unknown province instead of a 404', async () => {
    const response = await get(
      `/locations/cities?provinceId=${'00000000-0000-4000-8000-000000000000'}`,
    ).expect(200);

    expect(response.body.items).toEqual([]);
  });

  it('rejects a malformed provinceId and an unknown query parameter', async () => {
    const malformed = await get('/locations/cities?provinceId=not-a-uuid').expect(400);
    expect(malformed.body.statusCode).toBe(400);

    await get('/locations/cities?includeInactive=true').expect(400);
    await get('/locations/provinces?includeInactive=true').expect(400);
    await get('/locations/free-zones?limit=10').expect(400);
  });

  it('serves only active free zones with the documented shape', async () => {
    const retired = await prisma.freeZone.create({
      data: { slug: `${place.freeZone.slug}-retired`, name: 'Retired zone', isActive: false },
      select: { id: true },
    });
    fixtures.freeZoneIds.push(retired.id);

    const response = await get('/locations/free-zones').expect(200);
    const ids = response.body.items.map((item: { id: string }) => item.id);

    expect(ids).toContain(place.freeZone.id);
    expect(ids).not.toContain(retired.id);
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(['id', 'name', 'slug']);
    }
  });

  it('keeps the existing public taxonomy endpoints working', async () => {
    const response = await get('/taxonomy/categories').expect(200);
    expect(Array.isArray(response.body.items)).toBe(true);

    await get('/taxonomy/makes').expect(200);
    await get('/taxonomy/attributes').expect(200);
  });
});
