"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseStrictBoolean = parseStrictBoolean;
exports.parseStrictInteger = parseStrictInteger;
exports.parseCsv = parseCsv;
const CANONICAL_NON_NEGATIVE_INTEGER = /^(0|[1-9]\d{0,8})$/;
function parseStrictBoolean({ value }) {
    if (value === undefined || value === null)
        return value;
    if (value === 'true')
        return true;
    if (value === 'false')
        return false;
    return value;
}
function parseStrictInteger({ value }) {
    if (value === undefined || value === null)
        return value;
    if (typeof value === 'number')
        return value;
    if (typeof value === 'string' && CANONICAL_NON_NEGATIVE_INTEGER.test(value)) {
        return Number(value);
    }
    return Number.NaN;
}
function parseCsv({ value }) {
    if (value === undefined || value === null)
        return value;
    if (typeof value !== 'string')
        return value;
    return value.split(',').map((part) => part.trim());
}
//# sourceMappingURL=query-transforms.js.map