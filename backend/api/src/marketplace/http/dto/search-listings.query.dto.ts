import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Currency, FuelType, ListingCondition, Transmission } from '@prisma/client';

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../../listings/listing-query.service';
import {
  LISTING_SORTS,
  emptyListingFilter,
  type ListingFilter,
  type ListingSort,
} from '../../listings/listing-cursor';
import { ListingInputError } from '../../marketplace.errors';
import { parseAtomicAmount } from '../../money/money';
import { LISTING_SLUG_MAX_LENGTH } from '../../listings/listing.constants';
import { parseCsv, parseStrictBoolean, parseStrictInteger } from './query-transforms';

/**
 * Query contract of `GET /listings`.
 *
 * Two rules make the public feed safe:
 * - the accepted parameter list is closed, so `status` or `visibilityScope`
 *   sent by a client is rejected as an unknown property rather than honoured;
 * - every value is validated in its canonical form (no implicit coercion), so
 *   an ambiguous input like `limit=` or `hasPhotos=1` is a 400, not a guess.
 */
export class SearchListingsQueryDto {
  @ApiPropertyOptional({
    description:
      'Persian-normalized title search. At least 3 and at most 80 characters after ' +
      'normalization; shorter queries are rejected because the trigram index cannot serve them.',
    example: 'پژو',
  })
  @IsOptional()
  @IsString({ message: 'q must be a string' })
  @MaxLength(200, { message: 'q is too long' })
  q?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'categoryId must be a UUID' })
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'typeId must be a UUID' })
  typeId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'makeId must be a UUID' })
  makeId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'modelId must be a UUID' })
  modelId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'bodyTypeId must be a UUID' })
  bodyTypeId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Exact city' })
  @IsOptional()
  @IsUUID('all', { message: 'cityId must be a UUID' })
  cityId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Every listing in any city of the province' })
  @IsOptional()
  @IsUUID('all', { message: 'provinceId must be a UUID' })
  provinceId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'freeZoneId must be a UUID' })
  freeZoneId?: string;

  @ApiPropertyOptional({ enum: ListingCondition })
  @IsOptional()
  @IsEnum(ListingCondition, { message: 'condition must be NEW or USED' })
  condition?: ListingCondition;

  @ApiPropertyOptional({
    enum: Transmission,
    isArray: true,
    description: 'Repeat the parameter or send a comma-separated list',
  })
  @IsOptional()
  @Transform(parseCsv)
  @IsArray({ message: 'transmission must be a list' })
  @IsEnum(Transmission, { each: true, message: 'transmission must contain MANUAL or AUTOMATIC' })
  transmission?: Transmission[];

  @ApiPropertyOptional({
    enum: FuelType,
    isArray: true,
    description: 'Repeat the parameter or send a comma-separated list',
  })
  @IsOptional()
  @Transform(parseCsv)
  @IsArray({ message: 'fuelType must be a list' })
  @IsEnum(FuelType, { each: true, message: 'fuelType contains an unsupported value' })
  fuelType?: FuelType[];

  @ApiPropertyOptional({ type: 'integer', minimum: 1300, maximum: 2100, example: 1390 })
  @IsOptional()
  @Transform(parseStrictInteger)
  @IsInt({ message: 'yearMin must be an integer' })
  @Min(1300, { message: 'yearMin must be at least 1300' })
  @Max(2100, { message: 'yearMax is out of range' })
  yearMin?: number;

  @ApiPropertyOptional({ type: 'integer', minimum: 1300, maximum: 2100, example: 1403 })
  @IsOptional()
  @Transform(parseStrictInteger)
  @IsInt({ message: 'yearMax must be an integer' })
  @Min(1300, { message: 'yearMin is out of range' })
  @Max(2100, { message: 'yearMax must be at most 2100' })
  yearMax?: number;

  @ApiPropertyOptional({
    type: String,
    example: '500000000',
    description:
      'Minimum price as an INTEGER number of atomic units in a decimal string, exactly like ' +
      '`price.amount` in responses (no separators, no decimal point, no symbol). Requires ' +
      '`currency`; fractions, signs and exponent notation are rejected. Exponents: ' +
      'IRR 0, TOMAN 0, USD 2, AED 2. For example "500000000" with currency TOMAN means ' +
      '500,000,000 toman, while "500000000" with currency USD means 5,000,000.00 USD.',
  })
  @IsOptional()
  @IsString({ message: 'priceMin must be a decimal string' })
  @MaxLength(16, { message: 'priceMin is too long' })
  priceMin?: string;

  @ApiPropertyOptional({
    type: String,
    example: '900000000',
    description: 'Maximum price in atomic units as a decimal string; same rules as `priceMin`.',
  })
  @IsOptional()
  @IsString({ message: 'priceMax must be a decimal string' })
  @MaxLength(16, { message: 'priceMax is too long' })
  priceMax?: string;

  @ApiPropertyOptional({
    enum: Currency,
    description: 'Required together with a price bound; never defaulted by the server',
  })
  @IsOptional()
  @IsEnum(Currency, { message: 'currency must be one of IRR, TOMAN, USD, AED' })
  currency?: Currency;

  @ApiPropertyOptional({
    description: 'Only listings whose price is negotiable; send `true` or `false`',
  })
  @IsOptional()
  @Transform(parseStrictBoolean)
  @IsBoolean({ message: 'negotiable must be true or false' })
  negotiable?: boolean;

  @ApiPropertyOptional({
    description: 'Only listings with at least one approved photo; send `true` or `false`',
  })
  @IsOptional()
  @Transform(parseStrictBoolean)
  @IsBoolean({ message: 'hasPhotos must be true or false' })
  hasPhotos?: boolean;

  @ApiPropertyOptional({ enum: LISTING_SORTS, default: 'newest' })
  @IsOptional()
  @IsIn(LISTING_SORTS, { message: `sort must be one of ${LISTING_SORTS.join(', ')}` })
  sort?: ListingSort;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
  })
  @IsOptional()
  @Transform(parseStrictInteger)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  @Max(MAX_PAGE_SIZE, { message: `limit must be at most ${MAX_PAGE_SIZE}` })
  limit?: number;

  @ApiPropertyOptional({ description: 'Opaque cursor from a previous page' })
  @IsOptional()
  @IsString({ message: 'cursor must be a string' })
  @MaxLength(1024, { message: 'cursor is too long' })
  cursor?: string;

  /**
   * Maps validated parameters onto the domain filter.
   *
   * The visibility scope is hard-coded to `PUBLIC` and the status list is left
   * empty: the public feed has exactly one visibility rule and a client cannot
   * widen it, because those fields are not accepted as parameters at all.
   */
  toFilter(): ListingFilter {
    const priceMin = this.priceMin === undefined ? null : parseAtomicAmount(this.priceMin);
    const priceMax = this.priceMax === undefined ? null : parseAtomicAmount(this.priceMax);

    if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
      throw new ListingInputError('PRICE_RANGE_INVALID', 'priceMin must not exceed priceMax');
    }
    if (this.yearMin !== undefined && this.yearMax !== undefined && this.yearMin > this.yearMax) {
      throw new ListingInputError('YEAR_RANGE_INVALID', 'yearMin must not exceed yearMax');
    }

    return {
      ...emptyListingFilter(),
      q: this.q ?? null,
      categoryId: this.categoryId ?? null,
      typeId: this.typeId ?? null,
      makeId: this.makeId ?? null,
      modelId: this.modelId ?? null,
      bodyTypeId: this.bodyTypeId ?? null,
      cityId: this.cityId ?? null,
      provinceId: this.provinceId ?? null,
      freeZoneId: this.freeZoneId ?? null,
      condition: this.condition ?? null,
      transmission: this.transmission ?? [],
      fuelType: this.fuelType ?? [],
      yearMin: this.yearMin ?? null,
      yearMax: this.yearMax ?? null,
      priceMin,
      priceMax,
      currency: this.currency ?? null,
      negotiableOnly: this.negotiable === true,
      hasPhotos: this.hasPhotos === true,
    };
  }
}

export class ListingSlugParamDto {
  @ApiProperty({
    description: 'Listing slug (unique). At most 180 characters.',
    example: 'peugeot-206-1402',
  })
  @IsString({ message: 'slug must be a string' })
  @MaxLength(LISTING_SLUG_MAX_LENGTH, { message: 'slug is too long' })
  slug!: string;
}

/** Route parameters of the controlled public image endpoint. */
export class ListingMediaParamDto extends ListingSlugParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'mediaId must be a UUID' })
  mediaId!: string;
}
