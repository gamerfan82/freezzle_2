"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRefreshCookieOptions = buildRefreshCookieOptions;
exports.setRefreshCookie = setRefreshCookie;
exports.clearRefreshCookie = clearRefreshCookie;
exports.readCookie = readCookie;
function buildRefreshCookieOptions(cookie, maxAgeMs) {
    const options = {
        httpOnly: true,
        secure: cookie.secure,
        sameSite: 'lax',
        path: cookie.path,
    };
    if (cookie.domain)
        options.domain = cookie.domain;
    if (maxAgeMs !== undefined)
        options.maxAge = Math.max(0, Math.floor(maxAgeMs));
    return options;
}
function setRefreshCookie(response, cookie, token, expiresAt) {
    response.cookie(cookie.name, token, buildRefreshCookieOptions(cookie, expiresAt.getTime() - Date.now()));
}
function clearRefreshCookie(response, cookie) {
    response.clearCookie(cookie.name, buildRefreshCookieOptions(cookie));
}
function readCookie(request, name) {
    const header = request.headers.cookie;
    if (!header)
        return null;
    for (const part of header.split(';')) {
        const separator = part.indexOf('=');
        if (separator === -1)
            continue;
        if (part.slice(0, separator).trim() !== name)
            continue;
        const raw = part.slice(separator + 1).trim();
        try {
            return decodeURIComponent(raw);
        }
        catch {
            return raw;
        }
    }
    return null;
}
//# sourceMappingURL=auth-cookies.js.map