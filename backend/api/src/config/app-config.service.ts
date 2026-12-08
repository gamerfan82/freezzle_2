import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { buildAppSettings, type AppSettings, type AuthSettings } from './configuration';
import type { EnvironmentVariables } from './env.validation';

/**
 * Typed façade over `ConfigService` so the rest of the application never
 * depends on raw string keys or untyped `get()` results.
 */
@Injectable()
export class AppConfigService {
  private readonly settings: AppSettings;

  constructor(private readonly configService: ConfigService) {
    this.settings = buildAppSettings(
      this.configService.getOrThrow<EnvironmentVariables>('env') as EnvironmentVariables,
    );
  }

  get nodeEnv(): AppSettings['nodeEnv'] {
    return this.settings.nodeEnv;
  }

  get isProduction(): boolean {
    return this.settings.isProduction;
  }

  get port(): number {
    return this.settings.port;
  }

  get apiPrefix(): string {
    return this.settings.apiPrefix;
  }

  get corsOrigins(): string[] {
    return this.settings.corsOrigins;
  }

  get swaggerEnabled(): boolean {
    return this.settings.swaggerEnabled;
  }

  get version(): string {
    return this.settings.version;
  }

  get databaseUrl(): string {
    return this.configService.getOrThrow<string>('DATABASE_URL');
  }

  /** Authentication settings consumed by the Phase 2 auth modules. */
  get auth(): AuthSettings {
    return this.settings.auth;
  }

  /** Dedicated database for integration tests; undefined when not configured. */
  get testDatabaseUrl(): string | undefined {
    return this.settings.testDatabaseUrl;
  }

  /** Absolute directory that permanently holds uploaded listing images. */
  get mediaStorageDir(): string {
    return this.settings.mediaStorageDir;
  }
}
