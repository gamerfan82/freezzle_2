/** Maximum stored email length (RFC 5321 upper bound for an address). */
export const MAX_EMAIL_LENGTH = 254;

/**
 * Normalizes an email for storage and lookup.
 *
 * The database enforces `email = lower(email)` through the
 * `User_email_lowercase_check` constraint, so every write path must go through
 * this helper. Surrounding whitespace is removed because it is never part of
 * an address and is a common paste artefact.
 */
export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** True when the normalized value fits the stored column width. */
export function isEmailLengthValid(normalizedEmail: string): boolean {
  return normalizedEmail.length > 0 && normalizedEmail.length <= MAX_EMAIL_LENGTH;
}
