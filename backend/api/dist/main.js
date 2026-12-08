"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
const all_exceptions_filter_1 = require("./common/filters/all-exceptions.filter");
const logging_interceptor_1 = require("./common/interceptors/logging.interceptor");
const request_id_middleware_1 = require("./common/middleware/request-id.middleware");
const app_config_service_1 = require("./config/app-config.service");
const swagger_1 = require("./swagger");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        bufferLogs: false,
    });
    const config = app.get(app_config_service_1.AppConfigService);
    app.use(request_id_middleware_1.requestIdMiddleware);
    app.setGlobalPrefix(config.apiPrefix, {
        exclude: [{ path: 'health', method: common_1.RequestMethod.GET }],
    });
    app.useGlobalPipes(new common_1.ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
    }));
    app.useGlobalFilters(new all_exceptions_filter_1.AllExceptionsFilter());
    app.useGlobalInterceptors(new logging_interceptor_1.LoggingInterceptor());
    app.enableCors({
        origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
        credentials: true,
        methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    });
    app.disable('x-powered-by');
    app.enableShutdownHooks();
    if (config.swaggerEnabled) {
        (0, swagger_1.setupSwagger)(app, config);
    }
    await app.listen(config.port, '0.0.0.0');
}
void bootstrap();
//# sourceMappingURL=main.js.map