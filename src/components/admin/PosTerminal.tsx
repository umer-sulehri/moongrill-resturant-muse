'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { posCreateOrder, posPay } from '@/app/admin/orders-actions';
import { formatPrice } from '@/lib/format';

type Item = { id: string; name: string; price: number; imagePath: string | null; categoryId: string;
  categoryName: string; isAvailable: boolean;
  variants: { id: string; name: string; priceDelta: number; isDefault: boolean; isAvailable: boolean }[];
  addOnGroups: { id: string; name: string; minSelect: number; maxSelect: number; isRequired: boolean;
    addOns: { id: string; name: string; priceDelta: number; isAvailable: boolean }[] }[] };
type Line = { key: string; item: Item; quantity: number; variantId: string | null;
  addOnIds: string[]; notes: string; unit: number };
const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2 text-sm';

export default function PosTerminal({ items, categories, tables, zones, currency, canDiscount }: {
  items: Item[]; categories: { id: string; name: string }[];
  tables: { id: string; number: string; status: string }[];
  zones: { id: string; name: string; fee: number }[];
  currency: string; canDiscount: boolean;
}) {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [service, setService] = useState<'DINE_IN' | 'PICKUP' | 'DELIVERY'>('DINE_IN');
  const [customerName, setCustomerName] = useState('Walk-in');
  const [customerPhone, setCustomerPhone] = useState('');
  const [tableId, setTableId] = useState('');
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? '');
  const [address, setAddress] = useState('');
  const [coupon, setCoupon] = useState('');
  const [discount, setDiscount] = useState(0);
  const [payMethod, setPayMethod] = useState('CASH');
  const [payAmount, setPayAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastOrder, setLastOrder] = useState<{ id: string; number: string; grandTotal: number } | null>(null);

  const visible = items.filter((i) => (!categoryId || i.categoryId === categoryId)
    && (!search || i.name.toLowerCase().includes(search.toLowerCase())));
  const estimate = useMemo(() => lines.reduce((s, l) => s + l.unit * l.quantity, 0), [lines]);

  function add(item: Item) {
    const variant = item.variants.find((v) => v.isDefault && v.isAvailable) ?? item.variants.find((v) => v.isAvailable);
    const required = item.addOnGroups.filter((g) => g.isRequired);
    const addOnIds = required.flatMap((g) => g.addOns.filter((a) => a.isAvailable).slice(0, Math.max(1, g.minSelect)).map((a) => a.id));
    const unit = item.price + (variant?.priceDelta ?? 0)
      + item.addOnGroups.flatMap((g) => g.addOns).filter((a) => addOnIds.includes(a.id)).reduce((s, a) => s + a.priceDelta, 0);
    const key = `${item.id}|${variant?.id ?? ''}|${addOnIds.join(',')}|${lines.length}-${item.name}`;
    setLines((prev) => [...prev, { key, item, quantity: 1, variantId: variant?.id ?? null, addOnIds, notes: '', unit }]);
  }
  function toggleAddOn(line: Line, addOnId: string, delta: number) {
    const on = line.addOnIds.includes(addOnId);
    setLines((prev) => prev.map((l) => l.key === line.key ? { ...l,
      addOnIds: on ? l.addOnIds.filter((x) => x !== addOnId) : [...l.addOnIds, addOnId],
      unit: l.unit + (on ? -delta : delta) } : l));
  }
  async function submit(draft: boolean, payNow: boolean) {
    setBusy(true); setError(null); setMessage(null);
    try {
      if (!lines.length) throw new Error('Add at least one dish.');
      if (service === 'DINE_IN' && !tableId) throw new Error('Select a table for dine-in.');
      const order = await posCreateOrder({
        service, channel: 'POS', draft,
        customerName: customerName || 'Walk-in', customerPhone: customerPhone || 'Walk-in',
        couponCode: coupon || null, manualDiscount: canDiscount ? discount : 0,
        tableId: service === 'DINE_IN' ? tableId : null,
        deliveryZoneId: service === 'DELIVERY' ? zoneId : null,
        deliveryAddress: service === 'DELIVERY' ? address : null,
        lines: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity,
          variantId: l.variantId, addOnIds: l.addOnIds, notes: l.notes || null })),
      });
      let note = `${draft ? 'Draft ticket' : 'Order'} ${order.number} saved — total ${formatPrice(order.grandTotal, currency)}.`;
      if (payNow && !draft) {
        const amount = payAmount ? Number(payAmount) : order.grandTotal;
        const paid = await posPay(order.id, amount, payMethod);
        note += ` Payment recorded (${payMethod}); status ${paid.paymentStatus.toLowerCase().replace(/_/g, ' ')}.`;
      }
      setLastOrder(order); setMessage(note); setLines([]); setDiscount(0); setCoupon(''); setPayAmount('');
    } catch (e) { setError(e instanceof Error ? e.message : 'POS action failed.'); }
    setBusy(false);
  }
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
      <section>
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dishes…"
            className="min-w-52 flex-1 rounded border border-neutral-300 bg-white px-3 py-2 text-sm" />
          <button type="button" onClick={() => setCategoryId('')}
            className={`rounded px-3 py-2 text-sm ${!categoryId ? 'bg-neutral-900 text-white' : 'border border-neutral-300 bg-white'}`}>All</button>
          {categories.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategoryId(c.id)}
              className={`rounded px-3 py-2 text-sm ${categoryId === c.id ? 'bg-neutral-900 text-white' : 'border border-neutral-300 bg-white'}`}>{c.name}</button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((item) => (
            <button key={item.id} type="button" disabled={!item.isAvailable} onClick={() => add(item)}
              className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-left hover:border-neutral-900 disabled:opacity-40">
              {item.imagePath
                ? <Image src={item.imagePath} alt={item.name} width={240} height={140} className="h-24 w-full object-cover" />
                : <div className="flex h-24 items-center justify-center bg-neutral-100 text-xs text-neutral-400">No image</div>}
              <span className="block p-3">
                <span className="block text-sm font-medium">{item.name}</span>
                <span className="block text-xs text-neutral-500">{item.categoryName}{item.isAvailable ? '' : ' · sold out'}</span>
                <span className="mt-1 block font-semibold">{formatPrice(item.price, currency)}</span>
              </span>
            </button>
          ))}
          {!visible.length && <p className="col-span-full rounded-lg border border-neutral-200 bg-white p-8 text-center text-neutral-500">No dishes match.</p>}
        </div>
      </section>
      <aside className="h-fit rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="font-semibold">Current ticket</h2>
        {message && <p className="mt-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}
          {lastOrder && <> <Link href={`/admin/orders/${lastOrder.id}`} className="font-medium underline">Open order</Link>
            {' · '}<Link href={`/admin/orders/${lastOrder.id}/receipt`} className="font-medium underline">Receipt</Link></>}</p>}
        {error && <p role="alert" className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <ul className="mt-3 space-y-3">
          {lines.map((l) => (
            <li key={l.key} className="rounded border border-neutral-100 p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="flex-1 font-medium">{l.item.name}</span>
                <input type="number" min={1} max={50} value={l.quantity} aria-label="Quantity"
                  onChange={(e) => setLines((prev) => prev.map((x) => x.key === l.key
                    ? { ...x, quantity: Math.min(50, Math.max(1, Number(e.target.value) || 1)) } : x))}
                  className="w-16 rounded border border-neutral-300 px-2 py-1" />
                <span className="w-24 text-right">{formatPrice(l.unit * l.quantity, currency)}</span>
                <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                  className="text-red-600">✕</button>
              </div>
              {l.item.variants.length > 0 && (
                <select value={l.variantId ?? ''} aria-label="Portion" className="mt-2 w-full rounded border border-neutral-300 px-2 py-1.5"
                  onChange={(e) => { const v = l.item.variants.find((x) => x.id === e.target.value);
                    const old = l.item.variants.find((x) => x.id === l.variantId);
                    setLines((prev) => prev.map((x) => x.key === l.key ? { ...x, variantId: e.target.value || null,
                      unit: x.unit - (old?.priceDelta ?? 0) + (v?.priceDelta ?? 0) } : x)); }}>
                  {l.item.variants.filter((v) => v.isAvailable).map((v) =>
                    <option key={v.id} value={v.id}>{v.name}{v.priceDelta ? ` (+${formatPrice(v.priceDelta, currency)})` : ''}</option>)}
                </select>
              )}
              {l.item.addOnGroups.map((g) => (
                <div key={g.id} className="mt-2">
                  <p className="text-xs font-medium text-neutral-500">{g.name}{g.isRequired ? ' (required)' : ''}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {g.addOns.filter((a) => a.isAvailable).map((a) => (
                      <button key={a.id} type="button" onClick={() => toggleAddOn(l, a.id, a.priceDelta)}
                        className={`rounded-full border px-2.5 py-1 text-xs ${l.addOnIds.includes(a.id) ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300'}`}>
                        {a.name}{a.priceDelta ? ` +${formatPrice(a.priceDelta, currency)}` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <input value={l.notes} placeholder="Item note…" aria-label="Item note"
                onChange={(e) => setLines((prev) => prev.map((x) => x.key === l.key ? { ...x, notes: e.target.value } : x))}
                className="mt-2 w-full rounded border border-neutral-300 px-2 py-1.5" />
            </li>
          ))}
          {!lines.length && <li className="rounded border border-dashed border-neutral-200 p-6 text-center text-sm text-neutral-500">Tap dishes to add them.</li>}
        </ul>
        <div className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
          <div className="flex gap-2">
            {(['DINE_IN', 'PICKUP', 'DELIVERY'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setService(s)}
                className={`flex-1 rounded px-2 py-2 text-xs font-medium uppercase ${service === s ? 'bg-neutral-900 text-white' : 'border border-neutral-300'}`}>
                {s.replace('_', '-')}</button>
            ))}
          </div>
          {service === 'DINE_IN' && (
            <select value={tableId} onChange={(e) => setTableId(e.target.value)} className={inputCls} aria-label="Table">
              <option value="">Select table…</option>
              {tables.map((t) => <option key={t.id} value={t.id}>Table {t.number} · {t.status.toLowerCase().replace(/_/g, ' ')}</option>)}
            </select>
          )}
          {service === 'DELIVERY' && <>
            <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className={inputCls} aria-label="Delivery zone">
              {zones.map((z) => <option key={z.id} value={z.id}>{z.name} · fee {formatPrice(z.fee, currency)}</option>)}
            </select>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" className={inputCls} />
          </>}
          <div className="grid grid-cols-2 gap-2">
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer / walk-in" className={inputCls} />
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Phone (optional)" className={inputCls} />
            <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Coupon code" className={inputCls} />
            {canDiscount
              ? <input type="number" min={0} step="0.01" value={discount || ''} placeholder="Manual discount"
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)} className={inputCls} />
              : <p className="self-center text-xs text-neutral-500">No discount permission</p>}
          </div>
          <p className="flex justify-between text-sm"><span>Estimated subtotal</span>
            <strong>{formatPrice(estimate, currency)}</strong></p>
          <p className="text-xs text-neutral-500">Exact tax/service/delivery/coupon totals are calculated by the server on save.</p>
          <div className="grid grid-cols-2 gap-2">
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputCls} aria-label="Payment method">
              <option>CASH</option><option>CARD</option><option>BANK</option><option>MANUAL</option>
            </select>
            <input type="number" min={0} step="0.01" value={payAmount} placeholder="Amount (blank = full)"
              onChange={(e) => setPayAmount(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" disabled={busy} onClick={() => submit(true, false)}
              className="rounded border border-neutral-300 px-2 py-2.5 text-sm disabled:opacity-40">Save draft</button>
            <button type="button" disabled={busy} onClick={() => submit(false, false)}
              className="rounded border border-neutral-900 px-2 py-2.5 text-sm font-medium disabled:opacity-40">Send order</button>
            <button type="button" disabled={busy} onClick={() => submit(false, true)}
              className="rounded bg-neutral-900 px-2 py-2.5 text-sm font-medium text-white disabled:opacity-40">Order + pay</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
