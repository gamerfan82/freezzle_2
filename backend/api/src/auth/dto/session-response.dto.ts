import { ApiProperty } from '@nestjs/swagger';

/**
 * Public view of a session. Never contains `tokenHash`, raw tokens,
 * `familyId` or `parentSessionId`.
 */
export class SessionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  lastUsedAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: Date;

  @ApiProperty({ nullable: true, type: String })
  userAgent!: string | null;

  @ApiProperty({ nullable: true, type: String })
  ipAddress!: string | null;

  @ApiProperty({ description: 'Neither revoked nor expired' })
  active!: boolean;

  @ApiProperty({ description: 'Session that authenticated this request' })
  current!: boolean;
}

export class SessionPageDto {
  @ApiProperty({ type: [SessionResponseDto] })
  items!: SessionResponseDto[];

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Opaque cursor for the next page, or null on the last page',
  })
  nextCursor!: string | null;
}

export class LogoutAllResponseDto {
  @ApiProperty({ description: 'Number of sessions revoked by this call' })
  revokedCount!: number;
}
