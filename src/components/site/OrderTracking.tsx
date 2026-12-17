'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { addToCart } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

type OrderData = { number: string; status: string; paymentStatus: string; service: string;
  paymentVerificationStatus?: string; paymentMethodChoice?: string | null;
  branch?: { name: string; address: string | null; phone: string | null } | null;
  estimatedReadyAt?: string | null;
  grandTotal: number; pickupAt: string | null; table: string | null; createdAt: string;
  items: { menuItemId: string | null; name: string; quantity: number; lineTotal: number; notes: string | null; options: string[] }[] };
const pretty = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function OrderTracking({ number, phone, placed, currency }: {
  number: string; phone: string; placed: boolean; currency: string }) {
  const router = useRouter();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState(phone);
  useEffect(() => {
    if (!phone) return;
    let live = true;
    const load = () => fetch(`/api/v1/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`)
      .then(async (r) => { const d = await r.json(); if (!live) return;
        if (r.ok) { setOrder(d); setError(null); } else setError(d.error ?? 'Order not found.'); })
      .catch(() => live && setError('Could not load your order.'));
    load();
    const t = setInterval(load, 20000);
    return () => { live = false; clearInterval(t); };
  }, [number, phone]);
  if (!phone) return (
    <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault();
      router.push(`/orders/${number}?phone=${encodeURIComponent(phoneInput)}`); }}>
      <p className="text-quick-silver">Enter the phone number used for order <strong className="text-neutral-900">{number}</strong> to see its status.</p>
      <input required value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} placeholder="+92 …"
        className="w-full rounded-full border border-orange-100 bg-eerie-1 px-4 py-3 outline-none focus:border-gold" />
      <button className="rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white">Track order</button>
    </form>);
  if (error) return <p role="alert" className="rounded-full border border-red-900/60 bg-red-50 px-4 py-3 text-red-700">{error}</p>;
  if (!order) return <p className="text-quick-silver">Loading your order…</p>;
  return (
    <div className="max-w-2xl rounded-3xl border border-orange-100 bg-eerie-1 p-8">
      {placed && (
        <div className="mb-6 text-center" role="status">
          <div className="mg-check mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-gold text-4xl text-gold" aria-hidden="true">✓</div>
          <p className="font-display mt-4 text-3xl">Thank you!</p>
          <p className="mt-1 text-quick-silver">Your order is placed{order.branch ? <> at <strong className="text-gold">{order.branch.name}</strong></> : ''}.
            Keep this reference: <strong className="text-neutral-900">{order.number}</strong></p>
          <style>{`@keyframes mg-pop { 0% { transform: scale(.4); opacity: 0 } 60% { transform: scale(1.15) } 100% { transform: scale(1); opacity: 1 } }
            .mg-check { animation: mg-pop .7s ease-out both }
            @media (prefers-reduced-motion: reduce) { .mg-check { animation: none } }`}</style>
        </div>)}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl">Order {order.number}</h2>
        <span className="rounded-full bg-gold px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">{pretty(order.status)}</span>
      </div>
      <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-gold">Service</dt><dd>{pretty(order.service)}{order.table ? ` · Table ${order.table}` : ''}</dd></div>
        <div><dt className="text-gold">Payment</dt><dd>{order.paymentMethodChoice ? `${pretty(order.paymentMethodChoice)} · ` : ''}
          {order.paymentVerificationStatus && order.paymentVerificationStatus !== 'UNPAID'
            ? pretty(order.paymentVerificationStatus) : pretty(order.paymentStatus)}</dd></div>
        {order.branch && <div><dt className="text-gold">Branch</dt><dd>{order.branch.name}{order.branch.address ? ` — ${order.branch.address}` : ''}</dd></div>}
        {order.estimatedReadyAt && <div><dt className="text-gold">Estimated ready</dt><dd>{new Date(order.estimatedReadyAt).toLocaleString()}</dd></div>}
        {order.pickupAt && <div><dt className="text-gold">Pickup time</dt><dd>{new Date(order.pickupAt).toLocaleString()}</dd></div>}
        <div><dt className="text-gold">Placed</dt><dd>{new Date(order.createdAt).toLocaleString()}</dd></div>
      </dl>
      <ul className="mt-6 divide-y divide-white/10 border-y border-orange-100">
        {order.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3 py-3 text-sm">
            <span>{i.quantity} × {i.name}
              {i.options.length > 0 && <span className="block text-quick-silver">{i.options.join(' · ')}</span>}
              {i.notes && <span className="block text-quick-silver">“{i.notes}”</span>}</span>
            <span>{formatPrice(i.lineTotal, currency)}</span>
          </li>))}
      </ul>
      <p className="mt-4 flex justify-between font-display text-xl"><span>Total</span>
        <span className="text-gold">{formatPrice(order.grandTotal, currency)}</span></p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="rounded-full border border-gold px-5 py-2.5 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-white"
          onClick={() => { for (const i of order.items) if (i.menuItemId)
            addToCart({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity, addOnIds: [], addOnNames: [],
              unitEstimate: i.quantity ? i.lineTotal / i.quantity : i.lineTotal });
            router.push('/cart'); }}>
          Reorder these dishes
        </button>
        <Link href="/menu" className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold uppercase tracking-widest text-white">Back to menu</Link>
      </div>
      <p className="mt-4 text-xs text-quick-silver">Status refreshes automatically. Reorder re-adds dishes at current menu prices.</p>
    </div>
  );
}
