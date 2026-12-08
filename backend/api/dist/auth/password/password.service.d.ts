import { AppConfigService } from '../../config/app-config.service';
export declare class PasswordHashingError extends Error {
    constructor();
}
export interface HashPasswordOptions {
    email?: string;
}
export declare class PasswordService {
    private readonly appConfig;
    constructor(appConfig: AppConfigService);
    hash(password: string, options?: HashPasswordOptions): Promise<string>;
    verify(encodedHash: string, password: string): Promise<boolean>;
    assertPolicy(password: string, email?: string): void;
}
