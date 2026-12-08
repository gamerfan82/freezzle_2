export declare class CityListQueryDto {
    provinceId?: string;
}
export declare class LocationProvinceDto {
    id: string;
    slug: string;
    name: string;
}
export declare class LocationCityDto {
    id: string;
    provinceId: string;
    slug: string;
    name: string;
}
export declare class LocationFreeZoneDto {
    id: string;
    slug: string;
    name: string;
}
export declare class LocationProvinceListDto {
    items: LocationProvinceDto[];
}
export declare class LocationCityListDto {
    items: LocationCityDto[];
}
export declare class LocationFreeZoneListDto {
    items: LocationFreeZoneDto[];
}
