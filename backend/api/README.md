# Freezzle API

Backend service for the Freezzle marketplace (NestJS + PostgreSQL + Prisma).

**Phase 1 scope:** application foundation only — configuration, database connectivity,
health check, error envelope, Swagger. No authentication, no business entities, no domain
endpoints yet.

---

## 1. Prerequisites

| Tool                     | Version                                       |
| ------------------------ | --------------------------------------------- |
| Node.js                  | >= 20 (verified on 24.x)                      |
| npm                      | >= 10                                         |
| Docker + Docker Compose  | any recent version (for the local PostgreSQL) |
| PostgreSQL (alternative) | 16.x, if you run the database without Docker  |

---

## 2. Installation

```bash
cd apps/api
npm install
```

`npm install` runs `prisma generate` automatically (see `postinstall`).

---

## 3. Environment setup

```bash
cp .env.example .env
```

Variables (all validated at startup — the process refuses to boot with an invalid config):

| Variable                                                              | Required | Default                         | Purpose                                                                               |
| --------------------------------------------------------------------- | -------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                            | yes      | `development`                   | `development` \| `production` \| `test`                                               |
| `PORT`                                                                | yes      | `3001`                          | HTTP port                                                                             |
| `API_PREFIX`                                                          | no       | `api/v1`                        | Prefix for every controller route (health is excluded)                                |
| `DATABASE_URL`                                                        | yes      | —                               | Development PostgreSQL connection string, must start with `postgresql://`             |
| `TEST_DATABASE_URL`                                                   | no       | —                               | Dedicated integration-test database (`freezzle_test`); never the development database |
| `CORS_ORIGINS`                                                        | no       | empty                           | Comma-separated allowed origins; empty disables CORS                                  |
| `SWAGGER_ENABLED`                                                     | no       | `true` outside production       | Enables `/docs`                                                                       |
| `JWT_ACCESS_SECRET`                                                   | yes      | —                               | Access-token signing key, ≥ 32 chars, placeholders rejected                           |
| `JWT_ACCESS_TTL`                                                      | no       | `15m`                           | Access-token lifetime, 60s–24h (`s`/`m`/`h`)                                          |
| `JWT_ISSUER` / `JWT_AUDIENCE`                                         | no       | `freezzle-api` / `freezzle-web` | JWT claims                                                                            |
| `REFRESH_TTL_DAYS`                                                    | no       | `30`                            | Refresh-token and refresh-cookie lifetime (1–90 days)                                 |
| `REFRESH_COOKIE_NAME`                                                 | no       | `fz_refresh`                    | Cookie name (`[A-Za-z0-9_-]{1,32}`)                                                   |
| `COOKIE_SECURE`                                                       | no       | `true` in production            | `Secure` flag on the refresh cookie                                                   |
| `COOKIE_DOMAIN`                                                       | no       | host-only                       | Bare domain for cross-subdomain cookies                                               |
| `ARGON2_MEMORY_KIB`                                                   | no       | `19456`                         | Argon2id memory cost (8192–1048576)                                                   |
| `ARGON2_TIME_COST`                                                    | no       | `2`                             | Argon2id iterations (2–10)                                                            |
| `ARGON2_PARALLELISM`                                                  | no       | `1`                             | Argon2id parallelism (1–16)                                                           |
| `AUTH_MAX_ACTIVE_SESSIONS`                                            | no       | `10`                            | Concurrent sessions per user; `0` = unlimited                                         |
| `AUTH_THROTTLE_LOGIN_LIMIT` / `AUTH_THROTTLE_LOGIN_TTL_SECONDS`       | no       | `10` / `60`                     | Login attempts per IP per window                                                      |
| `AUTH_THROTTLE_REGISTER_LIMIT` / `AUTH_THROTTLE_REGISTER_TTL_SECONDS` | no       | `5` / `300`                     | Registrations per IP per window                                                       |
| `AUTH_THROTTLE_REFRESH_LIMIT` / `AUTH_THROTTLE_REFRESH_TTL_SECONDS`   | no       | `60` / `60`                     | Refresh calls per IP per window                                                       |

`.env` is git-ignored. Never commit real credentials.

> **Precedence note:** variables already exported in your shell/supervisor win over `.env`
> (standard `@nestjs/config` behaviour). A machine that exports `PORT=0` will therefore fail
> validation with a clear message — unset it or pass `PORT=3001` explicitly.

---

## 4. Starting PostgreSQL

With Docker (recommended):

```bash
npm run db:up      # docker compose up -d
npm run db:logs    # follow logs
npm run db:down    # stop (data is kept in the freezzle-postgres-data volume)
```

Two databases are required:

| Database        | Purpose           | Created by                                                 |
| --------------- | ----------------- | ---------------------------------------------------------- |
| `freezzle`      | development       | `POSTGRES_DB` on first start                               |
| `freezzle_test` | integration tests | `docker/initdb/01-create-test-database.sql` on first start |

> Init scripts only run while the data volume is empty. If the volume already exists
> from an earlier phase, create the test database once with:
> `docker compose exec postgres createdb -U freezzle freezzle_test`

The service is `postgres:16-alpine`, exposed on `POSTGRES_PORT` (default `5432`), with a
`pg_isready` health check and `restart: unless-stopped`.

Without Docker, point `DATABASE_URL` at any PostgreSQL 16 instance and create the database
and user named in your connection string.

---

## 5. Prisma commands

```bash
npm run prisma:generate   # regenerate the client (no DB access needed)
npm run prisma:validate   # validate prisma/schema.prisma
npm run prisma:format     # format the schema

npx prisma migrate dev --name <name>   # Phase 2+: create/apply migrations
npx prisma migrate deploy              # production migration apply
npx prisma studio                      # inspect data
```

The identity schema (`User`, `Session` + three enums) ships with one committed migration:

```
prisma/migrations/20261113130000_init_identity/migration.sql
```

Apply it to the development database with `npm run db:migrate` (Prisma creates a shadow
and a new migration when the schema changes) and to the test database with:

```bash
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
```

The same SQL is what CI should deploy — migrations are never generated with `db push`.

---

## 6. Development server

```bash
npm run start:dev     # watch mode (http://localhost:3001)
npm run start         # single run
npm run start:prod    # run the compiled dist/main.js
```

Health, docs and API are separate paths:

- Health: `http://localhost:3001/health`
- Swagger UI: `http://localhost:3001/docs`
- OpenAPI JSON: `http://localhost:3001/docs/json`
- Versioned API: `http://localhost:3001/api/v1/*` (no endpoints in Phase 1)

---

## 7. Tests

```bash
npm run lint          # ESLint
npm run format:check  # Prettier check
npm run test          # unit tests (src/**/*.spec.ts)
npm run test:cov      # unit tests with coverage
npm run test:e2e      # e2e tests (test/**/*.e2e-spec.ts)
```

Unit tests need no database. E2E suites boot the real application and therefore use the
dedicated test database: `test/env.setup.ts` points `DATABASE_URL` at `TEST_DATABASE_URL`
and refuses to run unless its name ends with `_test`.

```bash
npm run test:int      # SessionService integration tests (freezzle_test)
```

---

## 7a. Rate limiting, pagination and deployment assumptions

**Rate limiting.** `POST /auth/login`, `POST /auth/register` and `POST /auth/refresh` are
throttled per client IP and per endpoint with `@nestjs/throttler`; exceeding a limit returns
`429`. Limits and windows come from the `AUTH_THROTTLE_*` variables. The throttler key is
derived from the IP and route only — never from the submitted email — so a throttled
response reveals nothing about whether an account exists.

- **Storage is in-memory.** It is correct for a single API instance only. Running more than
  one instance (or a serverless/multi-process deployment) multiplies the effective limit and
  requires a shared store such as Redis. That dependency is intentionally not added yet.
- **`X-Forwarded-For` is not trusted.** `req.ip` is the socket peer address; proxy headers are
  ignored so a client cannot spoof its bucket. Behind a reverse proxy every request would
  share the proxy's address, so a trusted-proxy hop must be configured deliberately
  (`trust proxy`) before relying on per-client limits in production.

**Session pagination.** `GET /auth/sessions` returns
`{ items: SessionResponseDto[], nextCursor: string | null }`, ordered by
`createdAt DESC, id DESC`. `limit` defaults to 20 (max 100); pass `nextCursor` back as
`cursor` and stop when it is `null`. Invalid `limit` or `cursor` values return `400`, and a
cursor never lets one user read another user's sessions.

To verify the real database connection, start PostgreSQL and run:

```bash
curl -i http://localhost:3001/health
```

`200` + `"database": {"status": "up"}` means the connection works; `503` + `"down"` means it
does not. If PostgreSQL is unreachable at boot the process exits (fail fast); a database that
disappears after startup is reported as `503` by the health endpoint.

---

## 7b. Admin moderation (P3-06)

Administrators are ordinary users whose database role is `ADMIN`. Registration always
creates `USER`, and there is deliberately no bootstrap or promotion endpoint: a public
promotion route would be a permanent privilege-escalation risk. Provision the first
administrator locally, then sign in normally — the role is read from the database on every
request, so an existing access token is enough.

With `psql` (never run this against a database you do not own):

```sql
-- 1. Register the account through POST /api/v1/auth/register first.
-- 2. Promote exactly one known account; scope by id, not by a pattern.
UPDATE "User" SET "role" = 'ADMIN', "updatedAt" = now() WHERE "id" = '<user-id>';

-- Verify.
SELECT "id", "email", "role" FROM "User" WHERE "role" = 'ADMIN';
```

Or open `npx prisma studio`, select the row in `User`, set `role` to `ADMIN` and save.
Demote the same way (`role = 'USER'`); role changes take effect on the next request. Do not
use `db push`, seed scripts or SQL that updates every row.

Admin routes (all `ADMIN` only, bearer auth, under `/api/v1`):

| Method | Path                            | Purpose                                                         |
| ------ | ------------------------------- | --------------------------------------------------------------- |
| `GET`  | `/admin/listings`               | Moderation queue (`status`, `cursor`, `limit`)                  |
| `GET`  | `/admin/listings/:id`           | Listing detail with media and the latest 20 actions             |
| `POST` | `/admin/listings/:id/approve`   | Publish a submitted listing                                     |
| `POST` | `/admin/listings/:id/reject`    | Reject with a required 1–1000 character reason                  |
| `POST` | `/admin/media/:mediaId/approve` | Approve an image                                                |
| `POST` | `/admin/media/:mediaId/reject`  | Reject an image (optional reason)                               |
| `GET`  | `/admin/media/:mediaId/file`    | Stream any non-purged image, `Cache-Control: private, no-store` |

The queue defaults to `PENDING_REVIEW` and also accepts `REJECTED`, `PUBLISHED`,
`SUSPENDED` and `ARCHIVED`, ordered by `updatedAt DESC, id DESC` (no submission timestamp
is persisted, so `updatedAt` is the ordering key). A cursor is bound to the status it was
issued for; reusing it with another status returns `400 FILTER_MISMATCH`.

Sellers see `rejection: { reason, rejectedAt }` on their own listings and nothing about the
moderator. Public listing responses never contain rejection or moderation data. The full
history stays in `ModerationAction`.

### Content-approval timestamp semantics

`Listing.contentUpdatedAt` changes only on a real change to publicly approved seller
content: a content edit (title, description, price, taxonomy, attributes), a primary-image
switch, or adding/removing an image on a listing that is not `PUBLISHED`. Media moderation
is never a content edit: `reviewMedia` never bumps `contentUpdatedAt`, so approving or
rejecting a secondary image cannot break renewal with `CONTENT_NOT_APPROVED`. Approving a
pending secondary image on a published listing makes that image publicly visible
immediately, without invalidating the seller-authored content approval. Rejecting the
primary image of a `PUBLISHED` listing is a public content change — the listing returns to
`PENDING_REVIEW` and `contentUpdatedAt` is bumped, which invalidates the approval.

Pending images are never public, so on a `PUBLISHED` listing they are maintenance rather
than a content change: uploading a secondary image or deleting a pending, non-primary one
leaves the listing `PUBLISHED` and advances neither `contentUpdatedAt` nor
`contentApprovedAt`. That keeps an otherwise eligible listing renewable. Switching the hero
image is still a content change: the same transaction moves the listing to `PENDING_REVIEW`
and bumps `contentUpdatedAt`.

### Media review on a rejected listing

A rejected listing stays visible to moderators in the `REJECTED` queue, and its images can
be moderated while it is `REJECTED` so the seller can supply a replacement without first
resubmitting unreviewed content. The listing keeps its status and rejection reason, and no
content timestamp changes. Only an image that is still `PENDING` can be decided there:
an `APPROVED` or `REJECTED` row is not re-judged in place, so after a replacement is
rejected the seller uploads another one and that new `PENDING` row is reviewed. Nothing is
automatic — the seller still sets the approved replacement as primary and explicitly
resubmits, which moves the listing to `PENDING_REVIEW`. `SUSPENDED`, `SOLD` and `ARCHIVED`
listings remain non-reviewable.

---

## 7c. Catalog bootstrap (P4-04.6)

The initial marketplace catalog (1 category, 3 makes, 16 models, 8 body types,
31 provinces, 1,459 cities) lives in `data/catalog/` and is imported by an
explicit, additive command. It never runs at application startup and never
downloads data.

```bash
npm run build                    # the CLI runs the compiled file
npm run catalog:dry-run           # validate + report planned inserts, unchanged rows, conflicts
npm run catalog:import -- --yes   # insert the dataset in one transaction
```

A real import requires `--yes`; without it the command fails before opening a
database connection. Unknown, malformed, duplicated or contradictory arguments
(including `--dry-run` with `--yes`) are rejected with the usage block and a
non-zero exit code.

Rows are matched by natural key (slug, make+slug, province+slug). Missing rows
are inserted, identical rows are reported as unchanged, and a differing row
aborts the run with a per-field report before anything is written. The importer
never updates, deletes or deactivates rows, so unrelated catalog entries and
listing references are untouched. `npm run catalog:dry-run` exits non-zero when
conflicts exist.

**Target.** The target is the effective `DATABASE_URL` from `apps/api/.env`; an
exported shell `DATABASE_URL` overrides it. Both commands only accept
`localhost`, `127.0.0.1` or `::1` on port 5432, database `freezzle`, schema
`public`. Remote hosts, other ports, other databases (including
`freezzle_test`), other schemas and malformed URLs are refused, and the resolved
target is printed without credentials before the client is constructed.
`NODE_ENV=production` is refused unless `--allow-production` is passed (the
target allow-list still applies); `NODE_ENV=test` is always refused.

The import commits and has **no automatic undo command**; reversing it means
removing the inserted rows by slug manually. It performs no migration — the
schema must already be migrated — and nothing is seeded on application startup.

See `data/catalog/README.md` for provenance, the frozen city-slug policy and the
Gregorian model-year contract.

---

## 8. Production build

```bash
npm run build         # compiles to dist/
npm run start:prod
```

Docker image:

```bash
docker build -t freezzle-api .
docker run --env-file .env -p 3001:3001 freezzle-api
```

---

## 9. Health check contract

`GET /health` — registered **outside** the API prefix.

```json
{
  "status": "ok",
  "timestamp": "2026-11-13T12:00:00.000Z",
  "uptimeSeconds": 12.34,
  "version": "0.1.0",
  "environment": "development",
  "database": { "status": "up", "latencyMs": 1.42 }
}
```

- `200` when the application and the database are healthy.
- `503` when the database probe fails (`status: "error"`, `database.status: "down"`).
- The database error text is included only outside production; credentials are never returned.

---

## 10. Structure

```
apps/api/
  prisma/schema.prisma          datasource + generator only (models arrive in Phase 2)
  src/
    main.ts                     bootstrap: prefix, validation, filters, CORS, Swagger
    app.module.ts               root module
    config/                     env validation, typed settings, version resolution
    common/
      filters/                  global exception filter (consistent error envelope)
      interceptors/             request logging
      middleware/               x-request-id propagation
    database/                   PrismaService + PrismaModule (global)
    health/                     controller, service, DTOs
  test/                         e2e specs + test env bootstrap
  Dockerfile
  docker-compose.yml
```

---

## 11. Conventions

- Global prefix `/api/v1`; `health` (and Swagger) stay unprefixed.
- Every request gets an `x-request-id` (incoming header is reused, otherwise a UUID).
- Errors always use: `{ statusCode, error, message, path, method, timestamp, requestId? }`.
- Validation: `whitelist`, `forbidNonWhitelisted`, `transform` — unknown fields are rejected.
- Configuration is read through `AppConfigService`, never through raw `process.env` in feature code.
