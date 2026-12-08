import { Module, type ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppConfigService } from '../config/app-config.service';
import type { AuthRateLimitRule } from '../config/configuration';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CsrfOriginGuard } from './guards/csrf-origin.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PasswordModule } from './password/password.module';
import { SessionModule } from './session/session.module';
import { TokenModule } from './token/token.module';

/**
 * Resolves the rate-limit rule for the handler being called.
 *
 * Limits are keyed by handler, so each auth endpoint has its own bucket; they
 * are never derived from the submitted email, which keeps throttling uniform
 * regardless of whether an account exists.
 */
function resolveThrottleRule(
  context: ExecutionContext,
  appConfig: AppConfigService,
): AuthRateLimitRule {
  switch (context.getHandler()?.name) {
    case 'login':
      return appConfig.auth.throttle.login;
    case 'register':
      return appConfig.auth.throttle.register;
    case 'refresh':
      return appConfig.auth.throttle.refresh;
    default:
      // Defensive default: only the three public auth routes use this guard.
      return { limit: 1000, ttlSeconds: 60 };
  }
}

@Module({
  imports: [
    PasswordModule,
    TokenModule,
    SessionModule,
    // In-memory storage: adequate for a single instance. A shared store is
    // required when more than one API instance runs (see README).
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (appConfig: AppConfigService) => [
        {
          ttl: (context: ExecutionContext) =>
            resolveThrottleRule(context, appConfig).ttlSeconds * 1000,
          limit: (context: ExecutionContext) => resolveThrottleRule(context, appConfig).limit,
        },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    CsrfOriginGuard,
    ThrottlerGuard,
    // Every route is authenticated unless annotated with @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
