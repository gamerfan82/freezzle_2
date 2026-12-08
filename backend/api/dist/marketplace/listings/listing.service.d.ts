import type { Currency, FuelType, Listing, ListingCondition, Transmission } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { LocationService } from '../locations/location.service';
import { TaxonomyService } from '../taxonomy/taxonomy.service';
export interface ListingTaxonomyFields {
    categoryId: string;
    typeId?: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId?: string | null;
}
export interface CreateListingInput extends ListingTaxonomyFields {
    sellerId: string;
    slug: string;
    title: string;
    description: string;
    condition: ListingCondition;
    year: number;
    mileageKm?: number | null;
    transmission?: Transmission | null;
    fuelType?: FuelType | null;
    color?: string | null;
    priceAtomicUnits?: bigint | null;
    priceCurrency?: Currency | null;
    priceNegotiable?: boolean;
    cityId?: string | null;
    freeZoneId?: string | null;
    attributes?: Record<string, unknown>;
}
export interface UpdateContentInput extends Partial<Omit<CreateListingInput, 'sellerId' | 'slug'>> {
    title?: string;
    description?: string;
    condition?: ListingCondition;
    year?: number;
    attributes?: Record<string, unknown>;
}
export interface UpdateCommercialInput {
    priceAtomicUnits?: bigint | null;
    priceCurrency?: Currency | null;
    priceNegotiable?: boolean;
    mileageKm?: number | null;
}
export declare class ListingService {
    private readonly prisma;
    private readonly taxonomy;
    private readonly locations;
    constructor(prisma: PrismaService, taxonomy: TaxonomyService, locations: LocationService);
    createDraft(input: CreateListingInput): Promise<Listing>;
    updateContent(listingId: string, sellerId: string, input: UpdateContentInput): Promise<Listing>;
    updateCommercial(listingId: string, sellerId: string, input: UpdateCommercialInput): Promise<Listing>;
}
