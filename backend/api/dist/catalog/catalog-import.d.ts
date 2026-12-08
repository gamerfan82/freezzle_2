import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import type { CatalogDataset } from './catalog.dataset';
export type CatalogEntity = 'category' | 'bodyType' | 'make' | 'model' | 'province' | 'city';
export declare const CATALOG_ENTITIES: readonly CatalogEntity[];
export interface CatalogImportConflict {
    entity: CatalogEntity;
    key: string;
    fields: Array<{
        field: string;
        expected: string | number | boolean;
        actual: string | number | boolean | null;
    }>;
}
export interface CatalogImportCounts {
    inserted: number;
    unchanged: number;
}
export interface CatalogImportResult {
    datasetVersion: string;
    dryRun: boolean;
    counts: Record<CatalogEntity, CatalogImportCounts>;
    conflicts: CatalogImportConflict[];
}
export declare class CatalogImportConflictError extends Error {
    readonly result: CatalogImportResult;
    constructor(result: CatalogImportResult);
}
export declare class CatalogImportRaceError extends Error {
    constructor(cause: unknown);
}
export declare function bootstrapCatalog(prisma: PrismaClient, dataset: CatalogDataset, options?: {
    dryRun?: boolean;
}): Promise<CatalogImportResult>;
export declare function importCatalog(client: Prisma.TransactionClient, dataset: CatalogDataset, options?: {
    dryRun?: boolean;
}): Promise<CatalogImportResult>;
