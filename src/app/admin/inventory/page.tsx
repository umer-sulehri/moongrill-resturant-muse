import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { inventoryItemDelete, inventoryItemSave, inventoryMovementCreate, inventorySettingsSave }
  from '@/app/admin/inventory-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { ITEM_TYPES, UNITS } from '@/lib/inventory';
import { getAlerts, listInventory } from '@/server/inventory';
import { getServiceSettings } from '@/server/orders';

const inputCls = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const labelCls = 'text-xs font-medium text-neutral-600';

export default async function InventoryPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; q?: string; type?: string; page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/inventory');
  if (!hasPermission(user, 'inventory.view')) return <p>Your role does not include <code>inventory.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'inventory.manage');
  const canAdjust = hasPermission(user, 'inventory.adjust');
  const [{ items, total, page, pageSize }, alerts, suppliers, movements, settings] = await Promise.all([
    listInventory(user.restaurantId, { q: sp.q, type: sp.type, page: Number(sp.page) || 1 }),
    getAlerts(user.restaurantId),
    prisma.supplier.findMany({ where: { restaurantId: user.restaurantId, isActive: true }, orderBy: { name: 'asc' } }),
    prisma.stockMovement.findMany({ where: { restaurantId: user.restaurantId },
      include: { inventoryItem: true }, orderBy: { createdAt: 'desc' }, take: 25 }),
    getServiceSettings(user.restaurantId),
  ]);
  const totalValue = items.reduce((s, i) => s + i.stockValue, 0);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Inventory</h1>
          <p className="text-sm text-neutral-500">{total} items · stock derived from the movement ledger · page value {formatPrice(totalValue)}</p></div>
        <div className="flex gap-2">
          <Link href="/admin/inventory/recipes" className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Recipes &amp; food cost</Link>
          <Link href="/admin/inventory/counts" className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Counts &amp; wastage</Link>
          <Link href="/admin/purchases" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Purchases</Link>
        </div>
      </div>
      <Flash searchParams={sp} />

      {alerts.length > 0 && (
        <section aria-label="Stock alerts" className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <h2 className="font-semibold text-amber-900">Stock alerts ({alerts.length})</h2>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {alerts.map((a, i) => <li key={i}><strong>{a.kind.replaceAll('_', ' ')}</strong> — {a.itemName}: {a.detail}
              {a.suggestedOrderQty ? ` · suggested order ${a.suggestedOrderQty}` : ''}</li>)}
          </ul>
        </section>
      )}

      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ''} placeholder="Search name, code, category" className={`${inputCls} max-w-xs`} />
        <select name="type" defaultValue={sp.type ?? ''} className={`${inputCls} max-w-48`}>
          <option value="">All types</option>
          {ITEM_TYPES.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}
        </select>
        <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Filter</button>
      </form>

      {items.length === 0 ? <p className="rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
        No inventory items match. Add the first item below.</p> : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
              <th className="px-3 py-2">Item</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Stock</th>
              <th className="px-3 py-2">Min</th><th className="px-3 py-2">Avg cost</th><th className="px-3 py-2">Value</th>
              <th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Status</th></tr></thead>
            <tbody>{items.map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="px-3 py-2"><strong>{i.name}</strong><span className="block text-xs text-neutral-500">{i.code} · {i.category} · buy {i.purchaseUnit} → use {i.consumptionUnit} (×{Number(i.conversionFactor)})</span></td>
                <td className="px-3 py-2">{i.itemType.replaceAll('_', ' ')}</td>
                <td className={`px-3 py-2 font-medium ${i.stock <= 0 ? 'text-red-700' : i.stock <= Number(i.minStock) ? 'text-amber-700' : ''}`}>{i.stock} {i.consumptionUnit}</td>
                <td className="px-3 py-2">{Number(i.minStock)}</td>
                <td className="px-3 py-2">{formatPrice(Number(i.averageCost))}/{i.consumptionUnit}</td>
                <td className="px-3 py-2">{formatPrice(i.stockValue)}</td>
                <td className="px-3 py-2">{i.preferredSupplier?.name ?? '—'}</td>
                <td className="px-3 py-2">{i.isActive ? 'Active' : 'Inactive'}{i.expiryTracked ? ' · expiry' : ''}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {total > pageSize && <p className="mt-3 text-sm text-neutral-500">Page {page} of {Math.ceil(total / pageSize)} — use search/filter to narrow.</p>}

      {canManage && (
        <details className="mt-6 rounded-lg border border-neutral-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold">Add / edit inventory item</summary>
          <p className="mt-1 text-xs text-neutral-500">To edit, paste the item ID from a movement or leave blank to create. Stock itself is never edited directly — use movements.</p>
          <form action={inventoryItemSave} className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className={labelCls}>Item ID (edit only)<input name="id" className={inputCls} /></label>
            <label className={labelCls}>Code *<input name="code" required className={inputCls} placeholder="ING-CHICKEN" /></label>
            <label className={labelCls}>Name *<input name="name" required className={inputCls} /></label>
            <label className={labelCls}>Category<input name="category" defaultValue="General" className={inputCls} /></label>
            <label className={labelCls}>Type<select name="itemType" className={inputCls}>
              {ITEM_TYPES.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}</select></label>
            <label className={labelCls}>Purchase unit<select name="purchaseUnit" className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className={labelCls}>Consumption unit<select name="consumptionUnit" defaultValue="G" className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className={labelCls}>Conversion factor<input name="conversionFactor" type="number" step="any" min="0" defaultValue="1000" className={inputCls} /></label>
            <label className={labelCls}>Min stock (consumption)<input name="minStock" type="number" step="any" min="0" defaultValue="0" className={inputCls} /></label>
            <label className={labelCls}>Reorder qty (purchase)<input name="reorderQuantity" type="number" step="any" min="0" defaultValue="0" className={inputCls} /></label>
            <label className={labelCls}>Preferred supplier<select name="preferredSupplierId" className={inputCls}>
              <option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className={labelCls}>Opening qty (purchase, new only)<input name="openingQuantity" type="number" step="any" min="0" className={inputCls} /></label>
            <label className={labelCls}>Opening cost / purchase unit<input name="openingUnitCost" type="number" step="any" min="0" className={inputCls} /></label>
            <label className="flex items-center gap-2 text-sm"><input name="expiryTracked" type="checkbox" /> Expiry tracked</label>
            <label className="flex items-center gap-2 text-sm"><input name="isActive" type="checkbox" defaultChecked /> Active</label>
            <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save item</button>
          </form>
          <form action={inventoryItemDelete} className="mt-3 flex gap-2">
            <input name="id" required placeholder="Item ID to delete/deactivate" className={`${inputCls} max-w-sm`} />
            <button className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50">Delete / deactivate</button>
          </form>
        </details>
      )}

      {canAdjust && (
        <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold">Record stock movement (adjustment / damage / returns / opening)</summary>
          <form action={inventoryMovementCreate} className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className={labelCls}>Item<select name="inventoryItemId" required className={inputCls}>
              {items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}</select></label>
            <label className={labelCls}>Type<select name="type" className={inputCls}>
              <option value="ADJUSTMENT">Adjustment (±)</option><option value="DAMAGE">Damage (out)</option>
              <option value="SUPPLIER_RETURN">Supplier return (out)</option>
              <option value="CUSTOMER_RETURN">Customer return (in, reusable only)</option>
              <option value="OPENING">Opening (in)</option></select></label>
            <label className={labelCls}>Quantity<input name="quantity" type="number" step="any" required className={inputCls} /></label>
            <label className={labelCls}>Unit<select name="unit" className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className={labelCls}>Batch code<input name="batchCode" className={inputCls} /></label>
            <label className={labelCls}>Expiry<input name="expiryDate" type="date" className={inputCls} /></label>
            <label className={`${labelCls} sm:col-span-2`}>Reason *<input name="reason" required className={inputCls} /></label>
            <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Record movement</button>
          </form>
        </details>
      )}

      {canManage && (
        <details className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold">Inventory settings</summary>
          <form action={inventorySettingsSave} className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className={labelCls}>Stock deduction point<select name="stockDeductionPoint"
              defaultValue={settings.stockDeductionPoint} className={inputCls}>
              <option value="ACCEPTANCE">Order acceptance</option>
              <option value="PREPARING">Preparation start</option>
              <option value="COMPLETION">Order completion</option></select></label>
            <label className={labelCls}>Wastage approval threshold (PKR)<input name="wastageApprovalThreshold"
              type="number" step="any" min="0" defaultValue={Number(settings.wastageApprovalThreshold)} className={inputCls} /></label>
            <label className={labelCls}>Expiry alert days<input name="expiryAlertDays" type="number" min="0"
              defaultValue={settings.expiryAlertDays} className={inputCls} /></label>
            <label className={labelCls}>Unusual wastage qty (7 days)<input name="wastageAlertQty" type="number" step="any" min="0"
              defaultValue={Number(settings.wastageAlertQty)} className={inputCls} /></label>
            <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save settings</button>
          </form>
        </details>
      )}

      <section className="mt-6">
        <h2 className="font-semibold">Recent movements</h2>
        {movements.length === 0 ? <p className="mt-2 text-sm text-neutral-500">No movements yet.</p> : (
          <div className="mt-2 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
              <th className="px-3 py-2">When</th><th className="px-3 py-2">Item</th><th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Qty</th><th className="px-3 py-2">Cost</th><th className="px-3 py-2">Reason</th></tr></thead>
              <tbody>{movements.map((m) => <tr key={m.id} className="border-b last:border-0">
                <td className="px-3 py-2">{m.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</td>
                <td className="px-3 py-2">{m.inventoryItem.name}</td>
                <td className="px-3 py-2">{m.type.replaceAll('_', ' ')}</td>
                <td className={`px-3 py-2 font-medium ${Number(m.quantity) < 0 ? 'text-red-700' : 'text-green-700'}`}>{Number(m.quantity)} {m.unit}</td>
                <td className="px-3 py-2">{m.totalCost ? formatPrice(Number(m.totalCost)) : '—'}</td>
                <td className="px-3 py-2 text-neutral-500">{m.reason ?? '—'}</td></tr>)}</tbody></table>
          </div>)}
      </section>
    </div>
  );
}
