import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { customerNoteAdd, customerNoteDelete, customerUpdate, loyaltyAdjust }
  from '@/app/admin/customers-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { formatPrice } from '@/lib/format';
import { getCustomerForAdmin } from '@/server/customers';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';
const ghost = 'rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';

export default async function CustomerDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/customers');
  if (!hasPermission(user, 'customers.view'))
    return <p>Customers are restricted. Your role does not include <code>customers.view</code>.</p>;
  const { id } = await params;
  const sp = await searchParams;
  let data;
  try { data = await getCustomerForAdmin(user, id); }
  catch (e) { return <div><Link className="underline" href="/admin/customers">← Customers</Link>
    <p className="mt-4">{e instanceof Error ? e.message : 'Customer not found.'}</p></div>; }
  const { customer: c, orders, reservations, loyaltyEntries, feedback, notes, loyalty, stats } = data;
  const canManage = hasPermission(user, 'customers.manage');
  const canNotes = hasPermission(user, 'customers.notes');
  const canLoyalty = hasPermission(user, 'loyalty.manage');
  const prefs = (c.preferences ?? {}) as Record<string, string>;
  return (
    <div className="max-w-6xl">
      <Link className="text-sm underline" href="/admin/customers">← Customers</Link>
      <h1 className="mt-2 text-2xl font-semibold">{c.name}</h1>
      <p className="mb-4 text-sm text-neutral-500">{c.phone}{c.email ? ` · ${c.email}` : ''} · {c.status}
        {' '}· {c.passwordHash ? 'Registered account' : 'Guest profile'}
        {c.preferredBranch ? ` · Prefers ${c.preferredBranch.name}` : ''}
        {' '}· {stats.completedOrders} completed orders · {formatPrice(stats.totalSpent)} spent</p>
      <Flash searchParams={sp} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Profile</h2>
          {canManage ? (
            <form action={customerUpdate} className="space-y-3">
              <input type="hidden" name="customerId" value={c.id} />
              <label className={lbl}>Name<input name="name" defaultValue={c.name} className={inp} /></label>
              <label className={lbl}>Email<input name="email" type="email" defaultValue={c.email ?? ''} className={inp} /></label>
              <label className={lbl}>Phone<input name="phone" defaultValue={c.phone} className={inp} /></label>
              <label className={lbl}>Status
                <select name="status" defaultValue={c.status} className={inp}>
                  <option>ACTIVE</option><option>SUSPENDED</option><option>BLOCKED</option>
                </select></label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="marketingOptIn" defaultChecked={c.marketingOptIn} />
                Marketing opt-in</label>
              <button className={btn}>Save profile</button>
            </form>
          ) : <p className="text-sm text-neutral-500">Read-only — needs <code>customers.manage</code> to edit.</p>}
          <dl className="mt-4 space-y-1 border-t border-neutral-100 pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-neutral-500">Dietary</dt><dd>{prefs.dietary || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-neutral-500">Spice level</dt><dd>{prefs.spiceLevel || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-neutral-500">Seating</dt><dd>{prefs.seating || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-neutral-500">Favourites</dt>
              <dd>{c.favourites.map((f) => f.menuItem.name).join(', ') || '—'}</dd></div>
          </dl>
          <h3 className="mb-2 mt-5 font-semibold">Saved addresses</h3>
          {c.addresses.length === 0 ? <p className="text-sm text-neutral-500">None.</p> : (
            <ul className="space-y-2 text-sm">{c.addresses.map((a) => (
              <li key={a.id}><span className="font-medium">{a.label}{a.isDefault ? ' (default)' : ''}:</span>{' '}
                {[a.line1, a.line2, a.area, a.city].filter(Boolean).join(', ')}
                {a.instructions ? <span className="block text-neutral-500">{a.instructions}</span> : null}</li>))}
            </ul>)}
        </section>

        <section className={card}>
          <h2 className="mb-3 font-semibold">Loyalty — {loyalty.tier.name}</h2>
          <p className="text-sm"><span className="text-2xl font-semibold">{loyalty.balance}</span> points
            {' '}(worth {formatPrice(loyalty.balanceValue)}) · {loyalty.lifetimePoints} lifetime
            {loyalty.nextTier ? ` · ${loyalty.pointsToNext} to ${loyalty.nextTier.name}` : ''}</p>
          {canLoyalty && (
            <form action={loyaltyAdjust} className="mt-4 flex flex-wrap items-end gap-2">
              <input type="hidden" name="customerId" value={c.id} />
              <label className={lbl}>Adjust points (+/−)
                <input name="points" type="number" required className={`${inp} w-32`} /></label>
              <label className={`${lbl} flex-1`}>Reason (audited)
                <input name="reason" required className={inp} placeholder="e.g. Goodwill for late delivery" /></label>
              <button className={btn}>Adjust</button>
            </form>)}
          <ul className="mt-4 space-y-1.5 border-t border-neutral-100 pt-3 text-sm">
            {loyaltyEntries.map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span>{e.type} · {e.reason ?? ''} · {e.createdAt.toLocaleDateString()}</span>
                <span>{e.points >= 0 ? '+' : ''}{e.points} (bal {e.balanceAfter})</span>
              </li>))}
            {loyaltyEntries.length === 0 && <li className="text-neutral-500">No loyalty activity yet.</li>}
          </ul>
        </section>

        <section className={card}>
          <h2 className="mb-3 font-semibold">Restricted staff notes</h2>
          {!canNotes
            ? <p className="text-sm text-neutral-500">Hidden — needs <code>customers.notes</code> permission.</p>
            : <>
                <ul className="space-y-3 text-sm">
                  {notes.map((n) => (
                    <li key={n.id} className="border-b border-neutral-100 pb-2">
                      <p>{n.body}</p>
                      <p className="text-xs text-neutral-500">
                        {n.author ? `${n.author.firstName} ${n.author.lastName}` : 'Staff'} · {n.createdAt.toLocaleString()}</p>
                      <form action={customerNoteDelete} className="mt-1">
                        <input type="hidden" name="customerId" value={c.id} />
                        <input type="hidden" name="noteId" value={n.id} />
                        <button className={ghost}>Delete note</button>
                      </form>
                    </li>))}
                  {notes.length === 0 && <li className="text-neutral-500">No notes.</li>}
                </ul>
                <form action={customerNoteAdd} className="mt-4 space-y-2">
                  <input type="hidden" name="customerId" value={c.id} />
                  <label className={lbl}>Add restricted note (never shown to the customer)
                    <textarea name="body" required rows={2} className={inp} /></label>
                  <button className={btn}>Add note</button>
                </form>
              </>}
        </section>

        <section className={card}>
          <h2 className="mb-3 font-semibold">Feedback</h2>
          <ul className="space-y-3 text-sm">
            {feedback.map((f) => (
              <li key={f.id} className="border-b border-neutral-100 pb-2">
                <p>{'★'.repeat(f.rating)} · {f.status}{f.isPublished ? ' · published' : ''}</p>
                <p className="text-neutral-600">{f.body}</p>
                {f.adminResponse && <p className="text-neutral-500">Response: {f.adminResponse}</p>}
              </li>))}
            {feedback.length === 0 && <li className="text-neutral-500">No feedback. <Link className="underline" href="/admin/feedback">Moderation queue</Link></li>}
          </ul>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Order history</h2>
          <ul className="space-y-3 text-sm">
            {orders.map((o) => (
              <li key={o.id} className="border-b border-neutral-100 pb-2">
                <p className="flex justify-between"><span className="font-medium">{o.number} · {o.service}</span>
                  <span>{formatPrice(o.grandTotal)}</span></p>
                <p className="text-neutral-500">{o.createdAt.toLocaleString()} · {o.status}
                  {o.branch ? ` · ${o.branch.name}` : ''}
                  {o.loyaltyPointsEarned ? ` · +${o.loyaltyPointsEarned} pts` : ''}
                  {o.loyaltyPointsRedeemed ? ` · −${o.loyaltyPointsRedeemed} pts redeemed` : ''}</p>
                <p className="text-neutral-500">{o.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}</p>
              </li>))}
            {orders.length === 0 && <li className="text-neutral-500">No orders.</li>}
          </ul>
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">Reservation history</h2>
          <ul className="space-y-3 text-sm">
            {reservations.map((r) => (
              <li key={r.id} className="border-b border-neutral-100 pb-2">
                <p className="font-medium">{r.reference} · {r.guestCount} guests</p>
                <p className="text-neutral-500">{r.startsAt.toLocaleString()} · {r.status}
                  {r.branch ? ` · ${r.branch.name}` : ''}</p>
              </li>))}
            {reservations.length === 0 && <li className="text-neutral-500">No reservations.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
