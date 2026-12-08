-- AlterTable
ALTER TABLE "Listing" ALTER COLUMN "priceCurrency" DROP NOT NULL;

-- ---------------------------------------------------------------------------
-- P3-02.1 invariant hardening.
-- ---------------------------------------------------------------------------

-- Archive provenance is bidirectional: every ARCHIVED listing carries a reason,
-- and no other status may carry one. The previous constraint only enforced the
-- second half, so an archived listing could lose its provenance.
ALTER TABLE "Listing" DROP CONSTRAINT "Listing_archive_reason_matches_status";
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_archive_reason_matches_status"
  CHECK ((status = 'ARCHIVED') = ("archiveReason" IS NOT NULL));

-- Price and currency are a pair: a listing either has both or neither. This
-- makes "price without currency" and "currency without price" unrepresentable.
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_price_and_currency_pair"
  CHECK (("priceAtomicUnits" IS NULL) = ("priceCurrency" IS NULL));
