-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';

-- AlterTable
ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "transactionRef" TEXT,
  ADD COLUMN IF NOT EXISTS "upiUri" TEXT,
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "providerPayload" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_transactionRef_key" ON "Payment"("transactionRef");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Payment_status_expiresAt_idx" ON "Payment"("status", "expiresAt");
