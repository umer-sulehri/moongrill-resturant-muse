import { redirect } from 'next/navigation';
import { adminAssignTable, adminCreateReservation, adminTransitionReservation, saveReservationSettings } from '@/app/admin/tables-actions';
import { Flash } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { TRANSITIONS } from '@/lib/reservations';
import { getReservationSettings } from '@/server/reservations';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2';
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const fmt = (d: Date) => d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default async function AdminReservationsPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; view?: string; date?: string; q?: string; status?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/reservations');
  if (!hasPermission(user, 'reservations.view')) return <p>Your role does not include <code>reservations.view</code>.</p>;
  const canManage = hasPermission(user, 'reservations.manage');
  const sp = await searchParams;
  const view = ['daily', 'weekly', 'monthly'].includes(sp.view ?? '') ? sp.view! : 'daily';
  const anchor = sp.date ? new Date(`${sp.date}T00:00:00`) : new Date(new Date().toDateString());
  const rangeDays = view === 'daily' ? 1 : view === 'weekly' ? 7 : 31;
  const from = view === 'monthly' ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : anchor;
  const to = view === 'monthly' ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)
    : new Date(anchor.getTime() + rangeDays * 86_400_000);
  const [reservations, tables, settings, notifications] = await Promise.all([
    prisma.reservation.findMany({
      where: { restaurantId: user.restaurantId, startsAt: { gte: from, lt: to },
        ...(sp.status ? { status: sp.status as never } : {}),
        ...(sp.q ? { OR: [
          { customerName: { contains: sp.q, mode: 'insensitive' as const } },
          { customerPhone: { contains: sp.q } },
          { reference: { contains: sp.q, mode: 'insensitive' as const } },
        ] } : {}) },
      include: { table: true, history: { orderBy: { createdAt: 'asc' } } },
      orderBy: { startsAt: 'asc' },
    }),
    prisma.diningTable.findMany({ where: { restaurantId: user.restaurantId, isActive: true }, orderBy: { number: 'asc' } }),
    getReservationSettings(user.restaurantId),
    prisma.notificationLog.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { createdAt: 'desc' }, take: 5 }),
  ]);
  const byDay = new Map<string, typeof reservations>();
  for (const r of reservations) {
    const key = r.startsAt.toDateString();
    byDay.set(key, [...(byDay.get(key) ?? []), r]);
  }
  const dateStr = anchor.toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold">Reservations</h1>
      <p className="mt-1 text-neutral-500">{reservations.length} bookings in this {view} view · {settings.durationMinutes} min sittings · {settings.bufferMinutes} min buffer</p>
      <div className="mt-6"><Flash searchParams={sp} /></div>
      {!canManage && <p className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">Read-only: changes require <code>reservations.manage</code>.</p>}

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
        <Field label="View"><select name="view" defaultValue={view} className={inputCls}>
          <option value="daily">Daily timeline</option><option value="weekly">Weekly calendar</option><option value="monthly">Monthly calendar</option>
        </select></Field>
        <Field label="Date"><input name="date" type="date" defaultValue={dateStr} className={inputCls} /></Field>
        <Field label="Search name / phone / reference"><input name="q" defaultValue={sp.q ?? ''} className={inputCls} /></Field>
        <Field label="Status"><select name="status" defaultValue={sp.status ?? ''} className={inputCls}>
          <option value="">All</option>
          {Object.keys(TRANSITIONS).map((s) => <option key={s}>{s}</option>)}
        </select></Field>
        <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white">Show</button>
      </form>

      {reservations.length === 0 && <p className="rounded-xl border border-neutral-200 bg-white p-6 text-sm text-neutral-500 shadow-sm">No reservations in this period.</p>}
      <div className="space-y-6">
        {[...byDay.entries()].map(([day, rows]) => (
          <section key={day} className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">{new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} <span className="text-sm font-normal text-neutral-500">({rows.length})</span></h2>
            <div className="mt-4 space-y-3">
              {rows.map((r) => (
                <details key={r.id} className="rounded-lg border border-neutral-200 p-4">
                  <summary className="cursor-pointer font-medium">
                    {fmt(r.startsAt)} — {r.customerName} <span className="text-sm font-normal text-neutral-500">
                      · {r.guestCount} guests · table {r.table?.number ?? 'unassigned'} · {r.status} · {r.reference} · {r.source.toLowerCase()}</span>
                  </summary>
                  <div className="mt-3 space-y-1 text-sm text-neutral-600">
                    <p>Phone: {r.customerPhone}{r.customerEmail ? ` · ${r.customerEmail}` : ''} · Until {r.endsAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
                    {r.seatingPreference && <p>Preference: {r.seatingPreference}</p>}
                    {r.specialRequests && <p>Requests: {r.specialRequests}</p>}
                    {r.cancelReason && <p>Cancel reason: {r.cancelReason}</p>}
                    <p className="text-xs text-neutral-400">History: {r.history.map((h) => `${h.fromStatus ?? '—'} → ${h.toStatus}`).join(' · ') || '—'}</p>
                  </div>
                  {canManage && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(TRANSITIONS[r.status] ?? []).map((toStatus) => (
                        <form key={toStatus} action={adminTransitionReservation}>
                          <input type="hidden" name="id" value={r.id} /><input type="hidden" name="to" value={toStatus} />
                          <button className={`rounded border px-3 py-1.5 text-sm ${toStatus === 'CANCELLED' || toStatus === 'REJECTED' || toStatus === 'NO_SHOW' ? 'border-red-300 text-red-700' : 'border-neutral-300 hover:bg-neutral-50'}`}>
                            Mark {toStatus.replace(/_/g, ' ').toLowerCase()}</button>
                        </form>
                      ))}
                      <form action={adminAssignTable} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={r.id} />
                        <select name="tableId" defaultValue={r.tableId ?? ''} className="rounded border border-neutral-300 px-2 py-1.5 text-sm">
                          {tables.map((t) => <option key={t.id} value={t.id}>Table {t.number} (seats {t.capacity})</option>)}
                        </select>
                        <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Assign table</button>
                      </form>
                    </div>
                  )}
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      {canManage && (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Manual booking / walk-in</h2>
            <form action={adminCreateReservation} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Customer name"><input name="customerName" required className={inputCls} /></Field>
              <Field label="Phone"><input name="customerPhone" required className={inputCls} /></Field>
              <Field label="Email"><input name="customerEmail" type="email" className={inputCls} /></Field>
              <Field label="Guests"><input name="guestCount" type="number" min={1} defaultValue={2} className={inputCls} /></Field>
              <Field label="Date"><input name="date" type="date" required defaultValue={dateStr} className={inputCls} /></Field>
              <Field label="Time"><input name="time" type="time" required defaultValue="19:00" className={inputCls} /></Field>
              <Field label="Table (optional)"><select name="tableId" className={inputCls}><option value="">Best available</option>
                {tables.map((t) => <option key={t.id} value={t.id}>{t.number} · seats {t.capacity}</option>)}</select></Field>
              <Field label="Source"><select name="source" className={inputCls}>
                <option value="ADMIN">Admin</option><option value="PHONE">Phone</option><option value="WALK_IN">Walk-in</option></select></Field>
              <Field label="Special requests"><input name="specialRequests" className={inputCls} /></Field>
              <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white sm:col-span-2">Create booking</button>
            </form>
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Reservation settings</h2>
            <form action={saveReservationSettings} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Advance window (days)"><input name="advanceWindowDays" type="number" defaultValue={settings.advanceWindowDays} className={inputCls} /></Field>
              <Field label="Min notice (minutes)"><input name="minNoticeMinutes" type="number" defaultValue={settings.minNoticeMinutes} className={inputCls} /></Field>
              <Field label="Duration (minutes)"><input name="durationMinutes" type="number" defaultValue={settings.durationMinutes} className={inputCls} /></Field>
              <Field label="Buffer (minutes)"><input name="bufferMinutes" type="number" defaultValue={settings.bufferMinutes} className={inputCls} /></Field>
              <Field label="Slot interval (minutes)"><input name="slotIntervalMinutes" type="number" defaultValue={settings.slotIntervalMinutes} className={inputCls} /></Field>
              <Field label="Max guests"><input name="maxGuests" type="number" defaultValue={settings.maxGuests} className={inputCls} /></Field>
              <Field label="Max bookings / slot"><input name="maxBookingsPerSlot" type="number" defaultValue={settings.maxBookingsPerSlot} className={inputCls} /></Field>
              <Field label="Cancellation cutoff (min)"><input name="cancellationCutoffMinutes" type="number" defaultValue={settings.cancellationCutoffMinutes} className={inputCls} /></Field>
              <Field label="Confirmation mode"><select name="confirmationMode" defaultValue={settings.confirmationMode} className={inputCls}>
                <option value="AUTO">Automatic</option><option value="ADMIN">Admin approval</option></select></Field>
              <Field label="Deposit amount"><input name="depositAmount" type="number" step="0.01" defaultValue={settings.depositAmount != null ? String(settings.depositAmount) : ''} className={inputCls} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tableSelectionEnabled" defaultChecked={settings.tableSelectionEnabled} /> Customers may pick a table</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="depositRequired" defaultChecked={settings.depositRequired} /> Deposit required</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailRequired" defaultChecked={settings.emailRequired} /> Email required</label>
              <Field label="No-show policy"><input name="noShowPolicy" defaultValue={settings.noShowPolicy ?? ''} className={inputCls} /></Field>
              <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white sm:col-span-2">Save settings</button>
            </form>
            {notifications.length > 0 && (
              <div className="mt-5">
                <h3 className="text-sm font-semibold">Recent notifications (logged locally, not sent)</h3>
                <ul className="mt-2 space-y-1 text-xs text-neutral-500">
                  {notifications.map((n) => <li key={n.id}>{n.event} — {n.body}</li>)}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
