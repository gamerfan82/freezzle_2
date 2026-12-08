import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';

import type { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { AppConfigService } from '../../config/app-config.service';
import { AdminMediaDeliveryService } from '../media/admin-media-delivery.service';
import { AdminListingQueryService } from '../listings/admin-listing-query.service';
import { ListingPublicationService } from '../listings/listing-publication.service';
import {
  ApproveListingDto,
  AdminListingDetailDto,
  AdminListingPageDto,
  AdminListingParamDto,
  AdminMediaParamDto,
  AdminQueueQueryDto,
  RejectListingDto,
} from './dto/admin-moderation.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * Admin moderation API.
 *
 * One decision per listing (P4-UNIFIED): there is no photo approval or rejection
 * route. Approving a listing approves and publishes its whole gallery in the same
 * transaction; rejecting it hides the whole listing. The admin file route stays
 * so a moderator can inspect every uploaded photo, including `PENDING` ones,
 * before making that single decision.
 *
 * Authentication stays the global `JwtAuthGuard`; this controller adds only the
 * role check. The acting administrator always comes from the authenticated
 * principal — no route accepts an `adminUserId`, and every mutation delegates to
 * the domain services so state rules and audit writes stay transactional.
 */
@ApiTags('admin moderation')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
@ApiForbiddenResponse({ description: 'Authenticated, but not an administrator' })
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
@UseFilters(MarketplaceExceptionFilter)
@Controller('admin')
export class AdminModerationController {
  private readonly apiPrefix: string;

  constructor(
    private readonly query: AdminListingQueryService,
    private readonly mediaFiles: AdminMediaDeliveryService,
    private readonly publication: ListingPublicationService,
    config: AppConfigService,
  ) {
    this.apiPrefix = config.apiPrefix;
  }

  @Get('listings')
  @ApiOperation({
    summary: 'Moderation queue',
    description:
      'Newest activity first, filtered by status (default PENDING_REVIEW). The cursor is ' +
      'bound to the status filter, so reusing it with another status returns 400. Status ' +
      '`DRAFT` is included so the pending images of a not-yet-submitted listing can be found ' +
      'and reviewed. No submission timestamp is persisted; `updatedAt` is the latest activity ' +
      'and the ordering key.',
  })
  @ApiOkResponse({ type: AdminListingPageDto })
  @ApiBadRequestResponse({ description: 'Invalid status, limit or cursor' })
  async list(@Query() query: AdminQueueQueryDto): Promise<AdminListingPageDto> {
    return this.query.list({
      ...(query.status ? { status: query.status } : {}),
      cursor: query.cursor ?? null,
      ...(query.limit !== undefined ? { limit: query.limit } : {}),
    });
  }

  @Get('listings/:id')
  @ApiOperation({
    summary: 'Listing moderation detail',
    description:
      'Full listing, every media record with its moderation status, the latest 20 moderation ' +
      'actions and an admin-only image URL for each non-purged image. Never includes storage ' +
      'keys or filesystem paths.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: AdminListingDetailDto })
  @ApiNotFoundResponse({ description: 'No such listing' })
  async detail(@Param() params: AdminListingParamDto): Promise<AdminListingDetailDto> {
    return this.respond(params.id);
  }

  @Post('listings/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve a listing awaiting review',
    description:
      'The single moderation decision. Only PENDING_REVIEW can be approved. The listing status, ' +
      'the approval of every attached valid photo and the APPROVE audit row commit in one ' +
      'transaction, so the listing and its gallery become public together. A listing with no ' +
      'photos is refused (NO_MEDIA); a photo whose file is missing from storage returns ' +
      'MEDIA_UNAVAILABLE instead of being approved unseen. Clears any current rejection fields. ' +
      'The caller must echo the reviewed `contentUpdatedAt`; a seller edit since then returns ' +
      '409 CONTENT_CHANGED.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: AdminListingDetailDto })
  @ApiBadRequestResponse({ description: 'Missing or malformed expected content version' })
  @ApiNotFoundResponse({ description: 'No such listing' })
  @ApiConflictResponse({
    description:
      'Wrong status, changed content, no uploaded photo, or an attached photo file is unavailable',
  })
  @ApiForbiddenResponse({ description: 'Self-moderation is forbidden' })
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: AdminListingParamDto,
    @Body() dto: ApproveListingDto,
  ): Promise<AdminListingDetailDto> {
    await this.publication.approve(params.id, {
      adminUserId: user.id,
      expectedContentUpdatedAt: dto.expectedContentUpdatedAt,
    });
    return this.respond(params.id);
  }

  @Post('listings/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a listing awaiting review',
    description:
      'Only PENDING_REVIEW can be rejected. Rejection covers the whole listing and its gallery: ' +
      'no photo is decided separately, and nothing of it appears publicly. Stores the trimmed ' +
      'reason and its timestamp, preserves any historical publishedAt/expiresAt, and writes ' +
      'exactly one REJECT audit row in the same transaction. Resubmission or approval clears the ' +
      'current rejection. The reviewed `contentUpdatedAt` is required; a seller edit since then ' +
      'returns 409 CONTENT_CHANGED and writes nothing.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: AdminListingDetailDto })
  @ApiNotFoundResponse({ description: 'No such listing' })
  @ApiBadRequestResponse({ description: 'Missing, blank or overlong reason' })
  @ApiConflictResponse({ description: 'The listing is not awaiting review' })
  @ApiForbiddenResponse({ description: 'Self-moderation is forbidden' })
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: AdminListingParamDto,
    @Body() dto: RejectListingDto,
  ): Promise<AdminListingDetailDto> {
    await this.publication.reject(params.id, {
      adminUserId: user.id,
      expectedContentUpdatedAt: dto.expectedContentUpdatedAt,
      reason: dto.reason,
    });
    return this.respond(params.id);
  }

  @Get('media/:mediaId/file')
  @ApiOperation({
    summary: 'Inspect any stored image (moderator only)',
    description:
      'Serves PENDING, APPROVED or REJECTED images as long as the object was not purged and ' +
      'still exists. Never cached by shared caches (`private, no-store`), never exposed to ' +
      'anonymous or seller callers, and never identifies the storage key or file path.',
  })
  @ApiParam({ name: 'mediaId', format: 'uuid' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'The image bytes' })
  @ApiNotFoundResponse({ description: 'No such image, or its file is unavailable' })
  async mediaFile(
    @Param() params: AdminMediaParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.mediaFiles.findReviewableMedia(params.mediaId);

    if (!file) {
      throw new NotFoundException('Image not found');
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return new StreamableFile(createReadStream(file.absolutePath), {
      type: file.mimeType,
      length: file.byteSize,
      disposition: `inline; filename="${file.fileName}"`,
    });
  }

  private async respond(listingId: string): Promise<AdminListingDetailDto> {
    const detail = await this.query.findDetail(listingId);
    if (!detail) throw new NotFoundException('Listing not found');
    return detail;
  }
}
