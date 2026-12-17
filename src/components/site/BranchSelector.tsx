'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { haversineKm } from '@/lib/branches';
import { cartBranchId, clearCart, loadCart, setCartBranch } from '@/lib/cart';

export type PublicBranch = { id: string; name: string; city: string | null; address: string | null;
  phone: string | null; latitude: number | null; longitude: number | null;
  status: { open: boolean; accepting: boolean; label: string } };

export function selectedBranchId(): string | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(/(?:^|; )mg_branch=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : localStorage.getItem('mg_branch');
}
export function rememberBranch(id: string) {
  document.cookie = `mg_branch=${encodeURIComponent(id)}; path=/; max-age=${60 * 60 * 24 * 90}; samesite=lax`;
  localStorage.setItem('mg_branch', id);
  setCartBranch(id);
}

/** First-visit branch modal + header change-branch control. */
export default function BranchSelector({ branches, variant }: { branches: PublicBranch[]; variant: 'modal' | 'header' }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [distances, setDistances] = useState<Record<string, number>>({});
  const [geoError, setGeoError] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const id = selectedBranchId();
      const valid = id && branches.some((b) => b.id === id) ? id : null;
      setCurrent(valid);
      if (variant === 'modal' && branches.length > 1 && !valid) setOpen(true);
    }, 0);
    return () => clearTimeout(t);
  }, [branches, variant]);

  function choose(id: string) {
    const cart = loadCart();
    if (cart.length && cartBranchId() && cartBranchId() !== id
      && !window.confirm('Your cart is for another branch. Switching branch will clear the cart. Continue?')) return;
    if (cartBranchId() && cartBranchId() !== id) clearCart();
    rememberBranch(id); setCurrent(id); setOpen(false);
    router.refresh();
  }
  function nearest() {
    setGeoError(null);
    if (!navigator.geolocation) { setGeoError('Location is not available on this device.'); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      const d: Record<string, number> = {};
      for (const b of branches) if (b.latitude != null && b.longitude != null)
        d[b.id] = haversineKm(pos.coords.latitude, pos.coords.longitude, b.latitude, b.longitude);
      setDistances(d);
      const best = Object.entries(d).sort((a, b) => a[1] - b[1])[0];
      if (best) choose(best[0]); else setGeoError('Branch locations are not set yet.');
    }, () => setGeoError('Location permission denied — please choose a branch manually.'));
  }
  const currentBranch = branches.find((b) => b.id === current);
  if (variant === 'header') return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="rounded-full bg-orange-50 border border-orange-200 px-4 py-2 text-sm font-semibold text-[#9a3412] hover:bg-orange-100">
        {currentBranch ? currentBranch.name.replace('Moon Grill', '').replace(/^[\s—-]+/, '') || currentBranch.name : 'Choose branch'}
      </button>
      {open && <BranchModal branches={branches} distances={distances} geoError={geoError}
        onChoose={choose} onNearest={nearest} onClose={() => setOpen(false)} current={current} />}
    </>
  );
  return open ? <BranchModal branches={branches} distances={distances} geoError={geoError}
    onChoose={choose} onNearest={nearest} onClose={() => setOpen(false)} current={current} /> : null;
}

function BranchModal({ branches, distances, geoError, onChoose, onNearest, onClose, current }: {
  branches: PublicBranch[]; distances: Record<string, number>; geoError: string | null;
  onChoose: (id: string) => void; onNearest: () => void; onClose: () => void; current: string | null;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#431407]/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog" aria-modal="true" aria-label="Choose your Moon Grill branch">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-gold/40 bg-smoky-1 p-6 shadow-2xl sm:rounded-3xl sm:p-8">
        <p className="text-center text-xs uppercase tracking-[0.4em] text-gold">Moon Grill</p>
        <h2 className="font-display mt-2 text-center text-3xl sm:text-4xl">Choose your branch</h2>
        <p className="mt-2 text-center text-sm text-quick-silver">Menu, prices, delivery and payment options depend on your branch.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {branches.map((b) => (
            <button key={b.id} type="button" onClick={() => onChoose(b.id)}
              className={`rounded-3xl border p-5 text-left transition hover:border-gold ${current === b.id ? 'border-gold bg-gold/10' : 'border-orange-100 bg-eerie-1'}`}>
              <span className="font-display text-xl leading-snug">{b.name}</span>
              {b.address && <span className="mt-2 block text-sm text-quick-silver">{b.address}</span>}
              {b.phone && <span className="mt-1 block text-sm text-quick-silver">{b.phone}</span>}
              <span className={`mt-3 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${b.status.accepting ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                {b.status.label}</span>
              {distances[b.id] != null && <span className="ml-2 text-xs text-gold">{distances[b.id]} km away</span>}
            </button>
          ))}
        </div>
        {geoError && <p role="alert" className="mt-4 text-center text-sm text-red-600">{geoError}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={onNearest}
            className="rounded-full border border-gold px-5 py-2.5 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-white">
            Use my location — nearest branch</button>
          {current && <button type="button" onClick={onClose}
            className="rounded-full px-5 py-2.5 text-sm uppercase tracking-widest text-quick-silver hover:text-gold">Keep current branch</button>}
        </div>
      </div>
    </div>
  );
}
