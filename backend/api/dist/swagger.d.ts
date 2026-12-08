import type { INestApplication } from '@nestjs/common';
import { type OpenAPIObject } from '@nestjs/swagger';
import type { AppConfigService } from './config/app-config.service';
export declare function buildOpenApiDocument(app: INestApplication, config: AppConfigService): OpenAPIObject;
export declare function setupSwagger(app: INestApplication, config: AppConfigService): void;
