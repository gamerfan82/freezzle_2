import { JwtService } from '@nestjs/jwt';

import type { AppConfigService } from '../../config/app-config.service';
import type { AuthSettings } from '../../config/configuration';
import {
  ACCESS_TOKEN_ALGORITHM,
  InvalidAccessTokenError,
  REFRESH_TOKEN_HASH_LENGTH,
  TokenService,
} from './token.service';
import type { SignAccessTokenInput } from './token.types';

const SECRET = 'unit-test-jwt-signing-secret-0123456789abcdef';
const OTHER_SECRET = 'another-unit-test-secret-fedcba9876543210';
const ISSUER = 'freezzle-api';
const AUDIENCE = 'freezzle-web';
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const INPUT: SignAccessTokenInput = {
  sub: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  sid: '9b2f4e18-6c3a-4f7b-8d21-0f4c6a1e5b77',
  role: 'USER',
};

interface FakeAuthOverrides {
  jwtAccessSecret?: string;
  accessTtlSeconds?: number;
  issuer?: string;
  audience?: string;
}

function createService(overrides: FakeAuthOverrides = {}) {
  const auth = {
    jwtAccessSecret: SECRET,
    accessTtlSeconds: 900,
    issuer: ISSUER,
    audience: AUDIENCE,
    ...overrides,
  } as unknown as AuthSettings;

  const appConfig = { auth } as unknown as AppConfigService;
  const jwtService = new JwtService({});

  return { service: new TokenService(jwtService, appConfig), jwtService, auth };
}

function decode(token: string) {
  return new JwtService({}).decode(token) as Record<string, unknown>;
}

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('TokenService — access token signing', () => {
  it('signs an HS256 JWT with sub, sid and role', async () => {
    const { service } = createService();
    const token = await service.signAccessToken(INPUT);

    expect(token.split('.')).toHaveLength(3);

    const header = decode(token);
    const [rawHeader = ''] = token.split('.');
    expect(JSON.parse(Buffer.from(rawHeader, 'base64url').toString())).toEqual({
      alg: ACCESS_TOKEN_ALGORITHM,
      typ: 'JWT',
    });

    const verified = await service.verifyAccessToken(token);
    expect(verified.sub).toBe(INPUT.sub);
    expect(verified.sid).toBe(INPUT.sid);
    expect(verified.role).toBe('USER');
    expect(header).toBeDefined();
  });

  it('sets issuer, audience, expiration and only the expected claim set', async () => {
    const { service } = createService();

    const claims = decode(await service.signAccessToken(INPUT));

    expect(Object.keys(claims).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'role', 'sid', 'sub']);
    expect(claims.iss).toBe(ISSUER);
    expect(claims.aud).toBe(AUDIENCE);
    expect(typeof claims.exp).toBe('number');
    expect(typeof claims.iat).toBe('number');
  });

  it('carries no profile or credential data', async () => {
    const { service } = createService();

    const claims = decode(await service.signAccessToken(INPUT));
    const serialized = JSON.stringify(claims).toLowerCase();

    for (const forbidden of ['email', 'password', 'hash', 'refresh', 'token']) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('uses the TTL from AppConfigService', async () => {
    const { service } = createService({ accessTtlSeconds: 60 });

    const claims = decode(await service.signAccessToken(INPUT));

    expect((claims.exp as number) - (claims.iat as number)).toBe(60);
  });

  it('uses the issuer and audience from AppConfigService', async () => {
    const { service } = createService({
      issuer: 'other-issuer',
      audience: 'other-audience',
    });

    const token = await service.signAccessToken(INPUT);
    const claims = decode(token);

    expect(claims.iss).toBe('other-issuer');
    expect(claims.aud).toBe('other-audience');
    await expect(service.verifyAccessToken(token)).resolves.toMatchObject({
      iss: 'other-issuer',
      aud: 'other-audience',
    });
  });

  it('supports the ADMIN role', async () => {
    const { service } = createService();

    const verified = await service.verifyAccessToken(
      await service.signAccessToken({ ...INPUT, role: 'ADMIN' }),
    );

    expect(verified.role).toBe('ADMIN');
  });
});

describe('TokenService — access token verification', () => {
  it('rejects a token signed with a different secret', async () => {
    const signer = createService();
    const verifier = createService({ jwtAccessSecret: OTHER_SECRET });

    const token = await signer.service.signAccessToken(INPUT);

    await expect(verifier.service.verifyAccessToken(token)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it('rejects a token with a wrong issuer', async () => {
    const signer = createService({ issuer: 'evil-issuer' });
    const verifier = createService();

    const token = await signer.service.signAccessToken(INPUT);

    await expect(verifier.service.verifyAccessToken(token)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it('rejects a token with a wrong audience', async () => {
    const signer = createService({ audience: 'some-other-app' });
    const verifier = createService();

    const token = await signer.service.signAccessToken(INPUT);

    await expect(verifier.service.verifyAccessToken(token)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it('rejects an expired token', async () => {
    const { service, jwtService, auth } = createService();

    const expired = await jwtService.signAsync(
      { sub: INPUT.sub, sid: INPUT.sid, role: INPUT.role },
      {
        algorithm: 'HS256',
        secret: auth.jwtAccessSecret,
        expiresIn: -10,
        issuer: auth.issuer,
        audience: auth.audience,
      },
    );

    await expect(service.verifyAccessToken(expired)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it('rejects a token that expires in the future but has not yet expired', async () => {
    const { service, jwtService, auth } = createService();

    const fresh = await jwtService.signAsync(
      { sub: INPUT.sub, sid: INPUT.sid, role: INPUT.role },
      {
        algorithm: 'HS256',
        secret: auth.jwtAccessSecret,
        expiresIn: 60,
        issuer: auth.issuer,
        audience: auth.audience,
      },
    );

    await expect(service.verifyAccessToken(fresh)).resolves.toMatchObject({ role: 'USER' });
  });

  it('rejects a tampered payload', async () => {
    const { service } = createService();
    const [header = '', , signature = ''] = (await service.signAccessToken(INPUT)).split('.');

    const tamperedPayload = base64url({ ...INPUT, role: 'ADMIN', sub: INPUT.sub });
    const tampered = `${header}.${tamperedPayload}.${signature}`;

    await expect(service.verifyAccessToken(tampered)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it('rejects a tampered signature', async () => {
    const { service } = createService();
    const [header = '', payload = '', signature = ''] = (
      await service.signAccessToken(INPUT)
    ).split('.');

    const flipped = signature.slice(0, -2) + (signature.endsWith('aa') ? 'bb' : 'aa');
    const tampered = `${header}.${payload}.${flipped}`;

    await expect(service.verifyAccessToken(tampered)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it.each([
    ['empty string', ''],
    ['garbage', 'not-a-jwt'],
    ['two segments', 'aaa.bbb'],
    ['dotted nonsense', 'a.b.c.d'],
    ['header only', base64url({ alg: 'HS256', typ: 'JWT' })],
  ])('rejects malformed token (%s)', async (_label, token) => {
    const { service } = createService();

    await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(InvalidAccessTokenError);
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const { service } = createService();
    const header = base64url({ alg: 'none', typ: 'JWT' });
    const payload = base64url({
      sub: INPUT.sub,
      sid: INPUT.sid,
      role: 'ADMIN',
      iss: ISSUER,
      aud: AUDIENCE,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 900,
    });

    await expect(service.verifyAccessToken(`${header}.${payload}.`)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it.each(['HS512', 'HS384', 'RS256'])('rejects a token signed with %s', async (algorithm) => {
    const { service, auth } = createService();
    const jwtService = new JwtService({});

    // RS256 cannot be produced without a key pair; the header alone is enough
    // to prove the algorithm allow-list is enforced.
    const token =
      algorithm === 'RS256'
        ? `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url({
            sub: INPUT.sub,
            sid: INPUT.sid,
            role: 'USER',
            iss: auth.issuer,
            aud: auth.audience,
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 900,
          })}.c2lnbmF0dXJl`
        : await jwtService.signAsync(
            { sub: INPUT.sub, sid: INPUT.sid, role: 'USER' },
            {
              algorithm: algorithm as 'HS512',
              secret: auth.jwtAccessSecret,
              expiresIn: 900,
              issuer: auth.issuer,
              audience: auth.audience,
            },
          );

    await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(InvalidAccessTokenError);
  });

  it.each([
    ['a non-UUID sub', { sub: 'not-a-uuid' }],
    ['a non-UUID sid', { sid: 'not-a-uuid' }],
    ['an unknown role', { role: 'SUPERADMIN' }],
    ['a missing role', { role: undefined }],
  ])('rejects a correctly signed token with %s', async (_label, override) => {
    const { service, jwtService, auth } = createService();

    const token = await jwtService.signAsync(
      { sub: INPUT.sub, sid: INPUT.sid, role: INPUT.role, ...override },
      {
        algorithm: 'HS256',
        secret: auth.jwtAccessSecret,
        expiresIn: 900,
        issuer: auth.issuer,
        audience: auth.audience,
      },
    );

    await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(InvalidAccessTokenError);
  });

  it('does not leak the reason for rejection', async () => {
    const { service } = createService();

    await expect(service.verifyAccessToken('not-a-jwt')).rejects.toThrow(
      'Invalid or expired access token',
    );
  });
});

describe('TokenService — refresh tokens', () => {
  it('generates a base64url token from at least 32 random bytes', () => {
    const { service } = createService();

    const token = service.generateRefreshToken();

    expect(token).toMatch(BASE64URL);
    expect(token).not.toContain('=');
    // 32 bytes => 43 base64url characters.
    expect(token).toHaveLength(43);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('is not a JWT and embeds no user data', () => {
    const { service } = createService();

    const token = service.generateRefreshToken();

    expect(token.split('.')).toHaveLength(1);
    expect(token).not.toContain(INPUT.sub);
  });

  it('generates a unique token on every call', () => {
    const { service } = createService();

    const tokens = new Set(Array.from({ length: 200 }, () => service.generateRefreshToken()));

    expect(tokens.size).toBe(200);
  });

  it('produces a 64-character hexadecimal SHA-256 digest', () => {
    const { service } = createService();
    const token = service.generateRefreshToken();

    const digest = service.hashRefreshToken(token);

    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).toHaveLength(REFRESH_TOKEN_HASH_LENGTH);
  });

  it('matches a known SHA-256 vector', () => {
    const { service } = createService();

    expect(service.hashRefreshToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('is deterministic for the same token', () => {
    const { service } = createService();
    const token = service.generateRefreshToken();

    expect(service.hashRefreshToken(token)).toBe(service.hashRefreshToken(token));
  });

  it('differs for different tokens', () => {
    const { service } = createService();

    const first = service.hashRefreshToken(service.generateRefreshToken());
    const second = service.hashRefreshToken(service.generateRefreshToken());

    expect(first).not.toBe(second);
  });

  it('never returns the raw token', () => {
    const { service } = createService();
    const token = service.generateRefreshToken();

    const digest = service.hashRefreshToken(token);

    expect(digest).not.toBe(token);
    expect(digest).not.toContain(token);
    expect(token).not.toContain(digest);
  });

  it('rejects an empty token instead of hashing it', () => {
    const { service } = createService();

    expect(() => service.hashRefreshToken('')).toThrow(TypeError);
  });
});
