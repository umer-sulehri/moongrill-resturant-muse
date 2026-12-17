'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { addToCart } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

type OrderData = { number: string; status: string; paymentStatus: string; service: string;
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
      <p className="text-quick-silver">Enter the phone number used for order <strong className="text-white">{number}</strong> to see its status.</p>
      <input required value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} placeholder="+92 …"
        className="w-full rounded-sm border border-white/15 bg-eerie-1 px-4 py-3 outline-none focus:border-gold" />
      <button className="rounded-sm bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-black">Track order</button>
    </form>);
  if (error) return <p role="alert" className="rounded-sm border border-red-900/60 bg-red-950/40 px-4 py-3 text-red-200">{error}</p>;
  if (!order) return <p className="text-quick-silver">Loading your order…</p>;
  return (
    <div className="max-w-2xl rounded-md border border-white/10 bg-eerie-1 p-8">
      {placed && <p className="mb-4 rounded-sm border border-emerald-800/60 bg-emerald-950/40 px-4 py-3 text-emerald-200">
        Thank you — your order is placed. Keep this reference: <strong>{order.number}</strong></p>}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl">Order {order.number}</h2>
        <span className="rounded-sm bg-gold px-3 py-1 text-xs font-semibold uppercase tracking-wider text-black">{pretty(order.status)}</span>
      </div>
      <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-gold">Service</dt><dd>{pretty(order.service)}{order.table ? ` · Table ${order.table}` : ''}</dd></div>
        <div><dt className="text-gold">Payment</dt><dd>{pretty(order.paymentStatus)} — pay at the restaurant / on delivery</dd></div>
        {order.pickupAt && <div><dt className="text-gold">Pickup time</dt><dd>{new Date(order.pickupAt).toLocaleString()}</dd></div>}
        <div><dt className="text-gold">Placed</dt><dd>{new Date(order.createdAt).toLocaleString()}</dd></div>
      </dl>
      <ul className="mt-6 divide-y divide-white/10 border-y border-white/10">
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
        <button type="button" className="rounded-sm border border-gold px-5 py-2.5 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-black"
          onClick={() => { for (const i of order.items) if (i.menuItemId)
            addToCart({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity, addOnIds: [], addOnNames: [],
              unitEstimate: i.quantity ? i.lineTotal / i.quantity : i.lineTotal });
            router.push('/cart'); }}>
          Reorder these dishes
        </button>
        <Link href="/menu" className="rounded-sm bg-gold px-5 py-2.5 text-sm font-semibold uppercase tracking-widest text-black">Back to menu</Link>
      </div>
      <p className="mt-4 text-xs text-quick-silver">Status refreshes automatically. Reorder re-adds dishes at current menu prices.</p>
    </div>
  );
}
