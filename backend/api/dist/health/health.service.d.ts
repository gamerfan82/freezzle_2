import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../database/prisma.service';
import type { HealthResponseDto } from './dto/health-response.dto';
export declare class HealthService {
    private readonly prisma;
    private readonly appConfig;
    constructor(prisma: PrismaService, appConfig: AppConfigService);
    check(): Promise<HealthResponseDto>;
}
