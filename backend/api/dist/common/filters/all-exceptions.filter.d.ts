import { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
export interface ErrorResponseBody {
    statusCode: number;
    error: string;
    message: string | string[];
    path: string;
    method: string;
    timestamp: string;
    requestId?: string;
}
export declare class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger;
    catch(exception: unknown, host: ArgumentsHost): void;
}
