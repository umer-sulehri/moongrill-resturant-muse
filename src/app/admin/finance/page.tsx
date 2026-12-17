import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { accountSave, categoryDelete, categorySave, expenseDeleteDraft, expenseSave,
  expenseVoid, ledgerSync, txnRecord, txnReverse, txnTransfer } from '@/app/admin/finance-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { listAccountsWithBalances, reconciliation } from '@/server/finance';
import { buildReport } from '@/server/reports';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; from?: string; to?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/finance');
  if (!hasPermission(user, 'finance.view'))
    return <p>Finance is restricted. Your role does not include <code>finance.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'finance.manage');
  const to = sp.to ? new Date(`${sp.to}T23:59:59`) : new Date();
  const from = sp.from ? new Date(`${sp.from}T00:00:00`) : new Date(to.getTime() - 29 * 864e5);
  const [accounts, categories, expenses, txns, recon, pl, income] = await Promise.all([
    listAccountsWithBalances(user.restaurantId),
    prisma.expenseCategory.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { name: 'asc' } }),
    prisma.expense.findMany({ where: { restaurantId: user.restaurantId, date: { gte: from, lte: to } },
      include: { category: true, account: true }, orderBy: { date: 'desc' }, take: 50 }),
    prisma.financeTransaction.findMany({ where: { restaurantId: user.restaurantId, date: { gte: from, lte: to } },
      include: { account: true, reversedBy: { select: { id: true } } }, orderBy: { date: 'desc' }, take: 80 }),
    reconciliation(user.restaurantId),
    buildReport(user.restaurantId, 'profit-loss', { from, to }),
    buildReport(user.restaurantId, 'sales-summary', { from, to }),
  ]);
  const accountOptions = accounts.filter((a) => a.isActive).map((a) =>
    <option key={a.id} value={a.id}>{a.name} ({a.type})</option>);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Finance</h1>
      <p className="mb-4 text-sm text-neutral-500">Accounts, expenses and the transaction ledger (§18). Posted transactions are never deleted — corrections are reversals. <Link className="underline" href="/admin/reports">Open reports</Link>.</p>
      <Flash searchParams={sp} />
      <form className="mb-5 flex flex-wrap items-end gap-2" method="get">
        <label className={lbl}>From<input type="date" name="from" defaultValue={from.toISOString().slice(0, 10)} className={inp} /></label>
        <label className={lbl}>To<input type="date" name="to" defaultValue={to.toISOString().slice(0, 10)} className={inp} /></label>
        <button className={btn}>Apply range</button>
        {canManage && <button formAction={ledgerSync} className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Sync ledger from payments / payroll</button>}
      </form>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {accounts.map((a) => (
          <section key={a.id} className={card}>
            <p className="text-sm text-neutral-500">{a.name} · {a.type}{a.isActive ? '' : ' · inactive'}</p>
            <p className="text-2xl font-semibold">{formatPrice(a.balance)}</p>
            <p className="text-xs text-neutral-500">Opening {formatPrice(a.openingBalance)} · {a.txnCount} ledger entries</p>
          </section>))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-2 font-semibold">Income (range)</h2>
          <dl className="space-y-1 text-sm">{income.rows.map(([k, v]) => (
            <div key={String(k)} className="flex justify-between"><dt>{k}</dt><dd className="font-medium">{typeof v === 'number' ? formatPrice(v) : v}</dd></div>))}</dl>
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Profit &amp; loss (range)</h2>
          <p className="mb-2 text-xs text-neutral-500">{pl.definition}</p>
          <dl className="space-y-1 text-sm">{pl.rows.map(([k, v]) => (
            <div key={String(k)} className="flex justify-between"><dt>{k}</dt><dd className="font-medium">{typeof v === 'number' ? formatPrice(v) : v}</dd></div>))}</dl>
        </section>
      </div>

      <section className={`${card} mb-6`}>
        <h2 className="mb-2 font-semibold">Reconciliation</h2>
        <p className="text-sm">Cash payments (net, all time): <strong>{formatPrice(recon.cashPayments)}</strong> · Bank/card payments (net): <strong>{formatPrice(recon.bankPayments)}</strong></p>
        {recon.registerClosings.length === 0
          ? <p className="mt-2 text-sm text-neutral-500">No closed register shifts yet.</p>
          : <ul className="mt-2 space-y-1 text-sm">{recon.registerClosings.map((s) => (
            <li key={s.id}>Register closed {s.closedAt?.toISOString().slice(0, 10)} — expected {formatPrice(s.expected)}, counted {formatPrice(s.counted)}, variance {formatPrice(s.variance)}</li>))}</ul>}
      </section>

      {canManage && (
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <section className={card}>
            <h2 className="mb-3 font-semibold">Record expense</h2>
            <form action={expenseSave} className="grid grid-cols-2 gap-2">
              <label className={lbl}>Title<input required name="title" className={inp} /></label>
              <label className={lbl}>Category<select required name="categoryId" className={inp}>
                {categories.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className={lbl}>Amount (incl. tax)<input required type="number" step="0.01" min="0.01" name="amount" className={inp} /></label>
              <label className={lbl}>Tax included<input type="number" step="0.01" min="0" name="taxAmount" defaultValue={0} className={inp} /></label>
              <label className={lbl}>Date<input required type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inp} /></label>
              <label className={lbl}>Paid from<select name="accountId" className={inp}>{accountOptions}</select></label>
              <label className={lbl}>Status<select name="status" className={inp}><option value="POSTED">Posted</option><option value="DRAFT">Draft</option></select></label>
              <label className={lbl}>Reference<input name="reference" className={inp} /></label>
              <label className={lbl}>Attachment name<input name="attachmentName" placeholder="receipt.pdf" className={inp} /></label>
              <label className={lbl}>Attachment URL<input name="attachmentUrl" placeholder="/uploads/…" className={inp} /></label>
              <label className={`${lbl} col-span-2`}>Notes<input name="notes" className={inp} /></label>
              <button className={`${btn} col-span-2`}>Save expense</button>
            </form>
          </section>
          <section className={card}>
            <h2 className="mb-3 font-semibold">Other income / deposit / withdrawal / adjustment</h2>
            <form action={txnRecord} className="grid grid-cols-2 gap-2">
              <label className={lbl}>Type<select name="type" className={inp}>
                <option value="INCOME">Other income</option><option value="DEPOSIT">Deposit</option>
                <option value="WITHDRAWAL">Withdrawal</option><option value="EXPENSE">Expense (ledger only)</option>
                <option value="ADJUSTMENT">Adjustment (+)</option></select></label>
              <label className={lbl}>Account<select required name="accountId" className={inp}>{accountOptions}</select></label>
              <label className={lbl}>Amount<input required type="number" step="0.01" min="0.01" name="amount" className={inp} /></label>
              <label className={lbl}>Date<input type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inp} /></label>
              <label className={lbl}>Category<input name="category" placeholder="Other income" className={inp} /></label>
              <label className={lbl}>Description<input required name="description" className={inp} /></label>
              <label className={lbl}>Attachment name<input name="attachmentName" className={inp} /></label>
              <label className={lbl}>Attachment URL<input name="attachmentUrl" className={inp} /></label>
              <button className={`${btn} col-span-2`}>Record transaction</button>
            </form>
            <h3 className="mb-2 mt-5 font-semibold">Transfer between accounts</h3>
            <form action={txnTransfer} className="grid grid-cols-2 gap-2">
              <label className={lbl}>From<select required name="fromAccountId" className={inp}>{accountOptions}</select></label>
              <label className={lbl}>To<select required name="toAccountId" className={inp}>{accountOptions}</select></label>
              <label className={lbl}>Amount<input required type="number" step="0.01" min="0.01" name="amount" className={inp} /></label>
              <label className={lbl}>Notes<input name="notes" className={inp} /></label>
              <button className={`${btn} col-span-2`}>Transfer</button>
            </form>
          </section>
          <section className={card}>
            <h2 className="mb-3 font-semibold">Expense categories</h2>
            <form action={categorySave} className="mb-3 flex gap-2">
              <input required name="name" placeholder="New category" className={inp} />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className={btn}>Add</button>
            </form>
            <ul className="space-y-1 text-sm">{categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between">{c.name}{c.isActive ? '' : ' (inactive)'}
                <form action={categoryDelete}><input type="hidden" name="id" value={c.id} />
                  <button className="text-xs text-red-600 underline">Delete / deactivate</button></form></li>))}</ul>
          </section>
          <section className={card}>
            <h2 className="mb-3 font-semibold">Finance accounts</h2>
            <form action={accountSave} className="grid grid-cols-2 gap-2">
              <label className={lbl}>Name<input required name="name" className={inp} /></label>
              <label className={lbl}>Type<select name="type" className={inp}><option>CASH</option><option>BANK</option><option>OTHER</option></select></label>
              <label className={lbl}>Opening balance<input type="number" step="0.01" name="openingBalance" defaultValue={0} className={inp} /></label>
              <label className="flex items-end gap-1 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className={`${btn} col-span-2`}>Add account</button>
            </form>
          </section>
        </div>
      )}

      <section className={`${card} mb-6 overflow-x-auto`}>
        <h2 className="mb-3 font-semibold">Expenses (range)</h2>
        {expenses.length === 0 ? <p className="text-sm text-neutral-500">No expenses in this range.</p> : (
        <table className="w-full text-left text-sm"><thead><tr className="border-b text-neutral-500">
          <th className="py-1 pr-3">Date</th><th className="pr-3">Title</th><th className="pr-3">Category</th>
          <th className="pr-3">Amount</th><th className="pr-3">Status</th><th>Attachment</th><th /></tr></thead>
          <tbody>{expenses.map((e) => (
            <tr key={e.id} className="border-b border-neutral-100">
              <td className="py-1.5 pr-3">{e.date.toISOString().slice(0, 10)}</td>
              <td className="pr-3">{e.title}</td><td className="pr-3">{e.category.name}</td>
              <td className="pr-3">{formatPrice(e.amount)}</td><td className="pr-3">{e.status}</td>
              <td>{e.attachmentUrl ? <a className="underline" href={e.attachmentUrl}>{e.attachmentName ?? 'file'}</a> : '—'}</td>
              <td>{canManage && e.status !== 'VOIDED' && (
                <span className="flex gap-2">
                  <form action={expenseVoid} className="flex gap-1"><input type="hidden" name="id" value={e.id} />
                    <input name="reason" required placeholder="Void reason" className="w-28 rounded border border-neutral-300 px-1 py-0.5 text-xs" />
                    <button className="text-xs text-red-600 underline">Void</button></form>
                  {e.status === 'DRAFT' && <form action={expenseDeleteDraft}><input type="hidden" name="id" value={e.id} />
                    <button className="text-xs underline">Delete draft</button></form>}
                </span>)}</td>
            </tr>))}</tbody></table>)}
      </section>

      <section className={`${card} overflow-x-auto`}>
        <h2 className="mb-3 font-semibold">Transaction ledger (range)</h2>
        {txns.length === 0 ? <p className="text-sm text-neutral-500">No ledger entries in this range. Use “Sync ledger” to backfill payments and payroll.</p> : (
        <table className="w-full text-left text-sm"><thead><tr className="border-b text-neutral-500">
          <th className="py-1 pr-3">Date</th><th className="pr-3">Account</th><th className="pr-3">Type</th>
          <th className="pr-3">Description</th><th className="pr-3">Linked</th><th className="pr-3">Amount</th><th /></tr></thead>
          <tbody>{txns.map((t) => (
            <tr key={t.id} className="border-b border-neutral-100">
              <td className="py-1.5 pr-3">{t.date.toISOString().slice(0, 10)}</td>
              <td className="pr-3">{t.account.name}</td><td className="pr-3">{t.type}</td>
              <td className="pr-3">{t.description}{t.reversedBy ? ' (reversed)' : ''}</td>
              <td className="pr-3 text-xs">{t.referenceType ?? '—'}</td>
              <td className={`pr-3 font-medium ${Number(t.amount) < 0 ? 'text-red-600' : 'text-green-700'}`}>{formatPrice(t.amount)}</td>
              <td>{canManage && t.type !== 'REVERSAL' && !t.reversedBy && (
                <form action={txnReverse} className="flex gap-1"><input type="hidden" name="id" value={t.id} />
                  <input name="reason" required placeholder="Reason" className="w-24 rounded border border-neutral-300 px-1 py-0.5 text-xs" />
                  <button className="text-xs underline">Reverse</button></form>)}</td>
            </tr>))}</tbody></table>)}
      </section>
    </div>
  );
}
