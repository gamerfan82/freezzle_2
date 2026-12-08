import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { TokenService } from './token.service';

/**
 * `JwtModule` is registered without static secrets: every sign/verify call
 * passes the secret, issuer, audience and TTL from `AppConfigService.auth`,
 * so nothing is duplicated in module metadata.
 */
@Module({
  imports: [JwtModule.register({})],
  providers: [TokenService],
  exports: [TokenService],
})
export class TokenModule {}
