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
exports.HealthResponseDto = exports.DatabaseHealthDto = void 0;
const swagger_1 = require("@nestjs/swagger");
class DatabaseHealthDto {
    status;
    latencyMs;
    error;
}
exports.DatabaseHealthDto = DatabaseHealthDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['up', 'down'], example: 'up' }),
    __metadata("design:type", String)
], DatabaseHealthDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Round-trip time of the probe query in milliseconds', example: 1.42 }),
    __metadata("design:type", Number)
], DatabaseHealthDto.prototype, "latencyMs", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Probe error message. Only included outside production.',
        required: false,
    }),
    __metadata("design:type", String)
], DatabaseHealthDto.prototype, "error", void 0);
class HealthResponseDto {
    status;
    timestamp;
    uptimeSeconds;
    version;
    environment;
    database;
}
exports.HealthResponseDto = HealthResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['ok', 'error'], example: 'ok' }),
    __metadata("design:type", String)
], HealthResponseDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '2026-11-13T12:00:00.000Z' }),
    __metadata("design:type", String)
], HealthResponseDto.prototype, "timestamp", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Process uptime in seconds', example: 42.5 }),
    __metadata("design:type", Number)
], HealthResponseDto.prototype, "uptimeSeconds", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '0.1.0' }),
    __metadata("design:type", String)
], HealthResponseDto.prototype, "version", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'development', enum: ['development', 'production', 'test'] }),
    __metadata("design:type", String)
], HealthResponseDto.prototype, "environment", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: DatabaseHealthDto }),
    __metadata("design:type", DatabaseHealthDto)
], HealthResponseDto.prototype, "database", void 0);
//# sourceMappingURL=health-response.dto.js.map