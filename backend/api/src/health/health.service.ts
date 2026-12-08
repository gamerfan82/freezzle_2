import { Injectable } from '@nestjs/common';

import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../database/prisma.service';
import type { HealthResponseDto } from './dto/health-response.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfigService,
  ) {}

  async check(): Promise<HealthResponseDto> {
    const database = await this.prisma.checkHealth();
    const isHealthy = database.status === 'up';

    const response: HealthResponseDto = {
      status: isHealthy ? 'ok' : 'error',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime() * 100) / 100,
      version: this.appConfig.version,
      environment: this.appConfig.nodeEnv,
      database: {
        status: database.status,
        latencyMs: database.latencyMs,
      },
    };

    // Connection errors can reveal infrastructure details, so they are only
    // exposed outside production.
    if (!isHealthy && !this.appConfig.isProduction && database.error) {
      response.database.error = database.error;
    }

    return response;
  }
}
