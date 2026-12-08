import { type SellerKind, type SellerProfile } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
export declare const SELLER_DISPLAY_NAME_MIN_LENGTH = 2;
export declare const SELLER_DISPLAY_NAME_MAX_LENGTH = 120;
export declare const SELLER_BIO_MAX_LENGTH = 600;
export declare const IRAN_MOBILE_PATTERN: RegExp;
export interface UpsertSellerProfileInput {
    displayName: string;
    bio?: string | null;
    kind?: SellerKind | string;
    cityId?: string | null;
    phone?: string | null;
    showPhone?: boolean;
}
export declare class SellerProfileService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    findForUser(userId: string): Promise<SellerProfile | null>;
    upsert(userId: string, input: UpsertSellerProfileInput): Promise<SellerProfile>;
    private write;
    private assertActiveCity;
}
export declare function normalizeDisplayName(value: unknown): string;
