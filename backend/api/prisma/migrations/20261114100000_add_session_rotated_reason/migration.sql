-- AlterEnum
-- Explicit marker for a session that was superseded by refresh-token rotation.
-- A rotated predecessor is not a logout, so it gets its own reason instead of
-- being inferred from `revokedReason IS NULL`.
ALTER TYPE "SessionRevocationReason" ADD VALUE 'ROTATED';
