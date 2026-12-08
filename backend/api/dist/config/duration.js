"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCESS_TTL_MAX_SECONDS = exports.ACCESS_TTL_MIN_SECONDS = void 0;
exports.parseDurationSeconds = parseDurationSeconds;
exports.isAccessTtlInRange = isAccessTtlInRange;
const DURATION_PATTERN = /^(\d{1,4})([smh])$/;
const UNIT_SECONDS = {
    s: 1,
    m: 60,
    h: 3600,
};
function parseDurationSeconds(value) {
    const match = DURATION_PATTERN.exec(value.trim());
    if (!match)
        return null;
    const amount = Number(match[1]);
    const unit = match[2];
    if (!Number.isInteger(amount) || amount <= 0)
        return null;
    return amount * UNIT_SECONDS[unit];
}
exports.ACCESS_TTL_MIN_SECONDS = 60;
exports.ACCESS_TTL_MAX_SECONDS = 24 * 60 * 60;
function isAccessTtlInRange(seconds) {
    return seconds !== null && seconds >= exports.ACCESS_TTL_MIN_SECONDS && seconds <= exports.ACCESS_TTL_MAX_SECONDS;
}
//# sourceMappingURL=duration.js.map