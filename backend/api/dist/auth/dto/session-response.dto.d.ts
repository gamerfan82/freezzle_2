export declare class SessionResponseDto {
    id: string;
    createdAt: Date;
    lastUsedAt: Date;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    active: boolean;
    current: boolean;
}
export declare class SessionPageDto {
    items: SessionResponseDto[];
    nextCursor: string | null;
}
export declare class LogoutAllResponseDto {
    revokedCount: number;
}
