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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SellerProfileController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const seller_profile_mapper_1 = require("../seller-profile/seller-profile.mapper");
const seller_profile_service_1 = require("../seller-profile/seller-profile.service");
const seller_profile_dto_1 = require("./dto/seller-profile.dto");
const marketplace_exception_filter_1 = require("./marketplace-exception.filter");
let SellerProfileController = class SellerProfileController {
    profiles;
    constructor(profiles) {
        this.profiles = profiles;
    }
    async find(user) {
        const profile = await this.profiles.findForUser(user.id);
        return { profile: profile ? (0, seller_profile_mapper_1.toSellerProfileView)(profile) : null };
    }
    async upsert(user, dto) {
        const profile = await this.profiles.upsert(user.id, dto.toInput());
        return { profile: (0, seller_profile_mapper_1.toSellerProfileView)(profile) };
    }
};
exports.SellerProfileController = SellerProfileController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({
        summary: "Get the authenticated user's seller profile",
        description: 'Returns `{ "profile": null }` when the account has no profile yet. Reading never ' +
            'creates a row and never returns another user’s profile.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_profile_dto_1.SellerProfileResponseDto }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SellerProfileController.prototype, "find", null);
__decorate([
    (0, common_1.Put)(),
    (0, swagger_1.ApiOperation)({
        summary: "Create or update the authenticated user's seller profile",
        description: 'Idempotent upsert keyed by the authenticated user: the first call creates the row and ' +
            'every later call updates that same row, so duplicates cannot accumulate. An omitted ' +
            'optional field keeps its stored value (its default on first save) and an explicit ' +
            '`null` clears it. Ownership, ids, timestamps and `avatarKey` are server-owned and ' +
            'rejected in the body.',
    }),
    (0, swagger_1.ApiOkResponse)({ type: seller_profile_dto_1.SellerProfileResponseDto }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, seller_profile_dto_1.UpdateSellerProfileDto]),
    __metadata("design:returntype", Promise)
], SellerProfileController.prototype, "upsert", null);
exports.SellerProfileController = SellerProfileController = __decorate([
    (0, swagger_1.ApiTags)('seller profile'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiUnauthorizedResponse)({ description: 'Missing, invalid or revoked access token' }),
    (0, swagger_1.ApiBadRequestResponse)({ description: 'Invalid body (stable `code` identifies the field)' }),
    (0, common_1.UseFilters)(marketplace_exception_filter_1.MarketplaceExceptionFilter),
    (0, common_1.Controller)('seller/profile'),
    __metadata("design:paramtypes", [seller_profile_service_1.SellerProfileService])
], SellerProfileController);
//# sourceMappingURL=seller-profile.controller.js.map