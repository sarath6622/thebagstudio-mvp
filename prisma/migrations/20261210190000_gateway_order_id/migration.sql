-- DropIndex
DROP INDEX "Payment_providerOrderId_key";

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "gatewayOrderId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Order_gatewayOrderId_key" ON "Order"("gatewayOrderId");

-- CreateIndex
CREATE INDEX "Payment_providerOrderId_idx" ON "Payment"("providerOrderId");

