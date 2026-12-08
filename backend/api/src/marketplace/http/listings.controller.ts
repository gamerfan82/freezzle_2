import {
  Controller,
  Get,
  HttpStatus,
  NotFoundException,
  Param,
  Query,
  Req,
  Res,
  StreamableFile,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';

import { Public } from '../../auth/decorators/public.decorator';
import { ListingMediaDeliveryService } from '../media/listing-media-delivery.service';
import { ListingQueryService } from '../listings/listing-query.service';
import { ListingDetailDto, ListingPageDto } from './dto/listing-response.dto';
import {
  ListingMediaParamDto,
  ListingSlugParamDto,
  SearchListingsQueryDto,
} from './dto/search-listings.query.dto';
import { MarketplaceExceptionFilter } from './marketplace-exception.filter';

/**
 * Public, read-only marketplace routes.
 *
 * Every response comes from `ListingQueryService`, which applies the single
 * public visibility rule (published, not deleted, not expired) and the public
 * mapper (string money, approved media only, no storage keys or seller
 * credentials). Controllers only translate query parameters and map "not
 * public" to a 404.
 */
@ApiTags('listings')
@ApiBadRequestResponse({ description: 'Invalid query parameters, cursor or filter combination' })
@Public()
@UseFilters(MarketplaceExceptionFilter)
@Controller('listings')
export class ListingsController {
  constructor(
    private readonly listings: ListingQueryService,
    private readonly delivery: ListingMediaDeliveryService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Search published listings',
    description:
      'Cursor-paginated search over published listings only (drafts, pending, rejected, ' +
      'suspended, sold, archived, soft-deleted and expired rows are never returned). ' +
      'Price bounds must be sent in atomic units as decimal strings together with an ' +
      'explicit `currency`. The cursor is bound to the sort and the effective filter set.',
  })
  @ApiOkResponse({ type: ListingPageDto })
  async search(@Query() query: SearchListingsQueryDto): Promise<ListingPageDto> {
    const page = await this.listings.findPage(query.toFilter(), query.sort ?? 'newest', {
      cursor: query.cursor ?? null,
      limit: query.limit,
    });

    return { items: page.items, nextCursor: page.nextCursor };
  }

  @Get(':slug')
  @ApiOperation({
    summary: 'Get one published listing by slug',
    description:
      'Returns the same public shape as the feed plus the seller display name. Any ' +
      'listing that is not currently public yields the identical 404, so the endpoint ' +
      'does not reveal whether a hidden listing exists.',
  })
  @ApiOkResponse({ type: ListingDetailDto })
  @ApiNotFoundResponse({ description: 'No such listing, or it is not currently public' })
  async detail(@Param() params: ListingSlugParamDto): Promise<ListingDetailDto> {
    const listing = await this.listings.findPublicDetail(params.slug);

    if (!listing) {
      throw new NotFoundException('Listing not found');
    }

    return listing;
  }

  @Get(':slug/media/:mediaId')
  @ApiOperation({
    summary: 'Serve one approved image of a public listing',
    description:
      'The only way image bytes leave the server: the row must be approved, not purged and backed ' +
      'by a stored object, and the listing must be currently public (published, not deleted, not ' +
      'expired). Pending, rejected, purged, hidden, expired and missing images all return the same ' +
      '404. Storage paths and keys are never exposed.',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'The image bytes' })
  @ApiNotFoundResponse({ description: 'No such publicly viewable image' })
  async serveMedia(
    @Param() params: ListingMediaParamDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const media = await this.delivery.findServableMedia(params.slug, params.mediaId);

    if (!media) {
      throw new NotFoundException('Image not found');
    }

    res.setHeader('Cache-Control', 'public, max-age=60');
    res.setHeader('ETag', media.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (etagMatches(req.headers['if-none-match'], media.etag)) {
      res.status(HttpStatus.NOT_MODIFIED);
      return undefined;
    }

    return new StreamableFile(createReadStream(media.absolutePath), {
      type: media.mimeType,
      length: media.byteSize,
      disposition: `inline; filename="${media.fileName}"`,
    });
  }
}

/** True when an `If-None-Match` header lists the current ETag (`*` included). */
function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) return false;

  return header.split(',').some((candidate) => {
    const value = candidate.trim();
    return value === '*' || value === etag || value === `W/${etag}`;
  });
}
