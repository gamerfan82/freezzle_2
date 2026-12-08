import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';

import type { AuthenticatedRequest } from '../auth.types';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * Route-level role check, applied after the global `JwtAuthGuard`.
 *
 * The role comes from the principal that authentication attached to the
 * request, which `AuthService.authenticateAccessToken` reads from the database
 * on every call. A token claim, a request body or a query parameter can never
 * grant a role.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No @Roles metadata: nothing to check (authentication still applies).
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const role = request.user?.role;

    if (!role || !required.includes(role)) {
      throw new ForbiddenException({
        message: 'Administrator access required',
        error: 'Forbidden',
        code: 'FORBIDDEN',
      });
    }

    return true;
  }
}
