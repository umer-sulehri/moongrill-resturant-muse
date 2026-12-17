// Phase 9 pure finance math (project.md §18.4/§18.5). Money is decimal PKR, rounded to 2dp.
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const dec = (v: unknown) => Number(v ?? 0);

export interface ProfitLossInput {
  /** Net sales revenue: subtotal - discounts + service + delivery (excl. tax collected for govt). */
  revenue: number; taxCollected: number; discounts: number; refunds: number;
  cogs: number; operatingExpenses: number; payrollExpense: number; otherIncome: number;
  cashReceived: number; receivables: number; inventoryPurchases: number;
}
export interface ProfitLoss extends ProfitLossInput {
  grossProfit: number; grossMarginPercent: number; totalOperatingCosts: number;
  netProfit: number; foodCostPercent: number;
}
/** P&L (§18.4): revenue excludes tax; COGS from order cost snapshots, NOT purchases;
 *  net = gross + other income - opex - payroll. Purchases/receivables/cash are memo lines. */
export function computeProfitLoss(i: ProfitLossInput): ProfitLoss {
  const grossProfit = round2(i.revenue - i.cogs);
  const totalOperatingCosts = round2(i.operatingExpenses + i.payrollExpense);
  return { ...i, grossProfit,
    grossMarginPercent: i.revenue ? round2((grossProfit / i.revenue) * 100) : 0,
    foodCostPercent: i.revenue ? round2((i.cogs / i.revenue) * 100) : 0,
    totalOperatingCosts,
    netProfit: round2(grossProfit + i.otherIncome - totalOperatingCosts) };
}
export const accountBalance = (opening: number, signedAmounts: number[]) =>
  round2(opening + signedAmounts.reduce((s, a) => s + a, 0));
export const reversalAmount = (amount: number) => round2(-amount);
/** Signed ledger amount for a manual entry kind. */
export function signedAmount(kind: string, amount: number): number {
  if (!(amount > 0)) throw new Error('Amount must be positive.');
  return ['EXPENSE', 'TRANSFER_OUT', 'WITHDRAWAL'].includes(kind) ? -round2(amount) : round2(amount);
}
export function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(columns: string[], rows: (string | number)[][]): string {
  return [columns, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n') + '\n';
}
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
export function bucketKey(d: Date, grain: 'day' | 'week' | 'month'): string {
  if (grain === 'month') return d.toISOString().slice(0, 7);
  if (grain === 'day') return dayKey(d);
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - dow);
  return `Week of ${dayKey(x)}`;
}
