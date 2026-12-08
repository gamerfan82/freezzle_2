"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toSellerProfileView = toSellerProfileView;
function toSellerProfileView(profile) {
    return {
        displayName: profile.displayName,
        bio: profile.bio,
        kind: profile.kind,
        cityId: profile.cityId,
        phone: profile.phone,
        showPhone: profile.showPhone,
        avatarKey: profile.avatarKey,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
    };
}
//# sourceMappingURL=seller-profile.mapper.js.map