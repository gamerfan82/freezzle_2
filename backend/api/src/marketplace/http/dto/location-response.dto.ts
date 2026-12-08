import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * Public location catalog (P4-04.3).
 *
 * Only active rows are returned where the schema has an active flag; `Province`
 * has none, so every province is public. No audit column, no listing counter
 * and no internal identifier beyond the row's own id is exposed.
 */

export class CityListQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only cities of this province. The province must exist.',
  })
  @IsOptional()
  @IsUUID('all', { message: 'provinceId must be a UUID' })
  provinceId?: string;
}

export class LocationProvinceDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'hormozgan' })
  slug!: string;

  @ApiProperty({ example: 'هرمزگان' })
  name!: string;
}

export class LocationCityDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  provinceId!: string;

  @ApiProperty({ example: 'qeshm' })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  name!: string;
}

export class LocationFreeZoneDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'qeshm' })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  name!: string;
}

export class LocationProvinceListDto {
  @ApiProperty({ type: [LocationProvinceDto] })
  items!: LocationProvinceDto[];
}

export class LocationCityListDto {
  @ApiProperty({ type: [LocationCityDto] })
  items!: LocationCityDto[];
}

export class LocationFreeZoneListDto {
  @ApiProperty({ type: [LocationFreeZoneDto] })
  items!: LocationFreeZoneDto[];
}
