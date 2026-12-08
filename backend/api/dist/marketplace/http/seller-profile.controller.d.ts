import type { AuthenticatedUser } from '../../auth/auth.types';
import { SellerProfileService } from '../seller-profile/seller-profile.service';
import { SellerProfileResponseDto, UpdateSellerProfileDto } from './dto/seller-profile.dto';
export declare class SellerProfileController {
    private readonly profiles;
    constructor(profiles: SellerProfileService);
    find(user: AuthenticatedUser): Promise<SellerProfileResponseDto>;
    upsert(user: AuthenticatedUser, dto: UpdateSellerProfileDto): Promise<SellerProfileResponseDto>;
}
