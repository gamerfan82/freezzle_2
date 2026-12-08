-- AlterTable
ALTER TABLE "Listing" ADD COLUMN     "rejectionReason" VARCHAR(1000),
ADD COLUMN     "rejectionReasonAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Listing_status_updatedAt_id_idx" ON "Listing"("status", "updatedAt" DESC, "id" DESC);

-- Rejection state is a pair, only valid while the listing is REJECTED.
-- Mirrors the archive invariant: a status and its provenance cannot disagree.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_rejection_fields_match_status" CHECK (
  (("status" = 'REJECTED') = ("rejectionReason" IS NOT NULL AND "rejectionReasonAt" IS NOT NULL))
  AND (("rejectionReason" IS NULL) = ("rejectionReasonAt" IS NULL))
  AND ("rejectionReason" IS NULL OR btrim("rejectionReason") <> '')
);
