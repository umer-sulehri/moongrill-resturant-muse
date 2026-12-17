'use client';
import { useMemo, useState } from 'react';
import { formatPrice } from '@/lib/format';
import { validateAddOnSelection } from '@/lib/menu';
import { addToCart, cartBranchId, clearCart, setCartBranch } from '@/lib/cart';
import { selectedBranchId } from './BranchSelector';
import { useRouter } from 'next/navigation';

type Variant = { id: string; name: string; priceDelta: number; isDefault: boolean };
type Group = { id: string; name: string; minSelect: number; maxSelect: number; isRequired: boolean;
  addOns: { id: string; name: string; priceDelta: number }[] };

/** Portion + add-on selection with exact total and add-to-cart (§6.3–§6.4). */
export default function DishSelector({ basePrice, currency, variants, groups, available, reason, menuItemId, dishName, imagePath }: {
  basePrice: number; currency: string; variants: Variant[]; groups: Group[]; menuItemId: string; dishName: string; imagePath?: string | null;
  available: boolean; reason: string | null;
}) {
  const [variantId, setVariantId] = useState(variants.find((v) => v.isDefault)?.id ?? variants[0]?.id ?? '');
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [added, setAdded] = useState(false);
  const router = useRouter();
  const errors = groups.map((g) => validateAddOnSelection(g, (selected[g.id] ?? []).length)).filter(Boolean) as string[];
  const total = useMemo(() => {
    const v = variants.find((x) => x.id === variantId);
    let sum = basePrice + (v?.priceDelta ?? 0);
    for (const g of groups) for (const id of selected[g.id] ?? []) {
      sum += g.addOns.find((a) => a.id === id)?.priceDelta ?? 0;
    }
    return sum * qty;
  }, [basePrice, variantId, variants, groups, selected, qty]);

  function toggle(g: Group, id: string) {
    setSelected((prev) => {
      const cur = prev[g.id] ?? [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id)
        : g.maxSelect === 1 ? [id] : [...cur, id];
      return { ...prev, [g.id]: next };
    });
  }
  return (
    <div className="mt-8 space-y-6">
      {variants.length > 0 && (
        <fieldset>
          <legend className="text-xs uppercase tracking-[0.3em] text-gold">Portion / size</legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {variants.map((v) => (
              <label key={v.id} className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${variantId === v.id ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold'}`}>
                <input type="radio" name="variant" className="sr-only" checked={variantId === v.id} onChange={() => setVariantId(v.id)} />
                {v.name}{v.priceDelta ? ` (+${formatPrice(v.priceDelta, currency)})` : ''}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {groups.map((g) => (
        <fieldset key={g.id}>
          <legend className="text-xs uppercase tracking-[0.3em] text-gold">
            {g.name}{g.isRequired ? ' — required' : ''}{g.minSelect > 0 ? ` · at least ${g.minSelect}` : ''}{g.maxSelect > 0 ? ` · up to ${g.maxSelect}` : ''}
          </legend>
          <div className="mt-3 space-y-2">
            {g.addOns.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center justify-between rounded-full border border-orange-100 bg-eerie-1 px-4 py-2.5 text-sm hover:border-gold/50">
                <span className="flex items-center gap-3">
                  <input type="checkbox" checked={(selected[g.id] ?? []).includes(a.id)} onChange={() => toggle(g, a.id)} className="accent-[hsl(38,61%,73%)]" />
                  {a.name}
                </span>
                <span className="text-gold">+ {formatPrice(a.priceDelta, currency)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div>
        <label htmlFor="dish-notes" className="text-xs uppercase tracking-[0.3em] text-gold">Special instructions</label>
        <textarea id="dish-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500}
          placeholder="e.g. less spicy, sauce on the side…"
          className="mt-3 w-full rounded-full border border-orange-100 bg-eerie-1 px-4 py-3 outline-none placeholder:text-quick-silver focus:border-gold" />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">Quantity
          <input type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            className="w-20 rounded-full border border-orange-100 bg-eerie-1 px-3 py-2 outline-none focus:border-gold" />
        </label>
        <p className="font-display text-2xl">Total <span className="text-gold">{formatPrice(total, currency)}</span></p>
      </div>
      {errors.length > 0 && <ul className="rounded-full border border-amber-700/60 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {!available && reason && <p className="rounded-full border border-red-900/60 bg-red-50 px-4 py-3 text-sm text-red-700">{reason}</p>}
      {available ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={errors.length > 0}
            onClick={() => {
              const addOnIds = groups.flatMap((g) => selected[g.id] ?? []);
              const branchId = selectedBranchId();
              if (branchId && cartBranchId() && cartBranchId() !== branchId) clearCart();
              if (branchId) setCartBranch(branchId);
              addToCart({ menuItemId, name: dishName, imagePath, quantity: qty,
                variantId: variantId || null, variantName: variants.find((v) => v.id === variantId)?.name ?? null,
                addOnIds, addOnNames: groups.flatMap((g) => g.addOns.filter((a) => (selected[g.id] ?? []).includes(a.id)).map((a) => a.name)),
                notes: notes || undefined, unitEstimate: qty ? total / qty : total });
              setAdded(true);
            }}
            className="rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white transition hover:bg-gold-dark disabled:cursor-not-allowed disabled:opacity-40">
            Add to cart
          </button>
          {added && <>
            <span className="text-sm text-emerald-300">Added ✓</span>
            <button type="button" onClick={() => router.push('/cart')} className="rounded-full border border-gold px-5 py-3 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-white">View cart</button>
            <button type="button" onClick={() => router.push('/checkout')} className="text-sm uppercase tracking-widest text-gold hover:underline">Checkout →</button>
          </>}
        </div>
      ) : (
        <p className="text-sm text-quick-silver">This dish is visible for browsing but cannot be ordered right now.</p>
      )}
    </div>
  );
}
