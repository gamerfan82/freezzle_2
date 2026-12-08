import { normalizeEmail } from '../../common/utils/email';

/** Minimum accepted password length (characters, not bytes). */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * Maximum accepted password length. The cap exists to bound hashing cost and
 * is enforced without trimming or truncating the value.
 */
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordPolicyCode =
  'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG' | 'PASSWORD_MATCHES_EMAIL';

const POLICY_MESSAGES: Record<PasswordPolicyCode, string> = {
  PASSWORD_TOO_SHORT: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
  PASSWORD_TOO_LONG: `Password must be at most ${MAX_PASSWORD_LENGTH} characters`,
  PASSWORD_MATCHES_EMAIL: 'Password must not be the same as the email address',
};

/**
 * Policy violation carrying a stable machine-readable code so HTTP layers can
 * map it to a field error without inspecting message text.
 */
export class PasswordPolicyError extends Error {
  readonly code: PasswordPolicyCode;

  constructor(code: PasswordPolicyCode) {
    super(POLICY_MESSAGES[code]);
    this.name = 'PasswordPolicyError';
    this.code = code;
  }
}

/**
 * Returns the first violated rule, or `null` when the password is acceptable.
 *
 * Passwords are never trimmed or truncated. When an email is supplied, the
 * password must not equal the normalized email (case-insensitive comparison,
 * matching how emails are stored).
 */
export function findPasswordPolicyViolation(
  password: string,
  email?: string,
): PasswordPolicyCode | null {
  if (password.length < MIN_PASSWORD_LENGTH) return 'PASSWORD_TOO_SHORT';
  if (password.length > MAX_PASSWORD_LENGTH) return 'PASSWORD_TOO_LONG';

  if (email) {
    const normalizedEmail = normalizeEmail(email);
    if (normalizedEmail.length > 0 && password.toLowerCase() === normalizedEmail) {
      return 'PASSWORD_MATCHES_EMAIL';
    }
  }

  return null;
}
