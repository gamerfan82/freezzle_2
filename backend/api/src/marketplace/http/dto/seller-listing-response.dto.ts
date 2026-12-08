import { ApiProperty } from '@nestjs/swagger';
import {
  ArchiveReason,
  FuelType,
  ListingCondition,
  ListingStatus,
  MediaStatus,
  Transmission,
} from '@prisma/client';

import type {
  SellerListing,
  SellerListingMedia,
  SellerListingRejection,
} from '../../listings/listing.seller.mapper';
import { ListingPriceDto } from './listing-response.dto';

/**
 * Seller-facing response contract.
 *
 * Everything here belongs to the authenticated owner. Storage keys, account
 * identity and internal approval timestamps are intentionally absent.
 */

export class SellerListingMediaDto implements SellerListingMedia {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'image/jpeg' })
  mimeType!: string;

  @ApiProperty({ example: 1024 })
  byteSize!: number;

  @ApiProperty({ nullable: true, example: 1200 })
  width!: number | null;

  @ApiProperty({ nullable: true, example: 800 })
  height!: number | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: true })
  isPrimary!: boolean;

  @ApiProperty({
    enum: MediaStatus,
    description: 'Moderation state of this image; only APPROVED images are shown publicly',
  })
  status!: MediaStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  uploadedAt!: string | null;
}

export class SellerListingRejectionDto implements SellerListingRejection {
  @ApiProperty({
    example: 'The listing does not meet the publication requirements.',
    description: 'Why a moderator rejected the listing. Only visible to its owner.',
  })
  reason!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  rejectedAt!: string;
}

export class SellerListingDto implements SellerListing {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'peugeot-206-1402' })
  slug!: string;

  @ApiProperty({ example: 'پژو 206 مدل 1402' })
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: ListingStatus, description: 'Lifecycle state owned by the server' })
  status!: ListingStatus;

  @ApiProperty({ enum: ListingCondition })
  condition!: ListingCondition;

  @ApiProperty({ format: 'uuid' })
  categoryId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  typeId!: string | null;

  @ApiProperty({ format: 'uuid' })
  makeId!: string;

  @ApiProperty({ format: 'uuid' })
  modelId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  bodyTypeId!: string | null;

  @ApiProperty({ example: 1402 })
  year!: number;

  @ApiProperty({ nullable: true, example: 40000 })
  mileageKm!: number | null;

  @ApiProperty({ enum: Transmission, nullable: true })
  transmission!: Transmission | null;

  @ApiProperty({ enum: FuelType, nullable: true })
  fuelType!: FuelType | null;

  @ApiProperty({ nullable: true, example: 'سفید' })
  color!: string | null;

  @ApiProperty({ type: ListingPriceDto })
  price!: ListingPriceDto;

  @ApiProperty({ format: 'uuid', nullable: true })
  cityId!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  freeZoneId!: string | null;

  @ApiProperty({ type: 'object', additionalProperties: true })
  attributes!: Record<string, unknown>;

  @ApiProperty({ example: 0 })
  viewsCount!: number;

  @ApiProperty({ type: [SellerListingMediaDto] })
  media!: SellerListingMediaDto[];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null;

  @ApiProperty({
    enum: ArchiveReason,
    nullable: true,
    description: 'Why the listing left the published state; null unless ARCHIVED',
  })
  archiveReason!: ArchiveReason | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  soldAt!: string | null;

  @ApiProperty({
    type: SellerListingRejectionDto,
    nullable: true,
    description:
      'Current rejection reason and time; `null` unless the listing is REJECTED. The reviewing ' +
      'administrator is never identified.',
  })
  rejection!: SellerListingRejection | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string;
}

export class SellerListingPageDto {
  @ApiProperty({ type: [SellerListingDto] })
  items!: SellerListingDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Opaque cursor for the next page; bound to the status filter. `null` = last page.',
  })
  nextCursor!: string | null;
}
