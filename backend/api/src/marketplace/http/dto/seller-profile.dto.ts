import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { SellerKind } from '@prisma/client';

import type { SellerProfileView } from '../../seller-profile/seller-profile.mapper';
import type { UpsertSellerProfileInput } from '../../seller-profile/seller-profile.service';

/**
 * Body of `PUT /seller/profile`.
 *
 * Type checks live here; the semantic rules (trimmed length, control
 * characters, enum membership, mobile format, active city, phone/showPhone
 * consistency) live in the service so every rejection carries a stable code.
 *
 * There is deliberately no property for `userId`, `id`, `avatarKey` or the
 * timestamps: the global pipe rejects unknown properties, so a client cannot
 * set ownership or server-owned fields.
 */
export class UpdateSellerProfileDto {
  @ApiProperty({
    example: 'نمایشگاه آزادی',
    description:
      'Public seller name. Leading and trailing whitespace is trimmed; 2–120 Unicode ' +
      'code points after trimming; blank values and control characters are rejected.',
  })
  @IsString({ message: 'displayName must be a string' })
  displayName!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 600,
    example: null,
    description: 'Free-form description, at most 600 Unicode code points. `null` clears it.',
  })
  @IsOptional()
  @IsString({ message: 'bio must be a string' })
  bio?: string | null;

  @ApiPropertyOptional({
    enum: SellerKind,
    default: SellerKind.INDIVIDUAL,
    description:
      'Self-declared label only. It grants no capability and no authorization; ' +
      'omitting it keeps the stored value (INDIVIDUAL on first save).',
  })
  @IsOptional()
  @IsString({ message: 'kind must be a string' })
  kind?: SellerKind;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Existing active city. `null` clears it; omitting it keeps the stored value.',
  })
  @IsOptional()
  @IsString({ message: 'cityId must be a string' })
  cityId?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '09123456789',
    description:
      'Already-normalized Iranian mobile (`09` + nine digits). Never exposed publicly; ' +
      'only the owner sees it, through this endpoint.',
  })
  @IsOptional()
  @IsString({ message: 'phone must be a string' })
  phone?: string | null;

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description:
      'Whether the owner allows the phone to be shown. `true` without a phone (supplied ' +
      'or already stored) is rejected with `PHONE_REQUIRED`. No public reveal exists yet.',
  })
  @IsOptional()
  @IsBoolean({ message: 'showPhone must be true or false' })
  showPhone?: boolean;

  /** Only keys present in the body are forwarded; the service merges with the stored row. */
  toInput(): UpsertSellerProfileInput {
    const input: UpsertSellerProfileInput = { displayName: this.displayName };

    if (this.bio !== undefined) input.bio = this.bio;
    if (this.kind !== undefined) input.kind = this.kind;
    if (this.cityId !== undefined) input.cityId = this.cityId;
    if (this.phone !== undefined) input.phone = this.phone;
    if (this.showPhone !== undefined) input.showPhone = this.showPhone;

    return input;
  }
}

export class SellerProfileDto implements SellerProfileView {
  @ApiProperty({ example: 'نمایشگاه آزادی' })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true })
  bio!: string | null;

  @ApiProperty({ enum: SellerKind, description: 'Self-declared label; never an authorization' })
  kind!: SellerKind;

  @ApiProperty({ format: 'uuid', nullable: true })
  cityId!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '09123456789',
    description: 'Owner-only. Never included in any public listing response.',
  })
  phone!: string | null;

  @ApiProperty({ example: false })
  showPhone!: boolean;

  @ApiProperty({ type: String, nullable: true, description: 'Reserved for a later avatar phase' })
  avatarKey!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string;
}

/**
 * `profile` is `null` when the authenticated user has not created a profile.
 * The key is always present, so a client never has to distinguish an empty body
 * from an empty profile.
 */
export class SellerProfileResponseDto {
  @ApiProperty({ type: SellerProfileDto, nullable: true })
  profile!: SellerProfileDto | null;
}
