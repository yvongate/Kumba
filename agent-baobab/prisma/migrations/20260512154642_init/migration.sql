-- CreateTable
CREATE TABLE "Conversion" (
    "id" SERIAL NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "eventTime" INTEGER NOT NULL,
    "customerPhoneHash" TEXT NOT NULL,
    "customerPhoneRaw" TEXT,
    "firstNameHash" TEXT,
    "lastNameHash" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'ci',
    "customerName" TEXT,
    "deliveryAddress" TEXT,
    "deliveryPhone" TEXT,
    "orderValue" DOUBLE PRECISION NOT NULL,
    "orderQuantity" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "productName" TEXT NOT NULL DEFAULT 'Poudre de Baobab Bio',
    "contentType" TEXT NOT NULL DEFAULT 'product',
    "contentId" TEXT NOT NULL DEFAULT 'baobab_500g',
    "ctwaClid" TEXT,
    "exportedAt" TIMESTAMP(3),
    "sentToCapiAt" TIMESTAMP(3),
    "followUpSentAt" TIMESTAMP(3),
    "deliveryStatus" TEXT DEFAULT 'pending',
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" SERIAL NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isManual" BOOLEAN NOT NULL DEFAULT false,
    "adSource" TEXT,
    "pricingTier" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Conversion_eventId_key" ON "Conversion"("eventId");

-- CreateIndex
CREATE INDEX "Conversion_eventName_idx" ON "Conversion"("eventName");

-- CreateIndex
CREATE INDEX "Conversion_exportedAt_idx" ON "Conversion"("exportedAt");

-- CreateIndex
CREATE INDEX "Conversion_sentToCapiAt_idx" ON "Conversion"("sentToCapiAt");

-- CreateIndex
CREATE INDEX "Conversion_customerPhoneRaw_idx" ON "Conversion"("customerPhoneRaw");

-- CreateIndex
CREATE INDEX "Conversion_followUpSentAt_idx" ON "Conversion"("followUpSentAt");

-- CreateIndex
CREATE INDEX "Conversion_deliveryStatus_idx" ON "Conversion"("deliveryStatus");

-- CreateIndex
CREATE INDEX "Conversation_customerPhone_idx" ON "Conversation"("customerPhone");

-- CreateIndex
CREATE INDEX "Conversation_adSource_idx" ON "Conversation"("adSource");

-- CreateIndex
CREATE INDEX "Conversation_pricingTier_idx" ON "Conversation"("pricingTier");
