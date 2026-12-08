import { Controller, Get, Query, UseFilters } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '../../auth/decorators/public.decorator';
import { TaxonomyService } from '../taxonomy/taxonomy.service';
import {
  TaxonomyAttributeListDto,
  TaxonomyBodyTypeListDto,
  TaxonomyCategoryListDto,
  TaxonomyMakeListDto,
  TaxonomyModelListDto,
  TaxonomyTypeListDto,
} from './dto/taxonomy-response.dto';
import {
  CategoryScopeQueryDto,
  MakeScopeQueryDto,
  OptionalCategoryScopeQueryDto,
} from './dto/taxonomy-query.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * Public taxonomy pickers.
 *
 * These routes are read-only and expose active values only. Each level takes
 * its parent identifier as a query parameter, so a client walks the hierarchy:
 * categories → types, makes → models, and body types / attributes per category.
 * No listing, moderation or audit data is reachable from here.
 */
@ApiTags('taxonomy')
@ApiBadRequestResponse({
  description: 'A parent identifier is missing, is not a UUID, or an unknown parameter was sent',
})
@Public()
@UseFilters(MarketplaceExceptionFilter)
@Controller('taxonomy')
export class TaxonomyController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  @Get('categories')
  @ApiOperation({
    summary: 'List active vehicle categories',
    description: 'Ordered by sortOrder, then name.',
  })
  @ApiOkResponse({ type: TaxonomyCategoryListDto })
  async categories(): Promise<TaxonomyCategoryListDto> {
    return { items: await this.taxonomy.listPickerCategories() };
  }

  @Get('types')
  @ApiOperation({
    summary: 'List active vehicle types of a category',
    description: 'Ordered by sortOrder, then name. An unknown categoryId returns an empty list.',
  })
  @ApiOkResponse({ type: TaxonomyTypeListDto })
  async types(@Query() query: CategoryScopeQueryDto): Promise<TaxonomyTypeListDto> {
    return { items: await this.taxonomy.listPickerTypes(query.categoryId) };
  }

  @Get('makes')
  @ApiOperation({ summary: 'List active vehicle makes', description: 'Ordered by name.' })
  @ApiOkResponse({ type: TaxonomyMakeListDto })
  async makes(): Promise<TaxonomyMakeListDto> {
    return { items: await this.taxonomy.listPickerMakes() };
  }

  @Get('models')
  @ApiOperation({
    summary: 'List active models of a make',
    description:
      'Ordered by name. `categoryId` on each model declares a category restriction; ' +
      '`null` means the model is available in every category.',
  })
  @ApiOkResponse({ type: TaxonomyModelListDto })
  async models(@Query() query: MakeScopeQueryDto): Promise<TaxonomyModelListDto> {
    return { items: await this.taxonomy.listPickerModels(query.makeId) };
  }

  @Get('body-types')
  @ApiOperation({
    summary: 'List active body types for a category',
    description:
      'Category-specific body types plus global ones (no category), ordered by sortOrder, then name.',
  })
  @ApiOkResponse({ type: TaxonomyBodyTypeListDto })
  async bodyTypes(@Query() query: CategoryScopeQueryDto): Promise<TaxonomyBodyTypeListDto> {
    return { items: await this.taxonomy.listPickerBodyTypes(query.categoryId) };
  }

  @Get('attributes')
  @ApiOperation({
    summary: 'List active attribute definitions and their allowed options',
    description:
      'Pass `categoryId` to get the definitions that apply to that category (specific ' +
      'and global), or omit it for the whole active catalog. ENUM options are ordered by ' +
      'sortOrder, then value.',
  })
  @ApiOkResponse({ type: TaxonomyAttributeListDto })
  async attributes(
    @Query() query: OptionalCategoryScopeQueryDto,
  ): Promise<TaxonomyAttributeListDto> {
    return { items: await this.taxonomy.listPickerAttributes(query.categoryId ?? null) };
  }
}
