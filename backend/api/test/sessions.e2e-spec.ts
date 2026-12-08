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
const RUN_ID = randomUUID().slice(0, 8);

interface SessionPayload {
  accessToken: string;
  cookie: string;
  userId: string;
}

interface SessionRow {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  ipAddress: string | null;
  active: boolean;
  current: boolean;
}

interface SessionPage {
  items: SessionRow[];
  nextCursor: string | null;
}

describe('Sessions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let apiPrefix: string;
  let cookieName: string;

  const emailFor = (label: string): string => `sessions-e2e-${RUN_ID}-${label}@example.test`;

  function rawSetCookies(response: request.Response): string[] {
    const header = response.headers['set-cookie'] as unknown;
    if (!header) return [];
    return Array.isArray(header) ? (header as string[]) : [String(header)];
  }

  function refreshCookie(response: request.Response): string {
    const raw = rawSetCookies(response).find((cookie) => cookie.startsWith(`${cookieName}=`));
    return raw ? (raw.split(';')[0] ?? '') : '';
  }

  function url(path: string): string {
    return `/${apiPrefix}/auth/${path}`;
  }

  function auth(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  async function register(label: string): Promise<SessionPayload> {
    const response = await request(app.getHttpServer())
      .post(url('register'))
      .send({ email: emailFor(label), password: PASSWORD })
      .expect(201);

    return {
      accessToken: response.body.accessToken as string,
      cookie: refreshCookie(response),
      userId: response.body.user.id as string,
    };
  }

  async function login(label: string): Promise<SessionPayload> {
    const response = await request(app.getHttpServer())
      .post(url('login'))
      .send({ email: emailFor(label), password: PASSWORD })
      .expect(200);

    return {
      accessToken: response.body.accessToken as string,
      cookie: refreshCookie(response),
      userId: response.body.user.id as string,
    };
  }

  async function listSessions(
    token: string,
    query: { limit?: number | string; cursor?: string } = {},
  ): Promise<request.Response> {
    return request(app.getHttpServer())
      .get(url('sessions'))
      .query(query)
      .set(auth(token))
      .expect(200);
  }

  function pageOf(response: request.Response): SessionPage {
    return response.body as SessionPage;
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
      throw new Error(`Sessions e2e must run against a *_test database (got "${databaseName}")`);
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
    if (prisma) {
      await prisma.user.deleteMany({ where: { email: { startsWith: `sessions-e2e-${RUN_ID}-` } } });
    }
    if (app) await app.close();
  });

  describe('authentication', () => {
    it('requires an access token for every session endpoint', async () => {
      await request(app.getHttpServer()).get(url('sessions')).expect(401);
      await request(app.getHttpServer())
        .delete(url(`sessions/${randomUUID()}`))
        .expect(401);
      await request(app.getHttpServer()).post(url('logout-all')).expect(401);
    });
  });

  describe('GET /auth/sessions', () => {
    it("lists only the caller's sessions, flags the current one and leaks nothing sensitive", async () => {
      const first = await register('list');
      const second = await login('list');
      await register('list-other');

      const response = await listSessions(second.accessToken);
      const page = pageOf(response);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).toBeNull();

      for (const session of page.items) {
        expect(Object.keys(session).sort()).toEqual([
          'active',
          'createdAt',
          'current',
          'expiresAt',
          'id',
          'ipAddress',
          'lastUsedAt',
          'userAgent',
        ]);
      }

      expect(page.items.filter((session) => session.current)).toHaveLength(1);
      expect(page.items.every((session) => session.active)).toBe(true);

      const body = JSON.stringify(response.body);
      for (const forbidden of ['tokenHash', 'familyId', 'parentSessionId', 'refreshToken']) {
        expect(body).not.toContain(forbidden);
      }

      expect(first.userId).toBe(second.userId);
    });

    it('identifies the current session from the validated access token', async () => {
      await register('current');
      const second = await login('current');
      const third = await login('current');

      const firstList = pageOf(await listSessions(second.accessToken));
      const secondList = pageOf(await listSessions(third.accessToken));

      const currentOf = (page: SessionPage): string =>
        page.items.find((session) => session.current)?.id ?? '';

      expect(currentOf(firstList)).not.toBe('');
      expect(currentOf(secondList)).not.toBe('');
      expect(currentOf(firstList)).not.toBe(currentOf(secondList));
      expect(firstList.items.map((session) => session.id).sort()).toEqual(
        secondList.items.map((session) => session.id).sort(),
      );
    });

    it("never returns another user's sessions", async () => {
      const owner = await register('isolation-owner');
      const intruder = await register('isolation-intruder');

      const ownerPage = pageOf(await listSessions(owner.accessToken));
      const intruderPage = pageOf(await listSessions(intruder.accessToken));

      expect(ownerPage.items).toHaveLength(1);
      expect(intruderPage.items).toHaveLength(1);

      const ownerIds = ownerPage.items.map((session) => session.id);
      const intruderIds = intruderPage.items.map((session) => session.id);
      expect(ownerIds.some((id) => intruderIds.includes(id))).toBe(false);
    });
  });

  describe('GET /auth/sessions pagination', () => {
    it('walks pages with a stable cursor and no duplicates', async () => {
      const session = await register('pagination');
      for (let index = 0; index < 4; index += 1) {
        await login('pagination');
      }

      const all = pageOf(await listSessions(session.accessToken));
      expect(all.items).toHaveLength(5);
      expect(all.nextCursor).toBeNull();

      const firstPage = pageOf(await listSessions(session.accessToken, { limit: 2 }));
      expect(firstPage.items).toHaveLength(2);
      expect(firstPage.nextCursor).toEqual(expect.any(String));

      const secondPage = pageOf(
        await listSessions(session.accessToken, {
          limit: 2,
          cursor: firstPage.nextCursor ?? '',
        }),
      );
      expect(secondPage.items).toHaveLength(2);
      expect(secondPage.nextCursor).toEqual(expect.any(String));

      const lastPage = pageOf(
        await listSessions(session.accessToken, {
          limit: 2,
          cursor: secondPage.nextCursor ?? '',
        }),
      );
      expect(lastPage.items).toHaveLength(1);
      expect(lastPage.nextCursor).toBeNull();

      const collected = [...firstPage.items, ...secondPage.items, ...lastPage.items].map(
        (row) => row.id,
      );
      expect(new Set(collected).size).toBe(5);
      expect(collected.sort()).toEqual(all.items.map((row) => row.id).sort());

      // Newest first: createdAt never increases between pages.
      const timestamps = [...firstPage.items, ...secondPage.items, ...lastPage.items].map((row) =>
        Date.parse(row.createdAt),
      );
      const sorted = [...timestamps].sort((a, b) => b - a);
      expect(timestamps).toEqual(sorted);
    });

    it('applies the default page size and accepts the maximum', async () => {
      const session = await register('pagination-default');

      const defaults = pageOf(await listSessions(session.accessToken));
      expect(defaults.items).toHaveLength(1);

      const maximum = await listSessions(session.accessToken, { limit: 100 });
      expect(maximum.body.items).toHaveLength(1);
    });

    it.each([
      ['limit=0', { limit: 0 }],
      ['limit=101', { limit: 101 }],
      ['limit=abc', { limit: 'abc' }],
      ['limit=-1', { limit: -1 }],
    ])('rejects an invalid limit (%s)', async (_label, query) => {
      const session = await register(`pagination-limit-${String(_label).replace(/\W+/g, '-')}`);

      const response = await request(app.getHttpServer())
        .get(url('sessions'))
        .query(query)
        .set(auth(session.accessToken))
        .expect(400);

      expect(response.body.statusCode).toBe(400);
    });

    it.each([
      ['garbage', 'not-a-cursor'],
      ['non-JSON base64', Buffer.from('hello world').toString('base64url')],
      [
        'wrong JSON shape',
        Buffer.from(JSON.stringify({ c: 'not-a-date', i: 'not-a-uuid' })).toString('base64url'),
      ],
      [
        'invalid date',
        Buffer.from(JSON.stringify({ c: 'x', i: randomUUID() })).toString('base64url'),
      ],
    ])('rejects an invalid cursor (%s)', async (_label, cursor) => {
      const session = await register(`pagination-cursor-${String(_label).replace(/\W+/g, '-')}`);

      const response = await request(app.getHttpServer())
        .get(url('sessions'))
        .query({ cursor })
        .set(auth(session.accessToken))
        .expect(400);

      expect(response.body.message).toBe('Invalid pagination cursor');
    });

    it('keeps pagination scoped to the calling user even when reusing a cursor', async () => {
      const owner = await register('pagination-isolation');
      await login('pagination-isolation');
      await login('pagination-isolation');

      const other = await register('pagination-isolation-other');
      const otherPage = pageOf(await listSessions(other.accessToken));
      const otherIds = otherPage.items.map((row) => row.id);

      const ownerPage = pageOf(await listSessions(owner.accessToken, { limit: 1 }));
      const reused = pageOf(
        await listSessions(other.accessToken, {
          limit: 100,
          cursor: ownerPage.nextCursor ?? '',
        }),
      );

      expect(reused.items.every((row) => otherIds.includes(row.id))).toBe(true);
      expect(reused.items.some((row) => ownerPage.items.some((own) => own.id === row.id))).toBe(
        false,
      );
    });
  });

  describe('DELETE /auth/sessions/:id', () => {
    it('revokes one owned session, invalidates its refresh token and is idempotent', async () => {
      const primary = await register('delete');
      const secondary = await login('delete');

      const listed = pageOf(await listSessions(primary.accessToken));
      const target = listed.items.find((session) => !session.current);
      expect(target).toBeDefined();

      await request(app.getHttpServer())
        .delete(url(`sessions/${target?.id as string}`))
        .set(auth(primary.accessToken))
        .expect(204);

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', secondary.cookie)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(401);

      await request(app.getHttpServer()).get(url('me')).set(auth(primary.accessToken)).expect(200);

      const afterRevoke = pageOf(await listSessions(primary.accessToken));
      const revoked = afterRevoke.items.find((session) => session.id === target?.id);
      expect(revoked?.active).toBe(false);

      await request(app.getHttpServer())
        .delete(url(`sessions/${target?.id as string}`))
        .set(auth(primary.accessToken))
        .expect(204);
    });

    it('rejects revoking the session that authenticates the request', async () => {
      const session = await register('delete-current');

      const listed = pageOf(await listSessions(session.accessToken));
      const current = listed.items.find((item) => item.current);

      await request(app.getHttpServer())
        .delete(url(`sessions/${current?.id as string}`))
        .set(auth(session.accessToken))
        .expect(204);

      await request(app.getHttpServer()).get(url('me')).set(auth(session.accessToken)).expect(401);
    });

    it("cannot revoke another user's session", async () => {
      const owner = await register('cross-owner');
      const intruder = await register('cross-intruder');

      const ownerSessions = pageOf(await listSessions(owner.accessToken));
      const ownerSessionId = ownerSessions.items[0]?.id as string;

      const response = await request(app.getHttpServer())
        .delete(url(`sessions/${ownerSessionId}`))
        .set(auth(intruder.accessToken))
        .expect(404);

      expect(response.body.message).toBe('Session not found');

      await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', owner.cookie)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);
    });

    it.each([
      ['a non-UUID id', 'not-a-uuid'],
      ['an unknown UUID', randomUUID()],
    ])('returns the consistent 404 for %s', async (_label, sessionId) => {
      const session = await register(`invalid-${String(_label).replace(/\s+/g, '-')}`);

      const response = await request(app.getHttpServer())
        .delete(url(`sessions/${sessionId}`))
        .set(auth(session.accessToken))
        .expect(404);

      expect(response.body.message).toBe('Session not found');
      expect(response.body.statusCode).toBe(404);
    });
  });

  describe('POST /auth/logout-all', () => {
    it('revokes every active session of the caller, clears the cookie and leaves other users alone', async () => {
      const first = await register('logout-all');
      const second = await login('logout-all');
      const bystander = await register('logout-all-bystander');

      const response = await request(app.getHttpServer())
        .post(url('logout-all'))
        .set(auth(second.accessToken))
        .expect(200);

      expect(response.body).toEqual({ revokedCount: 2 });

      // The refresh cookie is cleared with the same attributes used to set it.
      const cleared = rawSetCookies(response).find((cookie) => cookie.startsWith(`${cookieName}=`));
      expect(cleared).toBeDefined();
      expect(cleared).toMatch(new RegExp(`^${cookieName}=;`));
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(cleared).toMatch(/HttpOnly/i);
      expect(cleared).toMatch(/SameSite=Lax/i);
      expect(cleared).toContain(`Path=/${apiPrefix}/auth`);

      await request(app.getHttpServer()).get(url('me')).set(auth(first.accessToken)).expect(401);
      await request(app.getHttpServer()).get(url('me')).set(auth(second.accessToken)).expect(401);

      for (const cookie of [first.cookie, second.cookie]) {
        await request(app.getHttpServer())
          .post(url('refresh'))
          .set('Cookie', cookie)
          .set('Origin', ALLOWED_ORIGIN)
          .expect(401);
      }

      await request(app.getHttpServer())
        .get(url('me'))
        .set(auth(bystander.accessToken))
        .expect(200);

      const rotated = await request(app.getHttpServer())
        .post(url('refresh'))
        .set('Cookie', bystander.cookie)
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);

      const bystanderSessions = pageOf(await listSessions(rotated.body.accessToken as string));
      // One rotated predecessor plus the freshly rotated session.
      expect(bystanderSessions.items).toHaveLength(2);
      const activeRows = bystanderSessions.items.filter((row) => row.active);
      expect(activeRows).toHaveLength(1);
      expect(activeRows[0]?.current).toBe(true);
    });
  });
});
