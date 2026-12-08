import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';

const PASSWORD = 'Str0ng-Passw0rd!';
const ALLOWED_ORIGIN = 'http://localhost:3000';
const FOREIGN_ORIGIN = 'http://evil.example';
const RUN_ID = randomUUID().slice(0, 8);

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let apiPrefix: string;
  let cookieName: string;

  const emailFor = (label: string): string => `auth-e2e-${RUN_ID}-${label}@example.test`;

  function rawSetCookies(response: request.Response): string[] {
    const header = response.headers['set-cookie'] as unknown;
    if (!header) return [];
    return Array.isArray(header) ? (header as string[]) : [String(header)];
  }

  function refreshCookie(response: request.Response): string | null {
    const raw = rawSetCookies(response).find((cookie) => cookie.startsWith(`${cookieName}=`));
    return raw ? (raw.split(';')[0] ?? null) : null;
  }

  function refreshCookieRaw(response: request.Response): string | undefined {
    return rawSetCookies(response).find((cookie) => cookie.startsWith(`${cookieName}=`));
  }

  function url(path: string): string {
    return `/${apiPrefix}/auth/${path}`;
  }

  function register(email: string, overrides: Record<string, unknown> = {}) {
    return request(app.getHttpServer())
      .post(url('register'))
      .send({ email, password: PASSWORD, ...overrides });
  }

  async function registerAndGet(email: string): Promise<{
    accessToken: string;
    cookie: string | null;
    userId: string;
  }> {
    const response = await register(email).expect(201);
    return {
      accessToken: response.body.accessToken as string,
      cookie: refreshCookie(response),
      userId: response.body.user.id as string,
    };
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
      throw new Error(`Auth e2e must run against a *_test database (got "${databaseName}")`);
    }

    apiPrefix = config.apiPrefix;
    cookieName = config.auth.cookie.name;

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
    // Only users created by this run (email prefix) are removed; sessions go
    // with them through the FK cascade. Nothing else is truncated.
    if (prisma) {
      await prisma.user.deleteMany({ where: { email: { startsWith: `auth-e2e-${RUN_ID}-` } } });
    }
    if (app) await app.close();
  });

  describe('POST /auth/register', () => {
    it('creates a USER account, returns an access token and sets the refresh cookie', async () => {
      const email = emailFor('register');
      const response = await register(email, { name: 'علی رضایی' }).expect(201);

      expect(response.body).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: 900,
        user: { email, name: 'علی رضایی', role: 'USER', status: 'ACTIVE' },
      });
      expect(typeof response.body.accessToken).toBe('string');
      expect(response.body.user.id).toMatch(/^[0-9a-f-]{36}$/i);

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email },
        select: { passwordHash: true, role: true },
      });
      expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
      expect(stored.role).toBe('USER');

      const rawCookie = refreshCookieRaw(response);
      expect(rawCookie).toBeDefined();
      expect(rawCookie).toContain(`${cookieName}=`);
      expect(rawCookie).toMatch(/HttpOnly/i);
      expect(rawCookie).toMatch(/SameSite=Lax/i);
      expect(rawCookie).toContain(`Path=/${apiPrefix}/auth`);
      expect(rawCookie).not.toMatch(/Secure/i); // COOKIE_SECURE=false in tests

      const body = JSON.stringify(response.body);
      expect(body).not.toContain('passwordHash');
      expect(body).not.toContain('refreshToken');
      expect(body).not.toContain(stored.passwordHash);
      expect(body).not.toContain(refreshCookie(response) ?? 'missing-cookie-value');
    });

    it('rejects a duplicate email with 409', async () => {
      const email = emailFor('duplicate');
      await register(email).expect(201);
      await register(email).expect(409);
    });

    it('rejects invalid emails and passwords', async () => {
      await register('not-an-email').expect(400);
      await register(emailFor('short'), { password: 'short' }).expect(400);
      await register(emailFor('long'), { password: 'x'.repeat(129) }).expect(400);
      const email = emailFor('same-as-email');
      await register(email, { password: email }).expect(400);
    });

    it('ignores a client-supplied role', async () => {
      const response = await register(emailFor('admin-attempt'), { role: 'ADMIN' }).expect(400);
      expect(response.body.statusCode).toBe(400);
    });
  });

  describe('POST /auth/login', () => {
    it('logs in with correct credentials and updates lastLoginAt', async () => {
      const email = emailFor('login');
      await register(email).expect(201);

      const response = await request(app.getHttpServer())
        .post(url('login'))
        .send({ email, password: PASSWORD })
        .expect(200);

      expect(response.body.user.email).toBe(email);
      expect(typeof response.body.accessToken).toBe('string');
      expect(refreshCookie(response)).not.toBeNull();

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email },
        select: { lastLoginAt: true },
      });
      expect(stored.lastLoginAt).not.toBeNull();
    });

    it('normalizes email casing and whitespace', async () => {
      const email = emailFor('normalize');
      await register(email).expect(201);

      await request(app.getHttpServer())
        .post(url('login'))
        .send({ email: `  ${email.toUpperCase()}  `, password: PASSWORD })
        .expect(200);
    });

    it('returns the same generic error for a wrong password and an unknown email', async () => {
      const email = emailFor('generic');
      await register(email).expect(201);

      const wrongPassword = await request(app.getHttpServer())
        .post(url('login'))
        .send({ email, password: 'Wrong-Password-123' })
        .expect(401);

      const unknownEmail = await request(app.getHttpServer())
        .post(url('login'))
        .send({ email: emailFor('does-not-exist'), password: PASSWORD })
        .expect(401);

      expect(wrongPassword.body.message).toBe('Invalid email or password');
      expect(unknownEmail.body.message).toBe(wrongPassword.body.message);
    });

    it('rejects a suspended user', async () => {
      const email = emailFor('suspended');
      await register(email).expect(201);
      await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });

      const response = await request(app.getHttpServer())
        .post(url('login'))
        .send({ email, password: PASSWORD })
        .expect(403);

      expect(response.body.message).toBe('Account is not active');
    });

    it('rejects a soft-deleted user', async () => {
      const email = emailFor('deleted');
      await register(email).expect(201);
      await prisma.user.update({ where: { email }, data: { deletedAt: new Date() } });

      await request(app.getHttpServer())
        .post(url('login'))
        .send({ email, password: PASSWORD })
        .expect(403);
    });
  });

  describe('POST /auth/refresh', () => {
    it('rotates the refresh token and issues a usable access token', async () => {
      const email = emailFor('refresh');
      const { cookie } = await registerAndGet(email);

      const response = await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);

      const rotatedCookie = refreshCookie(response);
      expect(rotatedCookie).not.toBeNull();
      expect(rotatedCookie).not.toBe(cookie);
      expect(typeof response.body.accessToken).toBe('string');
      expect(response.body.user.email).toBe(email);

      await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', `Bearer ${response.body.accessToken as string}`)
        .expect(200);

      // Absolute expiry is preserved: the new cookie still expires at most
      // one refresh-TTL from now.
      const rawCookie = refreshCookieRaw(response) ?? '';
      const maxAge = Number(/Max-Age=(\d+)/i.exec(rawCookie)?.[1] ?? '0');
      expect(maxAge).toBeGreaterThan(0);
      expect(maxAge).toBeLessThanOrEqual(30 * 24 * 60 * 60);
    });

    it('detects refresh-token reuse and revokes the family', async () => {
      const email = emailFor('reuse');
      const { cookie } = await registerAndGet(email);

      const rotated = await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);

      const replay = await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);
      expect(replay.body.message).toBe('Refresh token missing or invalid');

      // The whole family, including the freshly rotated session, is gone.
      await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', `Bearer ${rotated.body.accessToken as string}`)
        .expect(401);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', refreshCookie(rotated) as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);
    });

    it('rejects a missing or malformed refresh cookie', async () => {
      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', `${cookieName}=not-a-real-token`)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);
    });

    it('never accepts a refresh token from the request body', async () => {
      const email = emailFor('body-token');
      const { cookie } = await registerAndGet(email);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Origin', ALLOWED_ORIGIN)
        .send({ refreshToken: cookie?.split('=')[1] })
        .expect(401);
    });

    it('rejects foreign origins', async () => {
      const email = emailFor('csrf-refresh');
      const { cookie } = await registerAndGet(email);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', FOREIGN_ORIGIN)
        .expect(403);

      // The session is untouched and still works from an allowed origin.
      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes the session, clears the cookie and is idempotent', async () => {
      const email = emailFor('logout');
      const { cookie } = await registerAndGet(email);

      const response = await request(app.getHttpServer())
        .post(url('logout'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(204);

      const rawCookie = refreshCookieRaw(response) ?? '';
      expect(rawCookie).toMatch(new RegExp(`^${cookieName}=;`));
      expect(rawCookie).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(rawCookie).toMatch(/HttpOnly/i);
      expect(rawCookie).toContain(`Path=/${apiPrefix}/auth`);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);

      await request(app.getHttpServer())
        .post(url('logout'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(204);
    });

    it('rejects foreign origins without revoking the session', async () => {
      const email = emailFor('csrf-logout');
      const { cookie } = await registerAndGet(email);

      await request(app.getHttpServer())
        .post(url('logout'))
        .set('Cookie', cookie as string)
        .set('Origin', FOREIGN_ORIGIN)
        .expect(403);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);
    });

    it('succeeds without a cookie', async () => {
      await request(app.getHttpServer())
        .post(url('logout'))
        .set('Origin', ALLOWED_ORIGIN)
        .expect(204);
    });
  });

  describe('GET /auth/me', () => {
    it('requires an access token', async () => {
      await request(app.getHttpServer()).get(url('me')).expect(401);
      await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', 'Bearer not-a-token')
        .expect(401);
    });

    it('returns the authenticated user without sensitive fields', async () => {
      const email = emailFor('me');
      const { accessToken, userId } = await registerAndGet(email);

      const response = await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toMatchObject({ id: userId, email, role: 'USER', status: 'ACTIVE' });
      expect(Object.keys(response.body).sort()).toEqual([
        'createdAt',
        'email',
        'id',
        'name',
        'role',
        'status',
      ]);
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('rejects an access token whose session was revoked', async () => {
      const { accessToken, cookie } = await registerAndGet(emailFor('revoked-session'));

      await request(app.getHttpServer())
        .post(url('logout'))
        .set('Cookie', cookie as string)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(204);

      await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);
    });

    it('rejects an access token of a suspended user', async () => {
      const email = emailFor('suspended-token');
      const { accessToken } = await registerAndGet(email);

      await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });

      await request(app.getHttpServer())
        .get(url('me'))
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);
    });
  });

  describe('route protection', () => {
    it('keeps /health public while /auth/me is protected', async () => {
      await request(app.getHttpServer()).get('/health').expect(200);
      await request(app.getHttpServer()).get(url('me')).expect(401);
    });

    it('returns the standard error envelope for unauthenticated requests', async () => {
      const response = await request(app.getHttpServer()).get(url('me')).expect(401);

      expect(response.body).toMatchObject({
        statusCode: 401,
        path: `/api/v1/auth/me`,
        method: 'GET',
      });
      expect(typeof response.body.timestamp).toBe('string');
    });
  });
});
