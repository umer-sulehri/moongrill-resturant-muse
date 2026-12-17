-- CreateEnum
CREATE TYPE "KitchenStatus" AS ENUM ('NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED');

-- AlterTable
ALTER TABLE "menu_items" ADD COLUMN     "kitchenStationId" TEXT;

-- AlterTable
ALTER TABLE "notification_logs" ADD COLUMN     "orderId" TEXT;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "kitchenReadyAt" TIMESTAMP(3),
ADD COLUMN     "kitchenServedAt" TIMESTAMP(3),
ADD COLUMN     "kitchenStationId" TEXT,
ADD COLUMN     "kitchenStatus" "KitchenStatus" NOT NULL DEFAULT 'NEW',
ADD COLUMN     "kitchenTicketId" TEXT,
ADD COLUMN     "prepTimeSnapshot" INTEGER;

-- AlterTable
ALTER TABLE "service_settings" ADD COLUMN     "kitchenDefaultPrepMinutes" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "kitchenNotifyOnReady" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "kitchenSoundEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "kitchenWarningPercent" INTEGER NOT NULL DEFAULT 75;

-- CreateTable
CREATE TABLE "kitchen_stations" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "color" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kitchen_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kitchen_tickets" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "stationId" TEXT,
    "status" "KitchenStatus" NOT NULL DEFAULT 'NEW',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "acceptedAt" TIMESTAMP(3),
    "preparingAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "servedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kitchen_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kitchen_stations_restaurantId_isActive_sortOrder_idx" ON "kitchen_stations"("restaurantId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "kitchen_stations_restaurantId_slug_key" ON "kitchen_stations"("restaurantId", "slug");

-- CreateIndex
CREATE INDEX "kitchen_tickets_restaurantId_status_createdAt_idx" ON "kitchen_tickets"("restaurantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "kitchen_tickets_stationId_status_idx" ON "kitchen_tickets"("stationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "kitchen_tickets_orderId_stationId_key" ON "kitchen_tickets"("orderId", "stationId");

-- CreateIndex
CREATE INDEX "menu_items_kitchenStationId_idx" ON "menu_items"("kitchenStationId");

-- CreateIndex
CREATE INDEX "notification_logs_orderId_idx" ON "notification_logs"("orderId");

-- CreateIndex
CREATE INDEX "order_items_kitchenTicketId_kitchenStatus_idx" ON "order_items"("kitchenTicketId", "kitchenStatus");

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_kitchenStationId_fkey" FOREIGN KEY ("kitchenStationId") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_kitchenStationId_fkey" FOREIGN KEY ("kitchenStationId") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_kitchenTicketId_fkey" FOREIGN KEY ("kitchenTicketId") REFERENCES "kitchen_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_stations" ADD CONSTRAINT "kitchen_stations_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_tickets" ADD CONSTRAINT "kitchen_tickets_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_tickets" ADD CONSTRAINT "kitchen_tickets_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_tickets" ADD CONSTRAINT "kitchen_tickets_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
