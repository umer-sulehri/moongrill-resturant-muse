'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadCart, saveCart } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

type Zone = { id: string; name: string; areas: string | null; fee: number; minOrder: number | null; estimateMinutes: number | null };
type Table = { id: string; number: string; capacity: number; status: string };
type Totals = { subtotal: number; discountTotal: number; taxTotal: number; serviceChargeTotal: number; deliveryFee: number; grandTotal: number };
const input = 'w-full rounded-sm border border-white/15 bg-eerie-1 px-4 py-3 outline-none placeholder:text-quick-silver focus:border-gold';
const label = 'block text-xs uppercase tracking-[0.25em] text-gold mb-2';

export default function CheckoutForm({ currency, zones, tables, settings }: {
  currency: string; zones: Zone[]; tables: Table[];
  settings: { dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean; guestCheckoutEnabled: boolean;
    pickupPrepMinutes: number; deliveryMinOrder: number; pickupInstructions: string | null; deliveryInstructions: string | null; paymentMode: string };
}) {
  const router = useRouter();
  const [lines] = useState(() => (typeof window === 'undefined' ? [] : loadCart()));
  const [service, setService] = useState<'DINE_IN' | 'PICKUP' | 'DELIVERY'>(
    settings.pickupEnabled ? 'PICKUP' : settings.deliveryEnabled ? 'DELIVERY' : 'DINE_IN');
  const [form, setForm] = useState({ customerName: '', customerPhone: '', customerEmail: '', couponCode: '',
    tableId: '', reservationRef: '', deliveryZoneId: zones[0]?.id ?? '', deliveryAddress: '',
    deliveryInstructions: '', pickupAt: '', notes: '' });
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const payload = useMemo(() => ({
    service, customerName: form.customerName || 'Guest', customerPhone: form.customerPhone || '00000',
    customerEmail: form.customerEmail || null, couponCode: form.couponCode || null,
    tableId: service === 'DINE_IN' ? form.tableId || null : null,
    deliveryZoneId: service === 'DELIVERY' ? form.deliveryZoneId || null : null,
    deliveryAddress: service === 'DELIVERY' ? form.deliveryAddress || null : null,
    deliveryInstructions: form.deliveryInstructions || null,
    pickupAt: service === 'PICKUP' && form.pickupAt ? new Date(form.pickupAt).toISOString() : null,
    notes: form.notes || null,
    lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity,
      variantId: l.variantId ?? null, addOnIds: l.addOnIds, notes: l.notes ?? null })),
  }), [service, form, lines]);

  const quote = useCallback(async () => {
    if (!lines.length) return;
    const res = await fetch('/api/v1/orders/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setTotals(data.totals); setError(null); }
    else { setTotals(null); setError(data.error ?? 'Could not price this order.'); }
  }, [payload, lines.length]);
  useEffect(() => { const t = setTimeout(quote, 400); return () => clearTimeout(t); }, [quote]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const res = await fetch('/api/v1/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, idempotencyKey: crypto.randomUUID() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not place order.');
      saveCart([]);
      router.push(`/orders/${data.number}?phone=${encodeURIComponent(form.customerPhone)}&placed=1`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not place order.'); setBusy(false); }
  }
  if (!lines.length) return (
    <div className="rounded-md border border-white/10 bg-eerie-1 p-10 text-center">
      <p className="font-display text-2xl">Your cart is empty</p>
      <Link href="/menu" className="mt-6 inline-block rounded-sm bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-black">Browse menu</Link>
    </div>);
  const services = ([['DINE_IN', 'Dine-in', settings.dineInEnabled], ['PICKUP', 'Pickup', settings.pickupEnabled],
    ['DELIVERY', 'Delivery', settings.deliveryEnabled]] as const).filter(([, , on]) => on);
  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <fieldset>
          <legend className={label}>How would you like your order?</legend>
          <div className="flex flex-wrap gap-3">
            {services.map(([key, name]) => (
              <button key={key} type="button" onClick={() => setService(key)}
                className={`rounded-sm border px-5 py-3 text-sm uppercase tracking-widest ${service === key ? 'border-gold bg-gold font-semibold text-black' : 'border-white/20 hover:border-gold'}`}>{name}</button>
            ))}
          </div>
          {service === 'PICKUP' && <p className="mt-3 text-sm text-quick-silver">Ready in about {settings.pickupPrepMinutes} minutes.{settings.pickupInstructions ? ` ${settings.pickupInstructions}` : ''}</p>}
          {service === 'DELIVERY' && <p className="mt-3 text-sm text-quick-silver">Minimum order {formatPrice(settings.deliveryMinOrder, currency)}.{settings.deliveryInstructions ? ` ${settings.deliveryInstructions}` : ''}</p>}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <div><label className={label} htmlFor="co-name">Your name *</label>
            <input id="co-name" required value={form.customerName} onChange={(e) => set('customerName', e.target.value)} className={input} autoComplete="name" /></div>
          <div><label className={label} htmlFor="co-phone">Phone *</label>
            <input id="co-phone" required value={form.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} className={input} autoComplete="tel" placeholder="+92 …" /></div>
          <div className="sm:col-span-2"><label className={label} htmlFor="co-email">Email (optional)</label>
            <input id="co-email" type="email" value={form.customerEmail} onChange={(e) => set('customerEmail', e.target.value)} className={input} autoComplete="email" /></div>
        </div>
        {service === 'DINE_IN' && (
          <div><label className={label} htmlFor="co-table">Your table *</label>
            <select id="co-table" required value={form.tableId} onChange={(e) => set('tableId', e.target.value)} className={input}>
              <option value="">Select table…</option>
              {tables.map((t) => <option key={t.id} value={t.id}>Table {t.number} · seats {t.capacity} · {t.status.toLowerCase().replace('_', ' ')}</option>)}
            </select>
            <p className="mt-2 text-sm text-quick-silver">No table yet? <Link href="/reservation" className="text-gold hover:underline">Book a table first</Link>.</p></div>
        )}
        {service === 'PICKUP' && (
          <div><label className={label} htmlFor="co-pickup">Pickup time (leave empty for ASAP)</label>
            <input id="co-pickup" type="datetime-local" value={form.pickupAt} onChange={(e) => set('pickupAt', e.target.value)} className={input} /></div>
        )}
        {service === 'DELIVERY' && (
          <div className="grid gap-5">
            <div><label className={label} htmlFor="co-zone">Delivery zone *</label>
              <select id="co-zone" required value={form.deliveryZoneId} onChange={(e) => set('deliveryZoneId', e.target.value)} className={input}>
                {zones.map((z) => <option key={z.id} value={z.id}>{z.name}{z.areas ? ` (${z.areas})` : ''} · fee {formatPrice(z.fee, currency)}{z.estimateMinutes ? ` · ~${z.estimateMinutes} min` : ''}</option>)}
              </select></div>
            <div><label className={label} htmlFor="co-address">Delivery address *</label>
              <textarea id="co-address" required rows={2} value={form.deliveryAddress} onChange={(e) => set('deliveryAddress', e.target.value)} className={input} autoComplete="street-address" /></div>
            <div><label className={label} htmlFor="co-dinst">Delivery instructions</label>
              <input id="co-dinst" value={form.deliveryInstructions} onChange={(e) => set('deliveryInstructions', e.target.value)} className={input} placeholder="Gate, landmark, call on arrival…" /></div>
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <div><label className={label} htmlFor="co-coupon">Coupon code</label>
            <input id="co-coupon" value={form.couponCode} onChange={(e) => set('couponCode', e.target.value.toUpperCase())} className={input} placeholder="e.g. DEMO10" /></div>
          <div><label className={label} htmlFor="co-notes">Order notes</label>
            <input id="co-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} className={input} /></div>
        </div>
      </div>
      <aside className="h-fit rounded-md border border-white/10 bg-eerie-1 p-6">
        <h2 className="font-display text-2xl">Order summary</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {lines.map((l) => <li key={l.key} className="flex justify-between gap-3">
            <span>{l.quantity} × {l.name}{l.variantName ? ` (${l.variantName})` : ''}</span>
            <span>{formatPrice(l.unitEstimate * l.quantity, currency)}</span></li>)}
        </ul>
        {totals ? (
          <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPrice(totals.subtotal, currency)}</dd></div>
            {totals.discountTotal > 0 && <div className="flex justify-between text-emerald-300"><dt>Discount</dt><dd>− {formatPrice(totals.discountTotal, currency)}</dd></div>}
            {totals.taxTotal > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{formatPrice(totals.taxTotal, currency)}</dd></div>}
            {totals.serviceChargeTotal > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{formatPrice(totals.serviceChargeTotal, currency)}</dd></div>}
            {totals.deliveryFee > 0 && <div className="flex justify-between"><dt>Delivery fee</dt><dd>{formatPrice(totals.deliveryFee, currency)}</dd></div>}
            <div className="flex justify-between border-t border-white/10 pt-3 font-display text-xl"><dt>Total</dt><dd className="text-gold">{formatPrice(totals.grandTotal, currency)}</dd></div>
          </dl>
        ) : <p className="mt-5 text-sm text-quick-silver">Calculating exact total…</p>}
        {error && <p role="alert" className="mt-4 rounded-sm border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-200">{error}</p>}
        <button type="submit" disabled={busy || !totals}
          className="mt-6 w-full rounded-sm bg-gold px-6 py-3.5 text-sm font-semibold uppercase tracking-widest text-black hover:bg-gold-dark disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'Placing order…' : 'Place order'}
        </button>
        <p className="mt-3 text-xs text-quick-silver">
          {settings.paymentMode === 'TEST'
            ? 'Test payment mode: no real payment is taken online; pay at the restaurant.'
            : 'Pay at the restaurant / on delivery — your order is confirmed first, payment is recorded by our team.'}
          {!settings.guestCheckoutEnabled ? ' Guest checkout is currently off.' : ''}
        </p>
        <Link href="/cart" className="mt-4 block text-center text-sm text-gold hover:underline">← Back to cart</Link>
      </aside>
    </form>
  );
}
