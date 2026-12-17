import { describe, expect, it } from 'vitest';
import {
  convertQuantity, countVariance, deductionDue, deriveInvoiceStatus, invoiceOutstanding,
  recipeCost, stockAlerts, weightedAverageCost,
} from '@/lib/inventory';

const chicken = { purchaseUnit: 'KG', consumptionUnit: 'G', conversionFactor: 1000 };
const buns = { purchaseUnit: 'PACK', consumptionUnit: 'PIECE', conversionFactor: 12 };

describe('controlled unit conversion (§15.2)', () => {
  it('converts fixed mass/volume and item factors both ways', () => {
    expect(convertQuantity(2, 'KG', 'G', chicken)).toBe(2000);
    expect(convertQuantity(500, 'G', 'KG', chicken)).toBe(0.5);
    expect(convertQuantity(1.5, 'L', 'ML')).toBe(1500);
    expect(convertQuantity(3, 'PACK', 'PIECE', buns)).toBe(36);
    expect(convertQuantity(24, 'PIECE', 'PACK', buns)).toBe(2);
    expect(convertQuantity(5, 'KG', 'KG')).toBe(5);
  });
  it('rejects unconvertible pairs', () => {
    expect(() => convertQuantity(1, 'KG', 'ML', chicken)).toThrow(/no controlled conversion/);
    expect(() => convertQuantity(1, 'CARTON', 'KG')).toThrow();
  });
});

describe('costing (§16.2)', () => {
  it('weighted average cost', () => {
    expect(weightedAverageCost(1000, 0.6, 1000, 0.8)).toBe(0.7);
    expect(weightedAverageCost(0, 0, 500, 2)).toBe(2);
    expect(weightedAverageCost(-100, 1, 100, 3)).toBe(3); // negative stock floored
  });
  it('recipe cost, margin and food-cost %', () => {
    const c = recipeCost([{ quantity: 250, unitCost: 0.65 }, { quantity: 180, unitCost: 0.38 }],
      35, 1, 899);
    expect(c.ingredientCost).toBe(230.9);
    expect(c.costPerServing).toBe(265.9);
    expect(c.grossMargin).toBe(633.1);
    expect(c.foodCostPercent).toBe(29.58);
    expect(recipeCost([], 0, 10, 0).foodCostPercent).toBe(0);
  });
});

describe('alerts (§15.4)', () => {
  it('flags out/low/expiring/expired/wastage/reorder', () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const items = [
      { id: 'a', name: 'Chicken', stock: 0, minStock: 5000, reorderQuantity: 20, consumptionUnit: 'G', purchaseUnit: 'KG', conversionFactor: 1000, isActive: true },
      { id: 'b', name: 'Cheese', stock: 1500, minStock: 2000, reorderQuantity: 10, consumptionUnit: 'G', purchaseUnit: 'KG', conversionFactor: 1000, isActive: true },
      { id: 'c', name: 'Rice', stock: 60000, minStock: 10000, reorderQuantity: 50, consumptionUnit: 'G', purchaseUnit: 'KG', conversionFactor: 1000, isActive: true },
    ];
    const batches = [
      { inventoryItemId: 'b', batchCode: 'B1', expiryDate: new Date('2026-12-20T00:00:00Z'), quantityRemaining: 1500 },
      { inventoryItemId: 'c', batchCode: 'B2', expiryDate: new Date('2026-12-01T00:00:00Z'), quantityRemaining: 100 },
    ];
    const alerts = stockAlerts(items, batches, [{ inventoryItemId: 'c', quantity: 25 }],
      { expiryAlertDays: 7, wastageAlertQty: 10, now });
    const kinds = alerts.map((a) => `${a.kind}:${a.itemName}`);
    expect(kinds).toContain('OUT_OF_STOCK:Chicken');
    expect(kinds).toContain('LOW_STOCK:Cheese');
    expect(kinds).toContain('EXPIRING_SOON:Cheese');
    expect(kinds).toContain('EXPIRED_BATCH:Rice');
    expect(kinds).toContain('UNUSUAL_WASTAGE:Rice');
    expect(alerts.find((a) => a.kind === 'REORDER' && a.itemName === 'Chicken')?.suggestedOrderQty).toBe(20);
    expect(kinds).not.toContain('LOW_STOCK:Rice');
  });
});

describe('counts, invoices, deduction point', () => {
  it('variance and invoice maths', () => {
    expect(countVariance(1000, 940)).toBe(-60);
    expect(invoiceOutstanding(31000, [10000, 5000], [1000])).toBe(15000);
    expect(deriveInvoiceStatus(1000, 1000, 0, null)).toBe('PAID');
    expect(deriveInvoiceStatus(1000, 400, 0, null)).toBe('PARTIALLY_PAID');
    expect(deriveInvoiceStatus(1000, 0, 0, new Date('2020-01-01'))).toBe('OVERDUE');
    expect(deriveInvoiceStatus(1000, 0, 0, null)).toBe('UNPAID');
  });
  it('deduction due by configured point', () => {
    expect(deductionDue('ACCEPTANCE', 'CONFIRMED')).toBe(true);
    expect(deductionDue('PREPARING', 'ACCEPTED')).toBe(false);
    expect(deductionDue('PREPARING', 'PREPARING')).toBe(true);
    expect(deductionDue('COMPLETION', 'READY')).toBe(false);
    expect(deductionDue('COMPLETION', 'COMPLETED')).toBe(true);
    expect(deductionDue('ACCEPTANCE', 'CANCELLED')).toBe(false);
  });
});
