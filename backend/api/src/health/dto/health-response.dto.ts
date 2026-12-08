import { ApiProperty } from '@nestjs/swagger';

export class DatabaseHealthDto {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  status!: 'up' | 'down';

  @ApiProperty({ description: 'Round-trip time of the probe query in milliseconds', example: 1.42 })
  latencyMs!: number;

  @ApiProperty({
    description: 'Probe error message. Only included outside production.',
    required: false,
  })
  error?: string;
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'error'], example: 'ok' })
  status!: 'ok' | 'error';

  @ApiProperty({ example: '2026-11-13T12:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ description: 'Process uptime in seconds', example: 42.5 })
  uptimeSeconds!: number;

  @ApiProperty({ example: '0.1.0' })
  version!: string;

  @ApiProperty({ example: 'development', enum: ['development', 'production', 'test'] })
  environment!: string;

  @ApiProperty({ type: DatabaseHealthDto })
  database!: DatabaseHealthDto;
}
