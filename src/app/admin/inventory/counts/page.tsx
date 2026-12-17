import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { stockCountCreate, stockCountDecide, stockCountSave, wastageCreate, wastageDecide }
  from '@/app/admin/inventory-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { UNITS, countVariance } from '@/lib/inventory';

const inputCls = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const labelCls = 'text-xs font-medium text-neutral-600';
const REASONS = ['EXPIRED', 'DAMAGED', 'OVER_PREPARED', 'SPOILED', 'SPILLAGE', 'OTHER'];

export default async function CountsPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/inventory/counts');
  if (!hasPermission(user, 'inventory.view')) return <p>Your role does not include <code>inventory.view</code>.</p>;
  const sp = await searchParams;
  const canAdjust = hasPermission(user, 'inventory.adjust');
  const [counts, wastage, items] = await Promise.all([
    prisma.stockCount.findMany({ where: { restaurantId: user.restaurantId },
      include: { lines: { include: { inventoryItem: true } } },
      orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.wastageRecord.findMany({ where: { restaurantId: user.restaurantId },
      include: { inventoryItem: true }, orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.inventoryItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { code: 'asc' } }),
  ]);
  const wastageCost = wastage.filter((w) => w.status === 'RECORDED')
    .reduce((s, w) => s + Number(w.estimatedCost), 0);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Stock counts &amp; wastage</h1>
          <p className="text-sm text-neutral-500">Count approval posts reconciliation movements · recorded wastage cost {formatPrice(wastageCost)}</p></div>
        <Link href="/admin/inventory" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Back to inventory</Link>
      </div>
      <Flash searchParams={sp} />

      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Stock count sessions</h2>
          {canAdjust && <form action={stockCountCreate} className="flex gap-2">
            <input name="notes" placeholder="Notes (optional)" className={`${inputCls} max-w-56`} />
            <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Start count</button>
          </form>}
        </div>
        {counts.length === 0 ? <p className="mt-3 rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
          No count sessions yet.</p> : counts.map((count) => (
          <article key={count.id} className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
            <h3 className="font-medium">{count.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
              <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs">{count.status.replaceAll('_', ' ')}</span>
              {count.notes && <span className="ml-2 text-sm font-normal text-neutral-500">{count.notes}</span>}</h3>
            <form action={stockCountSave} className="mt-3">
              <input type="hidden" name="countId" value={count.id} />
              <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead><tr className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
                  <th className="px-3 py-2">Item</th><th className="px-3 py-2">Expected</th>
                  <th className="px-3 py-2">Counted</th><th className="px-3 py-2">Variance</th></tr></thead>
                <tbody>{count.lines.map((l) => <tr key={l.id} className="border-b last:border-0">
                  <td className="px-3 py-2">{l.inventoryItem.name} <span className="text-xs text-neutral-500">({l.inventoryItem.consumptionUnit})</span></td>
                  <td className="px-3 py-2">{Number(l.expectedQty)}</td>
                  <td className="px-3 py-2">{canAdjust && ['DRAFT', 'PENDING_APPROVAL'].includes(count.status)
                    ? <input name={`counted_${l.id}`} type="number" step="any" min="0"
                        defaultValue={l.countedQty != null ? Number(l.countedQty) : Number(l.expectedQty)}
                        className={`${inputCls} max-w-32`} />
                    : (l.countedQty != null ? Number(l.countedQty) : '—')}</td>
                  <td className="px-3 py-2">{l.countedQty != null
                    ? countVariance(Number(l.expectedQty), Number(l.countedQty)) : '—'}</td>
                </tr>)}</tbody></table></div>
              {canAdjust && ['DRAFT', 'PENDING_APPROVAL'].includes(count.status) &&
                <button className="mt-3 rounded border border-neutral-300 px-4 py-1.5 text-sm">Save counted quantities</button>}
            </form>
            {canAdjust && count.status === 'PENDING_APPROVAL' && (
              <form action={stockCountDecide} className="mt-3 flex gap-2">
                <input type="hidden" name="countId" value={count.id} />
                <button name="approve" value="1" className="rounded bg-green-700 px-4 py-1.5 text-sm text-white">Approve &amp; post adjustments</button>
                <button name="approve" value="0" className="rounded border border-red-300 px-4 py-1.5 text-sm text-red-700">Reject</button>
              </form>)}
          </article>))}
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Wastage</h2>
        {canAdjust && (
          <form action={wastageCreate} className="mt-3 grid gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-5">
            <label className={labelCls}>Item<select name="inventoryItemId" required className={inputCls}>
              {items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}</select></label>
            <label className={labelCls}>Quantity<input name="quantity" type="number" step="any" min="0" required className={inputCls} /></label>
            <label className={labelCls}>Unit<select name="unit" className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className={labelCls}>Reason<select name="reason" className={inputCls}>
              {REASONS.map((r) => <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>)}</select></label>
            <label className={labelCls}>Image path (optional)<input name="imagePath" className={inputCls} placeholder="/uploads/…" /></label>
            <label className={`${labelCls} sm:col-span-4`}>Notes<input name="notes" className={inputCls} /></label>
            <button className="self-end rounded bg-neutral-900 px-4 py-2 text-sm text-white">Record wastage</button>
            <p className="text-xs text-neutral-500 sm:col-span-5">Cost is estimated from average cost; above the approval threshold it waits for approval before stock is deducted.</p>
          </form>
        )}
        {wastage.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No wastage recorded.</p> : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
              <th className="px-3 py-2">When</th><th className="px-3 py-2">Item</th><th className="px-3 py-2">Qty</th>
              <th className="px-3 py-2">Reason</th><th className="px-3 py-2">Est. cost</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" /></tr></thead>
              <tbody>{wastage.map((w) => <tr key={w.id} className="border-b last:border-0">
                <td className="px-3 py-2">{w.createdAt.toISOString().slice(0, 10)}</td>
                <td className="px-3 py-2">{w.inventoryItem.name}</td>
                <td className="px-3 py-2">{Number(w.quantity)} {w.unit}</td>
                <td className="px-3 py-2">{w.reason.replaceAll('_', ' ')}</td>
                <td className="px-3 py-2">{formatPrice(Number(w.estimatedCost))}</td>
                <td className="px-3 py-2">{w.status.replaceAll('_', ' ')}</td>
                <td className="px-3 py-2">{canAdjust && w.status === 'PENDING_APPROVAL' && (
                  <form action={wastageDecide} className="flex gap-1">
                    <input type="hidden" name="wastageId" value={w.id} />
                    <button name="approve" value="1" className="rounded bg-green-700 px-2 py-1 text-xs text-white">Approve</button>
                    <button name="approve" value="0" className="rounded border border-red-300 px-2 py-1 text-xs text-red-700">Reject</button>
                  </form>)}</td>
              </tr>)}</tbody></table>
          </div>)}
      </section>
    </div>
  );
}
