import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * ADMIN location catalog requests (P4-04.3).
 *
 * `Province` has no `isActive` column in the schema, so province updates only
 * accept slug/name; retirement of a province is intentionally unsupported
 * rather than simulated with an invented column.
 */

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ProvinceCreateDto {
  @ApiProperty({ example: 'hormozgan' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'هرمزگان' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name!: string;
}

export class ProvinceUpdateDto {
  @ApiPropertyOptional({ example: 'hormozgan' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'هرمزگان' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name?: string;
}

export class CityCreateDto {
  @ApiProperty({ format: 'uuid', description: 'Parent province' })
  @IsUUID('all', { message: 'provinceId must be a UUID' })
  provinceId!: string;

  @ApiProperty({ example: 'qeshm' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class CityUpdateDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Frozen once listings reference the city' })
  @IsOptional()
  @IsUUID('all', { message: 'provinceId must be a UUID' })
  provinceId?: string;

  @ApiPropertyOptional({ example: 'qeshm' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'قشم' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name?: string;

  @ApiPropertyOptional({ description: '`false` retires the city from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class FreeZoneCreateDto {
  @ApiProperty({ example: 'qeshm' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class FreeZoneUpdateDto {
  @ApiPropertyOptional({ example: 'qeshm' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'قشم' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name?: string;

  @ApiPropertyOptional({ description: '`false` retires the free zone from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class LocationIdParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'id must be a UUID' })
  id!: string;
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export class AdminProvinceDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'hormozgan' })
  slug!: string;

  @ApiProperty({ example: 'هرمزگان' })
  name!: string;
}

export class AdminCityDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  provinceId!: string;

  @ApiProperty({ example: 'qeshm' })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AdminFreeZoneDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'qeshm' })
  slug!: string;

  @ApiProperty({ example: 'قشم' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

// ---------------------------------------------------------------------------
// ADMIN reads
// ---------------------------------------------------------------------------

export class AdminCityListQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only cities of this province' })
  @IsOptional()
  @IsUUID('all', { message: 'provinceId must be a UUID' })
  provinceId?: string;
}

export class AdminProvinceListDto {
  @ApiProperty({ type: [AdminProvinceDto] })
  items!: AdminProvinceDto[];
}

export class AdminCityListDto {
  @ApiProperty({ type: [AdminCityDto] })
  items!: AdminCityDto[];
}

export class AdminFreeZoneListDto {
  @ApiProperty({ type: [AdminFreeZoneDto] })
  items!: AdminFreeZoneDto[];
}
