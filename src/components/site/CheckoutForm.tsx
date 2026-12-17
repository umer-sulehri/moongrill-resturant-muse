'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Image from '@/components/site/SafeImage';
import { paymentOptions, type PaymentChoice } from '@/lib/branches';
import { loadCart, saveCart } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

type Zone = { id: string; name: string; areas: string | null; fee: number; minOrder: number | null; estimateMinutes: number | null };
type Table = { id: string; number: string; capacity: number; status: string };
type Totals = { subtotal: number; discountTotal: number; taxTotal: number; serviceChargeTotal: number; deliveryFee: number; grandTotal: number };
type AccountMe = { customer: { name: string; email: string | null; phone: string; loyaltyPoints: number };
  addresses: { id: string; label: string; line1: string; area: string | null; city: string | null;
    instructions: string | null; isDefault: boolean }[];
  loyaltySettings: { isEnabled: boolean; minRedeemPoints: number; pointValue: number; maxRedeemPercent: number } };
const input = 'w-full rounded-full border border-orange-100 bg-eerie-1 px-4 py-3 outline-none placeholder:text-quick-silver focus:border-gold';
const label = 'block text-xs uppercase tracking-[0.25em] text-gold mb-2';

export type CheckoutBranch = { id: string; name: string; address: string | null; phone: string | null;
  dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean; prepMinutes: number;
  deliveryEstimateMinutes: number; deliveryMinOrder: number; deliveryFee: number;
  codEnabled: boolean; cashAtRestaurantEnabled: boolean; bankTransferEnabled: boolean;
  bankName: string | null; bankAccountTitle: string | null; bankAccountNumber: string | null;
  bankIban: string | null; qrPaymentEnabled: boolean; qrImagePath: string | null; qrLabel: string | null } | null;
export default function CheckoutForm({ currency, zones, tables, settings, branch }: {
  currency: string; zones: Zone[]; tables: Table[]; branch?: CheckoutBranch;
  settings: { dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean; guestCheckoutEnabled: boolean;
    pickupPrepMinutes: number; deliveryMinOrder: number; pickupInstructions: string | null; deliveryInstructions: string | null; paymentMode: string };
}) {
  const router = useRouter();
  const [lines] = useState(() => (typeof window === 'undefined' ? [] : loadCart()));
  const svcOn = { DINE_IN: settings.dineInEnabled && (branch?.dineInEnabled ?? true),
    PICKUP: settings.pickupEnabled && (branch?.pickupEnabled ?? true),
    DELIVERY: settings.deliveryEnabled && (branch?.deliveryEnabled ?? true) };
  const [service, setService] = useState<'DINE_IN' | 'PICKUP' | 'DELIVERY'>(
    svcOn.PICKUP ? 'PICKUP' : svcOn.DELIVERY ? 'DELIVERY' : 'DINE_IN');
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice | ''>('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [txnRef, setTxnRef] = useState('');
  const [walkIn, setWalkIn] = useState(false);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `order-${Date.now()}`);
  const payOptions = branch ? paymentOptions(branch, service)
    : [{ key: 'CASH_AT_RESTAURANT' as PaymentChoice, label: 'Cash at restaurant / on delivery', needsReceipt: false }];
  const chosenPayment = payOptions.find((o) => o.key === paymentChoice) ?? payOptions[0];
  const chosenPaymentKey = chosenPayment?.key ?? null;
  const [form, setForm] = useState({ customerName: '', customerPhone: '', customerEmail: '', couponCode: '',
    tableId: '', reservationRef: '', deliveryZoneId: zones[0]?.id ?? '', deliveryAddress: '',
    deliveryInstructions: '', pickupAt: '', notes: '' });
  const [totals, setTotals] = useState<Totals | null>(null);
  const [account, setAccount] = useState<AccountMe | null>(null);
  const [loyaltyPoints, setLoyaltyPoints] = useState('');
  const [loyaltyInfo, setLoyaltyInfo] = useState<{ points: number; discount: number } | null>(null);
  useEffect(() => {
    fetch('/api/v1/account/me').then(async (res) => {
      if (!res.ok) return;
      const me = await res.json() as AccountMe;
      setAccount(me);
      setForm((f) => ({ ...f,
        customerName: f.customerName || me.customer.name,
        customerPhone: f.customerPhone || me.customer.phone,
        customerEmail: f.customerEmail || me.customer.email || '',
        deliveryAddress: f.deliveryAddress || (() => {
          const a = me.addresses.find((x) => x.isDefault) ?? me.addresses[0];
          return a ? [a.line1, a.area, a.city].filter(Boolean).join(', ') : '';
        })() }));
    }).catch(() => {});
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const payload = {
    service, customerName: form.customerName || 'Guest', customerPhone: form.customerPhone || '00000',
    customerEmail: form.customerEmail || null, couponCode: form.couponCode || null,
    tableId: service === 'DINE_IN' ? form.tableId || null : null,
    deliveryZoneId: service === 'DELIVERY' ? form.deliveryZoneId || null : null,
    deliveryAddress: service === 'DELIVERY' ? form.deliveryAddress || null : null,
    deliveryInstructions: form.deliveryInstructions || null,
    pickupAt: service === 'PICKUP' && form.pickupAt ? new Date(form.pickupAt).toISOString() : null,
    notes: form.notes || null, branchId: branch?.id ?? null,
    loyaltyPointsToRedeem: Number(loyaltyPoints) > 0 ? Math.floor(Number(loyaltyPoints)) : 0,
    paymentMethodChoice: chosenPaymentKey, walkIn: service === 'DINE_IN' ? walkIn : false,
    lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity,
      variantId: l.variantId ?? null, addOnIds: l.addOnIds, notes: l.notes ?? null })),
  };
  const payloadJson = JSON.stringify(payload);
  useEffect(() => {
    if (!lines.length) return;
    const t = setTimeout(async () => {
      const res = await fetch('/api/v1/orders/quote', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: payloadJson });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setTotals(data.totals); setError(null);
        setLoyaltyInfo(data.loyaltyPoints ? { points: data.loyaltyPoints, discount: data.loyaltyDiscount } : null); }
      else { setTotals(null); setError(data.error ?? 'Could not price this order.'); }
    }, 400);
    return () => clearTimeout(t);
  }, [payloadJson, lines.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      let receiptToken: string | null = null;
      if (chosenPayment?.needsReceipt) {
        if (!receiptFile) throw new Error('Please upload your payment receipt (image or PDF, max 5 MB).');
        const fd = new FormData();
        fd.set('file', receiptFile); fd.set('method', chosenPayment.key);
        fd.set('branchId', branch?.id ?? ''); fd.set('transactionReference', txnRef);
        fd.set('customerPhone', form.customerPhone);
        const up = await fetch('/api/v1/orders/receipt', { method: 'POST', body: fd });
        const upData = await up.json().catch(() => ({}));
        if (!up.ok) throw new Error(upData.error ?? 'Receipt upload failed.');
        receiptToken = upData.token;
      }
      const res = await fetch('/api/v1/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, receiptToken, transactionReference: txnRef || null,
          idempotencyKey }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not place order.');
      saveCart([]);
      router.push(`/orders/${data.number}?phone=${encodeURIComponent(form.customerPhone)}&placed=1`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not place order.'); setBusy(false); }
  }
  if (!lines.length) return (
    <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-10 text-center">
      <p className="font-display text-2xl">Your cart is empty</p>
      <Link href="/menu" className="mt-6 inline-block rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white">Browse menu</Link>
    </div>);
  const services = ([['DINE_IN', 'Dine-in', svcOn.DINE_IN], ['PICKUP', 'Pickup', svcOn.PICKUP],
    ['DELIVERY', 'Delivery', svcOn.DELIVERY]] as const).filter(([, , on]) => on);
  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <fieldset>
          <legend className={label}>How would you like your order?</legend>
          <div className="flex flex-wrap gap-3">
            {services.map(([key, name]) => (
              <button key={key} type="button" onClick={() => setService(key)}
                className={`rounded-full border px-5 py-3 text-sm uppercase tracking-widest ${service === key ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold'}`}>{name}</button>
            ))}
          </div>
          {service === 'PICKUP' && <p className="mt-3 text-sm text-quick-silver">Ready in about {branch?.prepMinutes ?? settings.pickupPrepMinutes} minutes{branch ? ` at ${branch.name}` : ''}.{settings.pickupInstructions ? ` ${settings.pickupInstructions}` : ''}</p>}
          {service === 'DELIVERY' && <p className="mt-3 text-sm text-quick-silver">Minimum order {formatPrice(branch?.deliveryMinOrder ?? settings.deliveryMinOrder, currency)} · estimated {branch?.deliveryEstimateMinutes ?? 45} minutes.{settings.deliveryInstructions ? ` ${settings.deliveryInstructions}` : ''}</p>}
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
            <select id="co-table" required={!walkIn} disabled={walkIn} value={form.tableId} onChange={(e) => set('tableId', e.target.value)} className={input}>
              <option value="">Select table…</option>
              {tables.map((t) => <option key={t.id} value={t.id}>Table {t.number} · seats {t.capacity} · {t.status.toLowerCase().replace('_', ' ')}</option>)}
            </select>
            <label className="mt-3 flex items-center gap-2 text-sm text-quick-silver">
              <input type="checkbox" checked={walkIn} onChange={(e) => setWalkIn(e.target.checked)} className="accent-[hsl(38,61%,73%)]" />
              Walk-in — I will be seated on arrival (no table selected)</label>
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
        {account && account.addresses.length > 0 && service === 'DELIVERY' && (
          <div><label className={label} htmlFor="co-saved-address">Saved address</label>
            <select id="co-saved-address" className={input} defaultValue=""
              onChange={(e) => { const a = account.addresses.find((x) => x.id === e.target.value);
                if (a) { set('deliveryAddress', [a.line1, a.area, a.city].filter(Boolean).join(', '));
                  if (a.instructions) set('deliveryInstructions', a.instructions); } }}>
              <option value="">Choose a saved address…</option>
              {account.addresses.map((a) => <option key={a.id} value={a.id}>
                {a.label}: {[a.line1, a.area, a.city].filter(Boolean).join(', ')}</option>)}
            </select></div>
        )}
        {account && account.loyaltySettings.isEnabled && (
          <div className="rounded-3xl border border-gold/30 bg-eerie-1 p-5">
            <label className={label} htmlFor="co-loyalty">Loyalty points</label>
            <p className="mb-3 text-sm text-quick-silver">
              You have <strong className="text-gold">{account.customer.loyaltyPoints} points</strong>
              {' '}(1 point = {formatPrice(account.loyaltySettings.pointValue, currency)},
              redeem at least {account.loyaltySettings.minRedeemPoints},
              up to {account.loyaltySettings.maxRedeemPercent}% of the order).</p>
            <input id="co-loyalty" type="number" min={0} max={account.customer.loyaltyPoints}
              className={input} placeholder="Points to redeem (optional)" value={loyaltyPoints}
              onChange={(e) => setLoyaltyPoints(e.target.value)} />
            {loyaltyInfo && <p className="mt-2 text-sm text-emerald-300">
              Redeeming {loyaltyInfo.points} points saves {formatPrice(loyaltyInfo.discount, currency)}.</p>}
          </div>
        )}
        {!account && (
          <p className="text-sm text-quick-silver">
            <Link href="/account/login?next=/checkout" className="text-gold hover:underline">Sign in</Link>
            {' '}to use saved addresses and loyalty points, or check out as guest.</p>
        )}
        <fieldset>
          <legend className={label}>Payment{branch ? ` — ${branch.name}` : ''}</legend>
          <div className="flex flex-wrap gap-3">
            {payOptions.map((o) => (
              <button key={o.key} type="button" onClick={() => setPaymentChoice(o.key)}
                className={`rounded-full border px-5 py-3 text-sm uppercase tracking-widest ${chosenPayment?.key === o.key ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold'}`}>{o.label}</button>
            ))}
          </div>
          {chosenPayment?.key === 'BANK_TRANSFER' && branch && (
            <div className="mt-4 rounded-3xl border border-orange-100 bg-eerie-1 p-4 text-sm text-quick-silver">
              <p>Transfer {totals ? <strong className="text-gold">{formatPrice(totals.grandTotal, currency)}</strong> : 'the order total'} to:</p>
              <ul className="mt-2 space-y-1">
                {branch.bankName && <li>Bank: {branch.bankName}</li>}
                {branch.bankAccountTitle && <li>Account title: {branch.bankAccountTitle}</li>}
                {branch.bankAccountNumber && <li>Account number: {branch.bankAccountNumber}</li>}
                {branch.bankIban && <li>IBAN: {branch.bankIban}</li>}
              </ul>
            </div>)}
          {chosenPayment?.key === 'QR' && branch && (
            <div className="mt-4 rounded-3xl border border-orange-100 bg-eerie-1 p-4 text-sm text-quick-silver">
              <p>Scan and pay {totals ? <strong className="text-gold">{formatPrice(totals.grandTotal, currency)}</strong> : 'the order total'}.</p>
              {branch.qrImagePath && <Image src={branch.qrImagePath} alt={branch.qrLabel ?? 'Payment QR code'} width={180} height={180} className="mt-3 rounded-full bg-white object-contain p-2" />}
              {branch.qrLabel && <p className="mt-2">{branch.qrLabel}</p>}
            </div>)}
          {chosenPayment?.needsReceipt && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="co-receipt">Payment receipt * (image/PDF, max 5 MB)</label>
                <input id="co-receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)} className={input} /></div>
              <div><label className={label} htmlFor="co-txn">Transaction reference (optional)</label>
                <input id="co-txn" value={txnRef} onChange={(e) => setTxnRef(e.target.value)} className={input} /></div>
              <p className="text-xs text-quick-silver sm:col-span-2">Your order will show “Pending verification” until our team confirms the payment.</p>
            </div>)}
        </fieldset>
      </div>
      <aside className="h-fit rounded-3xl border border-orange-100 bg-eerie-1 p-6">
        <h2 className="font-display text-2xl">Order summary</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {lines.map((l) => <li key={l.key} className="flex justify-between gap-3">
            <span>{l.quantity} × {l.name}{l.variantName ? ` (${l.variantName})` : ''}</span>
            <span>{formatPrice(l.unitEstimate * l.quantity, currency)}</span></li>)}
        </ul>
        {totals ? (
          <dl className="mt-5 space-y-2 border-t border-orange-100 pt-4 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPrice(totals.subtotal, currency)}</dd></div>
            {totals.discountTotal > 0 && <div className="flex justify-between text-emerald-300"><dt>Discount</dt><dd>− {formatPrice(totals.discountTotal, currency)}</dd></div>}
            {totals.taxTotal > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{formatPrice(totals.taxTotal, currency)}</dd></div>}
            {totals.serviceChargeTotal > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{formatPrice(totals.serviceChargeTotal, currency)}</dd></div>}
            {totals.deliveryFee > 0 && <div className="flex justify-between"><dt>Delivery fee</dt><dd>{formatPrice(totals.deliveryFee, currency)}</dd></div>}
            <div className="flex justify-between border-t border-orange-100 pt-3 font-display text-xl"><dt>Total</dt><dd className="text-gold">{formatPrice(totals.grandTotal, currency)}</dd></div>
          </dl>
        ) : <p className="mt-5 text-sm text-quick-silver">Calculating exact total…</p>}
        {error && <p role="alert" className="mt-4 rounded-full border border-red-900/60 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !totals}
          className="mt-6 w-full rounded-full bg-gold px-6 py-3.5 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'Placing order…' : 'Place order'}
        </button>
        <p className="mt-3 text-xs text-quick-silver">
          {chosenPayment?.needsReceipt
            ? 'Bank/QR payment is verified by our team after you place the order.'
            : 'Pay cash on delivery / at the restaurant — payment is recorded by our team.'}
          {!settings.guestCheckoutEnabled ? ' Guest checkout is currently off.' : ''}
        </p>
        <Link href="/cart" className="mt-4 block text-center text-sm text-gold hover:underline">← Back to cart</Link>
      </aside>
    </form>
  );
}
