-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'SUSPENDED', 'SOLD', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ArchiveReason" AS ENUM ('SELLER', 'ADMIN', 'AUTO_EXPIRED');

-- CreateEnum
CREATE TYPE "ListingCondition" AS ENUM ('NEW', 'USED');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('IRR', 'TOMAN', 'USD', 'AED');

-- CreateEnum
CREATE TYPE "Transmission" AS ENUM ('MANUAL', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'CNG', 'LPG');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SellerKind" AS ENUM ('INDIVIDUAL', 'DEALER');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('SPAM', 'FRAUD', 'PROHIBITED', 'WRONG_CATEGORY', 'DUPLICATE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "AttributeDataType" AS ENUM ('STRING', 'NUMBER', 'BOOLEAN', 'ENUM');

-- CreateEnum
CREATE TYPE "ModerationActionType" AS ENUM ('APPROVE', 'REJECT', 'SUSPEND', 'RESTORE', 'ARCHIVE', 'UNARCHIVE', 'MARK_SOLD', 'APPROVE_MEDIA', 'REJECT_MEDIA');

-- CreateTable
CREATE TABLE "VehicleCategory" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleType" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleMake" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleMake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleModel" (
    "id" UUID NOT NULL,
    "makeId" UUID NOT NULL,
    "categoryId" UUID,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleBodyType" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "categoryId" UUID,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleBodyType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Province" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,

    CONSTRAINT "Province_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "City" (
    "id" UUID NOT NULL,
    "provinceId" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "City_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FreeZone" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FreeZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleAttributeDefinition" (
    "id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "dataType" "AttributeDataType" NOT NULL,
    "unit" VARCHAR(20),
    "categoryId" UUID,
    "isFilterable" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleAttributeDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleAttributeOption" (
    "id" UUID NOT NULL,
    "attributeId" UUID NOT NULL,
    "value" VARCHAR(60) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "VehicleAttributeOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "searchTitle" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "condition" "ListingCondition" NOT NULL,
    "categoryId" UUID NOT NULL,
    "typeId" UUID,
    "makeId" UUID NOT NULL,
    "modelId" UUID NOT NULL,
    "bodyTypeId" UUID,
    "year" SMALLINT NOT NULL,
    "mileageKm" INTEGER,
    "transmission" "Transmission",
    "fuelType" "FuelType",
    "color" VARCHAR(40),
    "priceAtomicUnits" BIGINT,
    "priceCurrency" "Currency" NOT NULL,
    "priceNegotiable" BOOLEAN NOT NULL DEFAULT false,
    "cityId" UUID,
    "freeZoneId" UUID,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "viewsCount" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "soldAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "archiveReason" "ArchiveReason",
    "contentUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentApprovedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingMedia" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "storageKey" VARCHAR(300),
    "mimeType" VARCHAR(80) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING',
    "uploadedAt" TIMESTAMP(3),
    "purgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Favorite" (
    "userId" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("userId","listingId")
);

-- CreateTable
CREATE TABLE "SellerProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "displayName" VARCHAR(120) NOT NULL,
    "bio" VARCHAR(600),
    "kind" "SellerKind" NOT NULL DEFAULT 'INDIVIDUAL',
    "phone" VARCHAR(20),
    "showPhone" BOOLEAN NOT NULL DEFAULT false,
    "cityId" UUID,
    "avatarKey" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingReport" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "details" VARCHAR(1000),
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMP(3),
    "resolvedByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationAction" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "adminUserId" UUID NOT NULL,
    "action" "ModerationActionType" NOT NULL,
    "fromStatus" "ListingStatus",
    "toStatus" "ListingStatus",
    "mediaId" UUID,
    "reportId" UUID,
    "reason" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModerationAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingDailyStat" (
    "listingId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ListingDailyStat_pkey" PRIMARY KEY ("listingId","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehicleCategory_slug_key" ON "VehicleCategory"("slug");

-- CreateIndex
CREATE INDEX "VehicleCategory_isActive_sortOrder_idx" ON "VehicleCategory"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "VehicleType_categoryId_isActive_sortOrder_idx" ON "VehicleType"("categoryId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleType_categoryId_slug_key" ON "VehicleType"("categoryId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleMake_slug_key" ON "VehicleMake"("slug");

-- CreateIndex
CREATE INDEX "VehicleMake_isActive_name_idx" ON "VehicleMake"("isActive", "name");

-- CreateIndex
CREATE INDEX "VehicleModel_makeId_isActive_name_idx" ON "VehicleModel"("makeId", "isActive", "name");

-- CreateIndex
CREATE INDEX "VehicleModel_categoryId_idx" ON "VehicleModel"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleModel_makeId_slug_key" ON "VehicleModel"("makeId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleBodyType_slug_key" ON "VehicleBodyType"("slug");

-- CreateIndex
CREATE INDEX "VehicleBodyType_categoryId_isActive_sortOrder_idx" ON "VehicleBodyType"("categoryId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Province_slug_key" ON "Province"("slug");

-- CreateIndex
CREATE INDEX "City_provinceId_isActive_name_idx" ON "City"("provinceId", "isActive", "name");

-- CreateIndex
CREATE UNIQUE INDEX "City_provinceId_slug_key" ON "City"("provinceId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "FreeZone_slug_key" ON "FreeZone"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleAttributeDefinition_key_key" ON "VehicleAttributeDefinition"("key");

-- CreateIndex
CREATE INDEX "VehicleAttributeDefinition_categoryId_isActive_sortOrder_idx" ON "VehicleAttributeDefinition"("categoryId", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "VehicleAttributeOption_attributeId_sortOrder_idx" ON "VehicleAttributeOption"("attributeId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleAttributeOption_attributeId_value_key" ON "VehicleAttributeOption"("attributeId", "value");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_slug_key" ON "Listing"("slug");

-- CreateIndex
CREATE INDEX "Listing_status_publishedAt_id_idx" ON "Listing"("status", "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Listing_status_categoryId_publishedAt_id_idx" ON "Listing"("status", "categoryId", "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Listing_status_makeId_modelId_year_idx" ON "Listing"("status", "makeId", "modelId", "year");

-- CreateIndex
CREATE INDEX "Listing_status_cityId_publishedAt_id_idx" ON "Listing"("status", "cityId", "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Listing_status_priceAtomicUnits_id_idx" ON "Listing"("status", "priceAtomicUnits", "id");

-- CreateIndex
CREATE INDEX "Listing_status_mileageKm_id_idx" ON "Listing"("status", "mileageKm", "id");

-- CreateIndex
CREATE INDEX "Listing_status_year_id_idx" ON "Listing"("status", "year" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Listing_status_viewsCount_publishedAt_id_idx" ON "Listing"("status", "viewsCount" DESC, "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Listing_status_expiresAt_idx" ON "Listing"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Listing_sellerId_status_updatedAt_idx" ON "Listing"("sellerId", "status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "Listing_categoryId_idx" ON "Listing"("categoryId");

-- CreateIndex
CREATE INDEX "Listing_typeId_idx" ON "Listing"("typeId");

-- CreateIndex
CREATE INDEX "Listing_modelId_idx" ON "Listing"("modelId");

-- CreateIndex
CREATE INDEX "Listing_bodyTypeId_idx" ON "Listing"("bodyTypeId");

-- CreateIndex
CREATE INDEX "Listing_cityId_idx" ON "Listing"("cityId");

-- CreateIndex
CREATE INDEX "Listing_freeZoneId_idx" ON "Listing"("freeZoneId");

-- CreateIndex
CREATE INDEX "Listing_expiresAt_idx" ON "Listing"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListingMedia_storageKey_key" ON "ListingMedia"("storageKey");

-- CreateIndex
CREATE INDEX "ListingMedia_listingId_sortOrder_idx" ON "ListingMedia"("listingId", "sortOrder");

-- CreateIndex
CREATE INDEX "ListingMedia_status_uploadedAt_idx" ON "ListingMedia"("status", "uploadedAt");

-- CreateIndex
CREATE INDEX "ListingMedia_status_createdAt_idx" ON "ListingMedia"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Favorite_listingId_idx" ON "Favorite"("listingId");

-- CreateIndex
CREATE INDEX "Favorite_userId_createdAt_idx" ON "Favorite"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "SellerProfile_userId_key" ON "SellerProfile"("userId");

-- CreateIndex
CREATE INDEX "SellerProfile_kind_idx" ON "SellerProfile"("kind");

-- CreateIndex
CREATE INDEX "SellerProfile_cityId_idx" ON "SellerProfile"("cityId");

-- CreateIndex
CREATE INDEX "ListingReport_status_createdAt_idx" ON "ListingReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ListingReport_listingId_idx" ON "ListingReport"("listingId");

-- CreateIndex
CREATE INDEX "ListingReport_reporterId_createdAt_idx" ON "ListingReport"("reporterId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ModerationAction_listingId_createdAt_idx" ON "ModerationAction"("listingId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ModerationAction_adminUserId_createdAt_idx" ON "ModerationAction"("adminUserId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ModerationAction_action_createdAt_idx" ON "ModerationAction"("action", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ListingDailyStat_day_idx" ON "ListingDailyStat"("day");

-- AddForeignKey
ALTER TABLE "VehicleType" ADD CONSTRAINT "VehicleType_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleModel" ADD CONSTRAINT "VehicleModel_makeId_fkey" FOREIGN KEY ("makeId") REFERENCES "VehicleMake"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleModel" ADD CONSTRAINT "VehicleModel_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleBodyType" ADD CONSTRAINT "VehicleBodyType_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "City" ADD CONSTRAINT "City_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleAttributeDefinition" ADD CONSTRAINT "VehicleAttributeDefinition_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleAttributeOption" ADD CONSTRAINT "VehicleAttributeOption_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "VehicleAttributeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "VehicleType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_makeId_fkey" FOREIGN KEY ("makeId") REFERENCES "VehicleMake"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "VehicleModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_bodyTypeId_fkey" FOREIGN KEY ("bodyTypeId") REFERENCES "VehicleBodyType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_freeZoneId_fkey" FOREIGN KEY ("freeZoneId") REFERENCES "FreeZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingMedia" ADD CONSTRAINT "ListingMedia_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerProfile" ADD CONSTRAINT "SellerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerProfile" ADD CONSTRAINT "SellerProfile_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingReport" ADD CONSTRAINT "ListingReport_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingReport" ADD CONSTRAINT "ListingReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingReport" ADD CONSTRAINT "ListingReport_resolvedByAdminId_fkey" FOREIGN KEY ("resolvedByAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "ListingMedia"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ListingReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingDailyStat" ADD CONSTRAINT "ListingDailyStat_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Constraints and indexes Prisma cannot express (P3-02).
-- ---------------------------------------------------------------------------

-- Persian search: trigram similarity. The index is on the plain column, which
-- is exactly what `"searchTitle" ILIKE '%' || $1 || '%'` uses, so the query is
-- index-compatible (no function wrapper on either side).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Listing_searchTitle_trgm_idx" ON "Listing" USING GIN ("searchTitle" gin_trgm_ops);

-- A listing has at most one primary image. A plain UNIQUE("listingId","isPrimary")
-- would be wrong: it would also forbid a second non-primary row.
CREATE UNIQUE INDEX "ListingMedia_one_primary_per_listing"
  ON "ListingMedia" ("listingId") WHERE "isPrimary" = true;

-- One open report per reporter per listing.
CREATE UNIQUE INDEX "ListingReport_one_open_per_reporter"
  ON "ListingReport" ("listingId", "reporterId") WHERE status IN ('OPEN', 'UNDER_REVIEW');

-- `attributes` is a JSON object keyed by attribute definition key, never an array.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_attributes_is_object"
  CHECK (jsonb_typeof("attributes") = 'object');

-- Published listings must always carry a bounded lifetime: no path may publish
-- a listing with a missing or non-positive expiry window.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_published_requires_expiry"
  CHECK (
    status <> 'PUBLISHED' OR (
      "publishedAt" IS NOT NULL
      AND "expiresAt" IS NOT NULL
      AND "expiresAt" > "publishedAt"
      AND "deletedAt" IS NULL
    )
  );

-- Only an auto-expired listing carries that archive reason.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_archive_reason_matches_status"
  CHECK (status = 'ARCHIVED' OR "archiveReason" IS NULL);

-- Non-negative, whole-unit money and mileage.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_price_atomic_units_non_negative"
  CHECK ("priceAtomicUnits" IS NULL OR "priceAtomicUnits" >= 0);
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_mileage_km_non_negative"
  CHECK ("mileageKm" IS NULL OR "mileageKm" >= 0);
