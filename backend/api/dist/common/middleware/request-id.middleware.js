"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestIdMiddleware = requestIdMiddleware;
const node_crypto_1 = require("node:crypto");
function requestIdMiddleware(req, res, next) {
    const incoming = req.headers['x-request-id'];
    const requestId = typeof incoming === 'string' && incoming.length > 0 ? incoming : (0, node_crypto_1.randomUUID)();
    req.headers['x-request-id'] = requestId;
    res.setHeader('x-request-id', requestId);
    next();
}
//# sourceMappingURL=request-id.middleware.js.map