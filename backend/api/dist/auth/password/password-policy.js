"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PasswordPolicyError = exports.MAX_PASSWORD_LENGTH = exports.MIN_PASSWORD_LENGTH = void 0;
exports.findPasswordPolicyViolation = findPasswordPolicyViolation;
const email_1 = require("../../common/utils/email");
exports.MIN_PASSWORD_LENGTH = 8;
exports.MAX_PASSWORD_LENGTH = 128;
const POLICY_MESSAGES = {
    PASSWORD_TOO_SHORT: `Password must be at least ${exports.MIN_PASSWORD_LENGTH} characters`,
    PASSWORD_TOO_LONG: `Password must be at most ${exports.MAX_PASSWORD_LENGTH} characters`,
    PASSWORD_MATCHES_EMAIL: 'Password must not be the same as the email address',
};
class PasswordPolicyError extends Error {
    code;
    constructor(code) {
        super(POLICY_MESSAGES[code]);
        this.name = 'PasswordPolicyError';
        this.code = code;
    }
}
exports.PasswordPolicyError = PasswordPolicyError;
function findPasswordPolicyViolation(password, email) {
    if (password.length < exports.MIN_PASSWORD_LENGTH)
        return 'PASSWORD_TOO_SHORT';
    if (password.length > exports.MAX_PASSWORD_LENGTH)
        return 'PASSWORD_TOO_LONG';
    if (email) {
        const normalizedEmail = (0, email_1.normalizeEmail)(email);
        if (normalizedEmail.length > 0 && password.toLowerCase() === normalizedEmail) {
            return 'PASSWORD_MATCHES_EMAIL';
        }
    }
    return null;
}
//# sourceMappingURL=password-policy.js.map