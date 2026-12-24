-- Extend ProduceUnit enum
ALTER TYPE "ProduceUnit" ADD VALUE IF NOT EXISTS 'ML';
ALTER TYPE "ProduceUnit" ADD VALUE IF NOT EXISTS 'PACK';

-- Create Coupon enums
DO $$ BEGIN
  CREATE TYPE "CouponDiscountType" AS ENUM ('PERCENTAGE', 'FIXED', 'FREE_DELIVERY');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CouponRedemptionStatus" AS ENUM ('APPLIED', 'RESTORED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Extend ProduceItem
ALTER TABLE "ProduceItem"
  ADD COLUMN IF NOT EXISTS "maxOrderQty" DECIMAL(10,2);

-- Extend CartItem
ALTER TABLE "CartItem"
  ADD COLUMN IF NOT EXISTS "selectedLabel" TEXT;

-- Create ProduceQuantityOption
CREATE TABLE IF NOT EXISTS "ProduceQuantityOption" (
  "id" TEXT NOT NULL,
  "produceItemId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "quantityInBaseUnits" DECIMAL(10,3) NOT NULL,
  "customPriceInr" DECIMAL(10,2),
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProduceQuantityOption_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProduceQuantityOption_produceItemId_fkey" FOREIGN KEY ("produceItemId") REFERENCES "ProduceItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProduceQuantityOption_produceItemId_quantityInBaseUnits_key" ON "ProduceQuantityOption"("produceItemId", "quantityInBaseUnits");
CREATE INDEX IF NOT EXISTS "ProduceQuantityOption_produceItemId_isEnabled_sortOrder_idx" ON "ProduceQuantityOption"("produceItemId", "isEnabled", "sortOrder");

-- Create Coupon
CREATE TABLE IF NOT EXISTS "Coupon" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "terms" TEXT,
  "discountType" "CouponDiscountType" NOT NULL,
  "discountValue" DECIMAL(10,2) NOT NULL,
  "maxDiscountAmountInr" DECIMAL(10,2),
  "minOrderAmountInr" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiryDate" TIMESTAMP(3) NOT NULL,
  "usageLimit" INTEGER,
  "perCustomerLimit" INTEGER NOT NULL DEFAULT 1,
  "usedCount" INTEGER NOT NULL DEFAULT 0,
  "firstOrderOnly" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "allowStacking" BOOLEAN NOT NULL DEFAULT false,
  "campaignTag" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX IF NOT EXISTS "Coupon_isActive_startDate_expiryDate_idx" ON "Coupon"("isActive", "startDate", "expiryDate");
CREATE INDEX IF NOT EXISTS "Coupon_code_idx" ON "Coupon"("code");

-- Create CouponProduct join table
CREATE TABLE IF NOT EXISTS "CouponProduct" (
  "id" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "produceItemId" TEXT NOT NULL,
  CONSTRAINT "CouponProduct_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CouponProduct_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CouponProduct_produceItemId_fkey" FOREIGN KEY ("produceItemId") REFERENCES "ProduceItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CouponProduct_couponId_produceItemId_key" ON "CouponProduct"("couponId", "produceItemId");
CREATE INDEX IF NOT EXISTS "CouponProduct_produceItemId_idx" ON "CouponProduct"("produceItemId");

-- Create CouponCategory join table
CREATE TABLE IF NOT EXISTS "CouponCategory" (
  "id" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "category" "ProduceCategory" NOT NULL,
  CONSTRAINT "CouponCategory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CouponCategory_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CouponCategory_couponId_category_key" ON "CouponCategory"("couponId", "category");
CREATE INDEX IF NOT EXISTS "CouponCategory_category_idx" ON "CouponCategory"("category");

-- Extend Order with coupon snapshot & breakdown
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "productDiscountInr" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "couponDiscountInr" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "freeDeliveryApplied" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "couponId" TEXT,
  ADD COLUMN IF NOT EXISTS "couponCode" TEXT,
  ADD COLUMN IF NOT EXISTS "couponSnapshot" JSONB;

DO $$ BEGIN
  ALTER TABLE "Order" ADD CONSTRAINT "Order_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
CREATE INDEX IF NOT EXISTS "Order_couponId_idx" ON "Order"("couponId");

-- Create CouponRedemption
CREATE TABLE IF NOT EXISTS "CouponRedemption" (
  "id" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "discountAmountInr" DECIMAL(10,2) NOT NULL,
  "orderSubtotalInr" DECIMAL(10,2) NOT NULL,
  "status" "CouponRedemptionStatus" NOT NULL DEFAULT 'APPLIED',
  "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "restoredAt" TIMESTAMP(3),
  "restoreReason" TEXT,
  CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CouponRedemption_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CouponRedemption_orderId_key" ON "CouponRedemption"("orderId");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_customerId_status_idx" ON "CouponRedemption"("couponId", "customerId", "status");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_status_idx" ON "CouponRedemption"("couponId", "status");
CREATE INDEX IF NOT EXISTS "CouponRedemption_redeemedAt_idx" ON "CouponRedemption"("redeemedAt");
