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
exports.HealthService = void 0;
const common_1 = require("@nestjs/common");
const app_config_service_1 = require("../config/app-config.service");
const prisma_service_1 = require("../database/prisma.service");
let HealthService = class HealthService {
    prisma;
    appConfig;
    constructor(prisma, appConfig) {
        this.prisma = prisma;
        this.appConfig = appConfig;
    }
    async check() {
        const database = await this.prisma.checkHealth();
        const isHealthy = database.status === 'up';
        const response = {
            status: isHealthy ? 'ok' : 'error',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.round(process.uptime() * 100) / 100,
            version: this.appConfig.version,
            environment: this.appConfig.nodeEnv,
            database: {
                status: database.status,
                latencyMs: database.latencyMs,
            },
        };
        if (!isHealthy && !this.appConfig.isProduction && database.error) {
            response.database.error = database.error;
        }
        return response;
    }
};
exports.HealthService = HealthService;
exports.HealthService = HealthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        app_config_service_1.AppConfigService])
], HealthService);
//# sourceMappingURL=health.service.js.map