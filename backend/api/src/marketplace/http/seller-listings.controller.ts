import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ListingMediaUploadService } from '../media/listing-media-upload.service';
import { ListingMediaStorageService } from '../media/listing-media-storage.service';
import { MAX_MEDIA_BYTES } from '../listings/listing.constants';
import { ListingMediaService } from '../listings/listing-media.service';
import { ListingPublicationService } from '../listings/listing-publication.service';
import { ListingService } from '../listings/listing.service';
import { toSellerListing, toSellerMedia } from '../listings/listing.seller.mapper';
import { SellerListingQueryService } from '../listings/seller-listing-query.service';
import {
  CreateListingDraftDto,
  SellerListingIdParamDto,
  SellerListingMediaParamDto,
  SellerListingsQueryDto,
  UpdateListingCommercialDto,
  UpdateListingContentDto,
} from './dto/seller-listing-request.dto';
import {
  SellerListingDto,
  SellerListingMediaDto,
  SellerListingPageDto,
} from './dto/seller-listing-response.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * Authenticated seller endpoints.
 *
 * Every operation derives the seller from the verified access token — there is
 * no `sellerId` in any DTO, and unknown body properties are rejected by the
 * global validation pipe. Reads filter by `sellerId` in SQL; writes lock the
 * owned row inside the domain service, and a foreign listing is reported as the
 * same 404 as a missing one.
 *
 * Status is never accepted from the client: only `submit` and `archive` change
 * it, through the domain transition methods.
 */
@ApiTags('seller listings')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
@ApiBadRequestResponse({ description: 'Invalid body or query parameters' })
@UseFilters(MarketplaceExceptionFilter)
@Controller('seller/listings')
export class SellerListingsController {
  constructor(
    private readonly listings: ListingService,
    private readonly publication: ListingPublicationService,
    private readonly media: ListingMediaService,
    private readonly uploads: ListingMediaUploadService,
    private readonly storage: ListingMediaStorageService,
    private readonly query: SellerListingQueryService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Create a listing draft',
    description:
      'Creates a DRAFT owned by the authenticated seller. Taxonomy, attributes and the ' +
      'price/currency pair are validated by the domain; status, archive reason, approval ' +
      'timestamps, counters and seller identity cannot be supplied.',
  })
  @ApiCreatedResponse({ type: SellerListingDto })
  @ApiConflictResponse({ description: 'Slug already in use' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateListingDraftDto,
  ): Promise<SellerListingDto> {
    const listing = await this.listings.createDraft(dto.toInput(user.id));
    return this.respond(user.id, listing.id);
  }

  @Get()
  @ApiOperation({
    summary: "List the authenticated seller's listings",
    description:
      'Newest update first, including every lifecycle state. Cursor is bound to the ' +
      'status filter, so reusing it with another filter returns 400.',
  })
  @ApiOkResponse({ type: SellerListingPageDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SellerListingsQueryDto,
  ): Promise<SellerListingPageDto> {
    return this.query.listOwned(user.id, {
      status: query.status ?? null,
      cursor: query.cursor ?? null,
      limit: query.limit,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: "Get one of the authenticated seller's listings" })
  @ApiOkResponse({ type: SellerListingDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
  ): Promise<SellerListingDto> {
    return this.respond(user.id, params.id);
  }

  @Patch(':id/content')
  @ApiOperation({
    summary: 'Update review-gated content',
    description:
      'Title, description, taxonomy, specifications, condition, year and attributes. ' +
      'Stamps `contentUpdatedAt`; a PUBLISHED listing returns to PENDING_REVIEW so reviewed ' +
      'content is never silently replaced. Price and mileage belong to the commercial ' +
      'endpoint and do not trigger re-review. ARCHIVED and SOLD listings are immutable ' +
      'and return 409; editing an archived listing never relists it.',
  })
  @ApiOkResponse({ type: SellerListingDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  @ApiConflictResponse({ description: 'The listing state does not allow content edits' })
  async updateContent(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
    @Body() dto: UpdateListingContentDto,
  ): Promise<SellerListingDto> {
    assertNotEmpty(dto);
    const listing = await this.listings.updateContent(params.id, user.id, dto.toInput());
    return this.respond(user.id, listing.id);
  }

  @Patch(':id/commercial')
  @ApiOperation({
    summary: 'Update commercial fields',
    description:
      'Price/currency (both or neither, atomic-unit decimal strings), the negotiable flag ' +
      'and mileage. Never changes the review state and never bumps `contentUpdatedAt`. ' +
      'SOLD listings are frozen (the price is part of the sale record) and ARCHIVED ' +
      'listings are immutable, so both return 409.',
  })
  @ApiOkResponse({ type: SellerListingDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  @ApiConflictResponse({ description: 'The listing state does not allow commercial edits' })
  async updateCommercial(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
    @Body() dto: UpdateListingCommercialDto,
  ): Promise<SellerListingDto> {
    assertNotEmpty(dto);
    const listing = await this.listings.updateCommercial(params.id, user.id, dto.toInput());
    return this.respond(user.id, listing.id);
  }

  @Post(':id/media')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_MEDIA_BYTES, files: 1, fields: 4, parts: 6 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'One JPEG, PNG or WebP image in the `file` field (at most 8 MiB).',
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary: 'Upload one image for a listing',
    description:
      'The bytes are validated (JPEG/PNG/WebP signature, decodable dimensions, size bounds) ' +
      'before anything is written. The file is stored under an unpredictable per-listing key and ' +
      'the image row is created as PENDING: it is never public until a moderator approves it. ' +
      'The first image of a listing automatically becomes its primary image. On a PUBLISHED ' +
      'listing the pending image is maintenance, so the listing stays PUBLISHED and its content ' +
      'version is not bumped; changing the hero image still returns it to review. SUSPENDED, SOLD ' +
      'and ARCHIVED listings, foreign listings and listings already holding 20 images return ' +
      '409/404, and the uploaded file is removed again.',
  })
  @ApiCreatedResponse({ type: SellerListingMediaDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  @ApiConflictResponse({
    description: 'The listing state forbids media, or the per-listing image limit is reached',
  })
  async uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<SellerListingMediaDto> {
    const media = await this.uploads.upload(params.id, user.id, file);
    return toSellerMedia(media);
  }

  @Put(':id/media/:mediaId/primary')
  @ApiOperation({
    summary: 'Make an approved image the primary image',
    description:
      'Only an approved, non-purged image may become primary. The previous primary is ' +
      'cleared in the same transaction and the content version is bumped; on a PUBLISHED ' +
      'listing the same transaction also moves it to PENDING_REVIEW, so the new hero is ' +
      'never public under the old approval. SUSPENDED, SOLD and ARCHIVED listings return 409.',
  })
  @ApiOkResponse({ type: SellerListingMediaDto })
  @ApiNotFoundResponse({ description: 'No such listing or image for this seller' })
  @ApiConflictResponse({
    description: 'The image is not approved, or the listing state forbids it',
  })
  async setPrimary(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingMediaParamDto,
  ): Promise<SellerListingMediaDto> {
    const media = await this.media.setPrimary(params.id, user.id, params.mediaId);
    return toSellerMedia(media);
  }

  @Delete(':id/media/:mediaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove an image that is still awaiting review',
    description:
      'Only PENDING images that are not primary can be deleted: an approved or rejected ' +
      'image is audit evidence and can only be removed by the storage purge path. Removing ' +
      'such an image from a PUBLISHED listing leaves it PUBLISHED and does not bump its ' +
      'content version, because the row was never publicly visible.',
  })
  @ApiNoContentResponse({ description: 'Image metadata deleted' })
  @ApiNotFoundResponse({ description: 'No such listing or image for this seller' })
  @ApiConflictResponse({ description: 'The image has already been reviewed' })
  async removeMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingMediaParamDto,
  ): Promise<void> {
    // The row is deleted and committed first; only then is the file removed, so
    // a rolled-back transaction can never destroy a still-referenced image. A
    // missing file is a successful cleanup; other failures are logged.
    const storageKey = await this.media.removeMedia(params.id, user.id, params.mediaId);
    if (storageKey) await this.storage.remove(storageKey);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a draft or rejected listing for moderation',
    description:
      'The target state (PENDING_REVIEW) is fixed by the server. Requires at least one ' +
      'approved primary image; every other status is refused.',
  })
  @ApiOkResponse({ type: SellerListingDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  @ApiConflictResponse({ description: 'Wrong state, or the media policy is not satisfied' })
  async submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
  ): Promise<SellerListingDto> {
    const listing = await this.publication.submitForReview(params.id, user.id);
    return this.respond(user.id, listing.id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive one of the authenticated seller’s listings',
    description:
      'Uses the seller archive transition and records `archiveReason = SELLER`. A seller ' +
      'archive can never be renewed; the listing must be resubmitted instead.',
  })
  @ApiOkResponse({ type: SellerListingDto })
  @ApiNotFoundResponse({ description: 'No such listing for this seller' })
  @ApiConflictResponse({ description: 'The listing state cannot be archived by the seller' })
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SellerListingIdParamDto,
  ): Promise<SellerListingDto> {
    const listing = await this.publication.archiveBySeller(params.id, user.id);
    return this.respond(user.id, listing.id);
  }

  /** Re-reads the owned listing so every response has the same complete shape. */
  private async respond(sellerId: string, listingId: string): Promise<SellerListingDto> {
    const listing = await this.query.findOwned(sellerId, listingId);
    if (!listing) throw new NotFoundException('Listing not found');
    return toSellerListingDto(listing);
  }
}

/**
 * Type guard against a no-op PATCH.
 *
 * It checks for a defined value rather than for own keys: class fields compile
 * to own properties initialised to `undefined`, so an empty body still has a
 * key for every declared property. An explicit `null` counts as a value (it
 * clears an optional field).
 */
function assertNotEmpty(dto: object): void {
  const hasValue = Object.values(dto).some((value) => value !== undefined);

  if (!hasValue) {
    throw new BadRequestException({
      message: 'At least one field must be provided',
      error: 'Bad Request',
      code: 'EMPTY_UPDATE',
    });
  }
}

/** Structural pass-through; the DTO class is the documented contract. */
function toSellerListingDto(listing: ReturnType<typeof toSellerListing>): SellerListingDto {
  return listing;
}
