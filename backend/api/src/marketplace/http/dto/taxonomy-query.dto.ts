import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * Parent filters for the taxonomy pickers.
 *
 * Each deeper level requires its parent identifier, so a client can only ask
 * for values that belong to a selection it already made. The identifier is
 * validated as a UUID; an unknown (but well-formed) identifier simply returns
 * an empty list, which leaks nothing about what exists.
 */

export class CategoryScopeQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Category to list the children of' })
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId!: string;
}

export class MakeScopeQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Make to list the models of' })
  @IsUUID('all', { message: 'makeId must be a UUID' })
  makeId!: string;
}

export class OptionalCategoryScopeQueryDto {
  @ApiProperty({
    format: 'uuid',
    required: false,
    description:
      'Category to scope the attributes to. Category-specific attributes and ' +
      'global attributes (no category) are returned; omit it for every active attribute.',
  })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;
}
