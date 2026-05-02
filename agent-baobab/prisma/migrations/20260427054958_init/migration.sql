-- CreateTable
CREATE TABLE "Conversion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "eventId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "eventTime" INTEGER NOT NULL,
    "customerPhoneHash" TEXT NOT NULL,
    "customerPhoneRaw" TEXT,
    "firstNameHash" TEXT,
    "lastNameHash" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'ci',
    "orderValue" REAL NOT NULL,
    "orderQuantity" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "productName" TEXT NOT NULL DEFAULT 'Poudre de Baobab Bio',
    "contentType" TEXT NOT NULL DEFAULT 'product',
    "contentId" TEXT NOT NULL DEFAULT 'baobab_500g',
    "ctwaClid" TEXT,
    "exportedAt" DATETIME,
    "sentToCapiAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customerPhone" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
CREATE INDEX "Conversation_customerPhone_idx" ON "Conversation"("customerPhone");
