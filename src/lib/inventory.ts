// Pure inventory logic (project.md §15–§17): controlled unit conversion,
// recipe costing, alerts, variance, reorder + invoice maths. No DB access.
export const UNITS = ['KG', 'G', 'L', 'ML', 'PIECE', 'PACK', 'BOTTLE', 'CARTON'] as const;
export type Unit = (typeof UNITS)[number];
export const ITEM_TYPES = ['INGREDIENT', 'RAW_MATERIAL', 'BEVERAGE', 'PACKAGING', 'CLEANING', 'OTHER'] as const;

const FIXED: Record<string, number> = { 'KG>G': 1000, 'G>KG': 0.001, 'L>ML': 1000, 'ML>L': 0.001 };
export const round3 = (n: number) => Math.round(n * 1000) / 1000;
export const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Convertible { purchaseUnit: string; consumptionUnit: string; conversionFactor: number }

/**
 * Controlled conversion (§15.2): fixed mass/volume factors, the item's own
 * purchase↔consumption factor, identity — everything else is rejected.
 */
export function convertQuantity(qty: number, from: string, to: string, item?: Convertible): number {
  if (from === to) return round3(qty);
  const fixed = FIXED[`${from}>${to}`];
  if (fixed) return round3(qty * fixed);
  if (item) {
    if (from === item.purchaseUnit && to === item.consumptionUnit)
      return round3(qty * item.conversionFactor);
    if (from === item.consumptionUnit && to === item.purchaseUnit)
      return round3(qty / item.conversionFactor);
    // via consumption unit when one side is a fixed-dimension partner
    const toConsumption = FIXED[`${from}>${item.consumptionUnit}`];
    if (toConsumption && to === item.purchaseUnit)
      return round3((qty * toConsumption) / item.conversionFactor);
    const fromConsumption = FIXED[`${item.consumptionUnit}>${to}`];
    if (from === item.purchaseUnit && fromConsumption)
      return round3(qty * item.conversionFactor * fromConsumption);
  }
  throw new Error(`Cannot convert ${from} to ${to} — no controlled conversion rule.`);
}
export const toConsumption = (qty: number, unit: string, item: Convertible) =>
  convertQuantity(qty, unit, item.consumptionUnit, item);
export const toPurchase = (qty: number, unit: string, item: Convertible) =>
  convertQuantity(qty, unit, item.purchaseUnit, item);

/** Weighted average cost per consumption unit after a receipt. */
export function weightedAverageCost(stockBefore: number, avgBefore: number, qtyIn: number, unitCostIn: number): number {
  if (qtyIn <= 0) return avgBefore;
  const base = Math.max(0, stockBefore);
  const total = base + qtyIn;
  if (total <= 0) return unitCostIn;
  return Math.round(((base * avgBefore + qtyIn * unitCostIn) / total) * 10000) / 10000;
}

export interface RecipeCostLine { quantity: number; unitCost: number } // qty in consumption units, per batch
export interface RecipeCost {
  ingredientCost: number; packagingCost: number; batchCost: number;
  costPerServing: number; sellingPrice: number; grossMargin: number; foodCostPercent: number;
}
export function recipeCost(lines: RecipeCostLine[], packagingCost: number, yieldQuantity: number, sellingPrice: number): RecipeCost {
  const ingredientCost = round2(lines.reduce((s, l) => s + l.quantity * l.unitCost, 0));
  const batchCost = round2(ingredientCost + packagingCost);
  const costPerServing = round2(batchCost / Math.max(0.001, yieldQuantity));
  return { ingredientCost, packagingCost: round2(packagingCost), batchCost, costPerServing,
    sellingPrice: round2(sellingPrice), grossMargin: round2(sellingPrice - costPerServing),
    foodCostPercent: sellingPrice > 0 ? round2((costPerServing / sellingPrice) * 100) : 0 };
}

export type AlertKind = 'OUT_OF_STOCK' | 'LOW_STOCK' | 'EXPIRING_SOON' | 'EXPIRED_BATCH' | 'UNUSUAL_WASTAGE' | 'REORDER';
export interface StockAlert { kind: AlertKind; itemId: string; itemName: string; detail: string; suggestedOrderQty?: number }

export function stockAlerts(
  items: { id: string; name: string; stock: number; minStock: number; reorderQuantity: number;
    consumptionUnit: string; purchaseUnit: string; conversionFactor: number; isActive: boolean }[],
  batches: { inventoryItemId: string; batchCode: string; expiryDate: Date | null; quantityRemaining: number }[],
  wastage7d: { inventoryItemId: string; quantity: number }[],
  opts: { expiryAlertDays: number; wastageAlertQty: number; now?: Date },
): StockAlert[] {
  const now = opts.now ?? new Date();
  const alerts: StockAlert[] = [];
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const i of items) {
    if (!i.isActive) continue;
    if (i.stock <= 0) alerts.push({ kind: 'OUT_OF_STOCK', itemId: i.id, itemName: i.name,
      detail: `0 ${i.consumptionUnit} in stock` });
    else if (i.minStock > 0 && i.stock <= i.minStock) alerts.push({ kind: 'LOW_STOCK', itemId: i.id, itemName: i.name,
      detail: `${round3(i.stock)} ${i.consumptionUnit} left (minimum ${i.minStock})` });
    if (i.stock <= i.minStock && i.reorderQuantity > 0) {
      const deficitPurchase = i.conversionFactor > 0
        ? Math.max(0, (i.minStock - i.stock)) / i.conversionFactor : 0;
      alerts.push({ kind: 'REORDER', itemId: i.id, itemName: i.name,
        detail: `Reorder from preferred supplier`,
        suggestedOrderQty: round3(Math.max(i.reorderQuantity, Math.ceil(deficitPurchase))) });
    }
  }
  for (const b of batches) {
    if (!b.expiryDate || b.quantityRemaining <= 0) continue;
    const item = byId.get(b.inventoryItemId); if (!item) continue;
    const days = (b.expiryDate.getTime() - now.getTime()) / 864e5;
    if (days < 0) alerts.push({ kind: 'EXPIRED_BATCH', itemId: item.id, itemName: item.name,
      detail: `Batch ${b.batchCode} expired ${b.expiryDate.toISOString().slice(0, 10)} (${round3(b.quantityRemaining)} ${item.consumptionUnit} left)` });
    else if (days <= opts.expiryAlertDays) alerts.push({ kind: 'EXPIRING_SOON', itemId: item.id, itemName: item.name,
      detail: `Batch ${b.batchCode} expires ${b.expiryDate.toISOString().slice(0, 10)} (${round3(b.quantityRemaining)} ${item.consumptionUnit} left)` });
  }
  for (const w of wastage7d) {
    const item = byId.get(w.inventoryItemId); if (!item) continue;
    if (w.quantity >= opts.wastageAlertQty) alerts.push({ kind: 'UNUSUAL_WASTAGE', itemId: item.id, itemName: item.name,
      detail: `${round3(w.quantity)} ${item.consumptionUnit} wasted in the last 7 days` });
  }
  const order: AlertKind[] = ['EXPIRED_BATCH', 'OUT_OF_STOCK', 'LOW_STOCK', 'EXPIRING_SOON', 'UNUSUAL_WASTAGE', 'REORDER'];
  return alerts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

export const countVariance = (expected: number, counted: number) => round3(counted - expected);
export const poLineTotal = (qty: number, unitCost: number) => round2(qty * unitCost);
export function invoiceOutstanding(amount: number, payments: number[], creditNotes: number[]): number {
  return round2(amount - payments.reduce((s, p) => s + p, 0) - creditNotes.reduce((s, c) => s + c, 0));
}
export function deriveInvoiceStatus(amount: number, paid: number, credited: number, dueDate: Date | null, now = new Date()): string {
  const outstanding = round2(amount - paid - credited);
  if (outstanding <= 0) return 'PAID';
  if (dueDate && dueDate < now) return 'OVERDUE';
  return paid + credited > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
}
export const DEDUCTION_POINTS = ['ACCEPTANCE', 'PREPARING', 'COMPLETION'] as const;
export type DeductionPoint = (typeof DEDUCTION_POINTS)[number];
/** Has the order reached the configured deduction point? (§16.3) */
export function deductionDue(point: string, orderStatus: string): boolean {
  const rank: Record<string, number> = { DRAFT: 0, PENDING_CONFIRMATION: 1, CONFIRMED: 2, ACCEPTED: 3,
    PREPARING: 4, READY: 5, OUT_FOR_DELIVERY: 6, COMPLETED: 7, CANCELLED: -1 };
  const need = point === 'ACCEPTANCE' ? 2 : point === 'COMPLETION' ? 7 : 4;
  return (rank[orderStatus] ?? 0) >= need;
}
