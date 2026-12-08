export declare enum NodeEnvironment {
    Development = "development",
    Production = "production",
    Test = "test"
}
export declare const MIN_JWT_SECRET_LENGTH = 32;
export declare const FORBIDDEN_SECRET_FRAGMENTS: readonly string[];
export declare class EnvironmentVariables {
    NODE_ENV: NodeEnvironment;
    PORT: number;
    API_PREFIX: string;
    DATABASE_URL: string;
    CORS_ORIGINS?: string;
    SWAGGER_ENABLED?: string;
    MEDIA_STORAGE_DIR?: string;
    JWT_ACCESS_SECRET: string;
    JWT_ACCESS_TTL: string;
    JWT_ISSUER: string;
    JWT_AUDIENCE: string;
    REFRESH_TTL_DAYS: number;
    REFRESH_COOKIE_NAME: string;
    COOKIE_SECURE?: string;
    COOKIE_DOMAIN?: string;
    ARGON2_MEMORY_KIB: number;
    ARGON2_TIME_COST: number;
    ARGON2_PARALLELISM: number;
    AUTH_MAX_ACTIVE_SESSIONS: number;
    AUTH_THROTTLE_LOGIN_LIMIT: number;
    AUTH_THROTTLE_LOGIN_TTL_SECONDS: number;
    AUTH_THROTTLE_REGISTER_LIMIT: number;
    AUTH_THROTTLE_REGISTER_TTL_SECONDS: number;
    AUTH_THROTTLE_REFRESH_LIMIT: number;
    AUTH_THROTTLE_REFRESH_TTL_SECONDS: number;
    TEST_DATABASE_URL?: string;
}
export declare function validateEnvironment(raw: Record<string, unknown>): EnvironmentVariables;
