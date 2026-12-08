"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCESS_TOKEN_ROLES = void 0;
exports.isAccessTokenRole = isAccessTokenRole;
exports.ACCESS_TOKEN_ROLES = ['USER', 'ADMIN'];
function isAccessTokenRole(value) {
    return typeof value === 'string' && exports.ACCESS_TOKEN_ROLES.includes(value);
}
//# sourceMappingURL=token.types.js.map