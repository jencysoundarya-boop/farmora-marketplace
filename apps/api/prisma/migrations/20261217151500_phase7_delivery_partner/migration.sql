-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DeliveryStatus" ADD VALUE 'ACCEPTED';
ALTER TYPE "DeliveryStatus" ADD VALUE 'PICKUP_IN_PROGRESS';
ALTER TYPE "DeliveryStatus" ADD VALUE 'OUT_FOR_DELIVERY';

-- AlterTable
ALTER TABLE "DeliveryAssignment" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "codCollectedAmountInr" DECIMAL(10,2),
ADD COLUMN     "codCollectedAt" TIMESTAMP(3),
ADD COLUMN     "codCollectedByPartnerId" TEXT,
ADD COLUMN     "codReconcileNotes" TEXT,
ADD COLUMN     "codReconciledAt" TIMESTAMP(3),
ADD COLUMN     "codReconciledById" TEXT,
ADD COLUMN     "deliveryFeeEarnedInr" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "outForDeliveryAt" TIMESTAMP(3),
ADD COLUMN     "pickupStartedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectionReason" TEXT;

-- AlterTable
ALTER TABLE "DeliveryPartnerProfile" ADD COLUMN     "addressLine" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "documentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "licenseImageUrl" TEXT,
ADD COLUMN     "postalCode" TEXT,
ADD COLUMN     "profilePhotoUrl" TEXT,
ADD COLUMN     "state" TEXT;

-- AlterTable
ALTER TABLE "DeliveryPickupStop" ADD COLUMN     "farmAddressSnapshot" TEXT,
ADD COLUMN     "farmPhoneSnapshot" TEXT,
ADD COLUMN     "pickedUpItemsSummary" TEXT;

-- CreateTable
CREATE TABLE "NotificationEvent" (
    "id" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "metadata" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NotificationEvent_recipientUserId_readAt_createdAt_idx" ON "NotificationEvent"("recipientUserId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationEvent_eventType_createdAt_idx" ON "NotificationEvent"("eventType", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryAssignment_deliveryPartnerId_deliveredAt_idx" ON "DeliveryAssignment"("deliveryPartnerId", "deliveredAt");

-- AddForeignKey
ALTER TABLE "NotificationEvent" ADD CONSTRAINT "NotificationEvent_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

