"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const dotenv_1 = require("dotenv");
const node_path_1 = require("node:path");
const catalog_cli_1 = require("../catalog/catalog-cli");
const catalog_import_1 = require("../catalog/catalog-import");
const catalog_dataset_1 = require("../catalog/catalog.dataset");
(0, dotenv_1.config)({ path: (0, node_path_1.resolve)(__dirname, '..', '..', '.env'), quiet: true });
const ENTITY_LABELS = {
    category: 'categories',
    bodyType: 'body types',
    make: 'makes',
    model: 'models',
    province: 'provinces',
    city: 'cities',
};
async function main() {
    const options = readOptions();
    if (!options)
        return;
    const target = readTarget(options);
    if (!target)
        return;
    const dataset = (0, catalog_dataset_1.loadCatalogDataset)();
    console.log(`Dataset:  ${dataset.manifest.datasetVersion}`);
    console.log(`Source:   ${dataset.manifest.sources.sci.filename}`);
    console.log(`Checksum: sha256 ${dataset.manifest.sources.sci.sha256}`);
    console.log(`Target:   ${(0, catalog_cli_1.describeCatalogTarget)(target)}`);
    console.log(`Mode:     ${options.mode === 'dry-run' ? 'dry run (no writes)' : 'import (committed, confirmed with --yes)'}`);
    const prisma = new client_1.PrismaClient();
    try {
        const result = await (0, catalog_import_1.bootstrapCatalog)(prisma, dataset, {
            dryRun: options.mode === 'dry-run',
        });
        printResult(result);
        if (result.conflicts.length > 0) {
            process.exitCode = 1;
            return;
        }
        if (options.mode === 'import') {
            console.log('\nImport complete: dataset rows are present and unchanged.');
        }
    }
    finally {
        await prisma.$disconnect();
    }
}
function readOptions() {
    try {
        return (0, catalog_cli_1.parseCatalogCliArgs)(process.argv.slice(2));
    }
    catch (error) {
        if (error instanceof catalog_cli_1.CatalogCliUsageError) {
            console.error(`Catalog CLI error: ${error.message}`);
            console.error('');
            console.error(catalog_cli_1.CATALOG_CLI_USAGE);
            process.exitCode = 1;
            return null;
        }
        throw error;
    }
}
function readTarget(options) {
    try {
        return (0, catalog_cli_1.resolveCatalogTarget)(process.env.DATABASE_URL, {
            nodeEnv: process.env.NODE_ENV,
            allowProduction: options.allowProduction,
        });
    }
    catch (error) {
        if (error instanceof catalog_cli_1.CatalogTargetPolicyError) {
            console.error(`Catalog CLI refused this run: ${error.message}`);
            console.error('Nothing was written and no database connection was opened.');
            process.exitCode = 1;
            return null;
        }
        throw error;
    }
}
function printResult(result) {
    console.log('');
    console.log(`${result.dryRun ? 'Planned inserts' : 'Inserted'} / unchanged:`);
    for (const entity of catalog_import_1.CATALOG_ENTITIES) {
        const counts = result.counts[entity];
        console.log(`  ${ENTITY_LABELS[entity].padEnd(11)} ${String(counts.inserted).padStart(5)} / ${String(counts.unchanged).padStart(5)}`);
    }
    if (result.conflicts.length === 0)
        return;
    console.log('');
    console.log(`Conflicts: ${result.conflicts.length} existing record(s) differ from the dataset`);
    for (const conflict of result.conflicts) {
        console.log(`  ${conflict.entity} ${conflict.key}`);
        for (const field of conflict.fields) {
            console.log(`    ${field.field}: dataset=${JSON.stringify(field.expected)} database=${JSON.stringify(field.actual)}`);
        }
    }
    console.log('');
    if (result.dryRun) {
        console.log('Resolve every conflict before running the import; nothing was written.');
    }
}
void main().catch((error) => {
    if (error instanceof catalog_import_1.CatalogImportConflictError) {
        console.error(error.message);
    }
    else if (error instanceof catalog_import_1.CatalogImportRaceError) {
        console.error(error.message);
    }
    else if (error instanceof catalog_dataset_1.CatalogDatasetError) {
        console.error(error.message);
    }
    else {
        console.error(error instanceof Error ? error.message : error);
    }
    process.exitCode = 1;
});
//# sourceMappingURL=catalog-bootstrap.js.map