-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "reservedUntil" TIMESTAMP(3),
ADD COLUMN     "stockReserved" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Order_status_reservedUntil_idx" ON "Order"("status", "reservedUntil");


-- Backfill: orders that are already paid took their stock at payment time, so they hold stock now.
-- Unpaid orders placed before this change never took stock: they stay false and have no hold time.
UPDATE "Order" SET "stockReserved" = true WHERE "status" IN ('PAID', 'SHIPPED', 'DELIVERED');
