-- CreateEnum
CREATE TYPE "PaymentVerificationStatus" AS ENUM ('UNPAID', 'RECEIPT_SUBMITTED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('UPLOADED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');

-- DropIndex
DROP INDEX "branches_restaurantId_idx";

-- AlterTable
ALTER TABLE "add_on_groups" ADD COLUMN     "isReusable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "restaurantId" TEXT,
ALTER COLUMN "menuItemId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "bankAccountNumber" TEXT,
ADD COLUMN     "bankAccountTitle" TEXT,
ADD COLUMN     "bankIban" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "bankTransferEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cashAtRestaurantEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "codEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "deliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "deliveryEstimateMinutes" INTEGER NOT NULL DEFAULT 45,
ADD COLUMN     "deliveryFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "deliveryMinOrder" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "dineInEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isAcceptingOrders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "prepMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "qrImagePath" TEXT,
ADD COLUMN     "qrLabel" TEXT,
ADD COLUMN     "qrPaymentEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "serviceChargePercent" DECIMAL(5,2),
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxRatePercent" DECIMAL(5,2),
ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "delivery_zones" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "dining_tables" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "branchId" TEXT,
ADD COLUMN     "estimatedReadyAt" TIMESTAMP(3),
ADD COLUMN     "internalNotes" TEXT,
ADD COLUMN     "paymentMethodChoice" TEXT,
ADD COLUMN     "paymentVerificationStatus" "PaymentVerificationStatus" NOT NULL DEFAULT 'UNPAID';

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "branch_opening_hours" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "opensAt" TEXT NOT NULL DEFAULT '11:00',
    "closesAt" TEXT NOT NULL DEFAULT '23:59',
    "isClosed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "branch_opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_menu_categories" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER,

    CONSTRAINT "branch_menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_menu_items" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "priceOverride" DECIMAL(10,2),
    "compareAtPriceOverride" DECIMAL(10,2),
    "sortOrder" INTEGER,

    CONSTRAINT "branch_menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_branches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "add_on_group_assignments" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "add_on_group_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_receipts" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "branchId" TEXT,
    "method" TEXT NOT NULL,
    "amount" DECIMAL(12,2),
    "transactionReference" TEXT,
    "fileName" TEXT NOT NULL,
    "storedPath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'UPLOADED',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "customerPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "branch_opening_hours_branchId_dayOfWeek_key" ON "branch_opening_hours"("branchId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "branch_menu_categories_branchId_isEnabled_idx" ON "branch_menu_categories"("branchId", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "branch_menu_categories_branchId_categoryId_key" ON "branch_menu_categories"("branchId", "categoryId");

-- CreateIndex
CREATE INDEX "branch_menu_items_branchId_isEnabled_isPublished_idx" ON "branch_menu_items"("branchId", "isEnabled", "isPublished");

-- CreateIndex
CREATE UNIQUE INDEX "branch_menu_items_branchId_menuItemId_key" ON "branch_menu_items"("branchId", "menuItemId");

-- CreateIndex
CREATE INDEX "user_branches_branchId_idx" ON "user_branches"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "user_branches_userId_branchId_key" ON "user_branches"("userId", "branchId");

-- CreateIndex
CREATE INDEX "add_on_group_assignments_menuItemId_idx" ON "add_on_group_assignments"("menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "add_on_group_assignments_groupId_menuItemId_key" ON "add_on_group_assignments"("groupId", "menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipts_tokenHash_key" ON "payment_receipts"("tokenHash");

-- CreateIndex
CREATE INDEX "payment_receipts_orderId_status_idx" ON "payment_receipts"("orderId", "status");

-- CreateIndex
CREATE INDEX "branches_restaurantId_isActive_sortOrder_idx" ON "branches"("restaurantId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "branches_restaurantId_slug_key" ON "branches"("restaurantId", "slug");

-- CreateIndex
CREATE INDEX "orders_branchId_status_createdAt_idx" ON "orders"("branchId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_opening_hours" ADD CONSTRAINT "branch_opening_hours_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_menu_categories" ADD CONSTRAINT "branch_menu_categories_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_menu_categories" ADD CONSTRAINT "branch_menu_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "menu_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_menu_items" ADD CONSTRAINT "branch_menu_items_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_menu_items" ADD CONSTRAINT "branch_menu_items_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "add_on_group_assignments" ADD CONSTRAINT "add_on_group_assignments_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "add_on_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "add_on_group_assignments" ADD CONSTRAINT "add_on_group_assignments_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

