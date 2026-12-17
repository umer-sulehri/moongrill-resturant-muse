'use client';
import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { loadCart, saveCart, type CartLine } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

export default function CartView({ currency }: { currency: string }) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [lines, setLines] = useState<CartLine[]>(() => (typeof window === 'undefined' ? [] : loadCart()));
  if (!mounted) return <p className="text-quick-silver">Loading cart…</p>;
  function update(next: CartLine[]) { setLines(next); saveCart(next); }
  const estimate = lines.reduce((s, l) => s + l.unitEstimate * l.quantity, 0);
  if (!lines.length) return (
    <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-10 text-center">
      <p className="font-display text-2xl">Your cart is empty</p>
      <p className="mt-2 text-sm text-quick-silver">Browse the menu and add a dish to get started.</p>
      <Link href="/menu" className="mt-6 inline-block rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white">View menu</Link>
    </div>);
  return (
    <div>
      <ul className="divide-y divide-white/10 rounded-3xl border border-orange-100 bg-eerie-1">
        {lines.map((l) => (
          <li key={l.key} className="flex flex-wrap items-center gap-4 p-4">
            {l.imagePath && <Image src={l.imagePath} alt={l.name} width={72} height={72} className="h-[72px] w-[72px] rounded-full object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg">{l.name}</p>
              <p className="text-sm text-quick-silver">
                {[l.variantName, ...l.addOnNames].filter(Boolean).join(' · ') || 'Standard'}
                {l.notes ? ` — “${l.notes}”` : ''}
              </p>
              <p className="text-sm text-gold">{formatPrice(l.unitEstimate, currency)} each (estimate)</p>
            </div>
            <label className="flex items-center gap-2 text-sm">Qty
              <input type="number" min={1} max={50} value={l.quantity} aria-label={`Quantity for ${l.name}`}
                onChange={(e) => update(lines.map((x) => x.key === l.key
                  ? { ...x, quantity: Math.min(50, Math.max(1, Number(e.target.value) || 1)) } : x))}
                className="w-20 rounded-full border border-orange-100 bg-smoky-2 px-3 py-2 outline-none focus:border-gold" />
            </label>
            <p className="w-28 text-right font-display text-lg">{formatPrice(l.unitEstimate * l.quantity, currency)}</p>
            <span className="flex flex-col gap-1">
              <Link href={`/menu?q=${encodeURIComponent(l.name)}`} className="text-sm text-gold hover:underline">Edit / re-customize</Link>
              <button type="button" onClick={() => update(lines.filter((x) => x.key !== l.key))}
                className="text-left text-sm text-red-300 hover:underline">Remove</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <button type="button" onClick={() => update([])} className="text-sm text-quick-silver hover:text-gold">Clear cart</button>
        <p className="text-sm text-quick-silver">Estimated subtotal <span className="font-display text-2xl text-gold">{formatPrice(estimate, currency)}</span>
          <span className="block text-xs">Tax, service charge, delivery fee and coupons are calculated exactly at checkout.</span></p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/menu" className="rounded-full border border-gold px-6 py-3 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-white">Add more dishes</Link>
        <Link href="/checkout" className="rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark">Checkout →</Link>
      </div>
    </div>
  );
}
