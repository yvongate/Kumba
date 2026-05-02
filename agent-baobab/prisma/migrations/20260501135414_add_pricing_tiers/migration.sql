-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN "adSource" TEXT;
ALTER TABLE "Conversation" ADD COLUMN "pricingTier" TEXT;

-- CreateIndex
CREATE INDEX "Conversation_adSource_idx" ON "Conversation"("adSource");

-- CreateIndex
CREATE INDEX "Conversation_pricingTier_idx" ON "Conversation"("pricingTier");
