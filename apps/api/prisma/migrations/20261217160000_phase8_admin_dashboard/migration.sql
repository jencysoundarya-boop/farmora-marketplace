-- AlterTable
ALTER TABLE "DeliveryPartnerProfile" ADD COLUMN     "verificationRejectedAt" TIMESTAMP(3),
ADD COLUMN     "verificationRejectionReason" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "FarmerProfile" ADD COLUMN     "documentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "verificationRejectedAt" TIMESTAMP(3),
ADD COLUMN     "verificationRejectionReason" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3);
