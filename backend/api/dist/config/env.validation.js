"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EnvironmentVariables = exports.FORBIDDEN_SECRET_FRAGMENTS = exports.MIN_JWT_SECRET_LENGTH = exports.NodeEnvironment = void 0;
exports.validateEnvironment = validateEnvironment;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const duration_1 = require("./duration");
var NodeEnvironment;
(function (NodeEnvironment) {
    NodeEnvironment["Development"] = "development";
    NodeEnvironment["Production"] = "production";
    NodeEnvironment["Test"] = "test";
})(NodeEnvironment || (exports.NodeEnvironment = NodeEnvironment = {}));
exports.MIN_JWT_SECRET_LENGTH = 32;
exports.FORBIDDEN_SECRET_FRAGMENTS = [
    'changeme',
    'change-me',
    'change_me',
    'placeholder',
    'your-secret',
    'your_secret',
    'your-secret-key',
    'supersecret',
    'secret-key',
    'dummy',
    'example',
    'password',
    '12345678',
    'abcdefgh',
];
const NUMERIC_KEYS = [
    'PORT',
    'REFRESH_TTL_DAYS',
    'ARGON2_MEMORY_KIB',
    'ARGON2_TIME_COST',
    'ARGON2_PARALLELISM',
    'AUTH_MAX_ACTIVE_SESSIONS',
    'AUTH_THROTTLE_LOGIN_LIMIT',
    'AUTH_THROTTLE_LOGIN_TTL_SECONDS',
    'AUTH_THROTTLE_REGISTER_LIMIT',
    'AUTH_THROTTLE_REGISTER_TTL_SECONDS',
    'AUTH_THROTTLE_REFRESH_LIMIT',
    'AUTH_THROTTLE_REFRESH_TTL_SECONDS',
];
const OPTIONAL_STRING_KEYS = [
    'COOKIE_DOMAIN',
    'COOKIE_SECURE',
    'TEST_DATABASE_URL',
    'CORS_ORIGINS',
    'MEDIA_STORAGE_DIR',
];
class EnvironmentVariables {
    NODE_ENV = NodeEnvironment.Development;
    PORT = 3001;
    API_PREFIX = 'api/v1';
    DATABASE_URL;
    CORS_ORIGINS;
    SWAGGER_ENABLED;
    MEDIA_STORAGE_DIR;
    JWT_ACCESS_SECRET;
    JWT_ACCESS_TTL = '15m';
    JWT_ISSUER = 'freezzle-api';
    JWT_AUDIENCE = 'freezzle-web';
    REFRESH_TTL_DAYS = 30;
    REFRESH_COOKIE_NAME = 'fz_refresh';
    COOKIE_SECURE;
    COOKIE_DOMAIN;
    ARGON2_MEMORY_KIB = 19456;
    ARGON2_TIME_COST = 2;
    ARGON2_PARALLELISM = 1;
    AUTH_MAX_ACTIVE_SESSIONS = 10;
    AUTH_THROTTLE_LOGIN_LIMIT = 10;
    AUTH_THROTTLE_LOGIN_TTL_SECONDS = 60;
    AUTH_THROTTLE_REGISTER_LIMIT = 5;
    AUTH_THROTTLE_REGISTER_TTL_SECONDS = 300;
    AUTH_THROTTLE_REFRESH_LIMIT = 60;
    AUTH_THROTTLE_REFRESH_TTL_SECONDS = 60;
    TEST_DATABASE_URL;
}
exports.EnvironmentVariables = EnvironmentVariables;
__decorate([
    (0, class_validator_1.IsEnum)(NodeEnvironment, {
        message: 'NODE_ENV must be one of: development, production, test',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "NODE_ENV", void 0);
__decorate([
    (0, class_validator_1.IsInt)({ message: 'PORT must be an integer' }),
    (0, class_validator_1.Min)(1, {
        message: 'PORT must be greater than 0. Note: variables already exported in the shell take precedence over .env, so an inherited PORT=0 must be unset explicitly.',
    }),
    (0, class_validator_1.Max)(65535, { message: 'PORT must be at most 65535' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "PORT", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9._~/-]+$/, {
        message: 'API_PREFIX may only contain letters, digits and . _ ~ / -',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "API_PREFIX", void 0);
__decorate([
    (0, class_validator_1.IsString)({ message: 'DATABASE_URL is required' }),
    (0, class_validator_1.Matches)(/^postgres(ql)?:\/\/.+/, {
        message: 'DATABASE_URL must be a PostgreSQL connection string (postgresql://...)',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "DATABASE_URL", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "CORS_ORIGINS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBooleanString)({ message: 'SWAGGER_ENABLED must be "true" or "false"' }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "SWAGGER_ENABLED", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'MEDIA_STORAGE_DIR must be a directory path' }),
    (0, class_validator_1.MaxLength)(500, { message: 'MEDIA_STORAGE_DIR must be at most 500 characters' }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "MEDIA_STORAGE_DIR", void 0);
__decorate([
    (0, class_validator_1.IsString)({ message: 'JWT_ACCESS_SECRET is required' }),
    (0, class_validator_1.MinLength)(exports.MIN_JWT_SECRET_LENGTH, {
        message: `JWT_ACCESS_SECRET must be at least ${exports.MIN_JWT_SECRET_LENGTH} characters`,
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "JWT_ACCESS_SECRET", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{1,4}[smh]$/, {
        message: 'JWT_ACCESS_TTL must look like 15m, 900s or 1h',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "JWT_ACCESS_TTL", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100, { message: 'JWT_ISSUER must be at most 100 characters' }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "JWT_ISSUER", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100, { message: 'JWT_AUDIENCE must be at most 100 characters' }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "JWT_AUDIENCE", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'REFRESH_TTL_DAYS must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'REFRESH_TTL_DAYS must be at least 1' }),
    (0, class_validator_1.Max)(90, { message: 'REFRESH_TTL_DAYS must be at most 90' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "REFRESH_TTL_DAYS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Za-z0-9_-]{1,32}$/, {
        message: 'REFRESH_COOKIE_NAME may only contain letters, digits, _ and - (max 32)',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "REFRESH_COOKIE_NAME", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBooleanString)({ message: 'COOKIE_SECURE must be "true" or "false"' }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "COOKIE_SECURE", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9.-]+$/, {
        message: 'COOKIE_DOMAIN must be a bare domain such as api.freezzle.ir',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "COOKIE_DOMAIN", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'ARGON2_MEMORY_KIB must be an integer' }),
    (0, class_validator_1.Min)(8192, { message: 'ARGON2_MEMORY_KIB must be at least 8192 (8 MiB)' }),
    (0, class_validator_1.Max)(1048576, { message: 'ARGON2_MEMORY_KIB must be at most 1048576 (1 GiB)' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "ARGON2_MEMORY_KIB", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'ARGON2_TIME_COST must be an integer' }),
    (0, class_validator_1.Min)(2, { message: 'ARGON2_TIME_COST must be at least 2' }),
    (0, class_validator_1.Max)(10, { message: 'ARGON2_TIME_COST must be at most 10' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "ARGON2_TIME_COST", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'ARGON2_PARALLELISM must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'ARGON2_PARALLELISM must be at least 1' }),
    (0, class_validator_1.Max)(16, { message: 'ARGON2_PARALLELISM must be at most 16' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "ARGON2_PARALLELISM", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_MAX_ACTIVE_SESSIONS must be an integer' }),
    (0, class_validator_1.Min)(0, { message: 'AUTH_MAX_ACTIVE_SESSIONS must be 0 (unlimited) or a positive number' }),
    (0, class_validator_1.Max)(100, { message: 'AUTH_MAX_ACTIVE_SESSIONS must be at most 100' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_MAX_ACTIVE_SESSIONS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_LOGIN_LIMIT must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_LOGIN_LIMIT must be at least 1' }),
    (0, class_validator_1.Max)(10000, { message: 'AUTH_THROTTLE_LOGIN_LIMIT must be at most 10000' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_LOGIN_LIMIT", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be at least 1' }),
    (0, class_validator_1.Max)(86400, { message: 'AUTH_THROTTLE_LOGIN_TTL_SECONDS must be at most 86400' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_LOGIN_TTL_SECONDS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_REGISTER_LIMIT must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_REGISTER_LIMIT must be at least 1' }),
    (0, class_validator_1.Max)(10000, { message: 'AUTH_THROTTLE_REGISTER_LIMIT must be at most 10000' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_REGISTER_LIMIT", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be at least 1' }),
    (0, class_validator_1.Max)(86400, { message: 'AUTH_THROTTLE_REGISTER_TTL_SECONDS must be at most 86400' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_REGISTER_TTL_SECONDS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_REFRESH_LIMIT must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_REFRESH_LIMIT must be at least 1' }),
    (0, class_validator_1.Max)(10000, { message: 'AUTH_THROTTLE_REFRESH_LIMIT must be at most 10000' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_REFRESH_LIMIT", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)({ message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be at least 1' }),
    (0, class_validator_1.Max)(86400, { message: 'AUTH_THROTTLE_REFRESH_TTL_SECONDS must be at most 86400' }),
    __metadata("design:type", Number)
], EnvironmentVariables.prototype, "AUTH_THROTTLE_REFRESH_TTL_SECONDS", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^postgres(ql)?:\/\/.+/, {
        message: 'TEST_DATABASE_URL must be a PostgreSQL connection string (postgresql://...)',
    }),
    __metadata("design:type", String)
], EnvironmentVariables.prototype, "TEST_DATABASE_URL", void 0);
function normalizeRawEnvironment(raw) {
    const normalized = { ...raw };
    for (const key of NUMERIC_KEYS) {
        const value = normalized[key];
        if (value === undefined || value === null || value === '') {
            delete normalized[key];
            continue;
        }
        const asNumber = Number(value);
        if (Number.isFinite(asNumber)) {
            normalized[key] = asNumber;
        }
    }
    for (const key of OPTIONAL_STRING_KEYS) {
        const value = normalized[key];
        if (value === undefined || value === null || value === '') {
            delete normalized[key];
        }
    }
    if (normalized.NODE_ENV === undefined ||
        normalized.NODE_ENV === null ||
        normalized.NODE_ENV === '') {
        normalized.NODE_ENV = NodeEnvironment.Development;
    }
    return normalized;
}
function assertStrongJwtSecret(secret) {
    const lower = secret.toLowerCase();
    if (exports.FORBIDDEN_SECRET_FRAGMENTS.some((fragment) => lower.includes(fragment))) {
        throw new Error('Invalid environment configuration:\n' +
            '  - JWT_ACCESS_SECRET: value looks like a placeholder. Generate a random secret, e.g. `openssl rand -hex 32`.');
    }
    if (new Set(lower).size < 5) {
        throw new Error('Invalid environment configuration:\n' +
            '  - JWT_ACCESS_SECRET: value has too little entropy. Generate a random secret, e.g. `openssl rand -hex 32`.');
    }
}
function assertAccessTtl(value) {
    const seconds = (0, duration_1.parseDurationSeconds)(value);
    if (!(0, duration_1.isAccessTtlInRange)(seconds)) {
        throw new Error('Invalid environment configuration:\n' +
            '  - JWT_ACCESS_TTL: must be between 60s and 24h (for example 15m).');
    }
}
function validateEnvironment(raw) {
    const normalized = normalizeRawEnvironment(raw);
    const instance = (0, class_transformer_1.plainToInstance)(EnvironmentVariables, normalized, {
        enableImplicitConversion: false,
        exposeDefaultValues: true,
    });
    const errors = (0, class_validator_1.validateSync)(instance, {
        skipMissingProperties: false,
        whitelist: false,
    });
    if (errors.length > 0) {
        const details = errors
            .map((error) => {
            const constraints = error.constraints
                ? Object.values(error.constraints).join(', ')
                : 'invalid value';
            return `  - ${error.property}: ${constraints}`;
        })
            .join('\n');
        throw new Error(`Invalid environment configuration:\n${details}\n\n` +
            'Check apps/api/.env.example and your .env file.');
    }
    assertStrongJwtSecret(instance.JWT_ACCESS_SECRET);
    assertAccessTtl(instance.JWT_ACCESS_TTL);
    return instance;
}
//# sourceMappingURL=env.validation.js.map