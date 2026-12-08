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
exports.LogoutAllResponseDto = exports.SessionPageDto = exports.SessionResponseDto = void 0;
const swagger_1 = require("@nestjs/swagger");
class SessionResponseDto {
    id;
    createdAt;
    lastUsedAt;
    expiresAt;
    userAgent;
    ipAddress;
    active;
    current;
}
exports.SessionResponseDto = SessionResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'uuid' }),
    __metadata("design:type", String)
], SessionResponseDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", Date)
], SessionResponseDto.prototype, "createdAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", Date)
], SessionResponseDto.prototype, "lastUsedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: String, format: 'date-time' }),
    __metadata("design:type", Date)
], SessionResponseDto.prototype, "expiresAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, type: String }),
    __metadata("design:type", Object)
], SessionResponseDto.prototype, "userAgent", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ nullable: true, type: String }),
    __metadata("design:type", Object)
], SessionResponseDto.prototype, "ipAddress", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Neither revoked nor expired' }),
    __metadata("design:type", Boolean)
], SessionResponseDto.prototype, "active", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Session that authenticated this request' }),
    __metadata("design:type", Boolean)
], SessionResponseDto.prototype, "current", void 0);
class SessionPageDto {
    items;
    nextCursor;
}
exports.SessionPageDto = SessionPageDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [SessionResponseDto] }),
    __metadata("design:type", Array)
], SessionPageDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        nullable: true,
        type: String,
        description: 'Opaque cursor for the next page, or null on the last page',
    }),
    __metadata("design:type", Object)
], SessionPageDto.prototype, "nextCursor", void 0);
class LogoutAllResponseDto {
    revokedCount;
}
exports.LogoutAllResponseDto = LogoutAllResponseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Number of sessions revoked by this call' }),
    __metadata("design:type", Number)
], LogoutAllResponseDto.prototype, "revokedCount", void 0);
//# sourceMappingURL=session-response.dto.js.map