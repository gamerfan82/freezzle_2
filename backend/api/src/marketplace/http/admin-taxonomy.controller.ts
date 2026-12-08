import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { Roles } from '../../auth/decorators/roles.decorator';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { TaxonomyService } from '../taxonomy/taxonomy.service';
import {
  AdminAttributeDto,
  AdminAttributeListDto,
  AdminAttributeListQueryDto,
  AdminAttributeOptionDto,
  AdminBodyTypeDto,
  AdminBodyTypeListDto,
  AdminBodyTypeListQueryDto,
  AdminCategoryDto,
  AdminCategoryListDto,
  AdminMakeDto,
  AdminMakeListDto,
  AdminModelDto,
  AdminModelListDto,
  AdminModelListQueryDto,
  AdminTypeDto,
  AdminTypeListDto,
  AdminTypeListQueryDto,
  AttributeCreateDto,
  AttributeOptionCreateDto,
  AttributeOptionParamDto,
  AttributeOptionUpdateDto,
  AttributeUpdateDto,
  BodyTypeCreateDto,
  BodyTypeUpdateDto,
  CategoryCreateDto,
  CategoryUpdateDto,
  MakeCreateDto,
  MakeUpdateDto,
  ModelCreateDto,
  ModelUpdateDto,
  TaxonomyIdParamDto,
  TypeCreateDto,
  TypeUpdateDto,
} from './dto/admin-taxonomy.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * ADMIN taxonomy management (P4-04.3).
 *
 * The global `JwtAuthGuard` authenticates every request and re-reads the user
 * from the database, so the role is always the database role. This controller
 * adds only the role check; no route accepts an administrator id or role.
 *
 * Creation and updates are delegated to `TaxonomyService`, which owns the
 * parent rules, the row locks (documented order) and the immutable slug/key
 * behaviour. Nothing here is generic Prisma access: every body is a closed DTO
 * and the response is an explicit projection.
 */
@ApiTags('admin taxonomy')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
@ApiForbiddenResponse({ description: 'Authenticated, but not an administrator' })
@ApiBadRequestResponse({ description: 'Invalid body, parent or natural key' })
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
@UseFilters(MarketplaceExceptionFilter)
@Controller('admin/taxonomy')
export class AdminTaxonomyController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  // -------------------------------------------------------------------------
  // Categories
  // -------------------------------------------------------------------------

  @Get('categories')
  @ApiOperation({
    summary: 'List every vehicle category',
    description:
      'Includes retired (`isActive: false`) rows so an administrator can reactivate them. ' +
      'Ordered by sortOrder, then name.',
  })
  @ApiOkResponse({ type: AdminCategoryListDto })
  async listCategories(): Promise<AdminCategoryListDto> {
    return { items: await this.taxonomy.listAdminCategories() };
  }

  @Post('categories')
  @ApiOperation({
    summary: 'Create a vehicle category',
    description: '`slug` is unique. `isActive` defaults to true and `sortOrder` to 0.',
  })
  @ApiCreatedResponse({ type: AdminCategoryDto })
  @ApiConflictResponse({ description: 'The category slug is already in use' })
  createCategory(@Body() dto: CategoryCreateDto) {
    return this.taxonomy.createVehicleCategory(dto);
  }

  @Patch('categories/:id')
  @ApiOperation({
    summary: 'Update a vehicle category',
    description:
      'Omitted fields stay unchanged. The slug is frozen once a listing references the ' +
      'category; use `isActive: false` to retire it instead of deleting it.',
  })
  @ApiOkResponse({ type: AdminCategoryDto })
  @ApiNotFoundResponse({ description: 'No such category' })
  @ApiConflictResponse({ description: 'The category slug is already in use' })
  updateCategory(@Param() params: TaxonomyIdParamDto, @Body() dto: CategoryUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleCategory({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Types
  // -------------------------------------------------------------------------

  @Get('types')
  @ApiOperation({
    summary: 'List every vehicle type',
    description:
      'Includes retired rows. Pass `categoryId` to restrict the list; every active and ' +
      'inactive type is returned when omitted.',
  })
  @ApiOkResponse({ type: AdminTypeListDto })
  @ApiBadRequestResponse({ description: '`categoryId` is not a UUID' })
  async listTypes(@Query() query: AdminTypeListQueryDto): Promise<AdminTypeListDto> {
    return { items: await this.taxonomy.listAdminTypes(query.categoryId ?? null) };
  }

  @Post('types')
  @ApiOperation({
    summary: 'Create a vehicle type inside a category',
    description: '`categoryId` must exist. Slugs are unique per category.',
  })
  @ApiCreatedResponse({ type: AdminTypeDto })
  @ApiBadRequestResponse({ description: 'Unknown parent category or invalid body' })
  @ApiConflictResponse({ description: 'The type slug is already in use in this category' })
  createType(@Body() dto: TypeCreateDto) {
    return this.taxonomy.createVehicleType(dto);
  }

  @Patch('types/:id')
  @ApiOperation({
    summary: 'Update a vehicle type',
    description:
      'Parent category and slug are frozen once listings reference the type; `name`, ' +
      '`sortOrder` and `isActive` remain editable.',
  })
  @ApiOkResponse({ type: AdminTypeDto })
  @ApiNotFoundResponse({ description: 'No such type' })
  @ApiConflictResponse({ description: 'The type slug is already in use in this category' })
  updateType(@Param() params: TaxonomyIdParamDto, @Body() dto: TypeUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleType({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Makes
  // -------------------------------------------------------------------------

  @Get('makes')
  @ApiOperation({
    summary: 'List every vehicle make',
    description: 'Includes retired rows. Ordered by name.',
  })
  @ApiOkResponse({ type: AdminMakeListDto })
  async listMakes(): Promise<AdminMakeListDto> {
    return { items: await this.taxonomy.listAdminMakes() };
  }

  @Post('makes')
  @ApiOperation({ summary: 'Create a vehicle make', description: '`slug` is globally unique.' })
  @ApiCreatedResponse({ type: AdminMakeDto })
  @ApiConflictResponse({ description: 'The make slug is already in use' })
  createMake(@Body() dto: MakeCreateDto) {
    return this.taxonomy.createVehicleMake(dto);
  }

  @Patch('makes/:id')
  @ApiOperation({
    summary: 'Update a vehicle make',
    description: 'The slug is frozen once listings reference the make.',
  })
  @ApiOkResponse({ type: AdminMakeDto })
  @ApiNotFoundResponse({ description: 'No such make' })
  @ApiConflictResponse({ description: 'Duplicate slug' })
  updateMake(@Param() params: TaxonomyIdParamDto, @Body() dto: MakeUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleMake({
      id: params.id,
      slug: dto.slug,
      name: dto.name,
      isActive: dto.isActive,
    });
  }

  // -------------------------------------------------------------------------
  // Models
  // -------------------------------------------------------------------------

  @Get('models')
  @ApiOperation({
    summary: 'List every vehicle model',
    description:
      'Includes retired rows. Pass `makeId` to restrict the list; every active and ' +
      'inactive model is returned when omitted.',
  })
  @ApiOkResponse({ type: AdminModelListDto })
  @ApiBadRequestResponse({ description: '`makeId` is not a UUID' })
  async listModels(@Query() query: AdminModelListQueryDto): Promise<AdminModelListDto> {
    return { items: await this.taxonomy.listAdminModels(query.makeId ?? null) };
  }

  @Post('models')
  @ApiOperation({
    summary: 'Create a model inside a make',
    description:
      '`makeId` must exist; `categoryId` restricts the model to one category and may be null. ' +
      'Slugs are unique per make.',
  })
  @ApiCreatedResponse({ type: AdminModelDto })
  @ApiBadRequestResponse({ description: 'Unknown parent make/category or invalid body' })
  @ApiConflictResponse({ description: 'The model slug is already in use for this make' })
  createModel(@Body() dto: ModelCreateDto) {
    return this.taxonomy.createVehicleModel(dto);
  }

  @Patch('models/:id')
  @ApiOperation({
    summary: 'Update a model',
    description:
      'Make, category restriction and slug are frozen once listings reference the model.',
  })
  @ApiOkResponse({ type: AdminModelDto })
  @ApiNotFoundResponse({ description: 'No such model' })
  @ApiConflictResponse({ description: 'The model slug is already in use for this make' })
  updateModel(@Param() params: TaxonomyIdParamDto, @Body() dto: ModelUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleModel({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Body types
  // -------------------------------------------------------------------------

  @Get('body-types')
  @ApiOperation({
    summary: 'List every vehicle body type',
    description:
      'Includes retired rows and global body types. Pass `categoryId` to restrict the ' +
      'list to that category.',
  })
  @ApiOkResponse({ type: AdminBodyTypeListDto })
  @ApiBadRequestResponse({ description: '`categoryId` is not a UUID' })
  async listBodyTypes(@Query() query: AdminBodyTypeListQueryDto): Promise<AdminBodyTypeListDto> {
    return { items: await this.taxonomy.listAdminBodyTypes(query.categoryId ?? null) };
  }

  @Post('body-types')
  @ApiOperation({
    summary: 'Create a vehicle body type',
    description:
      '`slug` is globally unique. `categoryId: null` (the default) makes the body type global.',
  })
  @ApiCreatedResponse({ type: AdminBodyTypeDto })
  @ApiBadRequestResponse({ description: 'Unknown parent category or invalid body' })
  @ApiConflictResponse({ description: 'The body type slug is already in use' })
  createBodyType(@Body() dto: BodyTypeCreateDto) {
    return this.taxonomy.createVehicleBodyType(dto);
  }

  @Patch('body-types/:id')
  @ApiOperation({
    summary: 'Update a vehicle body type',
    description:
      'Category restriction and slug are frozen once listings reference the body type; ' +
      '`isActive: false` hides it from public pickers without touching existing listings.',
  })
  @ApiOkResponse({ type: AdminBodyTypeDto })
  @ApiNotFoundResponse({ description: 'No such body type' })
  @ApiConflictResponse({ description: 'The body-type slug is already in use' })
  updateBodyType(@Param() params: TaxonomyIdParamDto, @Body() dto: BodyTypeUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleBodyType({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Attribute definitions
  // -------------------------------------------------------------------------

  @Get('attributes')
  @ApiOperation({
    summary: 'List every attribute definition with its options',
    description:
      'Includes retired rows. Pass `categoryId` to restrict the list to that category. ' +
      'Options are ordered by sortOrder, then value.',
  })
  @ApiOkResponse({ type: AdminAttributeListDto })
  @ApiBadRequestResponse({ description: '`categoryId` is not a UUID' })
  async listAttributes(
    @Query() query: AdminAttributeListQueryDto,
  ): Promise<AdminAttributeListDto> {
    return { items: await this.taxonomy.listAdminAttributes(query.categoryId ?? null) };
  }

  @Post('attributes')
  @ApiOperation({
    summary: 'Create an attribute definition',
    description:
      '`key` is globally unique and becomes the JSON key inside `Listing.attributes`. ' +
      'Options are accepted only for `dataType: ENUM`.',
  })
  @ApiCreatedResponse({ type: AdminAttributeDto })
  @ApiBadRequestResponse({ description: 'Unknown parent category, invalid options or body' })
  @ApiConflictResponse({ description: 'The attribute key (or an option value) is already in use' })
  createAttribute(@Body() dto: AttributeCreateDto) {
    return this.taxonomy.createVehicleAttributeDefinition(dto);
  }

  @Patch('attributes/:id')
  @ApiOperation({
    summary: 'Update an attribute definition',
    description:
      'Key, category and data type are frozen once any listing stores this key; label, ' +
      'unit, filterable flag, order and active flag stay editable.',
  })
  @ApiOkResponse({ type: AdminAttributeDto })
  @ApiNotFoundResponse({ description: 'No such attribute definition' })
  @ApiConflictResponse({ description: 'Duplicate key, or the key/parent is frozen' })
  updateAttribute(@Param() params: TaxonomyIdParamDto, @Body() dto: AttributeUpdateDto) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleAttributeDefinition({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Attribute options
  // -------------------------------------------------------------------------

  @Post('attributes/:id/options')
  @ApiOperation({
    summary: 'Add an ENUM option to an attribute definition',
    description: 'Option values are unique per attribute.',
  })
  @ApiCreatedResponse({ type: AdminAttributeOptionDto })
  @ApiNotFoundResponse({ description: 'No such attribute definition' })
  @ApiBadRequestResponse({ description: 'The attribute is not an ENUM' })
  @ApiConflictResponse({ description: 'That option value already exists for the attribute' })
  createAttributeOption(
    @Param() params: TaxonomyIdParamDto,
    @Body() dto: AttributeOptionCreateDto,
  ) {
    return this.taxonomy.createVehicleAttributeOption({
      attributeId: params.id,
      ...dto,
    });
  }

  @Patch('attributes/:id/options/:optionId')
  @ApiOperation({
    summary: 'Update an ENUM option',
    description:
      'The value is frozen once any listing stores a value for the parent attribute; the label ' +
      'and order remain editable.',
  })
  @ApiOkResponse({ type: AdminAttributeOptionDto })
  @ApiNotFoundResponse({ description: 'No such option' })
  @ApiConflictResponse({ description: 'Duplicate value, or the value is frozen' })
  updateAttributeOption(
    @Param() params: AttributeOptionParamDto,
    @Body() dto: AttributeOptionUpdateDto,
  ) {
    assertHasUpdates(dto);
    return this.taxonomy.updateVehicleAttributeOption({
      attributeId: params.id,
      id: params.optionId,
      ...dto,
    });
  }
}

/** An empty PATCH would otherwise reach Prisma as a no-op write. */
function assertHasUpdates(dto: object): void {
  if (!Object.values(dto).some((value) => value !== undefined)) {
    throw new BadRequestException({
      message: 'At least one field must be provided',
      error: 'Bad Request',
      code: 'EMPTY_UPDATE',
    });
  }
}
