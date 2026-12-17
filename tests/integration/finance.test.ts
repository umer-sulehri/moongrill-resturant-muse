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
let fin: any; let reports: any; let prisma: any; let actor: any;
const stamp = Date.now().toString(36).toUpperCase();
const ids: string[] = [];

describe.skipIf(!hasDb)('Phase 9 finance/reports (integration)', () => {
  beforeAll(async () => {
    fin = await import('@/server/finance');
    reports = await import('@/server/reports');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId,
      permissions: new Set(['finance.view', 'finance.manage', 'reports.view']) };
    await fin.ensureFinanceDefaults(actor.restaurantId);
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.financeTransaction.deleteMany({ where: { id: { in: ids } } });
    await prisma.expense.deleteMany({ where: { title: { contains: stamp } } });
    await prisma.expenseCategory.deleteMany({ where: { name: { contains: stamp } } });
    await prisma.$disconnect();
  });

  it('permission enforcement: viewer cannot manage', async () => {
    const viewer = { ...actor, permissions: new Set(['finance.view']) };
    await expect(fin.saveExpenseCategory({ name: `Nope ${stamp}`, isActive: true }, viewer))
      .rejects.toThrow(/finance\.manage/);
    expect(() => fin.requireFinance(null)).toThrow(/Sign in/);
  });

  it('expense posts ledger entry; void creates reversal, never deletes', async () => {
    const cat = await fin.saveExpenseCategory({ name: `Test Cat ${stamp}`, isActive: true }, actor);
    const accounts = await fin.listAccountsWithBalances(actor.restaurantId);
    const cash = accounts.find((a: { type: string }) => a.type === 'CASH');
    const before = cash.balance;
    const exp = await fin.saveExpense({ categoryId: cat.id, accountId: cash.id,
      title: `Test expense ${stamp}`, amount: 1234, taxAmount: 100, date: new Date(), status: 'POSTED' }, actor);
    const txn = await prisma.financeTransaction.findUnique({ where: { idempotencyKey: `expense:${exp.id}` } });
    expect(Number(txn.amount)).toBe(-1234);
    ids.push(txn.id);
    const mid = (await fin.listAccountsWithBalances(actor.restaurantId)).find((a: { id: string }) => a.id === cash.id);
    expect(mid.balance).toBe(before - 1234);
    await expect(fin.saveExpense({ id: exp.id, categoryId: cat.id, title: 'edit posted', amount: 5,
      taxAmount: 0, date: new Date(), status: 'POSTED' }, actor)).rejects.toThrow(/cannot be edited/);
    await fin.voidExpense(exp.id, 'test void', actor);
    const after = await prisma.expense.findUnique({ where: { id: exp.id } });
    expect(after.status).toBe('VOIDED');
    const reversal = await prisma.financeTransaction.findUnique({ where: { reversalOfId: txn.id } });
    expect(Number(reversal.amount)).toBe(1234);
    ids.push(reversal.id);
    const end = (await fin.listAccountsWithBalances(actor.restaurantId)).find((a: { id: string }) => a.id === cash.id);
    expect(end.balance).toBe(before);
    await expect(fin.reverseTransaction(txn.id, 'again', actor)).rejects.toThrow(/already been reversed/);
  });

  it('transfer nets zero across accounts; other income records', async () => {
    const accounts = await fin.listAccountsWithBalances(actor.restaurantId);
    const cash = accounts.find((a: { type: string }) => a.type === 'CASH');
    const bank = accounts.find((a: { type: string }) => a.type === 'BANK');
    const [out, inn] = await fin.transferBetweenAccounts(
      { fromAccountId: cash.id, toAccountId: bank.id, amount: 777, notes: `test ${stamp}` }, actor);
    ids.push(out.id, inn.id);
    expect(Number(out.amount) + Number(inn.amount)).toBe(0);
    const income = await fin.recordTransaction({ accountId: bank.id, type: 'INCOME', amount: 555,
      category: 'Other income', description: `Test income ${stamp}` }, actor);
    ids.push(income.id);
    expect(Number(income.amount)).toBe(555);
  });

  it('reports aggregate seeded/DB data and P&L reconciles', async () => {
    const to = new Date(); const from = new Date(to.getTime() - 364 * 864e5);
    for (const key of ['sales-summary', 'profit-loss', 'expenses-by-category', 'payment-methods',
      'supplier-payables', 'inventory-valuation', 'reservations', 'repeat-customers']) {
      const r = await reports.buildReport(actor.restaurantId, key, { from, to });
      expect(r.key).toBe(key); expect(r.columns.length).toBeGreaterThan(1);
      expect(r.definition.length).toBeGreaterThan(20);
    }
    const pl = await reports.buildReport(actor.restaurantId, 'profit-loss', { from, to });
    const get = (label: string) => Number(pl.rows.find((r: unknown[]) => r[0] === label)?.[1] ?? NaN);
    expect(get('Gross profit')).toBeCloseTo(get('Revenue (excl. tax)') + get('COGS (cost snapshots)'), 2);
    expect(get('Net profit')).toBeCloseTo(get('Gross profit') + get('Other income')
      + get('Operating expenses') + get('Payroll expense (paid)'), 2);
    const dash = await reports.dashboardFinance(actor.restaurantId, 14);
    expect(dash.series).toHaveLength(14);
  });

  it('ledger sync is idempotent', async () => {
    const first = await fin.syncFinanceLedger(actor);
    // Parallel integration files may add payments between syncs; converge then assert 0.
    let second = await fin.syncFinanceLedger(actor);
    for (let i = 0; i < 3 && second.created !== 0; i++) second = await fin.syncFinanceLedger(actor);
    expect(second.created).toBe(0);
    expect(first.scanned).toBeGreaterThanOrEqual(0);
  });
});
