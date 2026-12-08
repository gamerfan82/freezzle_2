import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { DEFAULT_SESSION_PAGE_SIZE, MAX_SESSION_PAGE_SIZE } from '../auth.service';

export class ListSessionsQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_SESSION_PAGE_SIZE,
    default: DEFAULT_SESSION_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  @Max(MAX_SESSION_PAGE_SIZE, {
    message: `limit must be at most ${MAX_SESSION_PAGE_SIZE}`,
  })
  limit?: number;

  @ApiPropertyOptional({ description: 'Opaque cursor from a previous page' })
  @IsOptional()
  @IsString({ message: 'cursor must be a string' })
  @MaxLength(256, { message: 'cursor is too long' })
  cursor?: string;
}
