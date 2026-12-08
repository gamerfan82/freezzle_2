import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
} from 'class-validator';
import { ListingStatus, MediaStatus, ModerationActionType } from '@prisma/client';

import {
  ADMIN_QUEUE_STATUSES,
  DEFAULT_ADMIN_PAGE_SIZE,
  MAX_ADMIN_PAGE_SIZE,
  type AdminQueueStatus,
} from '../../listings/admin-listing-query.service';
import { LISTING_REJECTION_REASON_MAX_LENGTH } from '../../listings/listing.constants';
import type {
  AdminListingDetail,
  AdminListingMediaCounts,
  AdminListingRejection,
  AdminListingSeller,
  AdminListingSummary,
  AdminMedia,
  AdminModerationAction,
} from '../../listings/listing.admin.mapper';
import { ListingPriceDto } from './listing-response.dto';

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export class AdminQueueQueryDto {
  @ApiPropertyOptional({
    enum: ADMIN_QUEUE_STATUSES,
    default: 'PENDING_REVIEW',
    description: 'Queue status. Defaults to PENDING_REVIEW; the cursor is bound to this value.',
  })
  @IsOptional()
  @IsIn(ADMIN_QUEUE_STATUSES, {
    message: `status must be one of: ${ADMIN_QUEUE_STATUSES.join(', ')}`,
  })
  status?: AdminQueueStatus;

  @ApiPropertyOptional({ description: 'Opaque cursor from a previous page' })
  @IsOptional()
  @IsString({ message: 'cursor must be a string' })
  @MaxLength(512, { message: 'cursor is too long' })
  cursor?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_ADMIN_PAGE_SIZE,
    default: DEFAULT_ADMIN_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  @Max(MAX_ADMIN_PAGE_SIZE, { message: `limit must be at most ${MAX_ADMIN_PAGE_SIZE}` })
  limit?: number;
}

export class AdminListingParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'id must be a UUID' })
  id!: string;
}

export class AdminMediaParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'mediaId must be a UUID' })
  mediaId!: string;
}

/**
 * Canonical UTC timestamp exactly as serialized by the admin detail DTO.
 *
 * The moderator must echo the `contentUpdatedAt` of the version they actually
 * reviewed; the service compares it under the listing lock.
 */
const CONTENT_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class ApproveListingDto {
  @ApiProperty({
    example: '2026-11-25T10:15:30.000Z',
    description:
      'The exact `contentUpdatedAt` the moderator reviewed. The approval is refused with 409 CONTENT_CHANGED if the listing content changed since.',
  })
  @IsString({ message: 'expectedContentUpdatedAt must be a string' })
  @Matches(CONTENT_VERSION_PATTERN, {
    message: 'expectedContentUpdatedAt must be an ISO-8601 UTC timestamp with milliseconds',
  })
  expectedContentUpdatedAt!: string;
}

export class RejectListingDto {
  @ApiProperty({
    example: '2026-11-25T10:15:30.000Z',
    description:
      'The exact `contentUpdatedAt` the moderator reviewed. The rejection is refused with 409 CONTENT_CHANGED if the listing content changed since.',
  })
  @IsString({ message: 'expectedContentUpdatedAt must be a string' })
  @Matches(CONTENT_VERSION_PATTERN, {
    message: 'expectedContentUpdatedAt must be an ISO-8601 UTC timestamp with milliseconds',
  })
  expectedContentUpdatedAt!: string;

  @ApiProperty({
    minLength: 1,
    maxLength: LISTING_REJECTION_REASON_MAX_LENGTH,
    example: 'The listing does not meet the publication requirements.',
    description:
      'Why the listing is rejected. Trimmed before validation; 1–1000 characters after trimming.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'reason must be a string' })
  @MinLength(1, { message: 'reason is required' })
  @MaxLength(LISTING_REJECTION_REASON_MAX_LENGTH, {
    message: `reason may not exceed ${LISTING_REJECTION_REASON_MAX_LENGTH} characters`,
  })
  reason!: string;
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export class AdminListingSellerDto implements AdminListingSeller {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'seller@example.test' })
  email!: string;

  @ApiProperty({ type: String, nullable: true, example: 'نمایشگاه آزادی' })
  displayName!: string | null;
}

export class AdminListingMediaCountsDto implements AdminListingMediaCounts {
  @ApiProperty({ example: 4 })
  total!: number;

  @ApiProperty({ example: 1 })
  approved!: number;

  @ApiProperty({ example: 3 })
  pending!: number;

  @ApiProperty({ example: 0 })
  rejected!: number;

  @ApiProperty({ example: true })
  primaryApproved!: boolean;
}

export class AdminListingRejectionDto implements AdminListingRejection {
  @ApiProperty({ example: 'The listing does not meet the publication requirements.' })
  reason!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  rejectedAt!: string;
}

export class AdminListingSummaryDto implements AdminListingSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'peugeot-206-1402' })
  slug!: string;

  @ApiProperty({ example: 'پژو 206 مدل 1402' })
  title!: string;

  @ApiProperty({ enum: ListingStatus })
  status!: ListingStatus;

  @ApiProperty({ type: AdminListingSellerDto })
  seller!: AdminListingSellerDto;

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

  @ApiProperty({ enum: ['NEW', 'USED'] })
  condition!: AdminListingSummary['condition'];

  @ApiProperty({ type: Number, nullable: true, example: 40000 })
  mileageKm!: number | null;

  @ApiProperty({ type: ListingPriceDto })
  price!: AdminListingSummary['price'];

  @ApiProperty({ type: AdminListingRejectionDto, nullable: true })
  rejection!: AdminListingRejectionDto | null;

  @ApiProperty({ type: AdminListingMediaCountsDto })
  media!: AdminListingMediaCountsDto;

  @ApiProperty({ type: String, format: 'date-time' })
  contentUpdatedAt!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Latest persisted activity; the queue is ordered by this value.',
  })
  updatedAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
}

export class AdminMediaDto implements AdminMedia {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: MediaStatus })
  status!: MediaStatus;

  @ApiProperty({ example: true })
  isPrimary!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: 'image/jpeg' })
  mimeType!: string;

  @ApiProperty({ example: 204800 })
  byteSize!: number;

  @ApiProperty({ type: Number, nullable: true, example: 1200 })
  width!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 800 })
  height!: number | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  uploadedAt!: string | null;

  @ApiProperty({ description: 'The stored object was purged; the row is audit evidence only' })
  purged!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Admin-only image path; `null` when purged or no object exists',
    example: '/api/v1/admin/media/6f1c2f7a-1c4f-4a5c-9c3f-2b7a9d1e4f60/file',
  })
  url!: string | null;
}

export class AdminModerationActionDto implements AdminModerationAction {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: ModerationActionType })
  action!: ModerationActionType;

  @ApiProperty({ enum: ListingStatus, nullable: true })
  fromStatus!: ListingStatus | null;

  @ApiProperty({ enum: ListingStatus, nullable: true })
  toStatus!: ListingStatus | null;

  @ApiProperty({ type: String, nullable: true })
  reason!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  mediaId!: string | null;

  @ApiProperty({
    format: 'uuid',
    description: 'Administrator who made the decision. Admin-only view; never exposed elsewhere.',
  })
  administratorId!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
}

export class AdminListingDetailDto extends AdminListingSummaryDto implements AdminListingDetail {
  @ApiProperty({ example: 'خودرو در حد نو، بدون رنگشدگی.' })
  description!: string;

  @ApiProperty({ type: 'object', additionalProperties: true })
  attributes!: Record<string, unknown>;

  @ApiProperty({ format: 'uuid', nullable: true })
  cityId!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  freeZoneId!: string | null;

  @ApiProperty({ enum: ['MANUAL', 'AUTOMATIC'], nullable: true })
  transmission!: AdminListingDetail['transmission'];

  @ApiProperty({ enum: ['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'CNG', 'LPG'], nullable: true })
  fuelType!: AdminListingDetail['fuelType'];

  @ApiProperty({ type: String, nullable: true })
  color!: string | null;

  @ApiProperty({ example: 12 })
  viewsCount!: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null;

  @ApiProperty({ enum: ['SELLER', 'ADMIN', 'AUTO_EXPIRED'], nullable: true })
  archiveReason!: AdminListingDetail['archiveReason'];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  soldAt!: string | null;

  @ApiProperty({ type: [AdminMediaDto] })
  mediaList!: AdminMediaDto[];

  @ApiProperty({
    type: [AdminModerationActionDto],
    description: 'Newest first, at most 20',
  })
  moderationActions!: AdminModerationActionDto[];
}

export class AdminListingPageDto {
  @ApiProperty({ type: [AdminListingSummaryDto] })
  items!: AdminListingSummaryDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Opaque cursor bound to the status filter; `null` = last page.',
  })
  nextCursor!: string | null;
}

