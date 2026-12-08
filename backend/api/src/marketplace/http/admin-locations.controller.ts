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
import { LocationService } from '../locations/location.service';
import {
  AdminCityDto,
  AdminCityListDto,
  AdminCityListQueryDto,
  AdminFreeZoneDto,
  AdminFreeZoneListDto,
  AdminProvinceDto,
  AdminProvinceListDto,
  CityCreateDto,
  CityUpdateDto,
  FreeZoneCreateDto,
  FreeZoneUpdateDto,
  LocationIdParamDto,
  ProvinceCreateDto,
  ProvinceUpdateDto,
} from './dto/admin-location.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * ADMIN location catalog management (P4-04.3).
 *
 * Roles come from the verified principal, never from the request. There is no
 * delete route: cities and free zones are retired with `isActive: false`, and
 * `Province` has no active column in the schema, so it cannot be retired.
 */
@ApiTags('admin locations')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
@ApiForbiddenResponse({ description: 'Authenticated, but not an administrator' })
@ApiBadRequestResponse({ description: 'Invalid body or parent reference' })
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
@UseFilters(MarketplaceExceptionFilter)
@Controller('admin/locations')
export class AdminLocationsController {
  constructor(private readonly locations: LocationService) {}

  // -------------------------------------------------------------------------
  // Provinces
  // -------------------------------------------------------------------------

  @Get('provinces')
  @ApiOperation({
    summary: 'List every province',
    description: 'Ordered by name. `Province` has no active flag.',
  })
  @ApiOkResponse({ type: AdminProvinceListDto })
  async listProvinces(): Promise<AdminProvinceListDto> {
    return { items: await this.locations.listAdminProvinces() };
  }

  @Post('provinces')
  @ApiOperation({ summary: 'Create a province', description: '`slug` is globally unique.' })
  @ApiCreatedResponse({ type: AdminProvinceDto })
  @ApiConflictResponse({ description: 'The province slug is already in use' })
  createProvince(@Body() dto: ProvinceCreateDto) {
    return this.locations.createProvince(dto);
  }

  @Patch('provinces/:id')
  @ApiOperation({
    summary: 'Update a province',
    description:
      'Omitted fields stay unchanged. The slug is frozen once any city belongs to the ' +
      'province. `Province` has no active flag, so it cannot be deactivated.',
  })
  @ApiOkResponse({ type: AdminProvinceDto })
  @ApiNotFoundResponse({ description: 'No such province' })
  @ApiConflictResponse({ description: 'The province slug is already in use' })
  updateProvince(@Param() params: LocationIdParamDto, @Body() dto: ProvinceUpdateDto) {
    assertHasUpdates(dto);
    return this.locations.updateProvince({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Cities
  // -------------------------------------------------------------------------

  @Get('cities')
  @ApiOperation({
    summary: 'List every city',
    description:
      'Includes retired (`isActive: false`) rows. Pass `provinceId` to restrict the list. ' +
      'Ordered by name.',
  })
  @ApiOkResponse({ type: AdminCityListDto })
  @ApiBadRequestResponse({ description: '`provinceId` is not a UUID' })
  async listCities(@Query() query: AdminCityListQueryDto): Promise<AdminCityListDto> {
    return { items: await this.locations.listAdminCities(query.provinceId ?? null) };
  }

  @Post('cities')
  @ApiOperation({
    summary: 'Create a city inside a province',
    description: '`provinceId` must exist. City slugs are unique per province.',
  })
  @ApiCreatedResponse({ type: AdminCityDto })
  @ApiBadRequestResponse({ description: 'Unknown parent province or invalid body' })
  @ApiConflictResponse({ description: 'The city slug is already in use in this province' })
  createCity(@Body() dto: CityCreateDto) {
    return this.locations.createCity(dto);
  }

  @Patch('cities/:id')
  @ApiOperation({
    summary: 'Update a city',
    description:
      'Province and slug are frozen once listings reference the city; `name` and `isActive` ' +
      'remain editable, and `isActive: false` removes it from the public picker.',
  })
  @ApiOkResponse({ type: AdminCityDto })
  @ApiNotFoundResponse({ description: 'No such city' })
  @ApiConflictResponse({ description: 'The city slug is already in use in this province' })
  updateCity(@Param() params: LocationIdParamDto, @Body() dto: CityUpdateDto) {
    assertHasUpdates(dto);
    return this.locations.updateCity({ id: params.id, ...dto });
  }

  // -------------------------------------------------------------------------
  // Free zones
  // -------------------------------------------------------------------------

  @Get('free-zones')
  @ApiOperation({
    summary: 'List every free zone',
    description: 'Includes retired rows. Ordered by name.',
  })
  @ApiOkResponse({ type: AdminFreeZoneListDto })
  async listFreeZones(): Promise<AdminFreeZoneListDto> {
    return { items: await this.locations.listAdminFreeZones() };
  }

  @Post('free-zones')
  @ApiOperation({ summary: 'Create a free zone', description: '`slug` is globally unique.' })
  @ApiCreatedResponse({ type: AdminFreeZoneDto })
  @ApiConflictResponse({ description: 'The free-zone slug is already in use' })
  createFreeZone(@Body() dto: FreeZoneCreateDto) {
    return this.locations.createFreeZone(dto);
  }

  @Patch('free-zones/:id')
  @ApiOperation({
    summary: 'Update a free zone',
    description:
      'The slug is frozen once listings reference the zone; `isActive: false` hides it from ' +
      'the public picker without touching existing listings.',
  })
  @ApiOkResponse({ type: AdminFreeZoneDto })
  @ApiNotFoundResponse({ description: 'No such free zone' })
  @ApiConflictResponse({ description: 'The free-zone slug is already in use' })
  updateFreeZone(@Param() params: LocationIdParamDto, @Body() dto: FreeZoneUpdateDto) {
    assertHasUpdates(dto);
    return this.locations.updateFreeZone({ id: params.id, ...dto });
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
