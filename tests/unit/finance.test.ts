import { describe, expect, it } from 'vitest';
import { accountBalance, bucketKey, computeProfitLoss, reversalAmount, signedAmount, toCsv } from '@/lib/finance';

describe('Phase 9 finance math', () => {
  it('P&L distinguishes revenue/COGS/opex/net; purchases are memo only', () => {
    const pl = computeProfitLoss({ revenue: 100000, taxCollected: 5000, discounts: 2000, refunds: 1000,
      cogs: 35000, operatingExpenses: 20000, payrollExpense: 25000, otherIncome: 3000,
      cashReceived: 90000, receivables: 10000, inventoryPurchases: 60000 });
    expect(pl.grossProfit).toBe(65000);
    expect(pl.grossMarginPercent).toBe(65);
    expect(pl.foodCostPercent).toBe(35);
    expect(pl.netProfit).toBe(23000); // 65000+3000-20000-25000, purchases NOT subtracted
  });
  it('signed amounts, reversal and balance', () => {
    expect(signedAmount('INCOME', 500)).toBe(500);
    expect(signedAmount('EXPENSE', 500)).toBe(-500);
    expect(signedAmount('WITHDRAWAL', 200)).toBe(-200);
    expect(() => signedAmount('INCOME', 0)).toThrow();
    expect(reversalAmount(-500)).toBe(500);
    expect(accountBalance(1000, [500, -200, -500])).toBe(800);
  });
  it('CSV escaping and period buckets', () => {
    expect(toCsv(['A', 'B'], [['x,"y"', 1]])).toContain('"x,""y""",1');
    const d = new Date('2026-12-17T10:00:00Z'); // Thursday
    expect(bucketKey(d, 'day')).toBe('2026-12-17');
    expect(bucketKey(d, 'month')).toBe('2026-12');
    expect(bucketKey(d, 'week')).toBe('Week of 2026-12-14');
  });
});
