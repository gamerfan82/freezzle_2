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
exports.ListSessionsQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_service_1 = require("../auth.service");
class ListSessionsQueryDto {
    limit;
    cursor;
}
exports.ListSessionsQueryDto = ListSessionsQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        minimum: 1,
        maximum: auth_service_1.MAX_SESSION_PAGE_SIZE,
        default: auth_service_1.DEFAULT_SESSION_PAGE_SIZE,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)({ message: 'limit must be an integer' }),
    (0, class_validator_1.Min)(1, { message: 'limit must be at least 1' }),
    (0, class_validator_1.Max)(auth_service_1.MAX_SESSION_PAGE_SIZE, {
        message: `limit must be at most ${auth_service_1.MAX_SESSION_PAGE_SIZE}`,
    }),
    __metadata("design:type", Number)
], ListSessionsQueryDto.prototype, "limit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Opaque cursor from a previous page' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'cursor must be a string' }),
    (0, class_validator_1.MaxLength)(256, { message: 'cursor is too long' }),
    __metadata("design:type", String)
], ListSessionsQueryDto.prototype, "cursor", void 0);
//# sourceMappingURL=list-sessions-query.dto.js.map