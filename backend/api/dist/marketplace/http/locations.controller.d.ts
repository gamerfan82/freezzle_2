import { LocationService } from '../locations/location.service';
import { CityListQueryDto, LocationCityListDto, LocationFreeZoneListDto, LocationProvinceListDto } from './dto/location-response.dto';
export declare class LocationsController {
    private readonly locations;
    constructor(locations: LocationService);
    provinces(query: Record<string, unknown>): Promise<LocationProvinceListDto>;
    cities(query: CityListQueryDto): Promise<LocationCityListDto>;
    freeZones(query: Record<string, unknown>): Promise<LocationFreeZoneListDto>;
}
