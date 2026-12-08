import { Module } from '@nestjs/common';

import { AuthModule } from './auth/auth.module';
import { PasswordModule } from './auth/password/password.module';
import { SessionModule } from './auth/session/session.module';
import { TokenModule } from './auth/token/token.module';
import { AppConfigModule } from './config/app-config.module';
import { PrismaModule } from './database/prisma.module';
import { HealthModule } from './health/health.module';
import { MarketplaceModule } from './marketplace/marketplace.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    AuthModule,
    PasswordModule,
    TokenModule,
    SessionModule,
    HealthModule,
    MarketplaceModule,
  ],
})
export class AppModule {}
