import type { PrismaClient } from '@prisma/client';
// Phase 9 demo finance data — clearly fictional, idempotent.
export async function seedPhase9(prisma: PrismaClient, restaurantId: string) {
  const cats = ['Rent', 'Utilities', 'Salaries', 'Purchases / Consumables', 'Maintenance', 'Marketing', 'Delivery', 'Internet / Telephone', 'Other'];
  const catIds = new Map<string, string>();
  for (const name of cats) {
    const c = await prisma.expenseCategory.upsert({ where: { restaurantId_name: { restaurantId, name } }, update: {}, create: { restaurantId, name } });
    catIds.set(name, c.id);
  }
  const accounts = [{ name: 'Cash Drawer', type: 'CASH' as const, openingBalance: 20000 },
    { name: 'Bank Account', type: 'BANK' as const, openingBalance: 250000 },
    { name: 'Other / Manual', type: 'OTHER' as const, openingBalance: 0 }];
  const accIds = new Map<string, string>();
  for (const a of accounts) {
    const acc = await prisma.financeAccount.upsert({ where: { restaurantId_name: { restaurantId, name: a.name } },
      update: {}, create: { restaurantId, ...a, notes: 'Demo account (seed)' } });
    accIds.set(a.name, acc.id);
  }
  const now = new Date();
  const demoExpenses = [
    { title: 'Demo monthly rent', cat: 'Rent', amount: 85000, tax: 0, account: 'Bank Account', daysAgo: 5 },
    { title: 'Demo electricity bill', cat: 'Utilities', amount: 32000, tax: 4200, account: 'Bank Account', daysAgo: 3 },
    { title: 'Demo marketing boost', cat: 'Marketing', amount: 7500, tax: 0, account: 'Cash Drawer', daysAgo: 1 },
  ];
  for (const e of demoExpenses) {
    const ref = `DEMO-EXP-${e.title}`;
    let exp = await prisma.expense.findFirst({ where: { restaurantId, reference: ref } });
    if (!exp) exp = await prisma.expense.create({ data: { restaurantId, categoryId: catIds.get(e.cat)!,
      accountId: accIds.get(e.account), title: e.title, amount: e.amount, taxAmount: e.tax,
      date: new Date(now.getTime() - e.daysAgo * 864e5), status: 'POSTED', reference: ref,
      notes: 'Seed demo expense' } });
    await prisma.financeTransaction.upsert({ where: { idempotencyKey: `expense:${exp.id}` }, update: {},
      create: { restaurantId, accountId: accIds.get(e.account)!, type: 'EXPENSE', amount: -e.amount,
        date: exp.date, category: e.cat, description: `Expense: ${e.title}`, referenceType: 'expense',
        referenceId: exp.id, expenseId: exp.id, idempotencyKey: `expense:${exp.id}` } });
  }
  await prisma.financeTransaction.upsert({ where: { idempotencyKey: 'seed:other-income-demo' }, update: {},
    create: { restaurantId, accountId: accIds.get('Bank Account')!, type: 'INCOME', amount: 15000,
      date: new Date(now.getTime() - 2 * 864e5), category: 'Other income',
      description: 'Demo other income (seed)', referenceType: 'manual', idempotencyKey: 'seed:other-income-demo' } });
}
