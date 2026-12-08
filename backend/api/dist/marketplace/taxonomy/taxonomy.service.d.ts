import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
export interface ListingTaxonomyInput {
    categoryId: string;
    typeId?: string | null;
    makeId: string;
    modelId: string;
    bodyTypeId?: string | null;
    attributes?: Record<string, unknown>;
}
export interface TaxonomyWriteOptions {
    allowInactive?: ReadonlySet<string>;
    preserveInactiveAttributes?: Readonly<Record<string, unknown>>;
}
export declare class TaxonomyService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    assertListingTaxonomy(tx: Prisma.TransactionClient, input: ListingTaxonomyInput, options?: TaxonomyWriteOptions): Promise<void>;
    private assertAttributes;
    updateVehicleMake(input: {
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
    updateVehicleType(input: {
        id: string;
        categoryId?: string;
        slug?: string;
        name?: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string;
    }>;
    updateVehicleModel(input: {
        id: string;
        makeId?: string;
        categoryId?: string | null;
        slug?: string;
        name?: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        categoryId: string | null;
        makeId: string;
    }>;
    updateVehicleBodyType(input: {
        id: string;
        categoryId?: string | null;
        slug?: string;
        name?: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string | null;
    }>;
    updateVehicleAttributeDefinition(input: {
        id: string;
        key?: string;
        categoryId?: string | null;
        label?: string;
        unit?: string | null;
        isFilterable?: boolean;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        key: string;
        sortOrder: number;
        categoryId: string | null;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
    }>;
    createVehicleCategory(input: {
        slug: string;
        name: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
    }>;
    createVehicleType(input: {
        categoryId: string;
        slug: string;
        name: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string;
    }>;
    createVehicleMake(input: {
        slug: string;
        name: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }>;
    createVehicleModel(input: {
        makeId: string;
        categoryId?: string | null;
        slug: string;
        name: string;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        categoryId: string | null;
        makeId: string;
    }>;
    createVehicleBodyType(input: {
        slug: string;
        name: string;
        categoryId?: string | null;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string | null;
    }>;
    createVehicleAttributeDefinition(input: {
        key: string;
        label: string;
        dataType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'ENUM';
        categoryId?: string | null;
        unit?: string | null;
        isFilterable?: boolean;
        sortOrder?: number;
        isActive?: boolean;
        options?: Array<{
            value: string;
            label: string;
            sortOrder?: number;
        }>;
    }): Promise<{
        id: string;
        isActive: boolean;
        key: string;
        sortOrder: number;
        categoryId: string | null;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
        options: {
            value: string;
            id: string;
            sortOrder: number;
            label: string;
            attributeId: string;
        }[];
    }>;
    createVehicleAttributeOption(input: {
        attributeId: string;
        value: string;
        label: string;
        sortOrder?: number;
    }): Promise<{
        value: string;
        id: string;
        sortOrder: number;
        label: string;
        attributeId: string;
    }>;
    updateVehicleCategory(input: {
        id: string;
        slug?: string;
        name?: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
    }>;
    updateVehicleAttributeOption(input: {
        attributeId: string;
        id: string;
        value?: string;
        label?: string;
        sortOrder?: number;
    }): Promise<{
        value: string;
        id: string;
        sortOrder: number;
        label: string;
        attributeId: string;
    }>;
    listPickerCategories(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        sortOrder: number;
    }[]>;
    listPickerTypes(categoryId: string): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        sortOrder: number;
    }[]>;
    listPickerMakes(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
    }[]>;
    listPickerModels(makeId: string): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        categoryId: string | null;
    }[]>;
    listPickerBodyTypes(categoryId: string): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        sortOrder: number;
    }[]>;
    listPickerAttributes(categoryId: string | null): Prisma.PrismaPromise<{
        id: string;
        key: string;
        sortOrder: number;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
        options: {
            value: string;
            sortOrder: number;
            label: string;
        }[];
    }[]>;
    listAdminCategories(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
    }[]>;
    listAdminTypes(categoryId: string | null): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string;
    }[]>;
    listAdminMakes(): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
    }[]>;
    listAdminModels(makeId: string | null): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        categoryId: string | null;
        makeId: string;
    }[]>;
    listAdminBodyTypes(categoryId: string | null): Prisma.PrismaPromise<{
        name: string;
        id: string;
        slug: string;
        isActive: boolean;
        sortOrder: number;
        categoryId: string | null;
    }[]>;
    listAdminAttributes(categoryId: string | null): Prisma.PrismaPromise<{
        id: string;
        isActive: boolean;
        key: string;
        sortOrder: number;
        categoryId: string | null;
        label: string;
        dataType: import(".prisma/client").$Enums.AttributeDataType;
        unit: string | null;
        isFilterable: boolean;
        options: {
            value: string;
            id: string;
            sortOrder: number;
            label: string;
            attributeId: string;
        }[];
    }[]>;
}
export declare const TAXONOMY_LOCK_SEQUENCE: readonly ("province" | "city" | "freeZone" | "type" | "category" | "make" | "model" | "bodyType" | "attributeDefinition" | "attributeOption")[];
