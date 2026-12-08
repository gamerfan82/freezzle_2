import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';

const PASSWORD = 'Str0ng-Passw0rd!';
const ALLOWED_ORIGIN = 'http://localhost:3000';
const RUN_ID = randomUUID().slice(0, 8);

// Deliberately low, configurable limits. These are read while the testing
// module boots, before the throttler is configured.
process.env.AUTH_THROTTLE_LOGIN_LIMIT = '3';
process.env.AUTH_THROTTLE_LOGIN_TTL_SECONDS = '1';
process.env.AUTH_THROTTLE_REGISTER_LIMIT = '2';
process.env.AUTH_THROTTLE_REGISTER_TTL_SECONDS = '60';
process.env.AUTH_THROTTLE_REFRESH_LIMIT = '2';
process.env.AUTH_THROTTLE_REFRESH_TTL_SECONDS = '60';

const LOGIN_LIMIT = 3;
const REGISTER_LIMIT = 2;
const REFRESH_LIMIT = 2;

describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let apiPrefix: string;

  const emailFor = (label: string): string => `throttle-e2e-${RUN_ID}-${label}@example.test`;

  function url(path: string): string {
    return `/${apiPrefix}/auth/${path}`;
  }

  beforeAll(async () => {
    // Imported dynamically: `ConfigModule.forRoot()` captures the environment
    // when the module file is first evaluated, so the limits above must be set
    // before this import happens.
    const { AppModule } = await import('../src/app.module');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    const config = app.get(AppConfigService);

    const databaseName = decodeURIComponent(
      new URL(config.databaseUrl).pathname.replace(/^\//, ''),
    );
    if (!databaseName.endsWith('_test')) {
      throw new Error(`Rate-limit e2e must run against a *_test database (got "${databaseName}")`);
    }

    apiPrefix = config.apiPrefix;

    app.setGlobalPrefix(apiPrefix, {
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
    if (prisma) {
      await prisma.user.deleteMany({ where: { email: { startsWith: `throttle-e2e-${RUN_ID}-` } } });
    }
    if (app) await app.close();
  });

  it('limits login attempts per IP without revealing whether the email exists', async () => {
    // Create the account directly so the registration bucket stays untouched
    // for its own test.
    await prisma.user.create({
      data: { email: emailFor('login-known'), passwordHash: 'not-a-real-hash' },
    });

    const attempt = (email: string) =>
      request(app.getHttpServer())
        .post(url('login'))
        .send({ email, password: 'Wrong-Password-123' });

    for (let index = 0; index < LOGIN_LIMIT; index += 1) {
      await attempt(emailFor('login-known')).expect(401);
    }

    const throttledKnown = await attempt(emailFor('login-known')).expect(429);
    const throttledUnknown = await attempt(emailFor('login-unknown')).expect(429);

    // Identical responses: the limiter is keyed by IP and route, never email.
    expect(throttledKnown.body.statusCode).toBe(429);
    expect(throttledUnknown.body.message).toBe(throttledKnown.body.message);
    expect(JSON.stringify(throttledUnknown.body)).not.toContain('login-unknown');
    expect(JSON.stringify(throttledKnown.body)).not.toContain('login-known');

    // TTL is configured to one second; after it elapses the bucket refills.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await attempt(emailFor('login-known')).expect(401);
  });

  it('limits registration attempts', async () => {
    for (let index = 0; index < REGISTER_LIMIT; index += 1) {
      await request(app.getHttpServer())
        .post(url('register'))
        .send({ email: emailFor(`register-${index}`), password: PASSWORD })
        .expect(201);
    }

    const throttled = await request(app.getHttpServer())
      .post(url('register'))
      .send({ email: emailFor('register-overflow'), password: PASSWORD })
      .expect(429);

    expect(throttled.body.statusCode).toBe(429);
  });

  it('limits refresh attempts', async () => {
    for (let index = 0; index < REFRESH_LIMIT; index += 1) {
      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);
    }

    const throttled = await request(app.getHttpServer())
      .post(url('refresh'))
      .set('Origin', ALLOWED_ORIGIN)
      .expect(429);

    expect(throttled.body.statusCode).toBe(429);
  });
});
