// Phase 7 demo seed — suppliers, inventory, recipes, purchase order. Idempotent, fictional.
import type { PrismaClient } from '@prisma/client';

const ITEMS = [
  { code: 'ING-CHICKEN', name: 'Chicken (whole)', itemType: 'INGREDIENT', category: 'Meat', purchaseUnit: 'KG', consumptionUnit: 'G', conversionFactor: 1000, minStock: 5000, reorderQuantity: 20, expiryTracked: true, opening: 25, costPerPurchase: 650 },
  { code: 'ING-RICE', name: 'Basmati rice', itemType: 'INGREDIENT', category: 'Dry goods', purchaseUnit: 'KG', consumptionUnit: 'G', conversionFactor: 1000, minStock: 10000, reorderQuantity: 50, expiryTracked: false, opening: 60, costPerPurchase: 380 },
  { code: 'ING-OIL', name: 'Cooking oil', itemType: 'INGREDIENT', category: 'Dry goods', purchaseUnit: 'L', consumptionUnit: 'ML', conversionFactor: 1000, minStock: 5000, reorderQuantity: 20, expiryTracked: false, opening: 30, costPerPurchase: 550 },
  { code: 'ING-CHEESE', name: 'Cheddar cheese', itemType: 'INGREDIENT', category: 'Dairy', purchaseUnit: 'KG', consumptionUnit: 'G', conversionFactor: 1000, minStock: 2000, reorderQuantity: 10, expiryTracked: true, opening: 8, costPerPurchase: 1800 },
  { code: 'ING-BUNS', name: 'Burger buns (pack of 12)', itemType: 'RAW_MATERIAL', category: 'Bakery', purchaseUnit: 'PACK', consumptionUnit: 'PIECE', conversionFactor: 12, minStock: 48, reorderQuantity: 20, expiryTracked: true, opening: 20, costPerPurchase: 600 },
  { code: 'BEV-COLA', name: 'Cola 1.5L bottle', itemType: 'BEVERAGE', category: 'Drinks', purchaseUnit: 'BOTTLE', consumptionUnit: 'ML', conversionFactor: 1500, minStock: 6000, reorderQuantity: 24, expiryTracked: true, opening: 24, costPerPurchase: 220 },
  { code: 'PKG-BOX', name: 'Takeaway box (carton of 100)', itemType: 'PACKAGING', category: 'Packaging', purchaseUnit: 'CARTON', consumptionUnit: 'PIECE', conversionFactor: 100, minStock: 200, reorderQuantity: 5, expiryTracked: false, opening: 5, costPerPurchase: 3500 },
  { code: 'CLN-DETERGENT', name: 'Dish detergent', itemType: 'CLEANING', category: 'Cleaning', purchaseUnit: 'L', consumptionUnit: 'ML', conversionFactor: 1000, minStock: 2000, reorderQuantity: 10, expiryTracked: false, opening: 10, costPerPurchase: 400 },
] as const;

export async function seedPhase7(prisma: PrismaClient, restaurantId: string) {
  const supplier = await prisma.supplier.upsert({
    where: { restaurantId_name: { restaurantId, name: 'Demo Fresh Foods (fictional)' } },
    update: {}, create: { restaurantId, name: 'Demo Fresh Foods (fictional)',
      contactPerson: 'Demo Contact', phone: '+92 300 0000002', email: 'demo-supplier@example.test',
      paymentTerms: 'Net 14', notes: 'Seed demo supplier — replace with real supplier.' } });
  const byCode = new Map<string, string>();
  for (const def of ITEMS) {
    const { opening, costPerPurchase, ...data } = def;
    const item = await prisma.inventoryItem.upsert({
      where: { restaurantId_code: { restaurantId, code: def.code } },
      update: {}, create: { restaurantId, ...data, itemType: data.itemType as never,
        preferredSupplierId: supplier.id,
        averageCost: costPerPurchase / def.conversionFactor, lastPurchaseCost: costPerPurchase } });
    byCode.set(def.code, item.id);
    const hasMovement = await prisma.stockMovement.count({ where: { inventoryItemId: item.id } });
    if (!hasMovement) {
      const qty = opening * def.conversionFactor;
      const batch = def.expiryTracked ? await prisma.stockBatch.create({ data: {
        inventoryItemId: item.id, batchCode: `DEMO-${def.code}`,
        expiryDate: new Date(Date.now() + 10 * 864e5),
        quantityReceived: qty, quantityRemaining: qty,
        unitCost: costPerPurchase / def.conversionFactor } }) : null;
      await prisma.stockMovement.create({ data: { restaurantId, inventoryItemId: item.id,
        batchId: batch?.id ?? null, type: 'OPENING', quantity: qty, unit: def.consumptionUnit,
        originalQuantity: opening, originalUnit: def.purchaseUnit,
        unitCost: costPerPurchase / def.conversionFactor,
        totalCost: opening * costPerPurchase, referenceType: 'seed',
        reason: 'Demo opening stock (seed)' } });
    }
  }
  // Sub-recipe + dish recipes for the first active dishes.
  let marinade = await prisma.recipe.findFirst({ where: { restaurantId, name: 'Demo house marinade' } });
  if (!marinade) {
    marinade = await prisma.recipe.create({ data: { restaurantId, name: 'Demo house marinade',
      version: 1, yieldQuantity: 10, yieldUnit: 'serving', prepTimeMinutes: 15,
      prepInstructions: 'Demo sub-recipe: mix oil and spices; rest 30 minutes.',
      lines: { create: [{ inventoryItemId: byCode.get('ING-OIL'), quantity: 200, unit: 'ML', sortOrder: 0 }] } } });
  }
  const dishes = await prisma.menuItem.findMany({ where: { restaurantId, isActive: true, archivedAt: null },
    orderBy: { sortOrder: 'asc' }, take: 3 });
  for (const [idx, dish] of dishes.entries()) {
    const exists = await prisma.recipe.findFirst({ where: { menuItemId: dish.id, isActive: true } });
    if (exists) continue;
    await prisma.recipe.create({ data: { restaurantId, menuItemId: dish.id,
      name: `${dish.name} (demo recipe)`, version: 1, yieldQuantity: 1, packagingCost: 35,
      prepTimeMinutes: dish.prepTimeMinutes ?? 20,
      prepInstructions: 'Demo recipe from seed — replace with the real kitchen recipe.',
      lines: { create: [
        { inventoryItemId: byCode.get('ING-CHICKEN'), quantity: 250, unit: 'G', sortOrder: 0 },
        { inventoryItemId: byCode.get('ING-RICE'), quantity: 180, unit: 'G', sortOrder: 1 },
        { subRecipeId: marinade.id, quantity: 1, unit: 'serving', sortOrder: 2 },
        ...(idx === 0 ? [{ inventoryItemId: byCode.get('ING-CHEESE'), quantity: 40, unit: 'G',
          appliesToAddOn: 'Extra cheese', sortOrder: 3 }] : []),
        { inventoryItemId: byCode.get('PKG-BOX'), quantity: 1, unit: 'PIECE', sortOrder: 4 },
      ] } } });
  }
  // Demo purchase order (SENT, ready to receive) + unpaid invoice.
  const poNumber = 'PO-DEMO-001';
  if (!(await prisma.purchaseOrder.findUnique({ where: { number: poNumber } }))) {
    await prisma.purchaseOrder.create({ data: { restaurantId, number: poNumber,
      supplierId: supplier.id, status: 'SENT', expectedDate: new Date(Date.now() + 2 * 864e5),
      notes: 'Demo purchase order from seed — receive it in Purchases.',
      lines: { create: [
        { inventoryItemId: byCode.get('ING-CHICKEN')!, quantity: 20, unit: 'KG', expectedUnitCost: 650 },
        { inventoryItemId: byCode.get('ING-CHEESE')!, quantity: 10, unit: 'KG', expectedUnitCost: 1800 },
      ] } } });
  }
  await prisma.supplierInvoice.upsert({
    where: { supplierId_invoiceNumber: { supplierId: supplier.id, invoiceNumber: 'DEMO-INV-001' } },
    update: {}, create: { restaurantId, supplierId: supplier.id, invoiceNumber: 'DEMO-INV-001',
      amount: 31000, taxAmount: 1500, dueDate: new Date(Date.now() + 14 * 864e5),
      notes: 'Demo supplier invoice from seed.' } });
}
