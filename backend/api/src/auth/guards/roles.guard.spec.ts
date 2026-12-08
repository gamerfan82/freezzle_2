import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';

import type { AuthenticatedUser } from '../auth.types';
import { RolesGuard } from './roles.guard';

function contextWith(user?: Partial<AuthenticatedUser>): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guard(roles?: UserRole[]): RolesGuard {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(roles),
  } as unknown as Reflector;

  return new RolesGuard(reflector);
}

function adminRequest(role: UserRole): Partial<AuthenticatedUser> {
  return { id: 'admin-id', role };
}

describe('RolesGuard', () => {
  it('allows a route without role metadata', () => {
    expect(guard(undefined).canActivate(contextWith(adminRequest(UserRole.USER)))).toBe(true);
    expect(guard([]).canActivate(contextWith(adminRequest(UserRole.USER)))).toBe(true);
  });

  it('allows an authenticated administrator', () => {
    expect(guard([UserRole.ADMIN]).canActivate(contextWith(adminRequest(UserRole.ADMIN)))).toBe(
      true,
    );
  });

  it('forbids an authenticated non-administrator', () => {
    expect(() =>
      guard([UserRole.ADMIN]).canActivate(contextWith(adminRequest(UserRole.USER))),
    ).toThrow(ForbiddenException);
  });

  it('forbids a request without an authenticated principal', () => {
    expect(() => guard([UserRole.ADMIN]).canActivate(contextWith(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('reports a stable forbidden code', () => {
    try {
      guard([UserRole.ADMIN]).canActivate(contextWith(adminRequest(UserRole.USER)));
      throw new Error('expected a ForbiddenException');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      const response = (error as ForbiddenException).getResponse() as {
        code?: string;
        message?: string;
      };
      expect(response.code).toBe('FORBIDDEN');
      expect(response.message).toBe('Administrator access required');
    }
  });

  it('ignores a role supplied outside the authenticated principal', () => {
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'user-id', role: UserRole.USER },
          body: { role: 'ADMIN' },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard([UserRole.ADMIN]).canActivate(context)).toThrow(ForbiddenException);
  });
});
