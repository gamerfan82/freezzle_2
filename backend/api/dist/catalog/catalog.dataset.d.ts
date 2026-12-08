export declare const CATALOG_DATA_DIR: string;
export declare const SLUG_PATTERN: RegExp;
export declare const MAX_CITY_SLUG_LENGTH = 60;
declare const TRANSLITERATION_SOURCES: readonly ["geonames", "code-fallback", "code-fallback-lowscore"];
export type TransliterationSource = (typeof TRANSLITERATION_SOURCES)[number];
export interface CatalogCategory {
    slug: string;
    name: string;
    nameEn: string;
    sortOrder: number;
    isActive: boolean;
}
export interface CatalogModel {
    slug: string;
    name: string;
    nameEn: string;
    status: string;
    notes?: string;
}
export interface CatalogMake {
    slug: string;
    name: string;
    nameEn: string;
    isActive: boolean;
    models: CatalogModel[];
}
export interface CatalogBodyType {
    slug: string;
    name: string;
    nameEn: string;
    sortOrder: number;
    categorySlug: string;
    isActive: boolean;
    definition: string;
}
export interface CatalogProvince {
    slug: string;
    code: string;
    name: string;
    nameEn: string;
    sourceName?: string;
}
export interface CatalogCity {
    provinceSlug: string;
    code: string;
    name: string;
    slug: string;
    baseSlug: string;
    transliterationSource: TransliterationSource;
    sourceName?: string;
}
export interface CatalogManifest {
    datasetVersion: string;
    approvedOn: string;
    expectedCounts: {
        categories: number;
        makes: number;
        models: number;
        bodyTypes: number;
        provinces: number;
        cities: number;
        cityTransliteration: {
            geonames: number;
            codeFallback: number;
            duplicateNameGroups: number;
            codeSuffixedSlugs: number;
        };
        sourceRecords: {
            coderec5Rows: number;
            excludedUrbanZones: number;
            importedCities: number;
        };
    };
    scope: {
        makes: Record<string, string[]>;
        bodyTypes: string[];
    };
    sources: {
        sci: {
            title: string;
            pageUrl: string;
            fileUrl: string;
            filename: string;
            sha256: string;
            retrievedAt: string;
        };
    };
    yearSemantics: {
        label: string;
        helper: string;
        frontendRange: {
            min: number;
            max: number;
        };
        backendRange: {
            min: number;
            max: number;
            changed: boolean;
        };
    };
}
export interface CatalogDataset {
    manifest: CatalogManifest;
    categories: CatalogCategory[];
    makes: CatalogMake[];
    bodyTypes: CatalogBodyType[];
    provinces: CatalogProvince[];
    cities: CatalogCity[];
}
export interface CatalogDatasetFiles {
    manifest: unknown;
    categories: unknown;
    makes: unknown;
    bodyTypes: unknown;
    provinces: unknown;
    cities: unknown;
}
export declare class CatalogDatasetError extends Error {
    readonly issues: readonly string[];
    constructor(issues: readonly string[]);
}
export declare function readCatalogDatasetFiles(dataDir?: string): CatalogDatasetFiles;
export declare function loadCatalogDataset(dataDir?: string): CatalogDataset;
export declare function validateCatalogDataset(files: CatalogDatasetFiles): CatalogDataset;
export {};
