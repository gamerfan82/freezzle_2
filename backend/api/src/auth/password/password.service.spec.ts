import type { AppConfigService } from '../../config/app-config.service';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PasswordPolicyError,
  findPasswordPolicyViolation,
} from './password-policy';
import { PasswordService } from './password.service';

/** Builds the service with explicit Argon2 parameters (no Nest, no database). */
function createService(
  overrides: Partial<{ memoryKib: number; timeCost: number; parallelism: number }> = {},
) {
  const argon2 = { memoryKib: 8192, timeCost: 2, parallelism: 1, ...overrides };
  const appConfig = { auth: { argon2 } } as unknown as AppConfigService;
  return { service: new PasswordService(appConfig), argon2 };
}

const VALID_PASSWORD = 'correct horse battery staple';
const PHC_PATTERN = /^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/;

describe('PasswordService — hashing', () => {
  it('produces a valid Argon2id PHC string', async () => {
    const { service } = createService();
    const encoded = await service.hash(VALID_PASSWORD);

    expect(encoded.startsWith('$argon2id$')).toBe(true);
    expect(encoded).toMatch(PHC_PATTERN);
  });

  it('uses the memory/time/parallelism configured in AppConfigService', async () => {
    const { service } = createService({ memoryKib: 8192, timeCost: 3, parallelism: 2 });
    const encoded = await service.hash(VALID_PASSWORD);

    expect(encoded).toContain('m=8192,t=3,p=2');
  });

  it('uses random salts, so the same password hashes differently every time', async () => {
    const { service } = createService();

    const first = await service.hash(VALID_PASSWORD);
    const second = await service.hash(VALID_PASSWORD);

    expect(first).not.toBe(second);
  });

  it('produces different hashes for different passwords', async () => {
    const { service } = createService();

    const first = await service.hash('first-password-123');
    const second = await service.hash('second-password-456');

    expect(first).not.toBe(second);
    expect(await service.verify(first, 'second-password-456')).toBe(false);
    expect(await service.verify(second, 'first-password-123')).toBe(false);
  });

  it('never puts the plain password into the encoded hash', async () => {
    const { service } = createService();
    const encoded = await service.hash('super-unique-plaintext-9x7');

    expect(encoded).not.toContain('super-unique-plaintext-9x7');
  });
});

describe('PasswordService — verification', () => {
  it('accepts the correct password', async () => {
    const { service } = createService();
    const encoded = await service.hash(VALID_PASSWORD);

    await expect(service.verify(encoded, VALID_PASSWORD)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const { service } = createService();
    const encoded = await service.hash(VALID_PASSWORD);

    await expect(service.verify(encoded, 'wrong password')).resolves.toBe(false);
  });

  it('is case sensitive', async () => {
    const { service } = createService();
    const encoded = await service.hash('CaseSensitive-123');

    await expect(service.verify(encoded, 'casesensitive-123')).resolves.toBe(false);
  });

  it.each([
    ['empty hash', '', VALID_PASSWORD],
    ['empty password', '$argon2id$v=19$m=8192,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2g', ''],
    ['garbage hash', 'not-a-hash', VALID_PASSWORD],
    ['bcrypt-style hash', '$2b$12$abcdefghijklmnopqrstuv', VALID_PASSWORD],
    ['truncated argon2 hash', '$argon2id$v=19$m=8192,t=2,p=1$c2FsdA', VALID_PASSWORD],
    ['tampered hash body', '$argon2id$v=19$m=8192,t=2,p=1$c2FsdHNhbHQ$AAAA', VALID_PASSWORD],
  ])('fails safely (returns false, never throws) for %s', async (_label, hash, password) => {
    const { service } = createService();

    await expect(service.verify(hash, password)).resolves.toBe(false);
  });

  it('verifies hashes produced with different (older) parameters', async () => {
    const weak = createService({ memoryKib: 8192, timeCost: 2, parallelism: 1 });
    const stronger = createService({ memoryKib: 16384, timeCost: 3, parallelism: 1 });

    const encoded = await weak.service.hash('parameter-migration-pass');

    await expect(stronger.service.verify(encoded, 'parameter-migration-pass')).resolves.toBe(true);
  });
});

describe('PasswordService — policy', () => {
  it('accepts the minimum length', async () => {
    const { service } = createService();
    const password = 'a'.repeat(MIN_PASSWORD_LENGTH);

    const encoded = await service.hash(password);
    await expect(service.verify(encoded, password)).resolves.toBe(true);
  });

  it('rejects one character below the minimum', async () => {
    const { service } = createService();

    await expect(service.hash('a'.repeat(MIN_PASSWORD_LENGTH - 1))).rejects.toMatchObject({
      code: 'PASSWORD_TOO_SHORT',
    });
  });

  it('accepts the maximum length', async () => {
    const { service } = createService();
    const password = 'b'.repeat(MAX_PASSWORD_LENGTH);

    const encoded = await service.hash(password);
    await expect(service.verify(encoded, password)).resolves.toBe(true);
  });

  it('rejects one character above the maximum without hashing it', async () => {
    const { service } = createService();

    await expect(service.hash('c'.repeat(MAX_PASSWORD_LENGTH + 1))).rejects.toMatchObject({
      code: 'PASSWORD_TOO_LONG',
    });
  });

  it('rejects an empty password', async () => {
    const { service } = createService();

    await expect(service.hash('')).rejects.toBeInstanceOf(PasswordPolicyError);
  });

  it('does not trim or silently alter passwords', async () => {
    const { service } = createService();
    const padded = '  spaced-pass-1  ';

    const encoded = await service.hash(padded);

    await expect(service.verify(encoded, padded)).resolves.toBe(true);
    await expect(service.verify(encoded, padded.trim())).resolves.toBe(false);
  });

  it('rejects a password identical to the normalized email', async () => {
    const { service } = createService();

    await expect(
      service.hash('User@Example.com', { email: '  User@Example.COM ' }),
    ).rejects.toMatchObject({ code: 'PASSWORD_MATCHES_EMAIL' });

    await expect(
      service.hash('user@example.com', { email: 'user@example.com' }),
    ).rejects.toMatchObject({ code: 'PASSWORD_MATCHES_EMAIL' });
  });

  it('allows a password that differs from the email', async () => {
    const { service } = createService();

    await expect(service.hash('not-the-email-123', { email: 'user@example.com' })).resolves.toMatch(
      PHC_PATTERN,
    );
  });

  it('does not compare against an empty email', async () => {
    const { service } = createService();

    await expect(service.hash('any-password-1', { email: '   ' })).resolves.toMatch(PHC_PATTERN);
  });

  it('exposes assertPolicy for DTO-level validation', () => {
    const { service } = createService();

    expect(() => service.assertPolicy('short')).toThrow(PasswordPolicyError);
    expect(() => service.assertPolicy('long-enough-1')).not.toThrow();
  });

  it('rejects an over-long password during verification instead of hashing it', async () => {
    const { service } = createService();
    const encoded = await service.hash(VALID_PASSWORD);

    await expect(service.verify(encoded, 'd'.repeat(MAX_PASSWORD_LENGTH + 1))).resolves.toBe(false);
  });
});

describe('findPasswordPolicyViolation', () => {
  it('returns null for an acceptable password', () => {
    expect(findPasswordPolicyViolation('good-password-1')).toBeNull();
  });

  it('reports each violation code', () => {
    expect(findPasswordPolicyViolation('short')).toBe('PASSWORD_TOO_SHORT');
    expect(findPasswordPolicyViolation('e'.repeat(MAX_PASSWORD_LENGTH + 1))).toBe(
      'PASSWORD_TOO_LONG',
    );
    expect(findPasswordPolicyViolation('User@Example.com', 'user@example.com')).toBe(
      'PASSWORD_MATCHES_EMAIL',
    );
  });
});
