import { ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
export declare function toMarketplaceHttpException(exception: unknown): unknown;
export declare class MarketplaceExceptionFilter extends AllExceptionsFilter {
    catch(exception: unknown, host: ArgumentsHost): void;
}
