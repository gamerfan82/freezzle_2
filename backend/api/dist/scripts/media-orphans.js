"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const dotenv_1 = require("dotenv");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const configuration_1 = require("../config/configuration");
const listing_media_storage_service_1 = require("../marketplace/media/listing-media-storage.service");
(0, dotenv_1.config)({ path: (0, node_path_1.resolve)(__dirname, '..', '..', '.env'), quiet: true });
const ORPHAN_GRACE_MS = 60 * 60 * 1000;
function keyFor(root, absolutePath) {
    return absolutePath
        .slice(root.length + 1)
        .split(node_path_1.sep)
        .join('/');
}
function walk(root, directory, keys) {
    if (!(0, node_fs_1.existsSync)(directory))
        return;
    for (const entry of (0, node_fs_1.readdirSync)(directory, { withFileTypes: true })) {
        const absolutePath = (0, node_path_1.join)(directory, entry.name);
        if (entry.isDirectory()) {
            walk(root, absolutePath, keys);
        }
        else if (entry.isFile()) {
            keys.push(keyFor(root, absolutePath));
        }
    }
}
async function main() {
    const shouldDelete = process.argv.includes('--delete');
    const root = (0, configuration_1.resolveMediaStorageDir)(process.env.MEDIA_STORAGE_DIR);
    const prisma = new client_1.PrismaClient();
    try {
        console.log(`Storage root: ${root}`);
        const rows = await prisma.listingMedia.findMany({
            where: { storageKey: { not: null } },
            select: { id: true, storageKey: true },
        });
        const referenced = new Set(rows.map((row) => row.storageKey));
        const keys = [];
        walk(root, (0, node_path_1.join)(root, 'listings'), keys);
        const cutoff = Date.now() - ORPHAN_GRACE_MS;
        const orphanKeys = keys.filter((key) => {
            if (referenced.has(key))
                return false;
            try {
                return (0, node_fs_1.statSync)((0, node_path_1.join)(root, ...key.split('/'))).mtimeMs < cutoff;
            }
            catch {
                return false;
            }
        });
        const missingRows = rows.filter((row) => !(0, node_fs_1.existsSync)((0, node_path_1.join)(root, ...row.storageKey.split('/'))));
        console.log(`Files on disk: ${keys.length}`);
        console.log(`Orphan files older than 1h: ${orphanKeys.length}`);
        for (const key of orphanKeys)
            console.log(`  ${key}`);
        console.log(`Rows without a stored file: ${missingRows.length}`);
        for (const row of missingRows)
            console.log(`  ${row.id} -> ${row.storageKey}`);
        if (shouldDelete && orphanKeys.length > 0) {
            let deleted = 0;
            for (const key of orphanKeys) {
                if (!listing_media_storage_service_1.MEDIA_STORAGE_KEY_PATTERN.test(key)) {
                    console.warn(`  skipped (unsafe key): ${key}`);
                    continue;
                }
                const absolutePath = (0, node_path_1.resolve)(root, ...key.split('/'));
                if (!absolutePath.startsWith(root + node_path_1.sep)) {
                    console.warn(`  skipped (outside root): ${key}`);
                    continue;
                }
                try {
                    (0, node_fs_1.unlinkSync)(absolutePath);
                    deleted += 1;
                }
                catch (error) {
                    console.error(`  failed to delete ${key}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            console.log(`Deleted ${deleted} orphan file(s).`);
        }
        else if (orphanKeys.length > 0) {
            console.log('Nothing deleted. Re-run with --delete to remove the orphan files listed above.');
        }
        if (missingRows.length > 0) {
            console.log('Rows without files were left untouched: they need manual investigation.');
        }
    }
    finally {
        await prisma.$disconnect();
    }
}
void main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
//# sourceMappingURL=media-orphans.js.map