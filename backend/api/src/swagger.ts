import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

import type { AppConfigService } from './config/app-config.service';

/**
 * Builds the OpenAPI document from the live application.
 *
 * It lives outside `bootstrap` so tests can generate the exact same document
 * (rather than a hand-rolled copy) and assert the published contract: routes,
 * parameter constraints, monetary serialization and the absence of private
 * fields.
 */
export function buildOpenApiDocument(
  app: INestApplication,
  config: AppConfigService,
): OpenAPIObject {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Freezzle API')
      .setDescription(
        'REST API for the Freezzle marketplace (free-zone car listings and Gulf car orders). ' +
          'Money is always transmitted as a decimal string of atomic units; it is never ' +
          'converted or defaulted by the server. Public routes require no access token.',
      )
      .setVersion('1.0')
      .addServer(`/${config.apiPrefix}`, 'Versioned API')
      // Registers the scheme only; individual routes opt in with @ApiBearerAuth,
      // so public routes stay documented as unauthenticated.
      .addBearerAuth()
      .addTag('health', 'Application and database health')
      .addTag('taxonomy', 'Public vehicle taxonomy pickers')
      .addTag('locations', 'Public province, city and free-zone catalog')
      .addTag('listings', 'Public marketplace listing search and detail')
      .addTag('seller listings', 'Authenticated seller listing management')
      .addTag('seller profile', "The authenticated user's own seller profile")
      .addTag('admin moderation', 'Administrator listing and image moderation (ADMIN role only)')
      .addTag('admin taxonomy', 'Administrator vehicle taxonomy management (ADMIN role only)')
      .addTag(
        'admin locations',
        'Administrator province, city and free-zone management (ADMIN role only)',
      )
      .build(),
    {
      ignoreGlobalPrefix: false,
    },
  );
}

/** Serves Swagger UI at `/docs` and the JSON document at `/docs/json`. */
export function setupSwagger(app: INestApplication, config: AppConfigService): void {
  SwaggerModule.setup('docs', app, buildOpenApiDocument(app, config), {
    useGlobalPrefix: false,
    jsonDocumentUrl: 'docs/json',
    swaggerOptions: { persistAuthorization: true },
  });
}
