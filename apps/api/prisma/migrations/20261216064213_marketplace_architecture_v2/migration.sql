/*
  Warnings:

  - Added the required column `city` to the `FarmerProfile` table without a default value. This is not possible if the table is not empty.
  - Added the required column `postalCode` to the `FarmerProfile` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `FarmerProfile` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shippingCity` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shippingLabel` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shippingPostalCode` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shippingState` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shippingStreet` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `farmerOrderId` to the `OrderItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `unitSnapshot` to the `OrderItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `OrderItem` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "FarmerOrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PACKED', 'READY_FOR_PICKUP', 'PICKED_UP', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PickupStopStatus" AS ENUM ('PENDING', 'ARRIVED', 'PICKED_UP', 'SKIPPED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('UPI', 'CARD', 'COD', 'NET_BANKING');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "DeliveryStatus" ADD VALUE 'FAILED';

-- DropForeignKey
ALTER TABLE "Order" DROP CONSTRAINT "Order_addressId_fkey";

-- DropIndex
DROP INDEX "Address_userId_idx";

-- DropIndex
DROP INDEX "User_role_idx";

-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "recipientName" TEXT;

-- AlterTable
ALTER TABLE "DeliveryAssignment" ADD COLUMN     "deliveryOtpHash" TEXT,
ADD COLUMN     "failedAt" TIMESTAMP(3),
ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "otpVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "proofImageUrl" TEXT;

-- AlterTable
ALTER TABLE "DeliveryPartnerProfile" ADD COLUMN     "isVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "licenseReference" TEXT,
ADD COLUMN     "vehicleNumber" TEXT;

-- AlterTable
ALTER TABLE "FarmerProfile" ADD COLUMN     "city" TEXT NOT NULL DEFAULT 'Pollachi',
ADD COLUMN     "latitude" DECIMAL(9,6),
ADD COLUMN     "longitude" DECIMAL(9,6),
ADD COLUMN     "postalCode" TEXT NOT NULL DEFAULT '642001',
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'Tamil Nadu';

ALTER TABLE "FarmerProfile"
ALTER COLUMN "city" DROP DEFAULT,
ALTER COLUMN "postalCode" DROP DEFAULT,
ALTER COLUMN "state" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "packedAt" TIMESTAMP(3),
ADD COLUMN     "shippingCity" TEXT NOT NULL,
ADD COLUMN     "shippingLabel" TEXT NOT NULL,
ADD COLUMN     "shippingPhone" TEXT,
ADD COLUMN     "shippingPostalCode" TEXT NOT NULL,
ADD COLUMN     "shippingRecipientName" TEXT,
ADD COLUMN     "shippingState" TEXT NOT NULL,
ADD COLUMN     "shippingStreet" TEXT NOT NULL,
ALTER COLUMN "addressId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "farmerOrderId" TEXT NOT NULL,
ADD COLUMN     "unitSnapshot" "ProduceUnit" NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "ProduceItem" ADD COLUMN     "minOrderQty" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "phoneVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "replacedByTokenId" TEXT,
    "deviceInfo" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmerOrder" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "farmerOrderNumber" TEXT NOT NULL,
    "status" "FarmerOrderStatus" NOT NULL DEFAULT 'PENDING',
    "subtotalInr" DECIMAL(10,2) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "packedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FarmerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amountInr" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "attemptNumber" INTEGER NOT NULL DEFAULT 1,
    "gatewayName" TEXT,
    "gatewayOrderId" TEXT,
    "gatewayTransactionId" TEXT,
    "refundAmountInr" DECIMAL(10,2),
    "gatewayRefundId" TEXT,
    "failureReason" TEXT,
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPickupStop" (
    "id" TEXT NOT NULL,
    "deliveryAssignmentId" TEXT NOT NULL,
    "farmerOrderId" TEXT NOT NULL,
    "stopSequence" INTEGER NOT NULL DEFAULT 1,
    "status" "PickupStopStatus" NOT NULL DEFAULT 'PENDING',
    "farmNameSnapshot" TEXT NOT NULL,
    "pickupNotes" TEXT,
    "arrivedAt" TIMESTAMP(3),
    "pickedUpAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryPickupStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_revokedAt_idx" ON "RefreshToken"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "RefreshToken_familyId_idx" ON "RefreshToken"("familyId");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerOrder_farmerOrderNumber_key" ON "FarmerOrder"("farmerOrderNumber");

-- CreateIndex
CREATE INDEX "FarmerOrder_farmerId_status_idx" ON "FarmerOrder"("farmerId", "status");

-- CreateIndex
CREATE INDEX "FarmerOrder_orderId_idx" ON "FarmerOrder"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerOrder_orderId_farmerId_key" ON "FarmerOrder"("orderId", "farmerId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayTransactionId_key" ON "Payment"("gatewayTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayRefundId_key" ON "Payment"("gatewayRefundId");

-- CreateIndex
CREATE INDEX "Payment_orderId_status_idx" ON "Payment"("orderId", "status");

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryPickupStop_farmerOrderId_key" ON "DeliveryPickupStop"("farmerOrderId");

-- CreateIndex
CREATE INDEX "DeliveryPickupStop_deliveryAssignmentId_stopSequence_idx" ON "DeliveryPickupStop"("deliveryAssignmentId", "stopSequence");

-- CreateIndex
CREATE INDEX "AdminAuditLog_adminUserId_createdAt_idx" ON "AdminAuditLog"("adminUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_resourceType_resourceId_idx" ON "AdminAuditLog"("resourceType", "resourceId");

-- CreateIndex
CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "Address_userId_isArchived_idx" ON "Address"("userId", "isArchived");

-- CreateIndex
CREATE INDEX "DeliveryPartnerProfile_isAvailable_isVerified_idx" ON "DeliveryPartnerProfile"("isAvailable", "isVerified");

-- CreateIndex
CREATE INDEX "FarmerProfile_city_state_idx" ON "FarmerProfile"("city", "state");

-- CreateIndex
CREATE INDEX "FarmerProfile_isVerified_idx" ON "FarmerProfile"("isVerified");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");

-- CreateIndex
CREATE INDEX "OrderItem_farmerOrderId_idx" ON "OrderItem"("farmerOrderId");

-- CreateIndex
CREATE INDEX "ProduceItem_isAvailable_createdAt_idx" ON "ProduceItem"("isAvailable", "createdAt");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_addressId_fkey" FOREIGN KEY ("addressId") REFERENCES "Address"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerOrder" ADD CONSTRAINT "FarmerOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerOrder" ADD CONSTRAINT "FarmerOrder_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "FarmerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_farmerOrderId_fkey" FOREIGN KEY ("farmerOrderId") REFERENCES "FarmerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPickupStop" ADD CONSTRAINT "DeliveryPickupStop_deliveryAssignmentId_fkey" FOREIGN KEY ("deliveryAssignmentId") REFERENCES "DeliveryAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPickupStop" ADD CONSTRAINT "DeliveryPickupStop_farmerOrderId_fkey" FOREIGN KEY ("farmerOrderId") REFERENCES "FarmerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Partial Unique Index: allow only one active default address per user
CREATE UNIQUE INDEX "Address_userId_default_key" ON "Address"("userId") WHERE "isDefault" = true AND "isArchived" = false;

-- Check Constraints for Inventory, Pricing, Quantities, and Payments
ALTER TABLE "ProduceItem"
  ADD CONSTRAINT "ProduceItem_priceInr_positive_chk" CHECK ("priceInr" > 0),
  ADD CONSTRAINT "ProduceItem_availableQty_nonnegative_chk" CHECK ("availableQty" >= 0),
  ADD CONSTRAINT "ProduceItem_minOrderQty_positive_chk" CHECK ("minOrderQty" IS NULL OR "minOrderQty" > 0);

ALTER TABLE "CartItem"
  ADD CONSTRAINT "CartItem_quantity_positive_chk" CHECK ("quantity" > 0);

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_amounts_nonnegative_chk" CHECK ("subtotalInr" >= 0 AND "deliveryFeeInr" >= 0 AND "totalInr" >= 0);

ALTER TABLE "FarmerOrder"
  ADD CONSTRAINT "FarmerOrder_subtotalInr_nonnegative_chk" CHECK ("subtotalInr" >= 0);

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_positive_amounts_chk" CHECK ("unitPriceInr" > 0 AND "quantity" > 0 AND "lineTotalInr" > 0);

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_amounts_chk" CHECK ("amountInr" > 0 AND ("refundAmountInr" IS NULL OR "refundAmountInr" >= 0));
