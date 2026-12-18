-- DropIndex
DROP INDEX "ProduceItem_farmerId_idx";

-- AlterTable
ALTER TABLE "FarmerProfile" ADD COLUMN     "addressLine" TEXT,
ADD COLUMN     "coverImageUrl" TEXT,
ADD COLUMN     "galleryImageUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ProduceItem" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "imageUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "isDeleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lowStockThreshold" DECIMAL(10,2) NOT NULL DEFAULT 5,
ADD COLUMN     "subcategory" TEXT;

-- CreateTable
CREATE TABLE "ProduceStockLog" (
    "id" TEXT NOT NULL,
    "produceItemId" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "previousQty" DECIMAL(10,2) NOT NULL,
    "deltaQty" DECIMAL(10,2) NOT NULL,
    "newQty" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProduceStockLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProduceStockLog_produceItemId_createdAt_idx" ON "ProduceStockLog"("produceItemId", "createdAt");

-- CreateIndex
CREATE INDEX "ProduceStockLog_farmerId_createdAt_idx" ON "ProduceStockLog"("farmerId", "createdAt");

-- CreateIndex
CREATE INDEX "ProduceItem_farmerId_isDeleted_idx" ON "ProduceItem"("farmerId", "isDeleted");

-- AddForeignKey
ALTER TABLE "ProduceStockLog" ADD CONSTRAINT "ProduceStockLog_produceItemId_fkey" FOREIGN KEY ("produceItemId") REFERENCES "ProduceItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Phase 6 integrity check constraints
ALTER TABLE "ProduceItem" ADD CONSTRAINT "ProduceItem_discountPercent_valid" CHECK ("discountPercent" >= 0 AND "discountPercent" <= 90);
ALTER TABLE "ProduceItem" ADD CONSTRAINT "ProduceItem_lowStockThreshold_non_negative" CHECK ("lowStockThreshold" >= 0);
