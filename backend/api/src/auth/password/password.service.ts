import { Injectable } from '@nestjs/common';
import { Algorithm, hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';

import { AppConfigService } from '../../config/app-config.service';
import {
  MAX_PASSWORD_LENGTH,
  PasswordPolicyError,
  findPasswordPolicyViolation,
} from './password-policy';

/** Raised when hashing fails for a reason that is not a policy violation. */
export class PasswordHashingError extends Error {
  constructor() {
    // Deliberately generic: hashing internals (params, native errors) must not
    // reach callers or logs.
    super('Password hashing failed');
    this.name = 'PasswordHashingError';
  }
}

export interface HashPasswordOptions {
  /** Registration email, used only to reject `password === email`. */
  email?: string;
}

/**
 * Argon2id password hashing and verification.
 *
 * Deliberately stateless and free of Prisma/HTTP dependencies: the same
 * instance can be used by registration, login and password-change flows.
 * Parameters always come from `AppConfigService.auth.argon2`.
 */
@Injectable()
export class PasswordService {
  constructor(private readonly appConfig: AppConfigService) {}

  /**
   * Hashes a password into an Argon2id PHC string.
   *
   * @throws {PasswordPolicyError} when the password violates the policy.
   * @throws {PasswordHashingError} when hashing fails internally.
   */
  async hash(password: string, options: HashPasswordOptions = {}): Promise<string> {
    this.assertPolicy(password, options.email);

    const { memoryKib, timeCost, parallelism } = this.appConfig.auth.argon2;

    try {
      return await argon2Hash(password, {
        algorithm: Algorithm.Argon2id,
        memoryCost: memoryKib,
        timeCost,
        parallelism,
      });
    } catch {
      throw new PasswordHashingError();
    }
  }

  /**
   * Verifies a plain password against an encoded hash.
   *
   * Returns `false` for a wrong password, an empty value or a malformed hash.
   * Native/decoding errors are swallowed so callers cannot distinguish
   * "bad hash" from "bad password".
   */
  async verify(encodedHash: string, password: string): Promise<boolean> {
    if (!encodedHash || !password) return false;
    // Reject over-long input before hashing so a huge body cannot burn CPU.
    if (password.length > MAX_PASSWORD_LENGTH) return false;

    try {
      return await argon2Verify(encodedHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Throws `PasswordPolicyError` when the password is not acceptable.
   * Exposed so DTO/controller layers can validate before doing any work.
   */
  assertPolicy(password: string, email?: string): void {
    const violation = findPasswordPolicyViolation(password, email);
    if (violation) throw new PasswordPolicyError(violation);
  }
}
