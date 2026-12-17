'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { deleteDraftExpense, deleteExpenseCategory, recordTransaction, reverseTransaction,
  saveExpense, saveExpenseCategory, saveFinanceAccount, syncFinanceLedger,
  transferBetweenAccounts, voidExpense } from '@/server/finance';
async function requirePerm(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/finance');
  if (!hasPermission(user, 'finance.manage')) throw new Error('Missing permission: finance.manage');
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string) => Number(fd.get(k)) || 0;
async function run(fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`/admin/finance?error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout'); redirect('/admin/finance?saved=1');
}
export async function categorySave(fd: FormData) { const u = await requirePerm();
  await run(() => saveExpenseCategory({ id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '',
    description: str(fd, 'description'), isActive: fd.get('isActive') === 'on' }, u)); }
export async function categoryDelete(fd: FormData) { const u = await requirePerm();
  await run(() => deleteExpenseCategory(str(fd, 'id')!, u)); }
export async function accountSave(fd: FormData) { const u = await requirePerm();
  await run(() => saveFinanceAccount({ id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '',
    type: (str(fd, 'type') ?? 'CASH') as never, openingBalance: num(fd, 'openingBalance'),
    notes: str(fd, 'notes'), isActive: fd.get('isActive') === 'on' }, u)); }
export async function expenseSave(fd: FormData) { const u = await requirePerm();
  await run(() => saveExpense({ id: str(fd, 'id') ?? undefined, categoryId: str(fd, 'categoryId') ?? '',
    accountId: str(fd, 'accountId'), title: str(fd, 'title') ?? '', amount: num(fd, 'amount'),
    taxAmount: num(fd, 'taxAmount'), date: str(fd, 'date') ? new Date(str(fd, 'date')!) : new Date(),
    status: (str(fd, 'status') ?? 'POSTED') as never, reference: str(fd, 'reference'),
    attachmentName: str(fd, 'attachmentName'), attachmentUrl: str(fd, 'attachmentUrl'),
    notes: str(fd, 'notes') }, u)); }
export async function expenseVoid(fd: FormData) { const u = await requirePerm();
  await run(() => voidExpense(str(fd, 'id')!, str(fd, 'reason') ?? 'Voided from admin', u)); }
export async function expenseDeleteDraft(fd: FormData) { const u = await requirePerm();
  await run(() => deleteDraftExpense(str(fd, 'id')!, u)); }
export async function txnRecord(fd: FormData) { const u = await requirePerm();
  await run(() => recordTransaction({ accountId: str(fd, 'accountId') ?? '',
    type: (str(fd, 'type') ?? 'INCOME') as never, amount: num(fd, 'amount'),
    date: str(fd, 'date') ? new Date(str(fd, 'date')!) : new Date(), category: str(fd, 'category'),
    description: str(fd, 'description') ?? '', attachmentName: str(fd, 'attachmentName'),
    attachmentUrl: str(fd, 'attachmentUrl'), notes: str(fd, 'notes') }, u)); }
export async function txnTransfer(fd: FormData) { const u = await requirePerm();
  await run(() => transferBetweenAccounts({ fromAccountId: str(fd, 'fromAccountId') ?? '',
    toAccountId: str(fd, 'toAccountId') ?? '', amount: num(fd, 'amount'), notes: str(fd, 'notes') ?? undefined }, u)); }
export async function txnReverse(fd: FormData) { const u = await requirePerm();
  await run(() => reverseTransaction(str(fd, 'id')!, str(fd, 'reason') ?? '', u)); }
export async function ledgerSync() { const u = await requirePerm();
  await run(() => syncFinanceLedger(u)); }
