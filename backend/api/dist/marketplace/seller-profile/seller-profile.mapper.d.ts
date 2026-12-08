import type { SellerKind, SellerProfile } from '@prisma/client';
export interface SellerProfileView {
    displayName: string;
    bio: string | null;
    kind: SellerKind;
    cityId: string | null;
    phone: string | null;
    showPhone: boolean;
    avatarKey: string | null;
    createdAt: string;
    updatedAt: string;
}
export declare function toSellerProfileView(profile: SellerProfile): SellerProfileView;
