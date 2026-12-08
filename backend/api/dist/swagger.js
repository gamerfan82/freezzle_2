"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOpenApiDocument = buildOpenApiDocument;
exports.setupSwagger = setupSwagger;
const swagger_1 = require("@nestjs/swagger");
function buildOpenApiDocument(app, config) {
    return swagger_1.SwaggerModule.createDocument(app, new swagger_1.DocumentBuilder()
        .setTitle('Freezzle API')
        .setDescription('REST API for the Freezzle marketplace (free-zone car listings and Gulf car orders). ' +
        'Money is always transmitted as a decimal string of atomic units; it is never ' +
        'converted or defaulted by the server. Public routes require no access token.')
        .setVersion('1.0')
        .addServer(`/${config.apiPrefix}`, 'Versioned API')
        .addBearerAuth()
        .addTag('health', 'Application and database health')
        .addTag('taxonomy', 'Public vehicle taxonomy pickers')
        .addTag('locations', 'Public province, city and free-zone catalog')
        .addTag('listings', 'Public marketplace listing search and detail')
        .addTag('seller listings', 'Authenticated seller listing management')
        .addTag('seller profile', "The authenticated user's own seller profile")
        .addTag('admin moderation', 'Administrator listing and image moderation (ADMIN role only)')
        .addTag('admin taxonomy', 'Administrator vehicle taxonomy management (ADMIN role only)')
        .addTag('admin locations', 'Administrator province, city and free-zone management (ADMIN role only)')
        .build(), {
        ignoreGlobalPrefix: false,
    });
}
function setupSwagger(app, config) {
    swagger_1.SwaggerModule.setup('docs', app, buildOpenApiDocument(app, config), {
        useGlobalPrefix: false,
        jsonDocumentUrl: 'docs/json',
        swaggerOptions: { persistAuthorization: true },
    });
}
//# sourceMappingURL=swagger.js.map