import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import {
  goodsReceiptCreate, purchaseOrderCreate, purchaseOrderTransition, supplierCreditCreate,
  supplierDelete, supplierInvoiceCreate, supplierPaymentCreate, supplierReturnCreate, supplierSave,
} from '@/app/admin/inventory-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { UNITS, invoiceOutstanding, poLineTotal } from '@/lib/inventory';

const inputCls = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const labelCls = 'text-xs font-medium text-neutral-600';
const NEXT: Record<string, string[]> = { DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'CANCELLED'], APPROVED: ['SENT', 'CANCELLED'], SENT: ['CANCELLED'] };

export default async function PurchasesPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; q?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/purchases');
  if (!hasPermission(user, 'purchases.view')) return <p>Your role does not include <code>purchases.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'purchases.manage');
  const canSuppliers = hasPermission(user, 'suppliers.manage');
  const [suppliers, orders, invoices, items] = await Promise.all([
    prisma.supplier.findMany({ where: { restaurantId: user.restaurantId,
      ...(sp.q ? { name: { contains: sp.q, mode: 'insensitive' as const } } : {}) },
      include: { _count: { select: { purchaseOrders: true, items: true } } }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({ where: { restaurantId: user.restaurantId },
      include: { supplier: true, lines: { include: { inventoryItem: true } },
        receipts: { orderBy: { createdAt: 'desc' } } },
      orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.supplierInvoice.findMany({ where: { restaurantId: user.restaurantId },
      include: { supplier: true, purchaseOrder: true, payments: true, creditNotes: true },
      orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.inventoryItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { code: 'asc' } }),
  ]);
  const outstandingTotal = invoices.filter((i) => i.status !== 'VOID').reduce((s, i) =>
    s + invoiceOutstanding(Number(i.amount), i.payments.map((p) => Number(p.amount)),
      i.creditNotes.map((c) => Number(c.amount))), 0);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Purchases &amp; suppliers</h1>
          <p className="text-sm text-neutral-500">{orders.length} purchase orders · supplier payables outstanding {formatPrice(outstandingTotal)} ·
            invoices are payables; inventory cost hits P&amp;L on consumption (no double-counting)</p></div>
        <Link href="/admin/inventory" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Inventory</Link>
      </div>
      <Flash searchParams={sp} />

      <section>
        <h2 className="font-semibold">Purchase orders</h2>
        {orders.length === 0 ? <p className="mt-3 rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
          No purchase orders yet.</p> : orders.map((po) => {
          const total = po.lines.reduce((s, l) => s + poLineTotal(Number(l.quantity), Number(l.expectedUnitCost)), 0);
          const receivable = ['APPROVED', 'SENT', 'PARTIALLY_RECEIVED'].includes(po.status);
          return (
          <article key={po.id} className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">{po.number} — {po.supplier.name}
                <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs">{po.status.replaceAll('_', ' ')}</span></h3>
              <span className="text-sm text-neutral-500">Expected {formatPrice(total)}
                {po.expectedDate ? ` · due ${po.expectedDate.toISOString().slice(0, 10)}` : ''} · {po.receipts.length} receipt(s)</span>
            </div>
            <ul className="mt-2 text-sm text-neutral-600">
              {po.lines.map((l) => <li key={l.id}>{l.inventoryItem.code} {l.inventoryItem.name} — ordered {Number(l.quantity)} {l.unit}
                {' '}@ {formatPrice(Number(l.expectedUnitCost))} · received {Number(l.receivedQuantity)}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/admin/purchases/${po.id}/print`} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Print / export</Link>
              {canManage && (NEXT[po.status] ?? []).map((to) => (
                <form key={to} action={purchaseOrderTransition}>
                  <input type="hidden" name="poId" value={po.id} /><input type="hidden" name="to" value={to} />
                  <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50">
                    {to.replaceAll('_', ' ')}</button>
                </form>))}
            </div>
            {canManage && receivable && (
              <details className="mt-3 rounded border border-neutral-200 p-3">
                <summary className="cursor-pointer text-sm font-medium">Receive goods (full or partial)</summary>
                <form action={goodsReceiptCreate} className="mt-3">
                  <input type="hidden" name="purchaseOrderId" value={po.id} />
                  <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                    <thead><tr className="text-xs uppercase text-neutral-500">
                      <th className="py-1 pr-2">Item (outstanding)</th><th className="py-1 pr-2">Accepted</th>
                      <th className="py-1 pr-2">Damaged</th><th className="py-1 pr-2">Short</th>
                      <th className="py-1 pr-2">Unit cost</th><th className="py-1 pr-2">Batch</th><th className="py-1">Expiry</th></tr></thead>
                    <tbody>{po.lines.map((l) => <tr key={l.id}>
                      <td className="py-1 pr-2">{l.inventoryItem.name} ({Number(l.quantity) - Number(l.receivedQuantity)} {l.unit})</td>
                      <td className="py-1 pr-2"><input name={`accepted_${l.id}`} type="number" step="any" min="0" defaultValue="0" className={`${inputCls} max-w-24`} /></td>
                      <td className="py-1 pr-2"><input name={`damaged_${l.id}`} type="number" step="any" min="0" defaultValue="0" className={`${inputCls} max-w-24`} /></td>
                      <td className="py-1 pr-2"><input name={`short_${l.id}`} type="number" step="any" min="0" defaultValue="0" className={`${inputCls} max-w-24`} /></td>
                      <td className="py-1 pr-2"><input name={`cost_${l.id}`} type="number" step="any" min="0" defaultValue={Number(l.expectedUnitCost)} className={`${inputCls} max-w-28`} /></td>
                      <td className="py-1 pr-2"><input name={`batch_${l.id}`} className={`${inputCls} max-w-28`} /></td>
                      <td className="py-1"><input name={`expiry_${l.id}`} type="date" className={`${inputCls} max-w-40`} /></td>
                    </tr>)}</tbody></table></div>
                  <p className="mt-2 text-xs text-neutral-500">Stock movements are created only for accepted quantities.</p>
                  <button className="mt-2 rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Post receipt</button>
                </form>
              </details>)}
          </article>); })}
        {canManage && (
          <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <summary className="cursor-pointer font-semibold">New purchase order</summary>
            <p className="mt-1 text-xs text-neutral-500">Lines, one per line: <code>CODE qty expectedUnitCost</code> (purchase units).
              Codes: {items.map((i) => i.code).join(', ') || 'none yet'}.</p>
            <form action={purchaseOrderCreate} className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className={labelCls}>Supplier<select name="supplierId" required className={inputCls}>
                {suppliers.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className={labelCls}>Expected date<input name="expectedDate" type="date" className={inputCls} /></label>
              <label className={labelCls}>Notes<input name="notes" className={inputCls} /></label>
              <label className={`${labelCls} sm:col-span-3`}>Lines *
                <textarea name="lines" required rows={4} className={inputCls} placeholder={'ING-CHICKEN 20 650\nING-CHEESE 10 1800'} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Create draft PO</button>
            </form>
          </details>)}
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Supplier invoices &amp; payments</h2>
        {invoices.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No supplier invoices yet.</p> : (
          <div className="mt-3 space-y-3">{invoices.map((inv) => {
            const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
            const credited = inv.creditNotes.reduce((s, c) => s + Number(c.amount), 0);
            const outstanding = invoiceOutstanding(Number(inv.amount), [paid], [credited]);
            return (
            <article key={inv.id} className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-medium">{inv.invoiceNumber} — {inv.supplier.name}
                  <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs">{inv.status.replaceAll('_', ' ')}</span></h3>
                <span className="text-sm text-neutral-500">{inv.purchaseOrder ? `PO ${inv.purchaseOrder.number} · ` : ''}
                  {inv.dueDate ? `due ${inv.dueDate.toISOString().slice(0, 10)} · ` : ''}
                  amount {formatPrice(Number(inv.amount))} (tax {formatPrice(Number(inv.taxAmount))}) ·
                  paid {formatPrice(paid)} · credits {formatPrice(credited)} · <strong>outstanding {formatPrice(outstanding)}</strong></span>
              </div>
              {inv.payments.length > 0 && <p className="mt-1 text-xs text-neutral-500">
                Payments: {inv.payments.map((p) => `${formatPrice(Number(p.amount))} ${p.method}${p.reference ? ` (${p.reference})` : ''}`).join(' · ')}</p>}
              {canManage && outstanding > 0 && inv.status !== 'VOID' && (
                <div className="mt-3 flex flex-wrap gap-4">
                  <form action={supplierPaymentCreate} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="invoiceId" value={inv.id} />
                    <label className={labelCls}>Pay amount<input name="amount" type="number" step="any" min="0" required className={`${inputCls} max-w-32`} /></label>
                    <label className={labelCls}>Method<select name="method" className={`${inputCls} max-w-28`}>
                      <option>BANK</option><option>CASH</option><option>CARD</option></select></label>
                    <label className={labelCls}>Reference<input name="reference" className={`${inputCls} max-w-36`} /></label>
                    <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Record payment</button>
                  </form>
                  <form action={supplierCreditCreate} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="supplierId" value={inv.supplierId} />
                    <input type="hidden" name="invoiceId" value={inv.id} />
                    <label className={labelCls}>Credit note amount<input name="amount" type="number" step="any" min="0" required className={`${inputCls} max-w-32`} /></label>
                    <label className={labelCls}>Reason<input name="reason" className={`${inputCls} max-w-44`} /></label>
                    <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Add credit note</button>
                  </form>
                </div>)}
            </article>); })}
          </div>)}
        {canManage && (
          <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <summary className="cursor-pointer font-semibold">New supplier invoice</summary>
            <form action={supplierInvoiceCreate} className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className={labelCls}>Supplier<select name="supplierId" required className={inputCls}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className={labelCls}>Linked PO (optional)<select name="purchaseOrderId" className={inputCls}>
                <option value="">—</option>{orders.map((po) => <option key={po.id} value={po.id}>{po.number}</option>)}</select></label>
              <label className={labelCls}>Invoice number *<input name="invoiceNumber" required className={inputCls} /></label>
              <label className={labelCls}>Invoice date<input name="invoiceDate" type="date" className={inputCls} /></label>
              <label className={labelCls}>Due date<input name="dueDate" type="date" className={inputCls} /></label>
              <label className={labelCls}>Amount incl. tax *<input name="amount" type="number" step="any" min="0" required className={inputCls} /></label>
              <label className={labelCls}>Tax amount<input name="taxAmount" type="number" step="any" min="0" defaultValue="0" className={inputCls} /></label>
              <label className={labelCls}>Notes<input name="notes" className={inputCls} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save invoice</button>
            </form>
          </details>)}
        {canManage && (
          <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <summary className="cursor-pointer font-semibold">Supplier return (stock out + optional credit)</summary>
            <form action={supplierReturnCreate} className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className={labelCls}>Item<select name="inventoryItemId" required className={inputCls}>
                {items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}</select></label>
              <label className={labelCls}>Quantity<input name="quantity" type="number" step="any" min="0" required className={inputCls} /></label>
              <label className={labelCls}>Unit<select name="unit" className={inputCls}>
                {UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
              <label className={labelCls}>Supplier<select name="supplierId" required className={inputCls}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className={labelCls}>Credit against invoice<select name="invoiceId" className={inputCls}>
                <option value="">— none —</option>
                {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — {i.supplier.name}</option>)}</select></label>
              <label className={labelCls}>Credit amount<input name="creditAmount" type="number" step="any" min="0" className={inputCls} /></label>
              <label className={`${labelCls} sm:col-span-2`}>Reason *<input name="reason" required className={inputCls} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Record return</button>
            </form>
          </details>)}
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Suppliers</h2>
        <form method="get" className="mt-3 flex gap-2">
          <input name="q" defaultValue={sp.q ?? ''} placeholder="Search suppliers" className={`${inputCls} max-w-xs`} />
          <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Search</button>
        </form>
        {suppliers.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No suppliers match.</p> : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
              <th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Contact</th><th className="px-3 py-2">Terms</th>
              <th className="px-3 py-2">Supplied items</th><th className="px-3 py-2">POs</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" /></tr></thead>
              <tbody>{suppliers.map((s) => <tr key={s.id} className="border-b last:border-0">
                <td className="px-3 py-2"><strong>{s.name}</strong>
                  {s.address && <span className="block text-xs text-neutral-500">{s.address}</span>}
                  {s.taxInfo && <span className="block text-xs text-neutral-500">Tax: {s.taxInfo}</span>}</td>
                <td className="px-3 py-2">{[s.contactPerson, s.phone, s.email].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-3 py-2">{s.paymentTerms ?? '—'}</td>
                <td className="px-3 py-2">{s._count.items}</td>
                <td className="px-3 py-2">{s._count.purchaseOrders}</td>
                <td className="px-3 py-2">{s.isActive ? 'Active' : 'Inactive'}</td>
                <td className="px-3 py-2">{canSuppliers && <form action={supplierDelete}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="rounded border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50">Delete / deactivate</button>
                </form>}</td>
              </tr>)}</tbody></table>
          </div>)}
        {canSuppliers && (
          <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <summary className="cursor-pointer font-semibold">Add / edit supplier</summary>
            <p className="mt-1 text-xs text-neutral-500">To edit, paste the supplier ID; leave blank to create.</p>
            <form action={supplierSave} className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className={labelCls}>Supplier ID (edit only)<input name="id" className={inputCls} /></label>
              <label className={labelCls}>Name *<input name="name" required className={inputCls} /></label>
              <label className={labelCls}>Contact person<input name="contactPerson" className={inputCls} /></label>
              <label className={labelCls}>Phone<input name="phone" className={inputCls} /></label>
              <label className={labelCls}>Email<input name="email" type="email" className={inputCls} /></label>
              <label className={labelCls}>Address<input name="address" className={inputCls} /></label>
              <label className={labelCls}>Tax / registration<input name="taxInfo" className={inputCls} /></label>
              <label className={labelCls}>Payment terms<input name="paymentTerms" className={inputCls} placeholder="Net 14" /></label>
              <label className={`${labelCls} sm:col-span-3`}>Notes<input name="notes" className={inputCls} /></label>
              <label className="flex items-center gap-2 text-sm"><input name="isActive" type="checkbox" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save supplier</button>
            </form>
          </details>)}
      </section>
    </div>
  );
}
