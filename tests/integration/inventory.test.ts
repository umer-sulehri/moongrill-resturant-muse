import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let svc: any; let orders: any; let prisma: any; let actor: any;
const stamp = Date.now().toString(36).toUpperCase();
const createdOrders: string[] = [];

describe.skipIf(!hasDb)('Phase 7 inventory/recipes/purchasing (integration)', () => {
  beforeAll(async () => {
    svc = await import('@/server/inventory');
    orders = await import('@/server/orders');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId, permissions: new Set([
      'inventory.view', 'inventory.manage', 'inventory.adjust', 'recipes.view', 'recipes.manage',
      'suppliers.view', 'suppliers.manage', 'purchases.view', 'purchases.manage',
      'orders.create', 'orders.update', 'orders.cancel']) };
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.order.deleteMany({ where: { id: { in: createdOrders } } });
    await prisma.$disconnect();
  });

  it('movement-derived stock, FEFO batches and alerts', async () => {
    const item = await svc.saveInventoryItem({ code: `TST-${stamp}`, name: 'Test chicken',
      itemType: 'INGREDIENT', category: 'Test', purchaseUnit: 'KG', consumptionUnit: 'G',
      conversionFactor: 1000, minStock: 4000, reorderQuantity: 10, expiryTracked: true,
      isActive: true, openingQuantity: 10, openingUnitCost: 600 }, actor);
    let stock = (await svc.currentStockMap(actor.restaurantId)).get(item.id);
    expect(stock).toBe(10000);
    await svc.recordManualMovement({ inventoryItemId: item.id, type: 'DAMAGE',
      quantity: 7, unit: 'KG', reason: 'test damage' }, actor);
    stock = (await svc.currentStockMap(actor.restaurantId)).get(item.id);
    expect(stock).toBe(3000);
    const batch = await prisma.stockBatch.findFirst({ where: { inventoryItemId: item.id } });
    expect(Number(batch.quantityRemaining)).toBe(3000);
    const alerts = await svc.getAlerts(actor.restaurantId);
    expect(alerts.some((a: { kind: string; itemId: string }) => a.kind === 'LOW_STOCK' && a.itemId === item.id)).toBe(true);
    // permission enforcement
    await expect(svc.saveInventoryItem({ code: `TST-X-${stamp}`, name: 'Nope', purchaseUnit: 'KG',
      consumptionUnit: 'G', conversionFactor: 1000 },
      { ...actor, permissions: new Set(['inventory.view']) })).rejects.toThrow(/inventory.manage/);
  });

  it('recipe consumption is idempotent and snapshots cost; cancel before prep returns stock', async () => {
    const category = await prisma.menuCategory.findFirst({ where: { restaurantId: actor.restaurantId } });
    const dish = await prisma.menuItem.create({ data: { restaurantId: actor.restaurantId,
      categoryId: category.id, name: `Test Dish ${stamp}`, slug: `test-dish-${stamp.toLowerCase()}`,
      price: 500, isActive: true, isAvailable: true } });
    const ingredient = await prisma.inventoryItem.findFirst({
      where: { restaurantId: actor.restaurantId, code: `TST-${stamp}` } });
    const recipe = await svc.saveRecipe({ menuItemId: dish.id, name: `Test recipe ${stamp}`,
      version: 99, yieldQuantity: 1, packagingCost: 10, isActive: true,
      lines: [{ inventoryItemId: ingredient.id, quantity: 250, unit: 'G' }] }, actor);
    const costing = await svc.recipeCosting(recipe.id);
    expect(costing.costPerServing).toBeGreaterThan(0);

    await svc.saveInventorySettings({ stockDeductionPoint: 'PREPARING',
      wastageApprovalThreshold: 2000, expiryAlertDays: 7, wastageAlertQty: 10 }, actor);
    const before = (await svc.currentStockMap(actor.restaurantId)).get(ingredient.id);
    const order = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Inventory Vitest', customerPhone: '+92 300 7777777',
      lines: [{ menuItemId: dish.id, quantity: 2, addOnIds: [] }] }, actor);
    createdOrders.push(order.id);
    // default deduction point PREPARING: not deducted yet at CONFIRMED
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(before);
    await orders.transitionOrder(order.id, 'ACCEPTED', actor);
    await orders.transitionOrder(order.id, 'PREPARING', actor);
    const afterPrep = (await svc.currentStockMap(actor.restaurantId)).get(ingredient.id);
    expect(afterPrep).toBe(before - 500);
    // idempotent: re-running deduction creates nothing new
    expect(await svc.deductOrderStock(order.id, actor)).toBe(0);
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(afterPrep);
    const orderItem = await prisma.orderItem.findFirst({ where: { orderId: order.id } });
    expect(Number(orderItem.costSnapshot)).toBeGreaterThan(0);

    // second order cancelled before preparation returns ingredients
    const order2 = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Inventory Vitest 2', customerPhone: '+92 300 7777778',
      lines: [{ menuItemId: dish.id, quantity: 1, addOnIds: [] }] }, actor);
    createdOrders.push(order2.id);
    await svc.saveInventorySettings({ stockDeductionPoint: 'ACCEPTANCE',
      wastageApprovalThreshold: 2000, expiryAlertDays: 7, wastageAlertQty: 10 }, actor);
    await svc.deductOrderStock(order2.id, actor); // CONFIRMED >= ACCEPTANCE
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(afterPrep - 250);
    await orders.transitionOrder(order2.id, 'CANCELLED', actor, 'test cancel');
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(afterPrep);
    await svc.saveInventorySettings({ stockDeductionPoint: 'PREPARING',
      wastageApprovalThreshold: 2000, expiryAlertDays: 7, wastageAlertQty: 10 }, actor);
    await prisma.menuItem.delete({ where: { id: dish.id } }); // cascades test recipe
  });

  it('partial receiving, PO status, invoice payment/credit outstanding', async () => {
    const supplier = await svc.saveSupplier({ name: `Test Supplier ${stamp}`, isActive: true }, actor);
    const ingredient = await prisma.inventoryItem.findFirst({
      where: { restaurantId: actor.restaurantId, code: `TST-${stamp}` } });
    const po = await svc.createPurchaseOrder({ supplierId: supplier.id,
      lines: [{ inventoryItemId: ingredient.id, quantity: 10, expectedUnitCost: 620 }] }, actor);
    await expect(svc.receiveGoods({ purchaseOrderId: po.id, lines: [{
      purchaseOrderLineId: po.lines[0].id, acceptedQuantity: 1, unitCost: 620 }] }, actor))
      .rejects.toThrow(/approve and send/);
    await svc.transitionPurchaseOrder(po.id, 'PENDING_APPROVAL', actor);
    await svc.transitionPurchaseOrder(po.id, 'APPROVED', actor);
    await svc.transitionPurchaseOrder(po.id, 'SENT', actor);
    await svc.saveInventorySettings({ stockDeductionPoint: 'PREPARING',
      wastageApprovalThreshold: 2000, expiryAlertDays: 7, wastageAlertQty: 10 }, actor);
    const before = (await svc.currentStockMap(actor.restaurantId)).get(ingredient.id);
    await svc.receiveGoods({ purchaseOrderId: po.id, lines: [{
      purchaseOrderLineId: po.lines[0].id, acceptedQuantity: 6, damagedQuantity: 1,
      shortQuantity: 3, unitCost: 620, batchCode: `TST-B-${stamp}`,
      expiryDate: new Date(Date.now() + 5 * 864e5) }] }, actor);
    let fresh = await prisma.purchaseOrder.findUnique({ where: { id: po.id } });
    expect(fresh.status).toBe('PARTIALLY_RECEIVED');
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(before + 6000);
    await svc.receiveGoods({ purchaseOrderId: po.id, lines: [{
      purchaseOrderLineId: po.lines[0].id, acceptedQuantity: 4, unitCost: 620 }] }, actor);
    fresh = await prisma.purchaseOrder.findUnique({ where: { id: po.id } });
    expect(fresh.status).toBe('RECEIVED');

    const invoice = await svc.createSupplierInvoice({ supplierId: supplier.id,
      purchaseOrderId: po.id, invoiceNumber: `TST-INV-${stamp}`, amount: 6200, taxAmount: 300 }, actor);
    await svc.recordSupplierPayment(invoice.id, { amount: 2000, method: 'BANK' }, actor);
    await svc.recordSupplierCreditNote({ supplierId: supplier.id, invoiceId: invoice.id,
      amount: 200, reason: 'damaged goods' }, actor);
    const balance = await svc.invoiceBalance(invoice.id);
    expect(balance.outstanding).toBe(4000);
    expect(balance.invoice.status).toBe('PARTIALLY_PAID');
    await expect(svc.recordSupplierPayment(invoice.id, { amount: 99999 }, actor))
      .rejects.toThrow(/exceeds outstanding/);
  });

  it('stock count approval posts variance; wastage approval threshold gates deduction', async () => {
    const ingredient = await prisma.inventoryItem.findFirst({
      where: { restaurantId: actor.restaurantId, code: `TST-${stamp}` } });
    const count = await svc.createStockCount(actor, 'vitest count');
    const line = count.lines.find((l: { inventoryItemId: string }) => l.inventoryItemId === ingredient.id);
    const expected = Number(line.expectedQty);
    await svc.saveCountLines(count.id, [{ lineId: line.id, countedQty: expected - 100 }], actor);
    await svc.decideStockCount(count.id, true, actor);
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(expected - 100);

    const small = await svc.recordWastage({ inventoryItemId: ingredient.id, quantity: 100,
      unit: 'G', reason: 'SPILLAGE' }, actor);
    expect(small.status).toBe('RECORDED');
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(expected - 200);
    const big = await svc.recordWastage({ inventoryItemId: ingredient.id, quantity: 9000,
      unit: 'G', reason: 'SPOILED' }, actor);
    expect(big.status).toBe('PENDING_APPROVAL');
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(expected - 200);
    await svc.decideWastage(big.id, false, actor);
    expect((await svc.currentStockMap(actor.restaurantId)).get(ingredient.id)).toBe(expected - 200);
  });
});
