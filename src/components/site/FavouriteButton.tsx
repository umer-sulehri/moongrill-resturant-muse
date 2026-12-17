'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/** Favourite toggle (§6.5). Guests are sent to sign in; state loads from account API. */
export default function FavouriteButton({ menuItemId, initial = false }: {
  menuItemId: string; initial?: boolean;
}) {
  const router = useRouter();
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    fetch('/api/v1/account/favourites').then(async (res) => {
      if (!res.ok || !live) return;
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.menuItemIds)) setFav(data.menuItemIds.includes(menuItemId));
    }).catch(() => {});
    return () => { live = false; };
  }, [menuItemId]);
  async function toggle() {
    setBusy(true);
    const res = await fetch('/api/v1/account/favourites', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ menuItemId }) });
    setBusy(false);
    if (res.status === 401) { router.push('/account/login?next=/menu'); return; }
    if (res.ok) { const d = await res.json(); setFav(Boolean(d.favourite)); }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={fav}
      aria-label={fav ? 'Remove from favourites' : 'Save as favourite'}
      className={`rounded-full border px-3 py-1.5 text-xs uppercase tracking-widest disabled:opacity-50 ${fav
        ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold'}`}>
      {fav ? '♥ Saved' : '♡ Favourite'}
    </button>
  );
}
