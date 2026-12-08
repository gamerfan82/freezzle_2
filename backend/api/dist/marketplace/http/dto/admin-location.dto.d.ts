export declare class ProvinceCreateDto {
    slug: string;
    name: string;
}
export declare class ProvinceUpdateDto {
    slug?: string;
    name?: string;
}
export declare class CityCreateDto {
    provinceId: string;
    slug: string;
    name: string;
    isActive?: boolean;
}
export declare class CityUpdateDto {
    provinceId?: string;
    slug?: string;
    name?: string;
    isActive?: boolean;
}
export declare class FreeZoneCreateDto {
    slug: string;
    name: string;
    isActive?: boolean;
}
export declare class FreeZoneUpdateDto {
    slug?: string;
    name?: string;
    isActive?: boolean;
}
export declare class LocationIdParamDto {
    id: string;
}
export declare class AdminProvinceDto {
    id: string;
    slug: string;
    name: string;
}
export declare class AdminCityDto {
    id: string;
    provinceId: string;
    slug: string;
    name: string;
    isActive: boolean;
}
export declare class AdminFreeZoneDto {
    id: string;
    slug: string;
    name: string;
    isActive: boolean;
}
export declare class AdminCityListQueryDto {
    provinceId?: string;
}
export declare class AdminProvinceListDto {
    items: AdminProvinceDto[];
}
export declare class AdminCityListDto {
    items: AdminCityDto[];
}
export declare class AdminFreeZoneListDto {
    items: AdminFreeZoneDto[];
}
