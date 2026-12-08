import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
export declare class LocationService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    listProvinces(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
    }[]>;
    listCities(provinceId: string | null): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
    }[]>;
    listFreeZones(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
    }[]>;
    listAdminProvinces(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
    }[]>;
    listAdminCities(provinceId: string | null): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
        isActive: boolean;
    }[]>;
    listAdminFreeZones(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }[]>;
    assertListingLocations(tx: Prisma.TransactionClient, input: {
        cityId?: string | null;
        freeZoneId?: string | null;
    }): Promise<void>;
    createProvince(input: {
        slug: string;
        name: string;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
    }>;
    updateProvince(input: {
        id: string;
        slug?: string;
        name?: string;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
    }>;
    createCity(input: {
        provinceId: string;
        slug: string;
        name: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
        isActive: boolean;
    }>;
    updateCity(input: {
        id: string;
        provinceId?: string;
        slug?: string;
        name?: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        provinceId: string;
        isActive: boolean;
    }>;
    createFreeZone(input: {
        slug: string;
        name: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
    updateFreeZone(input: {
        id: string;
        slug?: string;
        name?: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
}
export declare function lockForUpdate(tx: Prisma.TransactionClient, table: string, id: string): Promise<void>;
export declare function lockForShare(tx: Prisma.TransactionClient, table: string, ids: string[]): Promise<void>;
