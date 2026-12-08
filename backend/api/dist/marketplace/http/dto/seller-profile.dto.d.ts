import { SellerKind } from '@prisma/client';
import type { SellerProfileView } from '../../seller-profile/seller-profile.mapper';
import type { UpsertSellerProfileInput } from '../../seller-profile/seller-profile.service';
export declare class UpdateSellerProfileDto {
    displayName: string;
    bio?: string | null;
    kind?: SellerKind;
    cityId?: string | null;
    phone?: string | null;
    showPhone?: boolean;
    toInput(): UpsertSellerProfileInput;
}
export declare class SellerProfileDto implements SellerProfileView {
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
export declare class SellerProfileResponseDto {
    profile: SellerProfileDto | null;
}
