import type { EnvironmentVariables, NodeEnvironment } from './env.validation';
export interface AuthCookieSettings {
    name: string;
    path: string;
    secure: boolean;
    domain?: string;
    maxAgeSeconds: number;
    sameSite: 'lax';
    httpOnly: true;
}
export interface Argon2Settings {
    memoryKib: number;
    timeCost: number;
    parallelism: number;
}
export interface AuthRateLimitRule {
    limit: number;
    ttlSeconds: number;
}
export interface AuthThrottleSettings {
    login: AuthRateLimitRule;
    register: AuthRateLimitRule;
    refresh: AuthRateLimitRule;
}
export interface AuthSettings {
    jwtAccessSecret: string;
    accessTtlSeconds: number;
    issuer: string;
    audience: string;
    refreshTtlDays: number;
    refreshTtlSeconds: number;
    maxActiveSessions: number;
    cookie: AuthCookieSettings;
    argon2: Argon2Settings;
    throttle: AuthThrottleSettings;
}
export interface AppSettings {
    nodeEnv: NodeEnvironment;
    isProduction: boolean;
    port: number;
    apiPrefix: string;
    corsOrigins: string[];
    swaggerEnabled: boolean;
    version: string;
    testDatabaseUrl?: string;
    mediaStorageDir: string;
    auth: AuthSettings;
}
export declare const DEFAULT_MEDIA_STORAGE_DIR = "var/uploads";
export declare function resolveMediaStorageDir(value?: string): string;
export declare function resolveAppVersion(): string;
export declare function parseCorsOrigins(value?: string): string[];
export declare function normalizeApiPrefix(value?: string): string;
export declare function buildAuthSettings(env: EnvironmentVariables, apiPrefix: string, isProduction: boolean): AuthSettings;
export declare function buildAppSettings(env: EnvironmentVariables): AppSettings;
