import { ApiProperty } from '@nestjs/swagger';
import { Currency, FuelType, ListingCondition, ListingStatus, Transmission } from '@prisma/client';

import type {
  PublicListing,
  PublicListingDetail,
  PublicListingMedia,
} from '../../listings/listing.mapper';

/**
 * Response contract of the public listing API.
 *
 * These classes are the single documented shape for both the search feed and
 * the detail endpoint. `toPublicListing` is the only producer, so a field can
 * never appear in Swagger without also being mapped there (and vice versa).
 */

export class ListingMediaDto implements PublicListingMedia {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ description: 'The listing hero image', example: true })
  isPrimary!: boolean;

  @ApiProperty({
    description:
      'Same-origin path that serves the image bytes. Only approved images of currently ' +
      'public listings respond; every other case returns the same 404.',
    example: '/api/v1/listings/peugeot-206-1402/media/6f1c2f7a-1c4f-4a5c-9c3f-2b7a9d1e4f60',
  })
  url!: string;
}

export class ListingPriceDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: '12500000',
    description:
      'INTEGER number of the currency\u2019s smallest atomic unit, serialized as a decimal ' +
      'string. This is not a formatted or human-readable price: no thousands separators, ' +
      'no decimal point, no currency symbol, and never a JSON number (so amounts above ' +
      '2^53 keep full precision). Currency exponents (atomic units per major unit): ' +
      'IRR = 0 (1), TOMAN = 0 (1), USD = 2 (100, i.e. cents), AED = 2 (100, i.e. fils). ' +
      'Example: "12500000" with currency TOMAN means 12,500,000 toman; the same string ' +
      'with currency USD would mean 125,000.00 USD. Format it for display on the client ' +
      'using the currency exponent; the server never converts, rounds or defaults it.',
  })
  amount!: string | null;

  @ApiProperty({
    enum: Currency,
    nullable: true,
    example: Currency.TOMAN,
    description:
      'Currency of `amount`. Set together with a price and null when the listing has no ' +
      'price; the server never applies a default currency and never converts between them.',
  })
  currency!: Currency | null;

  @ApiProperty({ example: false })
  negotiable!: boolean;
}

export class ListingSummaryDto implements PublicListing {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'peugeot-206-1402' })
  slug!: string;

  @ApiProperty({ example: 'پژو 206' })
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: ListingStatus, description: 'Always PUBLISHED for public routes' })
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

  @ApiProperty({ example: 1402, description: 'Model year as supplied by the seller' })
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

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Taxonomy attribute bag, keyed by attribute definition key',
    example: { color_family: 'white' },
  })
  attributes!: Record<string, unknown>;

  @ApiProperty({ example: 0 })
  viewsCount!: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({
    type: [ListingMediaDto],
    description: 'Approved, non-purged images only, ordered by sortOrder',
  })
  media!: ListingMediaDto[];
}

export class PublicSellerDto {
  @ApiProperty({
    nullable: true,
    example: 'نمایشگاه آزادی',
    description:
      'Public seller display name from the seller profile. `null` when the seller has no ' +
      'public profile: the account name is not public and is never substituted. No ' +
      'account identifier, email, role or status is returned with it.',
  })
  displayName!: string | null;
}

export class ListingDetailDto extends ListingSummaryDto implements PublicListingDetail {
  @ApiProperty({ type: PublicSellerDto })
  seller!: PublicSellerDto;
}

export class ListingPageDto {
  @ApiProperty({ type: [ListingSummaryDto] })
  items!: ListingSummaryDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Opaque keyset cursor for the next page; `null` means this is the last page. ' +
      'It is bound to the sort and the effective filter set, so reusing it with ' +
      'different parameters returns 400.',
  })
  nextCursor!: string | null;
}
