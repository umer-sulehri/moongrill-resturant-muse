import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  convertQuantity, countVariance, deductionDue, deriveInvoiceStatus, invoiceOutstanding,
  recipeCost, round2, round3, stockAlerts, toConsumption, weightedAverageCost,
  UNITS, ITEM_TYPES, type RecipeCost,
} from '@/lib/inventory';
import type { Actor } from '@/server/orders';

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const unitEnum = z.enum(UNITS);
async function audit(actorId: string | null, action: string, entityId: string, metadata?: object) {
  await prisma.auditLog.create({ data: { actorId, action, entityType: 'inventory', entityId, metadata } }).catch(() => {});
}
function requirePerm(actor: Actor, key: string) {
  if (!actor?.permissions.has(key)) throw new Error(`This action needs the ${key} permission.`);
}
const dec = (v: unknown) => Number(v ?? 0);

// ---------- stock derivation (§15.1/15.3: current stock comes from movements) ----------
export async function currentStockMap(restaurantId: string): Promise<Map<string, number>> {
  const rows = await prisma.stockMovement.groupBy({
    by: ['inventoryItemId'], where: { restaurantId }, _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.inventoryItemId, round3(dec(r._sum.quantity))]));
}
export async function listInventory(restaurantId: string, opts?: { q?: string; type?: string; page?: number; pageSize?: number }) {
  const page = Math.max(1, opts?.page ?? 1); const pageSize = Math.min(100, opts?.pageSize ?? 50);
  const where = { restaurantId,
    ...(opts?.type ? { itemType: opts.type as never } : {}),
    ...(opts?.q ? { OR: [{ name: { contains: opts.q, mode: 'insensitive' as const } },
      { code: { contains: opts.q, mode: 'insensitive' as const } },
      { category: { contains: opts.q, mode: 'insensitive' as const } }] } : {}) };
  const [total, items, stock] = await Promise.all([
    prisma.inventoryItem.count({ where }),
    prisma.inventoryItem.findMany({ where, include: { preferredSupplier: true },
      orderBy: [{ itemType: 'asc' }, { name: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
    currentStockMap(restaurantId),
  ]);
  return { total, page, pageSize,
    items: items.map((i) => ({ ...i, stock: stock.get(i.id) ?? 0,
      stockValue: round2((stock.get(i.id) ?? 0) * dec(i.averageCost)) })) };
}

export async function getAlerts(restaurantId: string) {
  const settings = await prisma.serviceSettings.upsert({ where: { restaurantId }, update: {}, create: { restaurantId } });
  const [items, stock, batches, wastage] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { restaurantId } }),
    currentStockMap(restaurantId),
    prisma.stockBatch.findMany({ where: { inventoryItem: { restaurantId }, quantityRemaining: { gt: 0 } } }),
    prisma.stockMovement.groupBy({ by: ['inventoryItemId'],
      where: { restaurantId, type: 'WASTAGE', createdAt: { gte: new Date(Date.now() - 7 * 864e5) } },
      _sum: { quantity: true } }),
  ]);
  return stockAlerts(
    items.map((i) => ({ id: i.id, name: i.name, stock: stock.get(i.id) ?? 0, minStock: dec(i.minStock),
      reorderQuantity: dec(i.reorderQuantity), consumptionUnit: i.consumptionUnit, purchaseUnit: i.purchaseUnit,
      conversionFactor: dec(i.conversionFactor), isActive: i.isActive })),
    batches.map((b) => ({ inventoryItemId: b.inventoryItemId, batchCode: b.batchCode,
      expiryDate: b.expiryDate, quantityRemaining: dec(b.quantityRemaining) })),
    wastage.map((w) => ({ inventoryItemId: w.inventoryItemId, quantity: Math.abs(dec(w._sum.quantity)) })),
    { expiryAlertDays: settings.expiryAlertDays, wastageAlertQty: dec(settings.wastageAlertQty) });
}

// ---------- catalog + suppliers ----------
export const inventoryItemSchema = z.object({
  id: z.string().optional(), code: z.string().min(1).max(40), name: z.string().min(1).max(160),
  itemType: z.enum(ITEM_TYPES).default('INGREDIENT'), category: z.string().min(1).max(80).default('General'),
  purchaseUnit: unitEnum, consumptionUnit: unitEnum,
  conversionFactor: z.number().positive().max(1e7), minStock: z.number().min(0).default(0),
  reorderQuantity: z.number().min(0).default(0), preferredSupplierId: z.string().nullable().optional(),
  expiryTracked: z.boolean().default(false), isActive: z.boolean().default(true),
  openingQuantity: z.number().min(0).optional(), openingUnitCost: z.number().min(0).optional(),
});
export async function saveInventoryItem(raw: unknown, actor: Actor) {
  requirePerm(actor, 'inventory.manage');
  const input = inventoryItemSchema.parse(raw);
  const { id, openingQuantity, openingUnitCost, ...data } = input;
  // validate the unit pair is convertible before saving
  convertQuantity(1, data.purchaseUnit, data.consumptionUnit, data);
  const item = id
    ? await prisma.inventoryItem.update({ where: { id }, data })
    : await prisma.inventoryItem.create({ data: { ...data, restaurantId: actor!.restaurantId } });
  if (!id && openingQuantity && openingQuantity > 0) {
    await recordMovement({ inventoryItemId: item.id, type: 'OPENING', quantity: openingQuantity,
      unit: item.purchaseUnit, unitCostPerPurchaseUnit: openingUnitCost ?? 0,
      reason: 'Opening stock', actor });
  }
  await audit(actor!.id, id ? 'inventory.item.update' : 'inventory.item.create', item.id, { code: item.code });
  return item;
}
export async function deleteInventoryItem(id: string, actor: Actor) {
  requirePerm(actor, 'inventory.manage');
  const used = await prisma.stockMovement.count({ where: { inventoryItemId: id } });
  if (used) { // ledger history must survive — deactivate instead
    const item = await prisma.inventoryItem.update({ where: { id }, data: { isActive: false } });
    await audit(actor!.id, 'inventory.item.deactivate', id);
    return item;
  }
  const item = await prisma.inventoryItem.delete({ where: { id } });
  await audit(actor!.id, 'inventory.item.delete', id);
  return item;
}

export const supplierSchema = z.object({
  id: z.string().optional(), name: z.string().min(1).max(160),
  contactPerson: z.string().max(120).nullable().optional(), phone: z.string().max(40).nullable().optional(),
  email: z.string().email().nullable().optional(), address: z.string().max(400).nullable().optional(),
  taxInfo: z.string().max(160).nullable().optional(), paymentTerms: z.string().max(160).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(), isActive: z.boolean().default(true),
});
export async function saveSupplier(raw: unknown, actor: Actor) {
  requirePerm(actor, 'suppliers.manage');
  const { id, ...data } = supplierSchema.parse(raw);
  const supplier = id
    ? await prisma.supplier.update({ where: { id }, data })
    : await prisma.supplier.create({ data: { ...data, restaurantId: actor!.restaurantId } });
  await audit(actor!.id, id ? 'supplier.update' : 'supplier.create', supplier.id, { name: supplier.name });
  return supplier;
}
export async function deleteSupplier(id: string, actor: Actor) {
  requirePerm(actor, 'suppliers.manage');
  const used = await prisma.purchaseOrder.count({ where: { supplierId: id } });
  const supplier = used
    ? await prisma.supplier.update({ where: { id }, data: { isActive: false } })
    : await prisma.supplier.delete({ where: { id } });
  await audit(actor!.id, used ? 'supplier.deactivate' : 'supplier.delete', id);
  return supplier;
}

// ---------- movement ledger ----------
interface MovementInput {
  inventoryItemId: string; type: string; quantity: number; unit: string; // signed in `unit`
  unitCostPerPurchaseUnit?: number; batchCode?: string | null; expiryDate?: Date | null;
  referenceType?: string; referenceId?: string; orderItemId?: string;
  reason?: string; idempotencyKey?: string; actor: Actor; tx?: Tx;
}
/** Single write path for stock (§15.3). Positive = in (batch + weighted avg), negative = out (FEFO). */
export async function recordMovement(input: MovementInput) {
  const db = input.tx ?? prisma;
  const item = await db.inventoryItem.findUniqueOrThrow({ where: { id: input.inventoryItemId } });
  const conv = { purchaseUnit: item.purchaseUnit, consumptionUnit: item.consumptionUnit,
    conversionFactor: dec(item.conversionFactor) };
  const qtyConsumption = toConsumption(input.quantity, input.unit, conv);
  if (qtyConsumption === 0) throw new Error('Movement quantity must not be zero.');
  const unitCostConsumption = input.unitCostPerPurchaseUnit != null
    ? Math.round((input.unitCostPerPurchaseUnit / Math.max(0.0001, toConsumption(1, item.purchaseUnit, conv))) * 10000) / 10000
    : dec(item.averageCost);

  const run = async (tx: Tx) => {
    if (input.idempotencyKey) {
      const existing = await tx.stockMovement.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return [existing];
    }
    const created = [];
    if (qtyConsumption > 0) {
      let batchId: string | null = null;
      if (item.expiryTracked || input.batchCode || input.expiryDate) {
        const batch = await tx.stockBatch.create({ data: { inventoryItemId: item.id,
          batchCode: input.batchCode ?? `B-${Date.now().toString(36).toUpperCase()}`,
          expiryDate: input.expiryDate ?? null, quantityReceived: qtyConsumption,
          quantityRemaining: qtyConsumption, unitCost: unitCostConsumption } });
        batchId = batch.id;
      }
      const stockBefore = dec((await tx.stockMovement.aggregate({
        where: { inventoryItemId: item.id }, _sum: { quantity: true } }))._sum.quantity);
      await tx.inventoryItem.update({ where: { id: item.id }, data: {
        averageCost: weightedAverageCost(stockBefore, dec(item.averageCost), qtyConsumption, unitCostConsumption),
        ...(input.unitCostPerPurchaseUnit != null ? { lastPurchaseCost: input.unitCostPerPurchaseUnit } : {}) } });
      created.push(await tx.stockMovement.create({ data: movementData(input, item, qtyConsumption, unitCostConsumption, batchId) }));
    } else {
      // FEFO allocation across batches; shortfall still recorded (stock may go negative + alert)
      let remaining = -qtyConsumption;
      const batches = await tx.stockBatch.findMany({
        where: { inventoryItemId: item.id, quantityRemaining: { gt: 0 } },
        orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }] });
      for (const batch of batches) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, dec(batch.quantityRemaining));
        await tx.stockBatch.update({ where: { id: batch.id },
          data: { quantityRemaining: round3(dec(batch.quantityRemaining) - take) } });
        created.push(await tx.stockMovement.create({ data: movementData(input, item, -take,
          dec(batch.unitCost) || unitCostConsumption, batch.id,
          input.idempotencyKey ? `${input.idempotencyKey}:${batch.id}` : undefined) }));
        remaining = round3(remaining - take);
      }
      if (remaining > 0) {
        created.push(await tx.stockMovement.create({ data: movementData(input, item, -remaining,
          unitCostConsumption, null,
          input.idempotencyKey ? `${input.idempotencyKey}:shortfall` : undefined) }));
      }
    }
    return created;
  };
  return input.tx ? run(input.tx) : prisma.$transaction(run);
}
function movementData(input: MovementInput, item: { id: string; restaurantId: string; consumptionUnit: string },
  qtyConsumption: number, unitCost: number, batchId: string | null, idempotencyKey?: string) {
  return { restaurantId: item.restaurantId, inventoryItemId: item.id, batchId,
    type: input.type as never, quantity: qtyConsumption, unit: item.consumptionUnit,
    originalQuantity: input.quantity, originalUnit: input.unit,
    unitCost, totalCost: round2(Math.abs(qtyConsumption) * unitCost),
    referenceType: input.referenceType ?? null, referenceId: input.referenceId ?? null,
    orderItemId: input.orderItemId ?? null, actorId: input.actor?.id ?? null,
    reason: input.reason ?? null, idempotencyKey: idempotencyKey ?? input.idempotencyKey ?? null };
}

export const manualMovementSchema = z.object({
  inventoryItemId: z.string().min(1),
  type: z.enum(['ADJUSTMENT', 'DAMAGE', 'SUPPLIER_RETURN', 'CUSTOMER_RETURN', 'OPENING']),
  quantity: z.number().refine((n) => n !== 0, 'Quantity must not be zero.'), unit: unitEnum,
  reason: z.string().min(1).max(500), batchCode: z.string().max(60).nullable().optional(),
  expiryDate: z.coerce.date().nullable().optional(),
});
export async function recordManualMovement(raw: unknown, actor: Actor) {
  requirePerm(actor, 'inventory.adjust');
  const input = manualMovementSchema.parse(raw);
  // Out-types are entered positive in the UI; store signed.
  const signed = ['DAMAGE', 'SUPPLIER_RETURN'].includes(input.type) ? -Math.abs(input.quantity) : input.quantity;
  const movements = await recordMovement({ ...input, quantity: signed, referenceType: 'manual', actor });
  await audit(actor!.id, `inventory.movement.${input.type.toLowerCase()}`, input.inventoryItemId, { quantity: signed });
  return movements;
}

// ---------- recipes + costing (§16.1/16.2) ----------
export const recipeSchema = z.object({
  id: z.string().optional(), menuItemId: z.string().nullable().optional(),
  name: z.string().min(1).max(160), version: z.number().int().min(1).default(1),
  yieldQuantity: z.number().positive().default(1), yieldUnit: z.string().max(30).default('serving'),
  prepInstructions: z.string().max(4000).nullable().optional(),
  prepTimeMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  packagingCost: z.number().min(0).default(0), isActive: z.boolean().default(true),
  effectiveFrom: z.coerce.date().optional(),
  lines: z.array(z.object({
    inventoryItemId: z.string().nullable().optional(), subRecipeId: z.string().nullable().optional(),
    quantity: z.number().positive(), unit: z.string().min(1).max(20),
    appliesToVariant: z.string().max(80).nullable().optional(),
    appliesToAddOn: z.string().max(80).nullable().optional(),
  })).min(1).max(80),
});
export async function saveRecipe(raw: unknown, actor: Actor) {
  requirePerm(actor, 'recipes.manage');
  const input = recipeSchema.parse(raw);
  for (const line of input.lines) {
    if (Boolean(line.inventoryItemId) === Boolean(line.subRecipeId))
      throw new Error('Each recipe line needs exactly one ingredient or sub-recipe.');
    if (line.subRecipeId && line.subRecipeId === input.id) throw new Error('A recipe cannot contain itself.');
  }
  const recipe = await prisma.$transaction(async (tx) => {
    const data = { restaurantId: actor!.restaurantId, menuItemId: input.menuItemId ?? null, name: input.name,
      version: input.version, yieldQuantity: input.yieldQuantity, yieldUnit: input.yieldUnit,
      prepInstructions: input.prepInstructions ?? null, prepTimeMinutes: input.prepTimeMinutes ?? null,
      packagingCost: input.packagingCost, isActive: input.isActive,
      effectiveFrom: input.effectiveFrom ?? new Date() };
    const saved = input.id
      ? await tx.recipe.update({ where: { id: input.id }, data })
      : await tx.recipe.create({ data });
    await tx.recipeLine.deleteMany({ where: { recipeId: saved.id } });
    await tx.recipeLine.createMany({ data: input.lines.map((l, i) => ({ recipeId: saved.id,
      inventoryItemId: l.inventoryItemId ?? null, subRecipeId: l.subRecipeId ?? null,
      quantity: l.quantity, unit: l.unit, appliesToVariant: l.appliesToVariant ?? null,
      appliesToAddOn: l.appliesToAddOn ?? null, sortOrder: i })) });
    if (saved.isActive && saved.menuItemId) // one active version per dish
      await tx.recipe.updateMany({ where: { menuItemId: saved.menuItemId, id: { not: saved.id } },
        data: { isActive: false } });
    return saved;
  });
  await audit(actor!.id, input.id ? 'recipe.update' : 'recipe.create', recipe.id, { name: recipe.name, version: recipe.version });
  return recipe;
}
export async function deleteRecipe(id: string, actor: Actor) {
  requirePerm(actor, 'recipes.manage');
  const usedAsSub = await prisma.recipeLine.count({ where: { subRecipeId: id } });
  if (usedAsSub) throw new Error('Recipe is used as a sub-recipe — remove it from parent recipes first.');
  const recipe = await prisma.recipe.delete({ where: { id } });
  await audit(actor!.id, 'recipe.delete', id);
  return recipe;
}

interface ExpandedLine { inventoryItemId: string; quantity: number } // consumption units, per batch
/** Expand a recipe (incl. sub-recipes) to ingredient quantities, honouring variant/add-on rules. */
export async function expandRecipe(recipeId: string, opts?: { optionNames?: string[]; seen?: Set<string> }): Promise<ExpandedLine[]> {
  const seen = opts?.seen ?? new Set<string>();
  if (seen.has(recipeId)) throw new Error('Recipe contains a sub-recipe cycle.');
  seen.add(recipeId);
  const recipe = await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId },
    include: { lines: { include: { inventoryItem: true, subRecipe: true }, orderBy: { sortOrder: 'asc' } } } });
  const options = new Set((opts?.optionNames ?? []).map((n) => n.toLowerCase()));
  const out = new Map<string, number>();
  for (const line of recipe.lines) {
    if (line.appliesToVariant && !options.has(line.appliesToVariant.toLowerCase())) continue;
    if (line.appliesToAddOn && !options.has(line.appliesToAddOn.toLowerCase())) continue;
    if (line.inventoryItem) {
      const qty = toConsumption(dec(line.quantity), line.unit, {
        purchaseUnit: line.inventoryItem.purchaseUnit, consumptionUnit: line.inventoryItem.consumptionUnit,
        conversionFactor: dec(line.inventoryItem.conversionFactor) });
      out.set(line.inventoryItem.id, round3((out.get(line.inventoryItem.id) ?? 0) + qty));
    } else if (line.subRecipe) {
      const factor = dec(line.quantity) / Math.max(0.001, dec(line.subRecipe.yieldQuantity));
      for (const sub of await expandRecipe(line.subRecipe.id, { optionNames: opts?.optionNames, seen: new Set(seen) }))
        out.set(sub.inventoryItemId, round3((out.get(sub.inventoryItemId) ?? 0) + sub.quantity * factor));
    }
  }
  return [...out.entries()].map(([inventoryItemId, quantity]) => ({ inventoryItemId, quantity }));
}

export async function recipeCosting(recipeId: string): Promise<RecipeCost & { recipeName: string }> {
  const recipe = await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId }, include: { menuItem: true } });
  const expanded = await expandRecipe(recipeId);
  const items = await prisma.inventoryItem.findMany({ where: { id: { in: expanded.map((e) => e.inventoryItemId) } } });
  const costById = new Map(items.map((i) => [i.id, dec(i.averageCost)]));
  const cost = recipeCost(
    expanded.map((e) => ({ quantity: e.quantity, unitCost: costById.get(e.inventoryItemId) ?? 0 })),
    dec(recipe.packagingCost), dec(recipe.yieldQuantity), dec(recipe.menuItem?.price ?? 0));
  return { ...cost, recipeName: recipe.name };
}

// ---------- automatic consumption (§16.3) ----------
/**
 * Deduct recipe ingredients for an order once it reaches the configured point.
 * Idempotent per order item + ingredient. Returns movements created (0 if not due / already done).
 */
export async function deductOrderStock(orderId: string, actor: Actor = null): Promise<number> {
  const order = await prisma.order.findUnique({ where: { id: orderId },
    include: { items: { where: { isAdjustment: false }, include: { options: true } } } });
  if (!order || order.status === 'CANCELLED') return 0;
  const settings = await prisma.serviceSettings.upsert({ where: { restaurantId: order.restaurantId },
    update: {}, create: { restaurantId: order.restaurantId } });
  if (!deductionDue(settings.stockDeductionPoint, order.status)) return 0;
  let created = 0;
  for (const item of order.items) {
    if (!item.menuItemId) continue;
    const recipe = await prisma.recipe.findFirst({
      where: { menuItemId: item.menuItemId, isActive: true }, orderBy: { version: 'desc' } });
    if (!recipe) continue;
    const expanded = await expandRecipe(recipe.id, { optionNames: item.options.map((o) => o.optionName) });
    let itemCost = 0;
    for (const line of expanded) {
      const inv = await prisma.inventoryItem.findUnique({ where: { id: line.inventoryItemId } });
      if (!inv) continue;
      const qty = round3((line.quantity / Math.max(0.001, dec(recipe.yieldQuantity))) * item.quantity);
      if (qty <= 0) continue;
      const key = `sale:${item.id}:${line.inventoryItemId}`;
      const existing = await prisma.stockMovement.findFirst({
        where: { OR: [{ idempotencyKey: key }, { idempotencyKey: { startsWith: `${key}:` } }] } });
      if (existing) { itemCost += dec(existing.totalCost); continue; }
      const movements = await recordMovement({ inventoryItemId: line.inventoryItemId,
        type: 'SALE_CONSUMPTION', quantity: -qty, unit: inv.consumptionUnit,
        referenceType: 'order', referenceId: order.id, orderItemId: item.id,
        reason: `Order ${order.number} — ${item.nameSnapshot}`, idempotencyKey: key, actor });
      created += movements.length;
      itemCost += movements.reduce((s, m) => s + dec(m.totalCost), 0);
    }
    if (itemCost > 0 && item.costSnapshot == null)
      await prisma.orderItem.update({ where: { id: item.id }, data: { costSnapshot: round2(itemCost) } });
  }
  if (created) await audit(actor?.id ?? null, 'inventory.sale_consumption', order.id,
    { number: order.number, point: settings.stockDeductionPoint, movements: created });
  return created;
}

/**
 * Cancellation compensation (§16.3): ingredients return to stock ONLY when the
 * order was cancelled before preparation started. Prepared/perishable food is
 * never silently returned — record wastage instead.
 */
export async function reverseOrderStock(orderId: string, actor: Actor = null): Promise<number> {
  const order = await prisma.order.findUnique({ where: { id: orderId },
    include: { items: { where: { isAdjustment: false } } } });
  if (!order) return 0;
  const prepared = order.items.some((i) => ['PREPARING', 'READY', 'SERVED'].includes(i.kitchenStatus));
  if (prepared) return 0;
  const consumptions = await prisma.stockMovement.findMany({
    where: { referenceType: 'order', referenceId: orderId, type: 'SALE_CONSUMPTION' } });
  let created = 0;
  for (const m of consumptions) {
    const key = `cancel-return:${m.id}`;
    if (await prisma.stockMovement.findUnique({ where: { idempotencyKey: key } })) continue;
    const movements = await recordMovement({ inventoryItemId: m.inventoryItemId,
      type: 'CANCELLATION_RETURN', quantity: Math.abs(dec(m.quantity)), unit: m.unit,
      referenceType: 'order', referenceId: orderId, orderItemId: m.orderItemId ?? undefined,
      reason: `Order ${order.number} cancelled before preparation`, idempotencyKey: key, actor });
    created += movements.length;
  }
  if (created) await audit(actor?.id ?? null, 'inventory.cancellation_return', orderId, { movements: created });
  return created;
}

/** Stock-managed dishes (§8.4): enough ingredient stock for the requested quantity? */
export async function stockManagedShortages(menuItemId: string, quantity: number): Promise<string[]> {
  const recipe = await prisma.recipe.findFirst({ where: { menuItemId, isActive: true },
    orderBy: { version: 'desc' } });
  if (!recipe) return [];
  const expanded = await expandRecipe(recipe.id);
  const shortages: string[] = [];
  for (const line of expanded) {
    const need = round3((line.quantity / Math.max(0.001, dec(recipe.yieldQuantity))) * quantity);
    const have = dec((await prisma.stockMovement.aggregate({
      where: { inventoryItemId: line.inventoryItemId }, _sum: { quantity: true } }))._sum.quantity);
    if (have < need) {
      const inv = await prisma.inventoryItem.findUnique({ where: { id: line.inventoryItemId } });
      shortages.push(`${inv?.name ?? 'ingredient'} (${round3(have)}/${need} ${inv?.consumptionUnit ?? ''})`);
    }
  }
  return shortages;
}

// ---------- stock counts (§15.5) + wastage (§15.6) ----------
export async function createStockCount(actor: Actor, notes?: string) {
  requirePerm(actor, 'inventory.adjust');
  const [items, stock] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { restaurantId: actor!.restaurantId, isActive: true } }),
    currentStockMap(actor!.restaurantId)]);
  const count = await prisma.stockCount.create({ data: { restaurantId: actor!.restaurantId,
    notes: notes ?? null, createdById: actor!.id,
    lines: { create: items.map((i) => ({ inventoryItemId: i.id, expectedQty: stock.get(i.id) ?? 0 })) } },
    include: { lines: true } });
  await audit(actor!.id, 'inventory.count.create', count.id, { lines: count.lines.length });
  return count;
}
export async function saveCountLines(countId: string, counted: { lineId: string; countedQty: number }[], actor: Actor) {
  requirePerm(actor, 'inventory.adjust');
  const count = await prisma.stockCount.findUniqueOrThrow({ where: { id: countId } });
  if (!['DRAFT', 'PENDING_APPROVAL'].includes(count.status)) throw new Error('This count is already decided.');
  await prisma.$transaction(counted.map((c) => prisma.stockCountLine.update({
    where: { id: c.lineId }, data: { countedQty: c.countedQty } })));
  return prisma.stockCount.update({ where: { id: countId }, data: { status: 'PENDING_APPROVAL' },
    include: { lines: { include: { inventoryItem: true } } } });
}
export async function decideStockCount(countId: string, approve: boolean, actor: Actor) {
  requirePerm(actor, 'inventory.adjust');
  const count = await prisma.stockCount.findUniqueOrThrow({ where: { id: countId },
    include: { lines: { include: { inventoryItem: true } } } });
  if (count.status !== 'PENDING_APPROVAL') throw new Error('Only a pending count can be approved or rejected.');
  if (!approve) {
    const rejected = await prisma.stockCount.update({ where: { id: countId }, data: { status: 'REJECTED' } });
    await audit(actor!.id, 'inventory.count.reject', countId);
    return rejected;
  }
  let adjustments = 0;
  for (const line of count.lines) {
    if (line.countedQty == null) continue;
    const variance = countVariance(dec(line.expectedQty), dec(line.countedQty));
    if (variance === 0) continue;
    await recordMovement({ inventoryItemId: line.inventoryItemId, type: 'COUNT_RECONCILIATION',
      quantity: variance, unit: line.inventoryItem.consumptionUnit, referenceType: 'stock_count',
      referenceId: countId, reason: `Stock count variance (expected ${dec(line.expectedQty)}, counted ${dec(line.countedQty)})`,
      idempotencyKey: `count:${countId}:${line.inventoryItemId}`, actor });
    adjustments++;
  }
  const approved = await prisma.stockCount.update({ where: { id: countId },
    data: { status: 'APPROVED', approvedById: actor!.id, approvedAt: new Date() } });
  await audit(actor!.id, 'inventory.count.approve', countId, { adjustments });
  return approved;
}

export const wastageSchema = z.object({
  inventoryItemId: z.string().min(1), quantity: z.number().positive(), unit: unitEnum,
  reason: z.enum(['EXPIRED', 'DAMAGED', 'OVER_PREPARED', 'SPOILED', 'SPILLAGE', 'OTHER']).default('OTHER'),
  imagePath: z.string().max(500).nullable().optional(), notes: z.string().max(1000).nullable().optional(),
});
export async function recordWastage(raw: unknown, actor: Actor) {
  requirePerm(actor, 'inventory.adjust');
  const input = wastageSchema.parse(raw);
  const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: input.inventoryItemId } });
  const qtyConsumption = toConsumption(input.quantity, input.unit, {
    purchaseUnit: item.purchaseUnit, consumptionUnit: item.consumptionUnit,
    conversionFactor: dec(item.conversionFactor) });
  const estimatedCost = round2(qtyConsumption * dec(item.averageCost));
  const settings = await prisma.serviceSettings.upsert({ where: { restaurantId: actor!.restaurantId },
    update: {}, create: { restaurantId: actor!.restaurantId } });
  const needsApproval = estimatedCost > dec(settings.wastageApprovalThreshold);
  const record = await prisma.wastageRecord.create({ data: { restaurantId: actor!.restaurantId,
    inventoryItemId: item.id, quantity: qtyConsumption, unit: item.consumptionUnit, reason: input.reason,
    estimatedCost, status: needsApproval ? 'PENDING_APPROVAL' : 'RECORDED',
    imagePath: input.imagePath ?? null, notes: input.notes ?? null, actorId: actor!.id } });
  if (!needsApproval) await postWastageMovement(record.id, actor);
  await audit(actor!.id, 'inventory.wastage.record', record.id, { estimatedCost, needsApproval });
  return record;
}
async function postWastageMovement(wastageId: string, actor: Actor) {
  const record = await prisma.wastageRecord.findUniqueOrThrow({ where: { id: wastageId } });
  await recordMovement({ inventoryItemId: record.inventoryItemId, type: 'WASTAGE',
    quantity: -dec(record.quantity), unit: record.unit, referenceType: 'wastage',
    referenceId: record.id, reason: `Wastage: ${record.reason}`, idempotencyKey: `wastage:${record.id}`, actor });
}
export async function decideWastage(wastageId: string, approve: boolean, actor: Actor) {
  requirePerm(actor, 'inventory.adjust');
  const record = await prisma.wastageRecord.findUniqueOrThrow({ where: { id: wastageId } });
  if (record.status !== 'PENDING_APPROVAL') throw new Error('Only pending wastage can be decided.');
  if (approve) await postWastageMovement(wastageId, actor);
  const updated = await prisma.wastageRecord.update({ where: { id: wastageId },
    data: { status: approve ? 'RECORDED' : 'REJECTED', approvedById: actor!.id } });
  await audit(actor!.id, approve ? 'inventory.wastage.approve' : 'inventory.wastage.reject', wastageId);
  return updated;
}

// ---------- purchasing (§17) ----------
export const purchaseOrderSchema = z.object({
  supplierId: z.string().min(1), expectedDate: z.coerce.date().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  lines: z.array(z.object({ inventoryItemId: z.string().min(1), quantity: z.number().positive(),
    expectedUnitCost: z.number().min(0).default(0) })).min(1).max(100),
});
const poRef = () => `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
export async function createPurchaseOrder(raw: unknown, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  const input = purchaseOrderSchema.parse(raw);
  const items = await prisma.inventoryItem.findMany({
    where: { id: { in: input.lines.map((l) => l.inventoryItemId) }, restaurantId: actor!.restaurantId } });
  if (items.length !== new Set(input.lines.map((l) => l.inventoryItemId)).size)
    throw new Error('A purchase line references an unknown inventory item.');
  const po = await prisma.purchaseOrder.create({ data: { restaurantId: actor!.restaurantId,
    number: poRef(), supplierId: input.supplierId, expectedDate: input.expectedDate ?? null,
    notes: input.notes ?? null, createdById: actor!.id,
    lines: { create: input.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: l.quantity,
      unit: items.find((i) => i.id === l.inventoryItemId)!.purchaseUnit,
      expectedUnitCost: l.expectedUnitCost })) } },
    include: { lines: { include: { inventoryItem: true } }, supplier: true } });
  await audit(actor!.id, 'purchase_order.create', po.id, { number: po.number });
  return po;
}
const PO_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'], PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['SENT', 'CANCELLED'], SENT: ['CANCELLED'],
  PARTIALLY_RECEIVED: [], RECEIVED: [], CANCELLED: [] };
export async function transitionPurchaseOrder(poId: string, to: string, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  const po = await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: poId } });
  if (!(PO_TRANSITIONS[po.status] ?? []).includes(to))
    throw new Error(`Purchase order cannot move from ${po.status} to ${to}.`);
  const updated = await prisma.purchaseOrder.update({ where: { id: poId },
    data: { status: to as never,
      ...(to === 'APPROVED' ? { approvedById: actor!.id, approvedAt: new Date() } : {}) } });
  await audit(actor!.id, `purchase_order.${to.toLowerCase()}`, poId, { number: po.number });
  return updated;
}

export const goodsReceiptSchema = z.object({
  purchaseOrderId: z.string().min(1), notes: z.string().max(1000).nullable().optional(),
  lines: z.array(z.object({ purchaseOrderLineId: z.string().min(1),
    acceptedQuantity: z.number().min(0).default(0), damagedQuantity: z.number().min(0).default(0),
    shortQuantity: z.number().min(0).default(0), unitCost: z.number().min(0).default(0),
    batchCode: z.string().max(60).nullable().optional(),
    expiryDate: z.coerce.date().nullable().optional() })).min(1).max(100),
});
/** Receiving (§17.3): movements only for accepted quantities; partial receipts supported. */
export async function receiveGoods(raw: unknown, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  const input = goodsReceiptSchema.parse(raw);
  const po = await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: input.purchaseOrderId },
    include: { lines: { include: { inventoryItem: true } } } });
  if (!['APPROVED', 'SENT', 'PARTIALLY_RECEIVED'].includes(po.status))
    throw new Error(`Cannot receive against a ${po.status} purchase order — approve and send it first.`);
  const receipt = await prisma.$transaction(async (tx) => {
    const created = await tx.goodsReceipt.create({ data: { purchaseOrderId: po.id,
      receivedById: actor!.id, notes: input.notes ?? null } });
    for (const line of input.lines) {
      const poLine = po.lines.find((l) => l.id === line.purchaseOrderLineId);
      if (!poLine) throw new Error('A receipt line does not belong to this purchase order.');
      const remaining = round3(dec(poLine.quantity) - dec(poLine.receivedQuantity));
      if (line.acceptedQuantity > remaining + 0.0005)
        throw new Error(`${poLine.inventoryItem.name}: accepted ${line.acceptedQuantity} exceeds outstanding ${remaining} ${poLine.unit}.`);
      await tx.goodsReceiptLine.create({ data: { goodsReceiptId: created.id,
        purchaseOrderLineId: poLine.id, acceptedQuantity: line.acceptedQuantity,
        damagedQuantity: line.damagedQuantity, shortQuantity: line.shortQuantity,
        unitCost: line.unitCost, batchCode: line.batchCode ?? null, expiryDate: line.expiryDate ?? null } });
      if (line.acceptedQuantity > 0) {
        await recordMovement({ inventoryItemId: poLine.inventoryItemId, type: 'PURCHASE_RECEIPT',
          quantity: line.acceptedQuantity, unit: poLine.unit,
          unitCostPerPurchaseUnit: line.unitCost, batchCode: line.batchCode,
          expiryDate: line.expiryDate, referenceType: 'goods_receipt', referenceId: created.id,
          reason: `Received against ${po.number}`, actor, tx });
        await tx.purchaseOrderLine.update({ where: { id: poLine.id },
          data: { receivedQuantity: round3(dec(poLine.receivedQuantity) + line.acceptedQuantity) } });
      }
    }
    const freshLines = await tx.purchaseOrderLine.findMany({ where: { purchaseOrderId: po.id } });
    const fully = freshLines.every((l) => dec(l.receivedQuantity) >= dec(l.quantity) - 0.0005);
    await tx.purchaseOrder.update({ where: { id: po.id },
      data: { status: fully ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
    return created;
  });
  await audit(actor!.id, 'goods_receipt.create', receipt.id, { po: po.number });
  return prisma.goodsReceipt.findUniqueOrThrow({ where: { id: receipt.id },
    include: { lines: { include: { purchaseOrderLine: { include: { inventoryItem: true } } } },
      purchaseOrder: true } });
}

// ---------- supplier invoices / payments / credits (§17.4) ----------
export const supplierInvoiceSchema = z.object({
  supplierId: z.string().min(1), purchaseOrderId: z.string().nullable().optional(),
  goodsReceiptId: z.string().nullable().optional(), invoiceNumber: z.string().min(1).max(80),
  invoiceDate: z.coerce.date().optional(), dueDate: z.coerce.date().nullable().optional(),
  amount: z.number().positive(), taxAmount: z.number().min(0).default(0),
  notes: z.string().max(1000).nullable().optional(),
});
export async function createSupplierInvoice(raw: unknown, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  const input = supplierInvoiceSchema.parse(raw);
  if (input.taxAmount > input.amount) throw new Error('Tax cannot exceed the invoice amount.');
  const invoice = await prisma.supplierInvoice.create({ data: { restaurantId: actor!.restaurantId,
    ...input, purchaseOrderId: input.purchaseOrderId ?? null, goodsReceiptId: input.goodsReceiptId ?? null,
    dueDate: input.dueDate ?? null, notes: input.notes ?? null,
    status: deriveInvoiceStatus(input.amount, 0, 0, input.dueDate ?? null) as never } });
  await audit(actor!.id, 'supplier_invoice.create', invoice.id, { number: invoice.invoiceNumber });
  return invoice;
}
async function refreshInvoiceStatus(invoiceId: string) {
  const invoice = await prisma.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId },
    include: { payments: true, creditNotes: true } });
  if (invoice.status === 'VOID') return invoice;
  const paid = invoice.payments.reduce((s, p) => s + dec(p.amount), 0);
  const credited = invoice.creditNotes.reduce((s, c) => s + dec(c.amount), 0);
  return prisma.supplierInvoice.update({ where: { id: invoiceId },
    data: { status: deriveInvoiceStatus(dec(invoice.amount), paid, credited, invoice.dueDate) as never } });
}
export async function invoiceBalance(invoiceId: string) {
  const invoice = await prisma.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId },
    include: { payments: true, creditNotes: true, supplier: true } });
  const paid = round2(invoice.payments.reduce((s, p) => s + dec(p.amount), 0));
  const credited = round2(invoice.creditNotes.reduce((s, c) => s + dec(c.amount), 0));
  return { invoice, paid, credited,
    outstanding: invoiceOutstanding(dec(invoice.amount), [paid], [credited]) };
}
export async function recordSupplierPayment(invoiceId: string,
  input: { amount: number; method?: string; reference?: string }, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  if (!(input.amount > 0)) throw new Error('Payment amount must be positive.');
  const { outstanding } = await invoiceBalance(invoiceId);
  if (input.amount > outstanding + 0.005)
    throw new Error(`Payment exceeds outstanding balance (${outstanding}).`);
  const payment = await prisma.supplierPayment.create({ data: { invoiceId, amount: input.amount,
    method: input.method ?? 'BANK', reference: input.reference ?? null, actorId: actor!.id } });
  await refreshInvoiceStatus(invoiceId);
  await import('@/server/finance').then((m) => m.syncSupplierPayment(payment.id, actor!.id)).catch(() => {});
  await audit(actor!.id, 'supplier_payment.create', invoiceId, { amount: input.amount });
  return payment;
}
export async function recordSupplierCreditNote(input: { supplierId: string; invoiceId?: string | null;
  amount: number; reason?: string }, actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  if (!(input.amount > 0)) throw new Error('Credit amount must be positive.');
  if (input.invoiceId) {
    const { outstanding } = await invoiceBalance(input.invoiceId);
    if (input.amount > outstanding + 0.005)
      throw new Error(`Credit exceeds outstanding balance (${outstanding}).`);
  }
  const note = await prisma.supplierCreditNote.create({ data: { supplierId: input.supplierId,
    invoiceId: input.invoiceId ?? null, amount: input.amount, reason: input.reason ?? null,
    actorId: actor!.id } });
  if (input.invoiceId) await refreshInvoiceStatus(input.invoiceId);
  await audit(actor!.id, 'supplier_credit_note.create', note.id, { amount: input.amount });
  return note;
}
/** Supplier return: stock out + optional credit note against an invoice. */
export async function recordSupplierReturn(input: { inventoryItemId: string; quantity: number;
  unit: string; supplierId: string; invoiceId?: string | null; creditAmount?: number; reason: string },
  actor: Actor) {
  requirePerm(actor, 'purchases.manage');
  const movements = await recordMovement({ inventoryItemId: input.inventoryItemId,
    type: 'SUPPLIER_RETURN', quantity: -Math.abs(input.quantity), unit: input.unit,
    referenceType: 'supplier_return', reason: input.reason, actor });
  let creditNote = null;
  if (input.creditAmount && input.creditAmount > 0)
    creditNote = await recordSupplierCreditNote({ supplierId: input.supplierId,
      invoiceId: input.invoiceId, amount: input.creditAmount, reason: input.reason }, actor);
  await audit(actor!.id, 'supplier_return.create', input.inventoryItemId, { quantity: input.quantity });
  return { movements, creditNote };
}

// ---------- inventory settings ----------
export const inventorySettingsSchema = z.object({
  stockDeductionPoint: z.enum(['ACCEPTANCE', 'PREPARING', 'COMPLETION']),
  wastageApprovalThreshold: z.number().min(0), expiryAlertDays: z.number().int().min(0).max(365),
  wastageAlertQty: z.number().min(0),
});
export async function saveInventorySettings(raw: unknown, actor: Actor) {
  requirePerm(actor, 'inventory.manage');
  const input = inventorySettingsSchema.parse(raw);
  const settings = await prisma.serviceSettings.upsert({ where: { restaurantId: actor!.restaurantId },
    update: input, create: { restaurantId: actor!.restaurantId, ...input } });
  await audit(actor!.id, 'inventory.settings.update', settings.id, { ...input });
  return settings;
}
