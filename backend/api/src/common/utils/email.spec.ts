import { MAX_EMAIL_LENGTH, isEmailLengthValid, normalizeEmail } from './email';

describe('normalizeEmail', () => {
  it('lowercases the address', () => {
    expect(normalizeEmail('User.Name@Example.COM')).toBe('user.name@example.com');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeEmail('  user@example.com \n')).toBe('user@example.com');
  });

  it('is idempotent', () => {
    const once = normalizeEmail('  Mixed@Case.COM ');
    expect(normalizeEmail(once)).toBe(once);
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeEmail('   ')).toBe('');
    expect(normalizeEmail('')).toBe('');
  });
});

describe('isEmailLengthValid', () => {
  it('accepts addresses up to the stored column width', () => {
    expect(isEmailLengthValid('a@b.co')).toBe(true);
    expect(isEmailLengthValid(`${'a'.repeat(MAX_EMAIL_LENGTH - 12)}@example.com`)).toBe(true);
  });

  it('rejects empty and over-long values', () => {
    expect(isEmailLengthValid('')).toBe(false);
    expect(isEmailLengthValid('a'.repeat(MAX_EMAIL_LENGTH + 1))).toBe(false);
  });
});
