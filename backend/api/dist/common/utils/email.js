"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_EMAIL_LENGTH = void 0;
exports.normalizeEmail = normalizeEmail;
exports.isEmailLengthValid = isEmailLengthValid;
exports.MAX_EMAIL_LENGTH = 254;
function normalizeEmail(input) {
    return input.trim().toLowerCase();
}
function isEmailLengthValid(normalizedEmail) {
    return normalizedEmail.length > 0 && normalizedEmail.length <= exports.MAX_EMAIL_LENGTH;
}
//# sourceMappingURL=email.js.map