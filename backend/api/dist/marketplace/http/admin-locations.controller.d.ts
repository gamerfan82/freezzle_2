import { LocationService } from '../locations/location.service';
import { AdminCityListDto, AdminCityListQueryDto, AdminFreeZoneListDto, AdminProvinceListDto, CityCreateDto, CityUpdateDto, FreeZoneCreateDto, FreeZoneUpdateDto, LocationIdParamDto, ProvinceCreateDto, ProvinceUpdateDto } from './dto/admin-location.dto';
export declare class AdminLocationsController {
    private readonly locations;
    constructor(locations: LocationService);
    listProvinces(): Promise<AdminProvinceListDto>;
    createProvince(dto: ProvinceCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
    }>;
    updateProvince(params: LocationIdParamDto, dto: ProvinceUpdateDto): Promise<{
        name: string;
        id: string;
        slug: string;
    }>;
    listCities(query: AdminCityListQueryDto): Promise<AdminCityListDto>;
    createCity(dto: CityCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
        isActive: boolean;
    }>;
    updateCity(params: LocationIdParamDto, dto: CityUpdateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
        isActive: boolean;
    }>;
    listFreeZones(): Promise<AdminFreeZoneListDto>;
    createFreeZone(dto: FreeZoneCreateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
    updateFreeZone(params: LocationIdParamDto, dto: FreeZoneUpdateDto): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
}
