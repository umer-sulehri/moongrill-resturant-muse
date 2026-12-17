-- AlterTable
ALTER TABLE "menu_categories" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "menu_items" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "availableDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "availableFrom" TEXT,
ADD COLUMN     "availableTo" TEXT,
ADD COLUMN     "costPrice" DECIMAL(10,2),
ADD COLUMN     "deliveryPrice" DECIMAL(10,2),
ADD COLUMN     "dineInPrice" DECIMAL(10,2),
ADD COLUMN     "pickupPrice" DECIMAL(10,2),
ADD COLUMN     "soldOutUntil" TIMESTAMP(3),
ADD COLUMN     "stockManaged" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "menu_item_images" (
    "id" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "imagePath" TEXT NOT NULL,
    "altText" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "menu_item_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "menu_item_images_menuItemId_sortOrder_idx" ON "menu_item_images"("menuItemId", "sortOrder");

-- AddForeignKey
ALTER TABLE "menu_item_images" ADD CONSTRAINT "menu_item_images_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
