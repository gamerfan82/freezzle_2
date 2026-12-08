import { BadRequestException, Controller, Get, Query, UseFilters } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '../../auth/decorators/public.decorator';
import { LocationService } from '../locations/location.service';
import {
  CityListQueryDto,
  LocationCityListDto,
  LocationFreeZoneListDto,
  LocationProvinceListDto,
} from './dto/location-response.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * Public location catalog (P4-04.3).
 *
 * Read-only, no authentication. Cities and free zones are filtered by their
 * active flag; provinces have no active column and are all returned. No audit
 * column, listing counter or internal field is selected.
 */
@ApiTags('locations')
@Public()
@UseFilters(MarketplaceExceptionFilter)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locations: LocationService) {}

  @Get('provinces')
  @ApiOperation({
    summary: 'List provinces',
    description: 'Alphabetical by name. `Province` has no active flag, so every row is public.',
  })
  @ApiOkResponse({ type: LocationProvinceListDto })
  @ApiBadRequestResponse({ description: 'Unknown query parameter' })
  async provinces(@Query() query: Record<string, unknown>): Promise<LocationProvinceListDto> {
    rejectUnknownQuery(query);
    return { items: await this.locations.listProvinces() };
  }

  @Get('cities')
  @ApiOperation({
    summary: 'List active cities',
    description:
      'Alphabetical by name. Pass `provinceId` to restrict the list; an unknown province ' +
      'returns an empty list rather than disclosing whether it exists.',
  })
  @ApiOkResponse({ type: LocationCityListDto })
  @ApiBadRequestResponse({ description: '`provinceId` is not a UUID, or an unknown parameter' })
  async cities(@Query() query: CityListQueryDto): Promise<LocationCityListDto> {
    return { items: await this.locations.listCities(query.provinceId ?? null) };
  }

  @Get('free-zones')
  @ApiOperation({ summary: 'List active free zones', description: 'Alphabetical by name.' })
  @ApiOkResponse({ type: LocationFreeZoneListDto })
  @ApiBadRequestResponse({ description: 'Unknown query parameter' })
  async freeZones(@Query() query: Record<string, unknown>): Promise<LocationFreeZoneListDto> {
    rejectUnknownQuery(query);
    return { items: await this.locations.listFreeZones() };
  }
}

/**
 * These routes have no query contract. Reject unknown parameters explicitly so
 * a typo is a 400 instead of silently returning the unfiltered catalog.
 */
function rejectUnknownQuery(query: Record<string, unknown>): void {
  const keys = Object.keys(query ?? {});
  const first = keys[0];
  if (first !== undefined) {
    throw new BadRequestException({
      message: `Unknown query parameter: ${first}`,
      error: 'Bad Request',
      code: 'UNKNOWN_QUERY_PARAMETER',
      field: first,
    });
  }
}
