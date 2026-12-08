import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';

import { AppConfigService } from '../../config/app-config.service';
import {
  isAccessTokenRole,
  type SignAccessTokenInput,
  type VerifiedAccessToken,
} from './token.types';

/** Only HS256 is ever used for signing and accepted for verification. */
export const ACCESS_TOKEN_ALGORITHM = 'HS256' as const;

/** 256 bits of CSPRNG output, encoded as 43 base64url characters. */
export const REFRESH_TOKEN_BYTES = 32;

/** Refresh-token digests are stored in `Session.tokenHash CHAR(64)`. */
export const REFRESH_TOKEN_HASH_LENGTH = 64;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Uniform failure raised for every rejected access token (expired, malformed,
 * wrong signature, wrong issuer/audience, wrong algorithm, bad claims). The
 * distinction never leaves the service.
 */
export class InvalidAccessTokenError extends Error {
  constructor() {
    super('Invalid or expired access token');
    this.name = 'InvalidAccessTokenError';
  }
}

/**
 * Issues and verifies authentication tokens.
 *
 * Access tokens are short-lived HS256 JWTs; refresh tokens are opaque random
 * strings whose SHA-256 digest is what gets persisted. The service is
 * stateless: nothing is stored, logged or cached here — session persistence is
 * a separate concern.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly appConfig: AppConfigService,
  ) {}

  /** Signs an access token for an existing user/session pair. */
  async signAccessToken(input: SignAccessTokenInput): Promise<string> {
    const { jwtAccessSecret, accessTtlSeconds, issuer, audience } = this.appConfig.auth;

    // Explicit payload: no spread, so no unexpected claims can leak in.
    return this.jwtService.signAsync(
      { sub: input.sub, sid: input.sid, role: input.role },
      {
        algorithm: ACCESS_TOKEN_ALGORITHM,
        secret: jwtAccessSecret,
        expiresIn: accessTtlSeconds,
        issuer,
        audience,
      },
    );
  }

  /**
   * Verifies an access token and returns only the claims the application uses.
   *
   * @throws {InvalidAccessTokenError} for any rejection reason.
   */
  async verifyAccessToken(token: string): Promise<VerifiedAccessToken> {
    if (typeof token !== 'string' || token.length === 0) {
      throw new InvalidAccessTokenError();
    }

    const { jwtAccessSecret, issuer, audience } = this.appConfig.auth;

    let payload: unknown;
    try {
      payload = await this.jwtService.verifyAsync<Record<string, unknown>>(token, {
        algorithms: [ACCESS_TOKEN_ALGORITHM],
        secret: jwtAccessSecret,
        issuer,
        audience,
      });
    } catch {
      // Expired, malformed, tampered, wrong secret, wrong issuer/audience,
      // unsupported algorithm (`none`, HS512, RS256, ...).
      throw new InvalidAccessTokenError();
    }

    return this.toVerifiedAccessToken(payload);
  }

  /** Generates an opaque, base64url-encoded refresh token. */
  generateRefreshToken(): string {
    return randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
  }

  /**
   * SHA-256 hex digest of a refresh token, as stored in `Session.tokenHash`.
   * One-way: the raw token is never recoverable from the digest.
   */
  hashRefreshToken(token: string): string {
    if (typeof token !== 'string' || token.length === 0) {
      throw new TypeError('Refresh token must be a non-empty string');
    }

    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private toVerifiedAccessToken(payload: unknown): VerifiedAccessToken {
    if (typeof payload !== 'object' || payload === null) {
      throw new InvalidAccessTokenError();
    }

    const claims = payload as Record<string, unknown>;
    const { sub, sid, role, iat, exp, iss, aud } = claims;

    if (typeof sub !== 'string' || !UUID_PATTERN.test(sub)) {
      throw new InvalidAccessTokenError();
    }
    if (typeof sid !== 'string' || !UUID_PATTERN.test(sid)) {
      throw new InvalidAccessTokenError();
    }
    if (!isAccessTokenRole(role)) {
      throw new InvalidAccessTokenError();
    }
    if (
      typeof iat !== 'number' ||
      typeof exp !== 'number' ||
      !Number.isFinite(iat) ||
      !Number.isFinite(exp)
    ) {
      throw new InvalidAccessTokenError();
    }
    if (typeof iss !== 'string' || typeof aud !== 'string') {
      throw new InvalidAccessTokenError();
    }

    return { sub, sid, role, iat, exp, iss, aud };
  }
}
