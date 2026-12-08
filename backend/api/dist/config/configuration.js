"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MEDIA_STORAGE_DIR = void 0;
exports.resolveMediaStorageDir = resolveMediaStorageDir;
exports.resolveAppVersion = resolveAppVersion;
exports.parseCorsOrigins = parseCorsOrigins;
exports.normalizeApiPrefix = normalizeApiPrefix;
exports.buildAuthSettings = buildAuthSettings;
exports.buildAppSettings = buildAppSettings;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const duration_1 = require("./duration");
exports.DEFAULT_MEDIA_STORAGE_DIR = 'var/uploads';
function resolveMediaStorageDir(value) {
    const appRoot = (0, node_path_1.resolve)(__dirname, '..', '..');
    const configured = value?.trim();
    return (0, node_path_1.resolve)(appRoot, configured && configured.length > 0 ? configured : exports.DEFAULT_MEDIA_STORAGE_DIR);
}
const FALLBACK_VERSION = '0.0.0';
const SECONDS_PER_DAY = 24 * 60 * 60;
function resolveAppVersion() {
    try {
        const packageJsonPath = (0, node_path_1.join)(__dirname, '..', '..', 'package.json');
        const parsed = JSON.parse((0, node_fs_1.readFileSync)(packageJsonPath, 'utf8'));
        return typeof parsed.version === 'string' && parsed.version.length > 0
            ? parsed.version
            : FALLBACK_VERSION;
    }
    catch {
        return FALLBACK_VERSION;
    }
}
function parseCorsOrigins(value) {
    if (!value)
        return [];
    return value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0);
}
function normalizeApiPrefix(value) {
    return (value ?? 'api/v1').replace(/^\/+|\/+$/g, '') || 'api/v1';
}
function buildAuthSettings(env, apiPrefix, isProduction) {
    const refreshTtlDays = env.REFRESH_TTL_DAYS;
    const refreshTtlSeconds = refreshTtlDays * SECONDS_PER_DAY;
    return {
        jwtAccessSecret: env.JWT_ACCESS_SECRET,
        accessTtlSeconds: (0, duration_1.parseDurationSeconds)(env.JWT_ACCESS_TTL) ?? 900,
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        refreshTtlDays,
        refreshTtlSeconds,
        maxActiveSessions: env.AUTH_MAX_ACTIVE_SESSIONS,
        cookie: {
            name: env.REFRESH_COOKIE_NAME,
            path: `/${apiPrefix}/auth`,
            secure: env.COOKIE_SECURE === undefined ? isProduction : env.COOKIE_SECURE === 'true',
            domain: env.COOKIE_DOMAIN,
            maxAgeSeconds: refreshTtlSeconds,
            sameSite: 'lax',
            httpOnly: true,
        },
        argon2: {
            memoryKib: env.ARGON2_MEMORY_KIB,
            timeCost: env.ARGON2_TIME_COST,
            parallelism: env.ARGON2_PARALLELISM,
        },
        throttle: {
            login: {
                limit: env.AUTH_THROTTLE_LOGIN_LIMIT,
                ttlSeconds: env.AUTH_THROTTLE_LOGIN_TTL_SECONDS,
            },
            register: {
                limit: env.AUTH_THROTTLE_REGISTER_LIMIT,
                ttlSeconds: env.AUTH_THROTTLE_REGISTER_TTL_SECONDS,
            },
            refresh: {
                limit: env.AUTH_THROTTLE_REFRESH_LIMIT,
                ttlSeconds: env.AUTH_THROTTLE_REFRESH_TTL_SECONDS,
            },
        },
    };
}
function buildAppSettings(env) {
    const isProduction = env.NODE_ENV === 'production';
    const swaggerDefault = !isProduction;
    const apiPrefix = normalizeApiPrefix(env.API_PREFIX);
    return {
        nodeEnv: env.NODE_ENV,
        isProduction,
        port: env.PORT,
        apiPrefix,
        corsOrigins: parseCorsOrigins(env.CORS_ORIGINS),
        swaggerEnabled: env.SWAGGER_ENABLED === undefined ? swaggerDefault : env.SWAGGER_ENABLED === 'true',
        version: resolveAppVersion(),
        testDatabaseUrl: env.TEST_DATABASE_URL,
        mediaStorageDir: resolveMediaStorageDir(env.MEDIA_STORAGE_DIR),
        auth: buildAuthSettings(env, apiPrefix, isProduction),
    };
}
//# sourceMappingURL=configuration.js.map