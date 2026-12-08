"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ListingCursorError = exports.LISTING_SORTS = void 0;
exports.emptyListingFilter = emptyListingFilter;
exports.canonicalFilterInput = canonicalFilterInput;
exports.fingerprintFilter = fingerprintFilter;
exports.buildCursorKeys = buildCursorKeys;
exports.encodeListingCursor = encodeListingCursor;
exports.decodeListingCursor = decodeListingCursor;
exports.buildKeysetWhere = buildKeysetWhere;
exports.buildOrderBy = buildOrderBy;
exports.buildSortPredicate = buildSortPredicate;
const node_crypto_1 = require("node:crypto");
function emptyListingFilter(visibilityScope = 'PUBLIC') {
    return {
        visibilityScope,
        q: null,
        categoryId: null,
        typeId: null,
        makeId: null,
        modelId: null,
        bodyTypeId: null,
        cityId: null,
        provinceId: null,
        freeZoneId: null,
        condition: null,
        transmission: [],
        fuelType: [],
        yearMin: null,
        yearMax: null,
        priceMin: null,
        priceMax: null,
        currency: null,
        negotiableOnly: false,
        hasPhotos: false,
        sellerId: null,
        statuses: [],
    };
}
exports.LISTING_SORTS = [
    'newest',
    'price_asc',
    'price_desc',
    'year_desc',
    'km_asc',
    'popular',
];
class ListingCursorError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'ListingCursorError';
    }
}
exports.ListingCursorError = ListingCursorError;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_VERSION = 1;
function canonicalFilterInput(filter) {
    return JSON.stringify([
        filter.visibilityScope,
        filter.q,
        filter.categoryId,
        filter.typeId,
        filter.makeId,
        filter.modelId,
        filter.bodyTypeId,
        filter.cityId,
        filter.provinceId,
        filter.freeZoneId,
        filter.condition,
        [...filter.transmission].sort(),
        [...filter.fuelType].sort(),
        filter.yearMin,
        filter.yearMax,
        filter.priceMin === null ? null : filter.priceMin.toString(),
        filter.priceMax === null ? null : filter.priceMax.toString(),
        filter.currency,
        filter.negotiableOnly ? 1 : 0,
        filter.hasPhotos ? 1 : 0,
        filter.sellerId,
        [...filter.statuses].sort(),
    ]);
}
function fingerprintFilter(filter) {
    return (0, node_crypto_1.createHash)('sha256').update(canonicalFilterInput(filter)).digest('base64url').slice(0, 22);
}
const CURSOR_KEY_TYPES = Object.freeze({
    newest: ['date', 'uuid'],
    price_asc: ['bigint', 'uuid'],
    price_desc: ['bigint', 'uuid'],
    year_desc: ['int', 'uuid'],
    km_asc: ['int', 'uuid'],
    popular: ['int', 'date', 'uuid'],
});
function buildCursorKeys(sort, listing) {
    switch (sort) {
        case 'newest':
            return [publishedAtOrThrow(listing.publishedAt).toISOString(), listing.id];
        case 'year_desc':
            return [listing.year, listing.id];
        case 'price_asc':
        case 'price_desc':
            if (listing.priceAtomicUnits === null) {
                throw new ListingCursorError('INVALID', 'Priced sorts require a price');
            }
            return [listing.priceAtomicUnits.toString(), listing.id];
        case 'km_asc':
            if (listing.mileageKm === null) {
                throw new ListingCursorError('INVALID', 'Mileage sort requires a mileage');
            }
            return [listing.mileageKm, listing.id];
        case 'popular':
            return [
                listing.viewsCount,
                publishedAtOrThrow(listing.publishedAt).toISOString(),
                listing.id,
            ];
        default:
            throw new ListingCursorError('INVALID', 'Unsupported sort');
    }
}
function encodeListingCursor(sort, filter, keys) {
    const envelope = {
        v: CURSOR_VERSION,
        s: sort,
        f: fingerprintFilter(filter),
        k: keys,
    };
    return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
}
function decodeListingCursor(raw, expected) {
    let envelope;
    try {
        const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed !== 'object')
            throw new Error('not an object');
        envelope = parsed;
    }
    catch {
        throw new ListingCursorError('INVALID', 'Cursor is not readable');
    }
    if (envelope.v !== CURSOR_VERSION || !Array.isArray(envelope.k)) {
        throw new ListingCursorError('INVALID', 'Cursor version is not supported');
    }
    if (!exports.LISTING_SORTS.includes(envelope.s)) {
        throw new ListingCursorError('INVALID', 'Cursor sort is not supported');
    }
    if (envelope.s !== expected.sort) {
        throw new ListingCursorError('SORT_MISMATCH', 'Cursor belongs to a different sort');
    }
    if (envelope.f !== fingerprintFilter(expected.filter)) {
        throw new ListingCursorError('FILTER_MISMATCH', 'Cursor belongs to a different filter set');
    }
    assertKeyShape(expected.sort, envelope.k);
    return envelope.k;
}
function buildKeysetWhere(sort, keys) {
    if (!keys)
        return null;
    assertKeyShape(sort, keys);
    switch (sort) {
        case 'newest': {
            const [publishedAt, id] = [new Date(keys[0]), keys[1]];
            return {
                OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
            };
        }
        case 'year_desc': {
            const [year, id] = keys;
            return { OR: [{ year: { lt: year } }, { year, id: { lt: id } }] };
        }
        case 'price_asc': {
            const [price, id] = [BigInt(keys[0]), keys[1]];
            return {
                OR: [{ priceAtomicUnits: { gt: price } }, { priceAtomicUnits: price, id: { gt: id } }],
            };
        }
        case 'price_desc': {
            const [price, id] = [BigInt(keys[0]), keys[1]];
            return {
                OR: [{ priceAtomicUnits: { lt: price } }, { priceAtomicUnits: price, id: { lt: id } }],
            };
        }
        case 'km_asc': {
            const [mileage, id] = keys;
            return { OR: [{ mileageKm: { gt: mileage } }, { mileageKm: mileage, id: { gt: id } }] };
        }
        case 'popular': {
            const [views, publishedAtRaw, id] = keys;
            const publishedAt = new Date(publishedAtRaw);
            return {
                OR: [
                    { viewsCount: { lt: views } },
                    {
                        viewsCount: views,
                        OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
                    },
                ],
            };
        }
        default:
            throw new ListingCursorError('INVALID', 'Unsupported sort');
    }
}
function buildOrderBy(sort) {
    switch (sort) {
        case 'newest':
            return [{ publishedAt: 'desc' }, { id: 'desc' }];
        case 'price_asc':
            return [{ priceAtomicUnits: 'asc' }, { id: 'asc' }];
        case 'price_desc':
            return [{ priceAtomicUnits: 'desc' }, { id: 'desc' }];
        case 'year_desc':
            return [{ year: 'desc' }, { id: 'desc' }];
        case 'km_asc':
            return [{ mileageKm: 'asc' }, { id: 'asc' }];
        case 'popular':
            return [{ viewsCount: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }];
        default:
            throw new ListingCursorError('INVALID', 'Unsupported sort');
    }
}
function buildSortPredicate(sort) {
    switch (sort) {
        case 'price_asc':
        case 'price_desc':
            return { priceAtomicUnits: { not: null } };
        case 'km_asc':
            return { mileageKm: { not: null } };
        default:
            return null;
    }
}
function publishedAtOrThrow(value) {
    if (!value) {
        throw new ListingCursorError('INVALID', 'Published listings always carry publishedAt');
    }
    return value;
}
function assertKeyShape(sort, keys) {
    const expected = CURSOR_KEY_TYPES[sort];
    if (!Array.isArray(keys) || keys.length !== expected.length) {
        throw new ListingCursorError('INVALID', 'Cursor key has the wrong shape');
    }
    expected.forEach((type, index) => {
        const key = keys[index];
        if (!isKeyOfType(key, type)) {
            throw new ListingCursorError('INVALID', 'Cursor key has the wrong type');
        }
    });
}
function isKeyOfType(key, type) {
    switch (type) {
        case 'uuid':
            return typeof key === 'string' && UUID_PATTERN.test(key);
        case 'date':
            return (typeof key === 'string' &&
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(key) &&
                !Number.isNaN(Date.parse(key)));
        case 'int':
            return typeof key === 'number' && Number.isInteger(key) && key >= 0;
        case 'bigint':
            return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key);
        default:
            return false;
    }
}
//# sourceMappingURL=listing-cursor.js.map