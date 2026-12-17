import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { dec, round2, signedAmount, reversalAmount, accountBalance } from '@/lib/finance';
import type { CurrentUser } from '@/lib/auth/session';

// Phase 9 finance ledger (project.md §18). Posted transactions are never deleted;
// corrections are REVERSAL/ADJUSTMENT records (§18.5).
const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'finance', entityId, metadata } }).catch(() => {});
export function requireFinance(actor: CurrentUser | null, manage = false) {
  if (!actor) throw new Error('Sign in required.');
  const key = manage ? 'finance.manage' : 'finance.view';
  if (!actor.permissions.has(key)) throw new Error(`Missing permission: ${key}`);
}
const DEFAULT_CATEGORIES = ['Rent', 'Utilities', 'Salaries', 'Purchases / Consumables', 'Maintenance',
  'Marketing', 'Delivery', 'Internet / Telephone', 'Other'];
export async function ensureFinanceDefaults(restaurantId: string) {
  for (const name of DEFAULT_CATEGORIES)
    await prisma.expenseCategory.upsert({ where: { restaurantId_name: { restaurantId, name } }, update: {}, create: { restaurantId, name } });
  const accounts = [
    { name: 'Cash Drawer', type: 'CASH' as const }, { name: 'Bank Account', type: 'BANK' as const },
    { name: 'Other / Manual', type: 'OTHER' as const }];
  for (const a of accounts)
    await prisma.financeAccount.upsert({ where: { restaurantId_name: { restaurantId, name: a.name } }, update: {}, create: { restaurantId, ...a } });
}
export async function accountForMethod(restaurantId: string, method: string) {
  await ensureFinanceDefaults(restaurantId);
  const type = method === 'CASH' ? 'CASH' : ['BANK', 'CARD'].includes(method) ? 'BANK' : 'OTHER';
  return prisma.financeAccount.findFirstOrThrow({ where: { restaurantId, type, isActive: true }, orderBy: { createdAt: 'asc' } });
}

const categorySchema = z.object({ name: z.string().min(2), description: z.string().nullable().optional(), isActive: z.boolean() });
export async function saveExpenseCategory(input: z.input<typeof categorySchema> & { id?: string }, actor: CurrentUser) {
  requireFinance(actor, true);
  const v = categorySchema.parse(input);
  const c = input.id ? await prisma.expenseCategory.update({ where: { id: input.id }, data: v })
    : await prisma.expenseCategory.create({ data: { ...v, restaurantId: actor.restaurantId } });
  await audit(actor.id, 'expense_category.save', c.id, { name: c.name });
  return c;
}
export async function deleteExpenseCategory(id: string, actor: CurrentUser) {
  requireFinance(actor, true);
  const used = await prisma.expense.count({ where: { categoryId: id } });
  if (used) await prisma.expenseCategory.update({ where: { id }, data: { isActive: false } });
  else await prisma.expenseCategory.delete({ where: { id } });
  await audit(actor.id, used ? 'expense_category.deactivate' : 'expense_category.delete', id);
}
const accountSchema = z.object({ name: z.string().min(2), type: z.enum(['CASH', 'BANK', 'OTHER']),
  openingBalance: z.number(), notes: z.string().nullable().optional(), isActive: z.boolean() });
export async function saveFinanceAccount(input: z.input<typeof accountSchema> & { id?: string }, actor: CurrentUser) {
  requireFinance(actor, true);
  const v = accountSchema.parse(input);
  const a = input.id ? await prisma.financeAccount.update({ where: { id: input.id }, data: v })
    : await prisma.financeAccount.create({ data: { ...v, restaurantId: actor.restaurantId } });
  await audit(actor.id, 'finance_account.save', a.id, { name: a.name });
  return a;
}
export async function listAccountsWithBalances(restaurantId: string) {
  await ensureFinanceDefaults(restaurantId);
  const accounts = await prisma.financeAccount.findMany({ where: { restaurantId }, orderBy: [{ type: 'asc' }, { name: 'asc' }] });
  const sums = await prisma.financeTransaction.groupBy({ by: ['accountId'], where: { restaurantId }, _sum: { amount: true }, _count: true });
  const byId = new Map(sums.map((s) => [s.accountId, s]));
  return accounts.map((a) => ({ ...a, txnCount: byId.get(a.id)?._count ?? 0,
    balance: accountBalance(dec(a.openingBalance), [dec(byId.get(a.id)?._sum.amount)]) }));
}

const expenseSchema = z.object({ categoryId: z.string().min(1), accountId: z.string().nullable().optional(),
  supplierId: z.string().nullable().optional(), title: z.string().min(2), amount: z.number().positive(),
  taxAmount: z.number().min(0).default(0), date: z.coerce.date(), status: z.enum(['DRAFT', 'POSTED']).default('POSTED'),
  reference: z.string().nullable().optional(), attachmentName: z.string().nullable().optional(),
  attachmentUrl: z.string().nullable().optional(), notes: z.string().nullable().optional() });
export async function saveExpense(input: z.input<typeof expenseSchema> & { id?: string }, actor: CurrentUser) {
  requireFinance(actor, true);
  const v = expenseSchema.parse(input);
  if (v.taxAmount > v.amount) throw new Error('Tax cannot exceed the expense amount.');
  if (input.id) {
    const existing = await prisma.expense.findUniqueOrThrow({ where: { id: input.id } });
    if (existing.status !== 'DRAFT') throw new Error('Posted expenses cannot be edited — void (reversal) and re-enter instead.');
    const e = await prisma.expense.update({ where: { id: input.id }, data: v });
    if (e.status === 'POSTED') await postExpenseTransaction(e.id, actor);
    await audit(actor.id, 'expense.update', e.id, { amount: dec(e.amount) });
    return e;
  }
  const e = await prisma.expense.create({ data: { ...v, restaurantId: actor.restaurantId, createdById: actor.id } });
  if (e.status === 'POSTED') await postExpenseTransaction(e.id, actor);
  await audit(actor.id, 'expense.create', e.id, { title: e.title, amount: dec(e.amount) });
  return e;
}
async function postExpenseTransaction(expenseId: string, actor: CurrentUser) {
  const e = await prisma.expense.findUniqueOrThrow({ where: { id: expenseId }, include: { category: true } });
  const account = e.accountId ? await prisma.financeAccount.findUniqueOrThrow({ where: { id: e.accountId } })
    : await accountForMethod(e.restaurantId, 'CASH');
  await prisma.financeTransaction.upsert({
    where: { idempotencyKey: `expense:${e.id}` }, update: {},
    create: { restaurantId: e.restaurantId, accountId: account.id, type: 'EXPENSE', amount: -dec(e.amount),
      date: e.date, category: e.category.name, description: `Expense: ${e.title}`,
      referenceType: 'expense', referenceId: e.id, expenseId: e.id,
      idempotencyKey: `expense:${e.id}`, attachmentName: e.attachmentName, attachmentUrl: e.attachmentUrl,
      notes: e.notes, actorId: actor.id } });
}
/** Void = reversal transaction + status VOIDED. Posted rows are never deleted (§18.5). */
export async function voidExpense(id: string, reason: string, actor: CurrentUser) {
  requireFinance(actor, true);
  const e = await prisma.expense.findUniqueOrThrow({ where: { id } });
  if (e.status === 'VOIDED') throw new Error('Expense is already voided.');
  if (e.status === 'POSTED') {
    const txn = await prisma.financeTransaction.findUnique({ where: { idempotencyKey: `expense:${e.id}` } });
    if (txn && !txn.reversalOfId) await reverseTransaction(txn.id, reason || 'Expense voided', actor, true);
  }
  const updated = await prisma.expense.update({ where: { id }, data: { status: 'VOIDED', notes: [e.notes, `Voided: ${reason}`].filter(Boolean).join(' | ') } });
  await audit(actor.id, 'expense.void', id, { reason });
  return updated;
}
export async function deleteDraftExpense(id: string, actor: CurrentUser) {
  requireFinance(actor, true);
  const e = await prisma.expense.findUniqueOrThrow({ where: { id } });
  if (e.status !== 'DRAFT') throw new Error('Only draft expenses can be deleted; posted expenses must be voided.');
  await prisma.expense.delete({ where: { id } });
  await audit(actor.id, 'expense.draft_delete', id);
}

const txnSchema = z.object({ accountId: z.string().min(1),
  type: z.enum(['INCOME', 'EXPENSE', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT']),
  amount: z.number().positive(), date: z.coerce.date().default(() => new Date()),
  category: z.string().nullable().optional(), description: z.string().min(2),
  attachmentName: z.string().nullable().optional(), attachmentUrl: z.string().nullable().optional(),
  notes: z.string().nullable().optional() });
export async function recordTransaction(input: z.input<typeof txnSchema>, actor: CurrentUser) {
  requireFinance(actor, true);
  const v = txnSchema.parse(input);
  const amount = v.type === 'ADJUSTMENT' ? round2(input.amount) : signedAmount(v.type, v.amount);
  const t = await prisma.financeTransaction.create({ data: { ...v, amount, restaurantId: actor.restaurantId,
    referenceType: 'manual', actorId: actor.id } });
  await audit(actor.id, 'finance_txn.create', t.id, { type: t.type, amount: dec(t.amount) });
  return t;
}
export async function transferBetweenAccounts(input: { fromAccountId: string; toAccountId: string; amount: number; date?: Date; notes?: string }, actor: CurrentUser) {
  requireFinance(actor, true);
  if (input.fromAccountId === input.toAccountId) throw new Error('Choose two different accounts.');
  if (!(input.amount > 0)) throw new Error('Transfer amount must be positive.');
  const group = `trf-${Date.now().toString(36)}`;
  const [from, to] = await Promise.all([
    prisma.financeAccount.findUniqueOrThrow({ where: { id: input.fromAccountId } }),
    prisma.financeAccount.findUniqueOrThrow({ where: { id: input.toAccountId } })]);
  const date = input.date ?? new Date();
  const txns = await prisma.$transaction([
    prisma.financeTransaction.create({ data: { restaurantId: actor.restaurantId, accountId: from.id, type: 'TRANSFER_OUT',
      amount: -round2(input.amount), date, category: 'Transfer', description: `Transfer to ${to.name}`,
      referenceType: 'transfer', referenceId: group, transferGroupId: group, notes: input.notes ?? null, actorId: actor.id } }),
    prisma.financeTransaction.create({ data: { restaurantId: actor.restaurantId, accountId: to.id, type: 'TRANSFER_IN',
      amount: round2(input.amount), date, category: 'Transfer', description: `Transfer from ${from.name}`,
      referenceType: 'transfer', referenceId: group, transferGroupId: group, notes: input.notes ?? null, actorId: actor.id } }),
  ]);
  await audit(actor.id, 'finance_txn.transfer', group, { amount: input.amount, from: from.name, to: to.name });
  return txns;
}
/** Correction by reversal (§18.5): creates an opposite REVERSAL row; original stays. */
export async function reverseTransaction(id: string, reason: string, actor: CurrentUser, internal = false) {
  if (!internal) requireFinance(actor, true);
  if (!reason?.trim()) throw new Error('A reversal needs a reason.');
  const orig = await prisma.financeTransaction.findUniqueOrThrow({ where: { id }, include: { reversedBy: true } });
  if (orig.type === 'REVERSAL') throw new Error('A reversal cannot itself be reversed — record an adjustment instead.');
  if (orig.reversedBy) throw new Error('This transaction has already been reversed.');
  const reversal = await prisma.financeTransaction.create({ data: {
    restaurantId: orig.restaurantId, accountId: orig.accountId, type: 'REVERSAL',
    amount: reversalAmount(dec(orig.amount)), date: new Date(), category: orig.category,
    description: `Reversal of: ${orig.description}`, referenceType: orig.referenceType,
    referenceId: orig.referenceId, orderId: orig.orderId, paymentId: orig.paymentId,
    supplierInvoiceId: orig.supplierInvoiceId, payrollRunId: orig.payrollRunId, expenseId: orig.expenseId,
    reversalOfId: orig.id, notes: reason, actorId: actor.id } });
  await audit(actor.id, 'finance_txn.reverse', orig.id, { reason, reversalId: reversal.id });
  return reversal;
}

// ---- Linked ledger sync: order payments, supplier payments, payroll (§18.3) ----
export async function syncOrderPayment(paymentId: string, actorId?: string | null) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
  if (!p) return null;
  const account = await accountForMethod(p.order.restaurantId, p.method);
  const signed = p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount);
  return prisma.financeTransaction.upsert({
    where: { idempotencyKey: `order_payment:${p.id}` }, update: {},
    create: { restaurantId: p.order.restaurantId, accountId: account.id,
      type: p.kind === 'REFUND' ? 'EXPENSE' : 'INCOME', amount: signed, date: p.createdAt,
      category: p.kind === 'REFUND' ? 'Refunds' : 'Sales',
      description: `${p.kind === 'REFUND' ? 'Refund' : 'Payment'} ${p.method} for order ${p.order.number}`,
      referenceType: 'order_payment', referenceId: p.id, orderId: p.orderId, paymentId: p.id,
      idempotencyKey: `order_payment:${p.id}`, notes: p.reason, actorId: actorId ?? p.actorId } });
}
export async function syncSupplierPayment(supplierPaymentId: string, actorId?: string | null) {
  const p = await prisma.supplierPayment.findUnique({ where: { id: supplierPaymentId },
    include: { invoice: { include: { supplier: true } } } });
  if (!p) return null;
  const account = await accountForMethod(p.invoice.restaurantId, p.method);
  return prisma.financeTransaction.upsert({
    where: { idempotencyKey: `supplier_payment:${p.id}` }, update: {},
    create: { restaurantId: p.invoice.restaurantId, accountId: account.id, type: 'EXPENSE',
      amount: -dec(p.amount), date: p.createdAt, category: 'Purchases / Consumables',
      description: `Supplier payment ${p.method} — ${p.invoice.supplier.name} invoice ${p.invoice.invoiceNumber}`,
      referenceType: 'supplier_payment', referenceId: p.id, supplierInvoiceId: p.invoiceId,
      idempotencyKey: `supplier_payment:${p.id}`, actorId: actorId ?? p.actorId } });
}
export async function syncPayrollLine(payrollLineId: string, actorId?: string | null) {
  const line = await prisma.payrollLine.findUnique({ where: { id: payrollLineId },
    include: { payrollRun: true, employee: true } });
  if (!line || line.status !== 'PAID') return null;
  const account = await accountForMethod(line.payrollRun.restaurantId, line.paymentMethod ?? 'BANK');
  return prisma.financeTransaction.upsert({
    where: { idempotencyKey: `payroll_line:${line.id}` }, update: {},
    create: { restaurantId: line.payrollRun.restaurantId, accountId: account.id, type: 'EXPENSE',
      amount: -dec(line.netPayable), date: line.paidAt ?? new Date(), category: 'Salaries',
      description: `Salary ${line.employee.firstName} ${line.employee.lastName} (${line.employee.employeeCode})`,
      referenceType: 'payroll_line', referenceId: line.id, payrollRunId: line.payrollRunId,
      idempotencyKey: `payroll_line:${line.id}`, actorId: actorId ?? null } });
}
/** Backfill any missing linked entries. Idempotent. */
export async function syncFinanceLedger(actor: CurrentUser) {
  requireFinance(actor, true);
  const [payments, supplierPayments, payrollLines] = await Promise.all([
    prisma.payment.findMany({ where: { order: { restaurantId: actor.restaurantId } }, select: { id: true } }),
    prisma.supplierPayment.findMany({ where: { invoice: { restaurantId: actor.restaurantId } }, select: { id: true } }),
    prisma.payrollLine.findMany({ where: { status: 'PAID', payrollRun: { restaurantId: actor.restaurantId } }, select: { id: true } }),
  ]);
  let created = 0;
  for (const p of payments) { const before = await prisma.financeTransaction.count({ where: { idempotencyKey: `order_payment:${p.id}` } }); await syncOrderPayment(p.id, actor.id); if (!before) created++; }
  for (const p of supplierPayments) { const before = await prisma.financeTransaction.count({ where: { idempotencyKey: `supplier_payment:${p.id}` } }); await syncSupplierPayment(p.id, actor.id); if (!before) created++; }
  for (const l of payrollLines) { const before = await prisma.financeTransaction.count({ where: { idempotencyKey: `payroll_line:${l.id}` } }); await syncPayrollLine(l.id, actor.id); if (!before) created++; }
  await audit(actor.id, 'finance_ledger.sync', actor.restaurantId, { created });
  return { created, scanned: payments.length + supplierPayments.length + payrollLines.length };
}
/** Reconciliation: ledger balance vs source records per account (§18.5). */
export async function reconciliation(restaurantId: string) {
  const accounts = await listAccountsWithBalances(restaurantId);
  const [payments, shifts] = await Promise.all([
    prisma.payment.findMany({ where: { order: { restaurantId } } }),
    prisma.cashRegisterShift.findMany({ where: { restaurantId, status: 'CLOSED' }, orderBy: { closedAt: 'desc' }, take: 10 }),
  ]);
  const cashPayments = round2(payments.filter((p) => p.method === 'CASH')
    .reduce((s, p) => s + (p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount)), 0));
  const bankPayments = round2(payments.filter((p) => ['BANK', 'CARD'].includes(p.method))
    .reduce((s, p) => s + (p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount)), 0));
  return { accounts, cashPayments, bankPayments,
    registerClosings: shifts.map((s) => ({ id: s.id, closedAt: s.closedAt, expected: dec(s.expectedCash),
      counted: dec(s.countedCash), variance: dec(s.variance) })) };
}
