# Marketplace catalog dataset (P4-04.6)

This directory is the single source of truth for the initial Freezzle catalog.
`manifest.json` records the dataset version, provenance, approved scope and
expected counts; the other files are the data the bootstrap importer inserts.
Nothing here runs at application startup and nothing downloads at runtime.

| File              | Contents                                               |
| ----------------- | ------------------------------------------------------ |
| `manifest.json`   | Version, provenance, scope, counts, semantics          |
| `categories.json` | One category: `passenger-car` (`خودروی سواری`)         |
| `makes.json`      | 3 makes with their 16 models, English names and notes  |
| `body-types.json` | 8 body types, each scoped to `passenger-car`           |
| `provinces.json`  | 31 provinces with their official SCI province code     |
| `cities.json`     | 1,459 cities with official city codes and frozen slugs |

## Provenance

- Source: the official SCI publication
  «فهرست تقسیمات کشوری سال 1404 (بازنگری‌شده)»
  <https://www.amar.org.ir/statistical-information/statid/58207>
- File: `geo1404_noF_adddressFinal_v2-14050311-14050614125349.xlsx`
- SHA-256: `e58107e6d478366f98042c3f25b2f27032363976f0ce25dab91fc55ea03ad1df`
  (6,056,514 bytes), retrieved 2026-11-18.
- The workbook contains 105,474 data rows: 31 provinces, 484 counties,
  1,193 districts, 2,777 rural districts, 99,317 villages and 1,672 `Coderec=5`
  records.
- `Coderec=5` is **not** a city count. 213 of those rows are urban zones
  (191 with a spaced numeric suffix, 20 with an unspaced numeric suffix such as
  `شیراز6`, and 2 named zones: `مشهد ثامن` and `یزد_منطقه تاريخي`).
  Removing them leaves the 1,459 actual cities imported here. All 31 provincial
  city totals reconcile with this set, and the city-code set matches the
  independent Hameds mirror exactly.
- Transliteration: GeoNames `IR` alternate names with GeoNames admin1 codes
  (<https://download.geonames.org/export/dump/IR.zip>, retrieved 2026-11-18).

## City slug policy (frozen)

1. Persian/Arabic characters are normalized for matching only; the imported
   display name is the intended Persian spelling (the exact workbook spelling is
   kept in `sourceName` whenever it differs).
2. A GeoNames transliteration is used only on a confident province + normalized
   name match. 1,206 cities qualify.
3. Everything else uses `city-<official 4-digit code>`: 253 cities.
4. Every member of a duplicate-name collision group inside a province gets the
   official code appended. There are 3 groups and 6 suffixed slugs
   (`galugah-1157/2390`, `kashkuyeh-1008/2319`, `aliabad-1012/2953`).
5. One approved exception exists: city code `1120` (Gilan) uses
   `bandar-anzali`, not the GeoNames `bandar-e-anzali`.

Slugs are permanent: a later display-name correction must not recompute them.
Every slug matches `^[a-z0-9]+(?:-[a-z0-9]+)*$`, is at most 60 characters and is
unique within its province.

## Year field

The dataset documents one Gregorian model-year field; no schema or backend
validation change accompanies it.

- Label: `سال مدل (میلادی)`
- Helper: `سال مدلِ اعلام‌شده توسط سازنده؛ نه سال اولین ثبت و نه لزوماً سال تولید.`
- Recommended frontend range: 1950–2027.
- Backend range stays 1300–2100; no calendar selector, no second year field.

## Body types

All eight types belong to `passenger-car`: `sedan`, `hatchback`, `suv`,
`crossover`, `coupe`, `convertible`, `wagon`, `mpv` (sort order 10–80).

- SUV: body-on-frame construction or explicit low-range/off-road hardware.
- Crossover: car-based unibody utility vehicle. Prefer crossover when the
  SUV/crossover evidence is ambiguous.
- MPV: a purpose-designed one-box family vehicle, not simply a tall hatchback.
- Low-volume body types are not forced into sedan or hatchback.

## Importing

The importer is additive and idempotent. It matches rows by natural key, inserts
missing rows, treats an exact match as unchanged, and refuses the whole run with
a per-field report if an existing row differs. It never updates, deletes or
deactivates anything.

```bash
cd apps/api
npm run build                      # the CLI runs the compiled file

npm run catalog:dry-run            # validate + report; writes nothing
npm run catalog:import -- --yes    # insert the dataset (one transaction)
```

A real import always requires `--yes`; without it the command fails before a
database client is created. Any other argument (`--dryrun`, `--dry_run`,
`--dry-run=true`, an unknown flag, a duplicate flag, or `--dry-run` together
with `--yes`) is rejected with the usage block and a non-zero exit code.

### Target restriction

The target is the effective `DATABASE_URL`, resolved after `apps/api/.env` is
loaded. **An exported shell `DATABASE_URL` overrides the value in `.env`.** Both
dry-run and import are restricted to the local development database:

- host `localhost`, `127.0.0.1` or `::1`
- port `5432` (an omitted port resolves to the same default)
- database name exactly `freezzle`
- schema exactly `public` (the default when `?schema=` is absent)

Remote hosts, other ports, other database names (including `freezzle_test`),
other schemas and malformed URLs are refused. `NODE_ENV=production` is refused
unless `--allow-production` is passed (the target allow-list still applies), and
`NODE_ENV=test` is always refused. The resolved host, port, database, schema and
mode are printed before the client is constructed; credentials are never
printed.

### Operational notes

- The import **commits**. There is no automatic undo command and no
  deactivation; undoing it means removing the inserted rows by slug manually.
- This command performs **no migration**. The schema must already be migrated
  (`npm run db:migrate:deploy` or the existing `db:migrate` workflow).
- Nothing is seeded on application startup; the CLI is the only entry point.
- `catalog:dry-run` exits non-zero when conflicts exist, so it works as a
  pre-flight check. `catalog:import` aborts without writing when any conflict is
  found.

## Regenerating (only with owner approval)

Regeneration is not part of the import. If the source workbook or the slug
policy is ever revised, produce the files again with the recorded methodology,
update `manifest.json` (version, hashes, counts) and the expected counts in
`src/catalog/catalog.scope.ts`, then run the tests. Never recompute slugs for
rows already imported.
