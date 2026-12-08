export declare class DatabaseHealthDto {
    status: 'up' | 'down';
    latencyMs: number;
    error?: string;
}
export declare class HealthResponseDto {
    status: 'ok' | 'error';
    timestamp: string;
    uptimeSeconds: number;
    version: string;
    environment: string;
    database: DatabaseHealthDto;
}
