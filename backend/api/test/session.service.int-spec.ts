import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'node:crypto';

import type { AppConfigService } from '../src/config/app-config.service';
import type { AuthSettings } from '../src/config/configuration';
import { PrismaService } from '../src/database/prisma.service';
import {
  InvalidSessionError,
  SESSION_IP_MAX_LENGTH,
  SESSION_USER_AGENT_MAX_LENGTH,
  SessionService,
} from '../src/auth/session/session.service';
import { TokenService } from '../src/auth/token/token.service';

const prisma = new PrismaService();
const createdUserIds: string[] = [];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeAuth(overrides: Partial<AuthSettings> = {}): AuthSettings {
  return {
    jwtAccessSecret: 'integration-test-signing-secret-0123456789',
    accessTtlSeconds: 900,
    issuer: 'freezzle-api',
    audience: 'freezzle-web',
    refreshTtlDays: 30,
    refreshTtlSeconds: 30 * 24 * 60 * 60,
    maxActiveSessions: 10,
    cookie: {
      name: 'fz_refresh',
      path: '/api/v1/auth',
      secure: false,
      maxAgeSeconds: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: true,
    },
    argon2: { memoryKib: 8192, timeCost: 2, parallelism: 1 },
    throttle: {
      login: { limit: 10, ttlSeconds: 60 },
      register: { limit: 5, ttlSeconds: 300 },
      refresh: { limit: 60, ttlSeconds: 60 },
    },
    ...overrides,
  };
}

function makeService(overrides: Partial<AuthSettings> = {}): SessionService {
  const auth = makeAuth(overrides);
  const appConfig = { auth } as unknown as AppConfigService;
  return new SessionService(prisma, new TokenService(new JwtService({}), appConfig), appConfig);
}

const service = makeService();

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

async function createUser(): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: `session-it-${randomUUID()}@example.test`,
      passwordHash: 'not-a-real-argon2-hash',
    },
    select: { id: true },
  });

  createdUserIds.push(user.id);
  return user.id;
}

function activeSessionCount(userId: string): Promise<number> {
  return prisma.session.count({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
  });
}

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  // Only the users created by this suite are removed; the cascade clears their
  // sessions. Nothing else in the test database is touched.
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});

describe('SessionService — creation', () => {
  it('persists only the SHA-256 hash of the refresh token', async () => {
    const userId = await createUser();

    const issued = await service.createSession(userId, {
      userAgent: 'jest-agent/1.0',
      ipAddress: '203.0.113.7',
    });

    const row = await prisma.session.findUniqueOrThrow({ where: { id: issued.session.id } });

    expect(row.tokenHash).toHaveLength(64);
    expect(row.tokenHash).toBe(sha256(issued.refreshToken));
    expect(row.tokenHash).not.toBe(issued.refreshToken);

    const storedRawToken = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count FROM "Session" WHERE "tokenHash" = ${issued.refreshToken}
    `;
    expect(Number(storedRawToken[0]?.count ?? -1n)).toBe(0);

    expect(row.familyId).toMatch(UUID_PATTERN);
    expect(row.revokedAt).toBeNull();
    expect(row.revokedReason).toBeNull();
    expect(row.userAgent).toBe('jest-agent/1.0');
    expect(row.ipAddress).toBe('203.0.113.7');
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(30 * 24 * 60 * 60 * 1000);
    expect(issued.session.active).toBe(true);
    expect(issued.session).not.toHaveProperty('tokenHash');
  });

  it('stores distinct hashes for each new session', async () => {
    const userId = await createUser();

    await service.createSession(userId);
    await service.createSession(userId);

    const rows = await prisma.session.findMany({
      where: { userId },
      select: { tokenHash: true, familyId: true },
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]?.tokenHash).not.toBe(rows[1]?.tokenHash);
    expect(rows[0]?.familyId).not.toBe(rows[1]?.familyId);
  });

  it('truncates oversized client metadata and strips control characters', async () => {
    const userId = await createUser();

    const issued = await service.createSession(userId, {
      userAgent: 'a'.repeat(2000),
      ipAddress: '9'.repeat(120),
    });

    const longRow = await prisma.session.findUniqueOrThrow({
      where: { id: issued.session.id },
      select: { userAgent: true, ipAddress: true },
    });
    expect(longRow.userAgent).toHaveLength(SESSION_USER_AGENT_MAX_LENGTH);
    expect(longRow.ipAddress).toHaveLength(SESSION_IP_MAX_LENGTH);

    const cleaned = await service.createSession(userId, {
      userAgent: 'agent\r\ninjected',
      ipAddress: '  198.51.100.4  ',
    });
    const cleanedRow = await prisma.session.findUniqueOrThrow({
      where: { id: cleaned.session.id },
      select: { userAgent: true, ipAddress: true },
    });
    expect(cleanedRow.userAgent).toBe('agent  injected');
    expect(cleanedRow.ipAddress).toBe('198.51.100.4');
  });

  it('stores NULL metadata when none is supplied', async () => {
    const userId = await createUser();

    const issued = await service.createSession(userId);
    const row = await prisma.session.findUniqueOrThrow({
      where: { id: issued.session.id },
      select: { userAgent: true, ipAddress: true },
    });

    expect(row.userAgent).toBeNull();
    expect(row.ipAddress).toBeNull();
  });
});

describe('SessionService — rotation', () => {
  it('rotates to a new token in the same family and invalidates the old one', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId, { userAgent: 'ua-1' });
    const second = await service.rotateRefreshToken(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.session.id).not.toBe(first.session.id);
    expect(second.session.active).toBe(true);

    const oldRow = await prisma.session.findUniqueOrThrow({ where: { id: first.session.id } });
    const newRow = await prisma.session.findUniqueOrThrow({ where: { id: second.session.id } });

    expect(oldRow.revokedAt).not.toBeNull();
    // ROTATED is the explicit rotation marker.
    expect(oldRow.revokedReason).toBe('ROTATED');
    expect(newRow.parentSessionId).toBe(first.session.id);
    expect(newRow.familyId).toBe(oldRow.familyId);
    expect(newRow.tokenHash).toBe(sha256(second.refreshToken));
    // Rotation inherits the client metadata when none is supplied.
    expect(newRow.userAgent).toBe('ua-1');
  });

  it('preserves the original absolute expiration across repeated rotations', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId);
    const firstRow = await prisma.session.findUniqueOrThrow({
      where: { id: first.session.id },
      select: { expiresAt: true },
    });

    const second = await service.rotateRefreshToken(first.refreshToken);
    const third = await service.rotateRefreshToken(second.refreshToken);
    const fourth = await service.rotateRefreshToken(third.refreshToken);

    const rows = await prisma.session.findMany({
      where: {
        familyId: (
          await prisma.session.findUniqueOrThrow({
            where: { id: fourth.session.id },
            select: { familyId: true },
          })
        ).familyId,
      },
      select: { expiresAt: true },
    });

    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.expiresAt.getTime()).toBe(firstRow.expiresAt.getTime());
    }
    expect(fourth.session.expiresAt.getTime()).toBe(firstRow.expiresAt.getTime());
  });

  it('accepts replacement client metadata on rotation', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId, { userAgent: 'old-agent' });
    const second = await service.rotateRefreshToken(first.refreshToken, {
      userAgent: 'new-agent',
      ipAddress: '198.51.100.9',
    });

    const row = await prisma.session.findUniqueOrThrow({
      where: { id: second.session.id },
      select: { userAgent: true, ipAddress: true },
    });

    expect(row.userAgent).toBe('new-agent');
    expect(row.ipAddress).toBe('198.51.100.9');
  });
});

describe('SessionService — reuse detection', () => {
  it('revokes the whole family when a rotated token is presented again', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId);
    const second = await service.rotateRefreshToken(first.refreshToken);
    const familyId = (
      await prisma.session.findUniqueOrThrow({
        where: { id: second.session.id },
        select: { familyId: true },
      })
    ).familyId;

    await expect(service.rotateRefreshToken(first.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );

    const family = await prisma.session.findMany({ where: { familyId } });
    expect(family).toHaveLength(2);

    const predecessor = family.find((session) => session.id === first.session.id);
    const successor = family.find((session) => session.id === second.session.id);

    expect(predecessor?.revokedAt).not.toBeNull();
    // The predecessor keeps its ROTATED marker; only sessions that were still
    // active are re-stamped with the reuse reason.
    expect(predecessor?.revokedReason).toBe('ROTATED');
    expect(successor?.revokedAt).not.toBeNull();
    expect(successor?.revokedReason).toBe('ROTATION_REUSE');

    // The token issued by the rotation is now dead too.
    await expect(service.rotateRefreshToken(second.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
    await expect(activeSessionCount(userId)).resolves.toBe(0);
  });

  it('does not treat an ordinary logout token as rotation reuse', async () => {
    const userId = await createUser();

    const issued = await service.createSession(userId);

    await expect(service.revokeSessionByRefreshToken(issued.refreshToken)).resolves.toBe(true);
    // Idempotent: a second logout does nothing.
    await expect(service.revokeSessionByRefreshToken(issued.refreshToken)).resolves.toBe(false);

    await expect(service.rotateRefreshToken(issued.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );

    const row = await prisma.session.findUniqueOrThrow({ where: { id: issued.session.id } });
    expect(row.revokedReason).toBe('LOGOUT');
    expect(await prisma.session.count({ where: { userId } })).toBe(1);
  });

  it('keeps the rotation marker when logout is attempted with a rotated token', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId);
    const second = await service.rotateRefreshToken(first.refreshToken);

    // Logging out with the superseded token must not overwrite the marker.
    await expect(service.revokeSessionByRefreshToken(first.refreshToken)).resolves.toBe(false);

    const oldRow = await prisma.session.findUniqueOrThrow({ where: { id: first.session.id } });
    expect(oldRow.revokedAt).not.toBeNull();
    expect(oldRow.revokedReason).toBe('ROTATED');

    // ...so replaying it is still detected as reuse.
    await expect(service.rotateRefreshToken(first.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
    const successor = await prisma.session.findUniqueOrThrow({ where: { id: second.session.id } });
    expect(successor.revokedReason).toBe('ROTATION_REUSE');
  });

  it('revoking the family does not affect another family of the same user', async () => {
    const userId = await createUser();

    const familyA = await service.createSession(userId);
    const rotatedA = await service.rotateRefreshToken(familyA.refreshToken);

    const familyB = await service.createSession(userId);

    await expect(service.rotateRefreshToken(familyA.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );

    const bRow = await prisma.session.findUniqueOrThrow({ where: { id: familyB.session.id } });
    expect(bRow.revokedAt).toBeNull();
    await expect(service.rotateRefreshToken(familyB.refreshToken)).resolves.toBeDefined();
    expect(rotatedA.session.id).toMatch(UUID_PATTERN);
  });
});

describe('SessionService — invalid sessions', () => {
  it('rejects an expired session without issuing a successor', async () => {
    const userId = await createUser();

    const issued = await service.createSession(userId);
    await prisma.session.update({
      where: { id: issued.session.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    await expect(service.rotateRefreshToken(issued.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
    expect(await prisma.session.count({ where: { userId } })).toBe(1);
  });

  it.each([
    ['empty token', ''],
    ['unknown token', 'definitely-not-a-valid-refresh-token'],
    ['JWT-shaped token', 'a.b.c'],
  ])('rejects an %s', async (_label, token) => {
    await expect(service.rotateRefreshToken(token)).rejects.toBeInstanceOf(InvalidSessionError);
  });

  it('rejects an already revoked session', async () => {
    const userId = await createUser();
    const issued = await service.createSession(userId);

    await expect(
      service.revokeSession(issued.session.id, { reason: 'ADMIN_ACTION' }),
    ).resolves.toBe(true);

    await expect(service.rotateRefreshToken(issued.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );

    const row = await prisma.session.findUniqueOrThrow({ where: { id: issued.session.id } });
    expect(row.revokedReason).toBe('ADMIN_ACTION');
  });

  it('never rotates the same token twice sequentially', async () => {
    const userId = await createUser();
    const issued = await service.createSession(userId);

    await service.rotateRefreshToken(issued.refreshToken);

    await expect(service.rotateRefreshToken(issued.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
  });

  it('allows exactly one winner under concurrent rotation attempts', async () => {
    const userId = await createUser();
    const issued = await service.createSession(userId);

    const results = await Promise.allSettled([
      service.rotateRefreshToken(issued.refreshToken),
      service.rotateRefreshToken(issued.refreshToken),
      service.rotateRefreshToken(issued.refreshToken),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const result of rejected) {
      expect(result.reason).toBeInstanceOf(InvalidSessionError);
    }

    // Replays are treated as compromise: the family is fully revoked.
    await expect(activeSessionCount(userId)).resolves.toBe(0);
    const family = await prisma.session.findMany({ where: { userId } });
    expect(family.some((session) => session.revokedReason === 'ROTATION_REUSE')).toBe(true);
  });
});

describe('SessionService — revocation', () => {
  it('revokes a single session without touching the rest of the family', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId);
    const second = await service.createSession(userId);

    await expect(service.revokeSession(first.session.id)).resolves.toBe(true);
    await expect(service.revokeSession(first.session.id)).resolves.toBe(false);

    const firstRow = await prisma.session.findUniqueOrThrow({ where: { id: first.session.id } });
    expect(firstRow.revokedReason).toBe('LOGOUT');
    await expect(service.rotateRefreshToken(second.refreshToken)).resolves.toBeDefined();
  });

  it('cannot revoke a session owned by another user', async () => {
    const ownerId = await createUser();
    const otherId = await createUser();

    const ownerSession = await service.createSession(ownerId);
    const otherSession = await service.createSession(otherId);

    await expect(service.revokeSession(ownerSession.session.id, { userId: otherId })).resolves.toBe(
      false,
    );

    const ownerRow = await prisma.session.findUniqueOrThrow({
      where: { id: ownerSession.session.id },
    });
    expect(ownerRow.revokedAt).toBeNull();

    await expect(service.revokeSession(ownerSession.session.id, { userId: ownerId })).resolves.toBe(
      true,
    );
    await expect(service.revokeSession(otherSession.session.id, { userId: otherId })).resolves.toBe(
      true,
    );
  });

  it('revokes every active session of one user only', async () => {
    const userId = await createUser();
    const otherId = await createUser();

    await service.createSession(userId);
    await service.createSession(userId);
    await service.createSession(userId);
    const other = await service.createSession(otherId);

    await expect(service.revokeAllUserSessions(userId)).resolves.toBe(3);

    const sessions = await prisma.session.findMany({ where: { userId } });
    expect(sessions).toHaveLength(3);
    for (const session of sessions) {
      expect(session.revokedReason).toBe('LOGOUT');
      expect(session.revokedAt).not.toBeNull();
    }

    const otherRow = await prisma.session.findUniqueOrThrow({ where: { id: other.session.id } });
    expect(otherRow.revokedAt).toBeNull();
  });
});

describe('SessionService — listing', () => {
  it("lists a user's sessions without exposing token hashes", async () => {
    const userId = await createUser();
    const otherId = await createUser();

    const first = await service.createSession(userId, { userAgent: 'device-1' });
    const second = await service.createSession(userId, { userAgent: 'device-2' });
    await service.revokeSession(first.session.id);
    await service.createSession(otherId);

    const sessions = await service.listUserSessions(userId);

    expect(sessions).toHaveLength(2);
    expect(sessions.map((session) => session.id).sort()).toEqual(
      [first.session.id, second.session.id].sort(),
    );

    for (const session of sessions) {
      expect(session).not.toHaveProperty('tokenHash');
      expect(session).not.toHaveProperty('familyId');
      expect(Object.keys(session).sort()).toEqual(
        [
          'active',
          'createdAt',
          'expiresAt',
          'id',
          'ipAddress',
          'lastUsedAt',
          'revokedAt',
          'revokedReason',
          'userAgent',
          'userId',
        ].sort(),
      );
    }

    const revoked = sessions.find((session) => session.id === first.session.id);
    const active = sessions.find((session) => session.id === second.session.id);
    expect(revoked?.active).toBe(false);
    expect(revoked?.revokedReason).toBe('LOGOUT');
    expect(active?.active).toBe(true);
  });
});

describe('SessionService — rotation markers', () => {
  it('persists ROTATED on the predecessor and leaves the successor active', async () => {
    const userId = await createUser();

    const first = await service.createSession(userId);
    const second = await service.rotateRefreshToken(first.refreshToken);

    const predecessor = await prisma.session.findUniqueOrThrow({
      where: { id: first.session.id },
    });
    const successor = await prisma.session.findUniqueOrThrow({
      where: { id: second.session.id },
    });

    expect(predecessor.revokedAt).not.toBeNull();
    expect(predecessor.revokedReason).toBe('ROTATED');
    expect(successor.revokedAt).toBeNull();
    expect(successor.revokedReason).toBeNull();
  });

  it('revokes only the active family of the reused token', async () => {
    const userId = await createUser();

    const a1 = await service.createSession(userId);
    const a2 = await service.rotateRefreshToken(a1.refreshToken);
    const b1 = await service.createSession(userId);
    const b2 = await service.rotateRefreshToken(b1.refreshToken);

    await expect(service.rotateRefreshToken(a1.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );

    const [a1Row, a2Row, b1Row, b2Row] = await Promise.all([
      prisma.session.findUniqueOrThrow({ where: { id: a1.session.id } }),
      prisma.session.findUniqueOrThrow({ where: { id: a2.session.id } }),
      prisma.session.findUniqueOrThrow({ where: { id: b1.session.id } }),
      prisma.session.findUniqueOrThrow({ where: { id: b2.session.id } }),
    ]);

    expect(a1Row.revokedReason).toBe('ROTATED');
    expect(a2Row.revokedReason).toBe('ROTATION_REUSE');

    expect(b1Row.revokedReason).toBe('ROTATED');
    expect(b2Row.revokedAt).toBeNull();
    // The untouched family keeps working.
    await expect(service.rotateRefreshToken(b2.refreshToken)).resolves.toBeDefined();
  });
});

describe('SessionService — concurrent creation', () => {
  it('never exceeds the configured limit under simultaneous creations', async () => {
    const limited = makeService({ maxActiveSessions: 3 });
    const userId = await createUser();

    const issued = await Promise.all(
      Array.from({ length: 8 }, () => limited.createSession(userId)),
    );

    expect(issued).toHaveLength(8);
    await expect(activeSessionCount(userId)).resolves.toBe(3);

    const all = await prisma.session.findMany({
      where: { userId },
      select: { revokedReason: true },
    });
    expect(all).toHaveLength(8);
    expect(all.filter((session) => session.revokedReason === 'SESSION_LIMIT')).toHaveLength(5);
  });

  it('serializes creations for the same user at a limit of one', async () => {
    const limited = makeService({ maxActiveSessions: 1 });
    const userId = await createUser();

    await Promise.all(Array.from({ length: 5 }, () => limited.createSession(userId)));

    await expect(activeSessionCount(userId)).resolves.toBe(1);
  });

  it('keeps simultaneous creations for different users independent', async () => {
    const limited = makeService({ maxActiveSessions: 2 });
    const firstUserId = await createUser();
    const secondUserId = await createUser();

    await Promise.all([
      limited.createSession(firstUserId),
      limited.createSession(secondUserId),
      limited.createSession(firstUserId),
      limited.createSession(secondUserId),
    ]);

    await expect(activeSessionCount(firstUserId)).resolves.toBe(2);
    await expect(activeSessionCount(secondUserId)).resolves.toBe(2);
  });
});

describe('SessionService — active session limit', () => {
  it('revokes the oldest sessions when the limit is exceeded', async () => {
    const limited = makeService({ maxActiveSessions: 2 });
    const userId = await createUser();

    const oldest = await limited.createSession(userId);
    const middle = await limited.createSession(userId);

    // Force a deterministic creation order without relying on sleeps.
    const base = Date.now() - 60 * 60 * 1000;
    await prisma.session.update({
      where: { id: oldest.session.id },
      data: { createdAt: new Date(base) },
    });
    await prisma.session.update({
      where: { id: middle.session.id },
      data: { createdAt: new Date(base + 60_000) },
    });

    const newest = await limited.createSession(userId);

    await expect(activeSessionCount(userId)).resolves.toBe(2);

    const oldestRow = await prisma.session.findUniqueOrThrow({
      where: { id: oldest.session.id },
    });
    expect(oldestRow.revokedReason).toBe('SESSION_LIMIT');
    expect(oldestRow.revokedAt).not.toBeNull();

    const middleRow = await prisma.session.findUniqueOrThrow({
      where: { id: middle.session.id },
    });
    const newestRow = await prisma.session.findUniqueOrThrow({
      where: { id: newest.session.id },
    });
    expect(middleRow.revokedAt).toBeNull();
    expect(newestRow.revokedAt).toBeNull();

    // The evicted session's refresh token is unusable.
    await expect(limited.rotateRefreshToken(oldest.refreshToken)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
  });

  it('treats 0 as unlimited', async () => {
    const unlimited = makeService({ maxActiveSessions: 0 });
    const userId = await createUser();

    await unlimited.createSession(userId);
    await unlimited.createSession(userId);
    await unlimited.createSession(userId);
    await unlimited.createSession(userId);

    await expect(activeSessionCount(userId)).resolves.toBe(4);
  });

  it('applies the limit per user', async () => {
    const limited = makeService({ maxActiveSessions: 1 });
    const firstUserId = await createUser();
    const secondUserId = await createUser();

    await limited.createSession(firstUserId);
    await limited.createSession(secondUserId);

    await expect(activeSessionCount(firstUserId)).resolves.toBe(1);
    await expect(activeSessionCount(secondUserId)).resolves.toBe(1);
  });
});
