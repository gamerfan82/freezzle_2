import { CanActivate, ExecutionContext } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
export declare class CsrfOriginGuard implements CanActivate {
    private readonly appConfig;
    constructor(appConfig: AppConfigService);
    canActivate(context: ExecutionContext): boolean;
}
