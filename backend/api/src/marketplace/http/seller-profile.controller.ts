import { Body, Controller, Get, Put, UseFilters } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { toSellerProfileView } from '../seller-profile/seller-profile.mapper';
import { SellerProfileService } from '../seller-profile/seller-profile.service';
import { SellerProfileResponseDto, UpdateSellerProfileDto } from './dto/seller-profile.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * The authenticated user's own seller profile.
 *
 * Both routes are scoped by the verified access token: there is no seller id in
 * any path, query or body, so one account cannot address another's profile and
 * a profile's existence is never revealed for an arbitrary user. A profile is
 * optional — a seller can publish listings without one, and `GET` never creates
 * a row as a side effect.
 */
@ApiTags('seller profile')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
@ApiBadRequestResponse({ description: 'Invalid body (stable `code` identifies the field)' })
@UseFilters(MarketplaceExceptionFilter)
@Controller('seller/profile')
export class SellerProfileController {
  constructor(private readonly profiles: SellerProfileService) {}

  @Get()
  @ApiOperation({
    summary: "Get the authenticated user's seller profile",
    description:
      'Returns `{ "profile": null }` when the account has no profile yet. Reading never ' +
      'creates a row and never returns another user’s profile.',
  })
  @ApiOkResponse({ type: SellerProfileResponseDto })
  async find(@CurrentUser() user: AuthenticatedUser): Promise<SellerProfileResponseDto> {
    const profile = await this.profiles.findForUser(user.id);

    return { profile: profile ? toSellerProfileView(profile) : null };
  }

  @Put()
  @ApiOperation({
    summary: "Create or update the authenticated user's seller profile",
    description:
      'Idempotent upsert keyed by the authenticated user: the first call creates the row and ' +
      'every later call updates that same row, so duplicates cannot accumulate. An omitted ' +
      'optional field keeps its stored value (its default on first save) and an explicit ' +
      '`null` clears it. Ownership, ids, timestamps and `avatarKey` are server-owned and ' +
      'rejected in the body.',
  })
  @ApiOkResponse({ type: SellerProfileResponseDto })
  async upsert(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSellerProfileDto,
  ): Promise<SellerProfileResponseDto> {
    const profile = await this.profiles.upsert(user.id, dto.toInput());

    return { profile: toSellerProfileView(profile) };
  }
}
