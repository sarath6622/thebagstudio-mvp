-- Repair: 20261210220000_refund_sending was generated against a local database that already had these
-- columns, so its SQL came out empty and they never reached QA (admin dashboard + refund webhook failed with
-- "column Refund.sentAt does not exist"). IF NOT EXISTS: a no-op where they already exist (local copies).
ALTER TABLE "Refund" ADD COLUMN IF NOT EXISTS "error" TEXT;
ALTER TABLE "Refund" ADD COLUMN IF NOT EXISTS "processedAt" TIMESTAMP(3);
ALTER TABLE "Refund" ADD COLUMN IF NOT EXISTS "sentAt" TIMESTAMP(3);
