'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addToCart, setCartBranch } from '@/lib/cart';
import { formatPrice } from '@/lib/format';

const input = 'w-full rounded-full border border-orange-100 bg-eerie-2 px-3 py-2.5 outline-none focus:border-gold';
const label = 'block text-xs uppercase tracking-[0.2em] text-gold mb-1.5';
const card = 'rounded-3xl border border-orange-100 bg-eerie-1 p-6';
const btn = 'rounded-full bg-gold px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-white hover:bg-gold-dark disabled:opacity-50';
const ghost = 'rounded-full border border-orange-200 px-4 py-2 text-xs uppercase tracking-widest hover:border-gold disabled:opacity-50';

export type AccountData = {
  currency: string;
  customer: { name: string; email: string | null; phone: string; marketingOptIn: boolean;
    preferences: { dietary?: string; spiceLevel?: string; seating?: string } | null;
    notificationPrefs: { email?: boolean; whatsapp?: boolean; push?: boolean; marketing?: boolean } | null;
    preferredBranchId: string | null };
  branches: { id: string; name: string }[];
  addresses: { id: string; label: string; line1: string; line2: string | null; area: string | null;
    city: string | null; instructions: string | null; isDefault: boolean }[];
  favourites: { id: string; menuItemId: string; name: string; price: number; slug: string }[];
  orders: { id: string; number: string; status: string; service: string; grandTotal: number;
    createdAt: string; branchName: string | null; loyaltyPointsEarned: number;
    items: { name: string; quantity: number }[] }[];
  reservations: { id: string; reference: string; status: string; startsAt: string;
    guestCount: number; branchName: string | null; tableNumber: string | null }[];
  loyalty: { balance: number; lifetimePoints: number; balanceValue: number; tierName: string;
    nextTierName: string | null; pointsToNext: number };
  loyaltyEntries: { id: string; type: string; points: number; balanceAfter: number;
    reason: string | null; createdAt: string }[];
  feedback: { id: string; rating: number; body: string; status: string; isPublished: boolean;
    adminResponse: string | null; createdAt: string }[];
};

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}

export default function AccountDashboard({ data }: { data: AccountData }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState({ name: data.customer.name, phone: data.customer.phone,
    preferredBranchId: data.customer.preferredBranchId ?? '',
    dietary: data.customer.preferences?.dietary ?? '', spiceLevel: data.customer.preferences?.spiceLevel ?? '',
    seating: data.customer.preferences?.seating ?? '', marketingOptIn: data.customer.marketingOptIn,
    nEmail: data.customer.notificationPrefs?.email ?? true,
    nWhatsapp: data.customer.notificationPrefs?.whatsapp ?? true,
    nPush: data.customer.notificationPrefs?.push ?? false });
  const [address, setAddress] = useState({ id: '', label: 'Home', line1: '', area: '', city: '',
    instructions: '', isDefault: false });
  const [convertPoints, setConvertPoints] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const [feedback, setFeedback] = useState({ rating: 5, title: '', body: '',
    orderNumber: '', consentPublish: true });

  async function run(fn: () => Promise<string>) {
    setBusy(true); setError(null); setMsg(null);
    try { setMsg(await fn()); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed.'); }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.4em] text-gold">My Account</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">Welcome, {data.customer.name}</h1>
          <p className="mt-2 text-sm text-quick-silver">{data.customer.email} · {data.customer.phone}</p>
        </div>
        <button className={ghost} disabled={busy} onClick={() => run(async () => {
          await call('/api/v1/account/logout', 'POST'); router.push('/'); return 'Signed out.';
        })}>Sign out</button>
      </div>
      {msg && <p className="mt-6 rounded-full border border-gold/40 bg-gold/10 px-4 py-3 text-sm">{msg}</p>}
      {error && <p role="alert" className="mt-6 rounded-full border border-red-900/60 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <section className={`${card} mt-8`} aria-label="Loyalty points">
        <h2 className="font-display text-2xl">Loyalty — {data.loyalty.tierName} member</h2>
        <p className="mt-2 text-quick-silver">
          <span className="font-display text-3xl text-gold">{data.loyalty.balance}</span> points
          {' '}(worth {formatPrice(data.loyalty.balanceValue, data.currency)}) · {data.loyalty.lifetimePoints} lifetime
          {data.loyalty.nextTierName ? ` · ${data.loyalty.pointsToNext} points to ${data.loyalty.nextTierName}` : ' · top tier'}
        </p>
        <p className="mt-1 text-sm text-quick-silver">Redeem points at checkout, or convert them into a personal coupon:</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <input aria-label="Points to convert" type="number" min={0} className={`${input} w-44`}
            placeholder="Points" value={convertPoints} onChange={(e) => setConvertPoints(e.target.value)} />
          <button className={btn} disabled={busy || !convertPoints} onClick={() => run(async () => {
            const d = await call('/api/v1/account/loyalty/coupon', 'POST', { points: Number(convertPoints) });
            setCoupon(d.code); setConvertPoints('');
            return `Converted ${d.points} points into a ${formatPrice(d.value, data.currency)} coupon.`;
          })}>Convert to coupon</button>
          {coupon && <span className="rounded-full border border-gold/50 px-3 py-2 tracking-widest text-gold">{coupon}</span>}
        </div>
        {data.loyaltyEntries.length > 0 && (
          <ul className="mt-5 space-y-1.5 border-t border-orange-100 pt-4 text-sm text-quick-silver">
            {data.loyaltyEntries.slice(0, 8).map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span>{e.type} · {e.reason ?? ''} · {new Date(e.createdAt).toLocaleDateString()}</span>
                <span className={e.points >= 0 ? 'text-emerald-300' : 'text-red-300'}>
                  {e.points >= 0 ? '+' : ''}{e.points} (bal {e.balanceAfter})</span>
              </li>))}
          </ul>)}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className={card} aria-label="Profile">
          <h2 className="font-display text-2xl">Profile &amp; preferences</h2>
          <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
            await call('/api/v1/account/profile', 'POST', {
              name: profile.name, phone: profile.phone,
              preferredBranchId: profile.preferredBranchId || null,
              preferences: { dietary: profile.dietary, spiceLevel: profile.spiceLevel, seating: profile.seating },
              notificationPrefs: { email: profile.nEmail, whatsapp: profile.nWhatsapp, push: profile.nPush },
              marketingOptIn: profile.marketingOptIn });
            return 'Profile saved.'; }); }}>
            <div><label className={label} htmlFor="ac-name">Name</label>
              <input id="ac-name" className={input} required value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
            <div><label className={label} htmlFor="ac-phone">Phone</label>
              <input id="ac-phone" className={input} required value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
            <div><label className={label} htmlFor="ac-branch">Preferred branch</label>
              <select id="ac-branch" className={input} value={profile.preferredBranchId}
                onChange={(e) => setProfile({ ...profile, preferredBranchId: e.target.value })}>
                <option value="">No preference</option>
                {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className={label} htmlFor="ac-diet">Dietary</label>
                <input id="ac-diet" className={input} value={profile.dietary}
                  onChange={(e) => setProfile({ ...profile, dietary: e.target.value })} /></div>
              <div><label className={label} htmlFor="ac-spice">Spice level</label>
                <input id="ac-spice" className={input} value={profile.spiceLevel}
                  onChange={(e) => setProfile({ ...profile, spiceLevel: e.target.value })} /></div>
              <div><label className={label} htmlFor="ac-seat">Seating</label>
                <input id="ac-seat" className={input} value={profile.seating}
                  onChange={(e) => setProfile({ ...profile, seating: e.target.value })} /></div>
            </div>
            <fieldset className="space-y-2 text-sm text-quick-silver">
              <legend className={label}>Notifications</legend>
              {([['nEmail', 'Email'], ['nWhatsapp', 'WhatsApp'], ['nPush', 'Push']] as const).map(([k, text]) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" className="accent-[hsl(38,61%,73%)]" checked={profile[k]}
                    onChange={(e) => setProfile({ ...profile, [k]: e.target.checked })} /> {text}</label>))}
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-[hsl(38,61%,73%)]" checked={profile.marketingOptIn}
                  onChange={(e) => setProfile({ ...profile, marketingOptIn: e.target.checked })} />
                Offers &amp; newsletter</label>
            </fieldset>
            <button className={btn} disabled={busy}>Save profile</button>
          </form>
        </section>

        <section className={card} aria-label="Saved addresses">
          <h2 className="font-display text-2xl">Saved addresses</h2>
          {data.addresses.length === 0
            ? <p className="mt-3 text-sm text-quick-silver">No saved addresses yet.</p>
            : <ul className="mt-4 space-y-3">
                {data.addresses.map((a) => (
                  <li key={a.id} className="rounded-full border border-orange-100 p-4 text-sm">
                    <p className="font-semibold">{a.label}{a.isDefault ? ' · Default' : ''}</p>
                    <p className="text-quick-silver">{[a.line1, a.line2, a.area, a.city].filter(Boolean).join(', ')}</p>
                    {a.instructions && <p className="text-quick-silver">{a.instructions}</p>}
                    <div className="mt-2 flex gap-2">
                      <button className={ghost} disabled={busy} onClick={() => setAddress({
                        id: a.id, label: a.label, line1: a.line1, area: a.area ?? '', city: a.city ?? '',
                        instructions: a.instructions ?? '', isDefault: a.isDefault })}>Edit</button>
                      <button className={ghost} disabled={busy} onClick={() => run(async () => {
                        await call('/api/v1/account/addresses', 'DELETE', { id: a.id });
                        return 'Address deleted.'; })}>Delete</button>
                    </div>
                  </li>))}
              </ul>}
          <form className="mt-5 space-y-3 border-t border-orange-100 pt-5" onSubmit={(e) => {
            e.preventDefault(); run(async () => {
              await call('/api/v1/account/addresses', 'POST', { ...address, id: address.id || undefined });
              setAddress({ id: '', label: 'Home', line1: '', area: '', city: '', instructions: '', isDefault: false });
              return 'Address saved.'; }); }}>
            <p className="text-sm font-semibold">{address.id ? 'Edit address' : 'Add address'}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input aria-label="Label" className={input} value={address.label} placeholder="Label (Home/Office)"
                onChange={(e) => setAddress({ ...address, label: e.target.value })} />
              <input aria-label="City" className={input} value={address.city} placeholder="City"
                onChange={(e) => setAddress({ ...address, city: e.target.value })} />
            </div>
            <input aria-label="Address line" className={input} required value={address.line1}
              placeholder="Street address" onChange={(e) => setAddress({ ...address, line1: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <input aria-label="Area" className={input} value={address.area} placeholder="Area"
                onChange={(e) => setAddress({ ...address, area: e.target.value })} />
              <input aria-label="Instructions" className={input} value={address.instructions}
                placeholder="Delivery instructions"
                onChange={(e) => setAddress({ ...address, instructions: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm text-quick-silver">
              <input type="checkbox" className="accent-[hsl(38,61%,73%)]" checked={address.isDefault}
                onChange={(e) => setAddress({ ...address, isDefault: e.target.checked })} /> Default address</label>
            <button className={btn} disabled={busy}>{address.id ? 'Update address' : 'Add address'}</button>
          </form>
        </section>
      </div>

      <section className={`${card} mt-8`} aria-label="Favourites">
        <h2 className="font-display text-2xl">Favourite dishes</h2>
        {data.favourites.length === 0
          ? <p className="mt-3 text-sm text-quick-silver">No favourites yet — tap “Favourite” on any dish in the <Link href="/menu" className="text-gold hover:underline">menu</Link>.</p>
          : <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.favourites.map((f) => (
                <li key={f.id} className="rounded-full border border-orange-100 p-4">
                  <Link href={`/menu/${f.slug}`} className="font-display text-lg hover:text-gold">{f.name}</Link>
                  <p className="text-sm text-gold">{formatPrice(f.price, data.currency)}</p>
                  <div className="mt-3 flex gap-2">
                    <button className={btn} disabled={busy} onClick={() => {
                      addToCart({ menuItemId: f.menuItemId, name: f.name, quantity: 1,
                        addOnIds: [], addOnNames: [], unitEstimate: f.price });
                      setMsg(`${f.name} added to cart.`); }}>Add to cart</button>
                    <button className={ghost} disabled={busy} onClick={() => run(async () => {
                      await call('/api/v1/account/favourites', 'POST', { menuItemId: f.menuItemId });
                      return 'Removed from favourites.'; })}>Remove</button>
                  </div>
                </li>))}
            </ul>}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className={card} aria-label="Order history">
          <h2 className="font-display text-2xl">Order history</h2>
          {data.orders.length === 0
            ? <p className="mt-3 text-sm text-quick-silver">No orders yet.</p>
            : <ul className="mt-4 space-y-4">
                {data.orders.map((o) => (
                  <li key={o.id} className="border-b border-orange-100 pb-4 text-sm last:border-0">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{o.number} · {o.service.replace('_', '-')}</span>
                      <span className="text-gold">{formatPrice(o.grandTotal, data.currency)}</span></p>
                    <p className="text-quick-silver">{new Date(o.createdAt).toLocaleString()} · {o.status.replace(/_/g, ' ')}
                      {o.branchName ? ` · ${o.branchName}` : ''}
                      {o.loyaltyPointsEarned ? ` · +${o.loyaltyPointsEarned} points` : ''}</p>
                    <p className="text-quick-silver">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</p>
                    <button className={`${ghost} mt-2`} disabled={busy} onClick={() => run(async () => {
                      const d = await call('/api/v1/account/reorder', 'POST', { orderId: o.id });
                      for (const l of d.lines) addToCart(l);
                      if (d.branchId) setCartBranch(d.branchId);
                      router.push('/cart');
                      return d.unavailable?.length
                        ? `Added available items. Unavailable: ${d.unavailable.join(', ')}`
                        : 'Order added to cart.';
                    })}>Reorder</button>
                  </li>))}
              </ul>}
        </section>

        <section className={card} aria-label="Reservation history">
          <h2 className="font-display text-2xl">Reservations</h2>
          {data.reservations.length === 0
            ? <p className="mt-3 text-sm text-quick-silver">No reservations yet — <Link href="/reservation" className="text-gold hover:underline">book a table</Link>.</p>
            : <ul className="mt-4 space-y-3 text-sm">
                {data.reservations.map((r) => (
                  <li key={r.id} className="border-b border-orange-100 pb-3 last:border-0">
                    <p className="font-semibold">{r.reference} · {r.guestCount} guests</p>
                    <p className="text-quick-silver">{new Date(r.startsAt).toLocaleString()} · {r.status}
                      {r.branchName ? ` · ${r.branchName}` : ''}{r.tableNumber ? ` · Table ${r.tableNumber}` : ''}</p>
                  </li>))}
              </ul>}
        </section>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className={card} aria-label="Leave feedback">
          <h2 className="font-display text-2xl">Leave feedback</h2>
          <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
            const d = await call('/api/v1/account/feedback', 'POST', {
              ...feedback, displayName: data.customer.name,
              orderNumber: feedback.orderNumber || null, title: feedback.title || null });
            setFeedback({ rating: 5, title: '', body: '', orderNumber: '', consentPublish: true });
            return d.message; }); }}>
            <div><span className={label}>Rating</span>
              <div className="flex gap-1" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={feedback.rating === n}
                    aria-label={`${n} stars`} onClick={() => setFeedback({ ...feedback, rating: n })}
                    className={`text-2xl ${n <= feedback.rating ? 'text-gold' : 'text-neutral-900/30'}`}>★</button>))}
              </div></div>
            <input aria-label="Title" className={input} placeholder="Title (optional)" value={feedback.title}
              onChange={(e) => setFeedback({ ...feedback, title: e.target.value })} />
            <textarea aria-label="Your feedback" className={input} required rows={3} value={feedback.body}
              placeholder="How was your experience?"
              onChange={(e) => setFeedback({ ...feedback, body: e.target.value })} />
            <input aria-label="Order number" className={input} placeholder="Order number (optional, e.g. MG-…)"
              value={feedback.orderNumber}
              onChange={(e) => setFeedback({ ...feedback, orderNumber: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-quick-silver">
              <input type="checkbox" className="accent-[hsl(38,61%,73%)]" checked={feedback.consentPublish}
                onChange={(e) => setFeedback({ ...feedback, consentPublish: e.target.checked })} />
              You may publish my review (first name only)</label>
            <button className={btn} disabled={busy}>Submit feedback</button>
          </form>
          {data.feedback.length > 0 && (
            <ul className="mt-6 space-y-3 border-t border-orange-100 pt-4 text-sm">
              {data.feedback.map((f) => (
                <li key={f.id}>
                  <p className="text-gold">{'★'.repeat(f.rating)}<span className="ml-2 text-quick-silver">
                    {f.status}{f.isPublished ? ' · published' : ''}</span></p>
                  <p className="text-quick-silver">{f.body}</p>
                  {f.adminResponse && <p className="mt-1 text-quick-silver"><span className="text-gold">Moon Grill:</span> {f.adminResponse}</p>}
                </li>))}
            </ul>)}
        </section>

        <section className={card} aria-label="Privacy">
          <h2 className="font-display text-2xl">Your data &amp; privacy</h2>
          <p className="mt-3 text-sm text-quick-silver">
            Download everything we hold about your account, or delete the account.
            Order records are anonymised on deletion for accounting.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="/api/v1/account/export" className={ghost}>Download my data (JSON)</a>
            <button className="rounded-full border border-red-800 px-4 py-2 text-xs uppercase tracking-widest text-red-300 hover:bg-red-950 disabled:opacity-50"
              disabled={busy} onClick={() => {
                if (!window.confirm('Delete your account? This cannot be undone.')) return;
                run(async () => { await call('/api/v1/account/delete', 'POST', { confirm: 'DELETE' });
                  router.push('/'); return 'Account deleted.'; });
              }}>Delete my account</button>
          </div>
        </section>
      </div>
    </div>
  );
}
