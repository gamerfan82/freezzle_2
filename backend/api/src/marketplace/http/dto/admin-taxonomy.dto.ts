import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AttributeDataType } from '@prisma/client';

/**
 * Request bodies for the ADMIN taxonomy API (P4-04.3).
 *
 * Two rules keep the surface safe:
 * - no DTO has a property for `id`, timestamps, `createdAt`/`updatedAt`,
 *   listing counters or an administrator identity — and unknown properties are
 *   rejected by the global validation pipe;
 * - natural keys (`slug`, `key`, option `value`) are validated in their
 *   canonical form so the database unique indexes are the final authority.
 */

/** Lowercase letters, digits and single hyphens — matches listing slugs. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Attribute keys/values live inside `Listing.attributes`; keep them ASCII and stable. */
const KEY_PATTERN = /^[a-z0-9][a-z0-9_]*$/;

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CategoryCreateDto {
  @ApiProperty({
    example: 'sedan',
    description: 'Unique slug; lowercase letters, digits, hyphens.',
  })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'سواری' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name!: string;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class CategoryUpdateDto {
  @ApiPropertyOptional({ example: 'sedan' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'سواری' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ description: '`false` retires the category from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class TypeCreateDto extends CategoryCreateDto {
  @ApiProperty({ format: 'uuid', description: 'Parent category' })
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId!: string;
}

export class TypeUpdateDto extends CategoryUpdateDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Frozen once listings reference the type' })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;
}

export class MakeCreateDto {
  @ApiProperty({ example: 'toyota' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'تویوتا' })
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

export class MakeUpdateDto {
  @ApiPropertyOptional({ example: 'toyota' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(60, { message: 'slug may not exceed 60 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'تویوتا' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(80, { message: 'name may not exceed 80 characters' })
  name?: string;

  @ApiPropertyOptional({ description: '`false` retires the make from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class ModelCreateDto {
  @ApiProperty({ format: 'uuid', description: 'Parent make' })
  @IsUUID('all', { message: 'makeId must be a UUID' })
  makeId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Optional category restriction; `null` means available in every category',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiProperty({ example: 'camry' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(80, { message: 'slug may not exceed 80 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'کمری' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(100, { message: 'name may not exceed 100 characters' })
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class ModelUpdateDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Frozen once listings reference the model',
  })
  @IsOptional()
  @IsUUID('all', { message: 'makeId must be a UUID' })
  makeId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Frozen once listings reference the model; `null` clears the restriction',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiPropertyOptional({ example: 'camry' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(80, { message: 'slug may not exceed 80 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'کمری' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(100, { message: 'name may not exceed 100 characters' })
  name?: string;

  @ApiPropertyOptional({ description: '`false` retires the model from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class BodyTypeCreateDto {
  @ApiProperty({ example: 'suv' })
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug is required' })
  @MaxLength(40, { message: 'slug may not exceed 40 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug!: string;

  @ApiProperty({ example: 'شاسی‌بلند' })
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name is required' })
  @MaxLength(60, { message: 'name may not exceed 60 characters' })
  name!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: '`null` makes the body type global (available in every category)',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class BodyTypeUpdateDto {
  @ApiPropertyOptional({ example: 'suv' })
  @IsOptional()
  @IsString({ message: 'slug must be a string' })
  @MinLength(1, { message: 'slug must not be empty' })
  @MaxLength(40, { message: 'slug may not exceed 40 characters' })
  @Matches(SLUG_PATTERN, {
    message: 'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @ApiPropertyOptional({ example: 'شاسی‌بلند' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'name must be a string' })
  @MinLength(1, { message: 'name must not be empty' })
  @MaxLength(60, { message: 'name may not exceed 60 characters' })
  name?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Frozen once listings reference the body type; `null` clears the restriction',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ description: '`false` retires the body type from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class AttributeOptionInputDto {
  @ApiProperty({ example: 'white' })
  @IsString({ message: 'value must be a string' })
  @MinLength(1, { message: 'value is required' })
  @MaxLength(60, { message: 'value may not exceed 60 characters' })
  @Matches(KEY_PATTERN, {
    message: 'value may only contain lowercase letters, digits and underscores',
  })
  value!: string;

  @ApiProperty({ example: 'سفید' })
  @Transform(trimString)
  @IsString({ message: 'label must be a string' })
  @MinLength(1, { message: 'label is required' })
  @MaxLength(100, { message: 'label may not exceed 100 characters' })
  label!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;
}

export class AttributeCreateDto {
  @ApiProperty({ example: 'color_family' })
  @IsString({ message: 'key must be a string' })
  @MinLength(1, { message: 'key is required' })
  @MaxLength(60, { message: 'key may not exceed 60 characters' })
  @Matches(KEY_PATTERN, {
    message: 'key may only contain lowercase letters, digits and underscores',
  })
  key!: string;

  @ApiProperty({ example: 'خانواده رنگ' })
  @Transform(trimString)
  @IsString({ message: 'label must be a string' })
  @MinLength(1, { message: 'label is required' })
  @MaxLength(100, { message: 'label may not exceed 100 characters' })
  label!: string;

  @ApiProperty({ enum: AttributeDataType })
  @IsEnum(AttributeDataType, { message: 'dataType must be STRING, NUMBER, BOOLEAN or ENUM' })
  dataType!: AttributeDataType;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: '`null` makes the attribute global (available in every category)',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'km' })
  @IsOptional()
  @IsString({ message: 'unit must be a string' })
  @MaxLength(20, { message: 'unit may not exceed 20 characters' })
  unit?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean({ message: 'isFilterable must be true or false' })
  isFilterable?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;

  @ApiPropertyOptional({
    type: [AttributeOptionInputDto],
    description: 'Allowed values, only valid together with `dataType: ENUM`',
  })
  @IsOptional()
  @IsArray({ message: 'options must be a list' })
  @ValidateNested({ each: true })
  @Type(() => AttributeOptionInputDto)
  options?: AttributeOptionInputDto[];
}

export class AttributeUpdateDto {
  @ApiPropertyOptional({
    example: 'color_family',
    description: 'Frozen once any listing stores this attribute key',
  })
  @IsOptional()
  @IsString({ message: 'key must be a string' })
  @MinLength(1, { message: 'key must not be empty' })
  @MaxLength(60, { message: 'key may not exceed 60 characters' })
  @Matches(KEY_PATTERN, {
    message: 'key may only contain lowercase letters, digits and underscores',
  })
  key?: string;

  @ApiPropertyOptional({ example: 'خانواده رنگ' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'label must be a string' })
  @MinLength(1, { message: 'label must not be empty' })
  @MaxLength(100, { message: 'label may not exceed 100 characters' })
  label?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Frozen once any listing stores this attribute key',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'km' })
  @IsOptional()
  @IsString({ message: 'unit must be a string' })
  @MaxLength(20, { message: 'unit may not exceed 20 characters' })
  unit?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'isFilterable must be true or false' })
  isFilterable?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;

  @ApiPropertyOptional({ description: '`false` retires the attribute from public pickers' })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}

export class AttributeOptionCreateDto extends AttributeOptionInputDto {}

export class AttributeOptionUpdateDto {
  @ApiPropertyOptional({
    example: 'white',
    description: 'Frozen once any listing stores a value for the parent attribute',
  })
  @IsOptional()
  @IsString({ message: 'value must be a string' })
  @MinLength(1, { message: 'value must not be empty' })
  @MaxLength(60, { message: 'value may not exceed 60 characters' })
  @Matches(KEY_PATTERN, {
    message: 'value may only contain lowercase letters, digits and underscores',
  })
  value?: string;

  @ApiPropertyOptional({ example: 'سفید' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'label must be a string' })
  @MinLength(1, { message: 'label must not be empty' })
  @MaxLength(100, { message: 'label may not exceed 100 characters' })
  label?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000 })
  @IsOptional()
  @IsInt({ message: 'sortOrder must be an integer' })
  @Min(0, { message: 'sortOrder must not be negative' })
  @Max(1_000_000, { message: 'sortOrder is out of range' })
  sortOrder?: number;
}

export class TaxonomyIdParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'id must be a UUID' })
  id!: string;
}

export class AttributeOptionParamDto extends TaxonomyIdParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'optionId must be a UUID' })
  optionId!: string;
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export class AdminCategoryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'sedan' })
  slug!: string;

  @ApiProperty({ example: 'سواری' })
  name!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AdminTypeDto extends AdminCategoryDto {
  @ApiProperty({ format: 'uuid' })
  categoryId!: string;
}

export class AdminMakeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'toyota' })
  slug!: string;

  @ApiProperty({ example: 'تویوتا' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AdminModelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  makeId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null;

  @ApiProperty({ example: 'camry' })
  slug!: string;

  @ApiProperty({ example: 'کمری' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AdminBodyTypeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null;

  @ApiProperty({ example: 'suv' })
  slug!: string;

  @ApiProperty({ example: 'شاسی‌بلند' })
  name!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AdminAttributeOptionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  attributeId!: string;

  @ApiProperty({ example: 'white' })
  value!: string;

  @ApiProperty({ example: 'سفید' })
  label!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class AdminAttributeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'color_family' })
  key!: string;

  @ApiProperty({ example: 'خانواده رنگ' })
  label!: string;

  @ApiProperty({ enum: AttributeDataType })
  dataType!: AttributeDataType;

  @ApiProperty({ type: String, nullable: true, example: 'km' })
  unit!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null;

  @ApiProperty({ example: true })
  isFilterable!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ type: [AdminAttributeOptionDto] })
  options!: AdminAttributeOptionDto[];
}

// ---------------------------------------------------------------------------
// ADMIN reads
// ---------------------------------------------------------------------------

export class AdminTypeListQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only types of this category' })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;
}

export class AdminModelListQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only models of this make' })
  @IsOptional()
  @IsUUID('all', { message: 'makeId must be a UUID' })
  makeId?: string;
}

export class AdminBodyTypeListQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only body types assigned to this category; global rows are then omitted',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;
}

export class AdminAttributeListQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only attributes assigned to this category; global rows are then omitted',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;
}

export class AdminCategoryListDto {
  @ApiProperty({ type: [AdminCategoryDto] })
  items!: AdminCategoryDto[];
}

export class AdminTypeListDto {
  @ApiProperty({ type: [AdminTypeDto] })
  items!: AdminTypeDto[];
}

export class AdminMakeListDto {
  @ApiProperty({ type: [AdminMakeDto] })
  items!: AdminMakeDto[];
}

export class AdminModelListDto {
  @ApiProperty({ type: [AdminModelDto] })
  items!: AdminModelDto[];
}

export class AdminBodyTypeListDto {
  @ApiProperty({ type: [AdminBodyTypeDto] })
  items!: AdminBodyTypeDto[];
}

export class AdminAttributeListDto {
  @ApiProperty({ type: [AdminAttributeDto] })
  items!: AdminAttributeDto[];
}
