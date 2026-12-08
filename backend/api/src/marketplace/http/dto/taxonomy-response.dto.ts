import { ApiProperty } from '@nestjs/swagger';
import { AttributeDataType } from '@prisma/client';

/**
 * Response contract of the public taxonomy pickers.
 *
 * Only the fields a picker needs are exposed: slugs, labels and ordering. The
 * audit columns (`createdAt`, `updatedAt`) and the activation flag stay
 * internal, because every row returned here is active by definition.
 */

export class TaxonomyCategoryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'sedan' })
  slug!: string;

  @ApiProperty({ example: 'سواری' })
  name!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TaxonomyTypeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'sedan' })
  slug!: string;

  @ApiProperty({ example: 'سواری' })
  name!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TaxonomyMakeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'peugeot' })
  slug!: string;

  @ApiProperty({ example: 'پژو' })
  name!: string;
}

export class TaxonomyModelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '206' })
  slug!: string;

  @ApiProperty({ example: '206' })
  name!: string;

  @ApiProperty({
    format: 'uuid',
    nullable: true,
    description: 'Category restriction; `null` means the model is available in every category',
  })
  categoryId!: string | null;
}

export class TaxonomyBodyTypeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'hatchback' })
  slug!: string;

  @ApiProperty({ example: 'هاچ‌بک' })
  name!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TaxonomyAttributeOptionDto {
  @ApiProperty({ example: 'white' })
  value!: string;

  @ApiProperty({ example: 'سفید' })
  label!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TaxonomyAttributeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'color_family' })
  key!: string;

  @ApiProperty({ example: 'خانواده رنگ' })
  label!: string;

  @ApiProperty({ enum: AttributeDataType })
  dataType!: AttributeDataType;

  @ApiProperty({ nullable: true, example: 'km' })
  unit!: string | null;

  @ApiProperty({ example: true })
  isFilterable!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({
    type: [TaxonomyAttributeOptionDto],
    description: 'Allowed values for ENUM attributes; empty for other data types',
  })
  options!: TaxonomyAttributeOptionDto[];
}

export class TaxonomyCategoryListDto {
  @ApiProperty({ type: [TaxonomyCategoryDto] })
  items!: TaxonomyCategoryDto[];
}

export class TaxonomyTypeListDto {
  @ApiProperty({ type: [TaxonomyTypeDto] })
  items!: TaxonomyTypeDto[];
}

export class TaxonomyMakeListDto {
  @ApiProperty({ type: [TaxonomyMakeDto] })
  items!: TaxonomyMakeDto[];
}

export class TaxonomyModelListDto {
  @ApiProperty({ type: [TaxonomyModelDto] })
  items!: TaxonomyModelDto[];
}

export class TaxonomyBodyTypeListDto {
  @ApiProperty({ type: [TaxonomyBodyTypeDto] })
  items!: TaxonomyBodyTypeDto[];
}

export class TaxonomyAttributeListDto {
  @ApiProperty({ type: [TaxonomyAttributeDto] })
  items!: TaxonomyAttributeDto[];
}
