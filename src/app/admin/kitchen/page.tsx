import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import KitchenLive from '@/components/admin/KitchenLive';
import { kitchenItemTransition, kitchenTicketRush, kitchenTicketTransition } from '@/app/admin/kitchen-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { getKitchenBoard } from '@/server/kitchen';
import { KITCHEN_LABEL, nextKitchenAction, type DelayLevel } from '@/lib/kitchen';

const DELAY_STYLE: Record<DelayLevel, string> = {
  ok: 'border-neutral-200', warning: 'border-amber-400 ring-1 ring-amber-300',
  delayed: 'border-orange-500 ring-2 ring-orange-300', critical: 'border-red-600 ring-2 ring-red-400',
};
const DELAY_BADGE: Record<DelayLevel, string> = {
  ok: 'bg-neutral-100 text-neutral-600', warning: 'bg-amber-100 text-amber-800',
  delayed: 'bg-orange-100 text-orange-800', critical: 'bg-red-100 text-red-800',
};
const STATUS_BADGE: Record<string, string> = {
  NEW: 'bg-blue-100 text-blue-800', ACCEPTED: 'bg-indigo-100 text-indigo-800',
  PREPARING: 'bg-amber-100 text-amber-800', READY: 'bg-green-100 text-green-800',
  SERVED: 'bg-neutral-200 text-neutral-600', CANCELLED: 'bg-red-100 text-red-700',
};

export default async function KitchenPage({ searchParams }:
  { searchParams: Promise<{ station?: string; saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/kitchen');
  if (!hasPermission(user, 'kitchen.view'))
    return <p>Your role does not include <code>kitchen.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'kitchen.manage');
  let board;
  try {
    board = await getKitchenBoard(user.restaurantId, sp.station ?? null);
  } catch {
    return <div><h1 className="text-2xl font-semibold">Kitchen Display</h1>
      <p className="mt-4 rounded border border-red-300 bg-red-50 px-4 py-3 text-red-800">
        Could not load kitchen tickets. Check the database connection and refresh.</p></div>;
  }
  const { settings, stations, tickets, groups } = board;
  const counts = { NEW: 0, ACCEPTED: 0, PREPARING: 0, READY: 0 } as Record<string, number>;
  for (const t of tickets) counts[t.status] = (counts[t.status] ?? 0) + 1;
  const delayed = tickets.filter((t) => t.delay === 'delayed' || t.delay === 'critical').length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Kitchen Display</h1>
          <p className="text-sm text-neutral-500">
            {tickets.length} open ticket{tickets.length === 1 ? '' : 's'} · {counts.NEW} new · {counts.PREPARING} preparing · {counts.READY} ready
            {delayed > 0 && <span className="font-semibold text-red-700"> · {delayed} delayed</span>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <KitchenLive ticketIds={tickets.map((t) => t.id)} soundEnabled={settings.kitchenSoundEnabled} />
          {canManage && <Link href="/admin/kitchen/stations" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Stations &amp; settings</Link>}
        </div>
      </div>
      <Flash searchParams={sp} />

      <nav aria-label="Station filter" className="mt-5 flex flex-wrap gap-2">
        <Link href="/admin/kitchen" className={`rounded-full border px-4 py-1.5 text-sm ${!sp.station ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'}`}>All stations</Link>
        {stations.filter((s) => s.isActive).map((s) => (
          <Link key={s.id} href={`/admin/kitchen?station=${s.id}`}
            className={`rounded-full border px-4 py-1.5 text-sm ${sp.station === s.id ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'}`}>
            {s.color && <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: s.color }} />}{s.name}
          </Link>
        ))}
        <Link href="/admin/kitchen?station=unassigned"
          className={`rounded-full border px-4 py-1.5 text-sm ${sp.station === 'unassigned' ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'}`}>Unassigned</Link>
      </nav>

      {tickets.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
          <p className="text-lg font-medium">No open kitchen tickets</p>
          <p className="mt-1 text-sm text-neutral-500">Accepted orders appear here automatically, grouped by station.</p>
        </div>
      ) : groups.map((group) => (
        <section key={group.stationId ?? 'unassigned'} className="mt-8">
          <h2 className="text-lg font-semibold">{group.stationName}
            <span className="ml-2 text-sm font-normal text-neutral-500">{group.tickets.length} ticket{group.tickets.length === 1 ? '' : 's'}</span></h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {group.tickets.map((t) => {
              const action = nextKitchenAction(t.status);
              return (
                <article key={t.id} className={`rounded-lg border-2 bg-white p-4 shadow-sm ${DELAY_STYLE[t.delay]}`}>
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-bold leading-tight">{t.order.number}
                        {t.priority > 0 && <span className="ml-2 rounded bg-red-600 px-2 py-0.5 text-xs font-bold uppercase text-white">Rush</span>}</p>
                      <p className="text-xs uppercase tracking-wide text-neutral-500">
                        {t.order.channel} · {t.order.service.replace('_', '-')}
                        {t.order.table ? ` · Table ${t.order.table.number}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_BADGE[t.status]}`}>{KITCHEN_LABEL[t.status]}</span>
                      <p className={`mt-1 rounded px-2 py-0.5 text-xs font-semibold ${DELAY_BADGE[t.delay]}`}>
                        {t.elapsedMinutes} min · exp. {t.expectedMinutes} min{t.delay !== 'ok' ? ` · ${t.delay}` : ''}
                      </p>
                    </div>
                  </header>
                  {t.order.notes && <p className="mt-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">📝 {t.order.notes}</p>}
                  <ul className="mt-3 divide-y divide-neutral-100">
                    {t.items.map((i) => {
                      const itemAction = nextKitchenAction(i.kitchenStatus);
                      return (
                        <li key={i.id} className={`py-2 ${i.kitchenStatus === 'CANCELLED' ? 'opacity-50 line-through' : ''}`}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium"><span className="mr-1 rounded bg-neutral-900 px-1.5 py-0.5 text-xs font-bold text-white">{i.quantity}×</span>{i.nameSnapshot}</p>
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[i.kitchenStatus]}`}>{KITCHEN_LABEL[i.kitchenStatus]}</span>
                          </div>
                          {i.options.length > 0 && <p className="mt-0.5 text-sm text-neutral-600">{i.options.map((o) => `${o.groupName}: ${o.optionName}`).join(' · ')}</p>}
                          {i.notes && <p className="mt-0.5 text-sm italic text-neutral-600">“{i.notes}”</p>}
                          {canManage && itemAction && (
                            <form action={kitchenItemTransition} className="mt-1.5">
                              <input type="hidden" name="itemId" value={i.id} />
                              <input type="hidden" name="to" value={itemAction.to} />
                              {sp.station && <input type="hidden" name="station" value={sp.station} />}
                              <button className="rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium hover:bg-neutral-100">{itemAction.label} item</button>
                            </form>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {canManage && (
                    <footer className="mt-3 flex flex-wrap gap-2 border-t border-neutral-100 pt-3">
                      {action && (
                        <form action={kitchenTicketTransition}>
                          <input type="hidden" name="ticketId" value={t.id} />
                          <input type="hidden" name="to" value={action.to} />
                          {sp.station && <input type="hidden" name="station" value={sp.station} />}
                          <button className="rounded bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">{action.label} — whole ticket</button>
                        </form>
                      )}
                      <form action={kitchenTicketRush}>
                        <input type="hidden" name="ticketId" value={t.id} />
                        <input type="hidden" name="rush" value={t.priority > 0 ? '0' : '1'} />
                        {sp.station && <input type="hidden" name="station" value={sp.station} />}
                        <button className="rounded border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">
                          {t.priority > 0 ? 'Remove rush' : 'Mark rush'}</button>
                      </form>
                      {t.readyAt && <p className="self-center text-xs text-green-700">Ready {t.readyAt.toLocaleTimeString()}</p>}
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
