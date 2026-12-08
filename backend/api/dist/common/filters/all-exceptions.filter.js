"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var AllExceptionsFilter_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AllExceptionsFilter = void 0;
const common_1 = require("@nestjs/common");
function isHttpException(exception) {
    return exception instanceof common_1.HttpException;
}
let AllExceptionsFilter = AllExceptionsFilter_1 = class AllExceptionsFilter {
    logger = new common_1.Logger(AllExceptionsFilter_1.name);
    catch(exception, host) {
        const context = host.switchToHttp();
        const response = context.getResponse();
        const request = context.getRequest();
        const status = isHttpException(exception)
            ? exception.getStatus()
            : common_1.HttpStatus.INTERNAL_SERVER_ERROR;
        let message = 'Internal server error';
        let error = common_1.HttpStatus[status] ?? 'Error';
        let details = {};
        if (isHttpException(exception)) {
            const payload = exception.getResponse();
            if (typeof payload === 'string') {
                message = payload;
            }
            else if (payload && typeof payload === 'object') {
                const typed = payload;
                const isStandardErrorBody = typed.message !== undefined || typed.statusCode !== undefined;
                if (!isStandardErrorBody) {
                    response.status(status).json(payload);
                    return;
                }
                if (typed.message !== undefined)
                    message = typed.message;
                if (typed.error !== undefined)
                    error = typed.error;
                const rest = Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'message' && key !== 'error' && key !== 'statusCode'));
                if (Object.keys(rest).length > 0)
                    details = rest;
            }
        }
        else if (exception instanceof Error) {
            this.logger.error(`${request.method} ${request.originalUrl} failed: ${exception.message}`, exception.stack);
        }
        const body = {
            statusCode: status,
            error,
            message,
            path: request.originalUrl,
            method: request.method,
            timestamp: new Date().toISOString(),
            ...details,
        };
        const requestId = request.headers['x-request-id'];
        if (typeof requestId === 'string' && requestId.length > 0) {
            body.requestId = requestId;
        }
        if (status >= common_1.HttpStatus.INTERNAL_SERVER_ERROR) {
            this.logger.error(`${request.method} ${request.originalUrl} -> ${status}`);
        }
        response.status(status).json(body);
    }
};
exports.AllExceptionsFilter = AllExceptionsFilter;
exports.AllExceptionsFilter = AllExceptionsFilter = AllExceptionsFilter_1 = __decorate([
    (0, common_1.Catch)()
], AllExceptionsFilter);
//# sourceMappingURL=all-exceptions.filter.js.map