export type CatalogCliMode = 'dry-run' | 'import';
export interface CatalogCliOptions {
    mode: CatalogCliMode;
    allowProduction: boolean;
}
export interface CatalogTarget {
    host: string;
    port: number;
    database: string;
    schema: string;
}
export declare class CatalogCliUsageError extends Error {
    constructor(message: string);
}
export declare class CatalogTargetPolicyError extends Error {
    constructor(message: string);
}
export declare const CATALOG_CLI_USAGE = "Usage:\n  npm run catalog:dry-run                 validate and report; writes nothing\n  npm run catalog:import -- --yes         insert the approved dataset\n\nOptions:\n  --dry-run            select dry-run mode (already implied by catalog:dry-run)\n  --yes                confirm a real import (required for write mode)\n  --allow-production   allow NODE_ENV=production; the local target allow-list still applies\n\nThe target is always DATABASE_URL: localhost/127.0.0.1/::1 on port 5432,\ndatabase \"freezzle\", schema \"public\".";
export declare function parseCatalogCliArgs(argv: readonly string[]): CatalogCliOptions;
export declare function resolveCatalogTarget(databaseUrl: string | undefined, options: {
    nodeEnv?: string;
    allowProduction: boolean;
}): CatalogTarget;
export declare function describeCatalogTarget(target: CatalogTarget): string;
