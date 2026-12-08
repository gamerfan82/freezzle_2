import { ConfigService } from '@nestjs/config';
import { type AppSettings, type AuthSettings } from './configuration';
export declare class AppConfigService {
    private readonly configService;
    private readonly settings;
    constructor(configService: ConfigService);
    get nodeEnv(): AppSettings['nodeEnv'];
    get isProduction(): boolean;
    get port(): number;
    get apiPrefix(): string;
    get corsOrigins(): string[];
    get swaggerEnabled(): boolean;
    get version(): string;
    get databaseUrl(): string;
    get auth(): AuthSettings;
    get testDatabaseUrl(): string | undefined;
    get mediaStorageDir(): string;
}
