import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { notificationRetry, notificationRetryDue, notificationTemplateSave }
  from '@/app/admin/customers-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { canRetry, NOTIFICATION_EVENTS, eventDef } from '@/lib/notifications';
import { ensureNotificationTemplates, listNotificationLogs } from '@/server/notifications';

const inp = 'rounded border border-neutral-300 px-2 py-1.5 text-sm';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';
const ghost = 'rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';

export default async function NotificationsPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; status?: string; event?: string; channel?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/notifications');
  if (!hasPermission(user, 'notifications.view'))
    return <p>Notifications are restricted. Your role does not include <code>notifications.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'notifications.manage');
  const [templates, logs] = await Promise.all([
    ensureNotificationTemplates(user.restaurantId),
    listNotificationLogs(user.restaurantId,
      { status: sp.status, event: sp.event, channel: sp.channel }, 100) ]);
  const byEvent = new Map<string, typeof templates>();
  for (const t of templates) byEvent.set(t.event, [...(byEvent.get(t.event) ?? []), t]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Notifications</h1>
      <p className="mb-4 text-sm text-neutral-500">Templates and on/off settings per event and channel,
        with a delivery log and retries (§25). <strong>Local console provider:</strong> messages are
        written to the server log and marked LOGGED — no email, WhatsApp or push is really sent until
        a provider is configured. Retried events never duplicate (idempotency keys).</p>
      <Flash searchParams={sp} />

      <section className={card}>
        <h2 className="mb-3 font-semibold">Templates &amp; settings</h2>
        <div className="space-y-5">
          {NOTIFICATION_EVENTS.map((def) => (
            <div key={def.event} className="border-b border-neutral-100 pb-4 last:border-0">
              <p className="font-medium">{def.label}
                <span className="ml-2 text-xs text-neutral-500">{def.event} · {def.audience}</span></p>
              <div className="mt-2 grid gap-3 lg:grid-cols-2">
                {(byEvent.get(def.event) ?? []).map((t) => (
                  <form key={t.id} action={notificationTemplateSave}
                    className="rounded border border-neutral-200 p-3">
                    <input type="hidden" name="event" value={t.event} />
                    <input type="hidden" name="channel" value={t.channel} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium capitalize">{t.channel.replace('_', '-')}</span>
                      <label className="flex items-center gap-1.5 text-sm">
                        <input type="checkbox" name="isEnabled" defaultChecked={t.isEnabled} disabled={!canManage} />
                        Enabled</label>
                    </div>
                    <input name="subject" aria-label={`${def.label} ${t.channel} subject`}
                      defaultValue={t.subject ?? ''} disabled={!canManage}
                      className={`${inp} mt-2 w-full`} placeholder="Subject" />
                    <textarea name="body" aria-label={`${def.label} ${t.channel} body`} rows={2}
                      defaultValue={t.body} disabled={!canManage} className={`${inp} mt-2 w-full`} />
                    {canManage && <button className={`${ghost} mt-2`}>Save template</button>}
                  </form>))}
              </div>
            </div>))}
        </div>
        <p className="mt-3 text-xs text-neutral-500">Placeholders like {'{{customerName}}'}, {'{{orderNumber}}'},
          {' {{total}}'} are filled per event. Customer channel preferences are honoured automatically.</p>
      </section>

      <section className={`${card} mt-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Delivery log</h2>
          {canManage && <form action={notificationRetryDue}>
            <button className={ghost}>Retry all due failures</button></form>}
        </div>
        <form method="get" className="mb-4 mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-neutral-600">Status
            <select name="status" defaultValue={sp.status ?? ''} className={`${inp} block`}>
              <option value="">All</option><option>LOGGED</option><option>FAILED</option>
              <option>PENDING</option><option>SKIPPED</option>
            </select></label>
          <label className="text-xs font-medium text-neutral-600">Event
            <select name="event" defaultValue={sp.event ?? ''} className={`${inp} block`}>
              <option value="">All events</option>
              {NOTIFICATION_EVENTS.map((e) => <option key={e.event} value={e.event}>{e.label}</option>)}
            </select></label>
          <label className="text-xs font-medium text-neutral-600">Channel
            <select name="channel" defaultValue={sp.channel ?? ''} className={`${inp} block`}>
              <option value="">All</option><option>console</option><option>email</option>
              <option>whatsapp</option><option>push</option><option>in_app</option>
            </select></label>
          <button className={btn}>Filter</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-neutral-200 text-neutral-500">
              <th className="py-2 pr-3">When</th><th className="py-2 pr-3">Event</th>
              <th className="py-2 pr-3">Channel</th><th className="py-2 pr-3">Recipient</th>
              <th className="py-2 pr-3">Message</th><th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Attempts</th>{canManage && <th className="py-2">Action</th>}
            </tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-neutral-100 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">{l.createdAt.toLocaleString()}</td>
                  <td className="py-2 pr-3">{eventDef(l.event)?.label ?? l.event}
                    <span className="block text-xs text-neutral-500">{l.event}</span></td>
                  <td className="py-2 pr-3">{l.channel} ({l.provider})</td>
                  <td className="py-2 pr-3">{l.recipient ?? '—'}</td>
                  <td className="max-w-xs py-2 pr-3">
                    {l.subject && <span className="block font-medium">{l.subject}</span>}
                    <span className="text-neutral-600">{l.body}</span>
                    {l.lastError && <span className="block text-xs text-red-600">{l.lastError}
                      {l.nextRetryAt ? ` Next retry ${l.nextRetryAt.toLocaleString()}.` : ''}</span>}
                  </td>
                  <td className="py-2 pr-3">{l.status}</td>
                  <td className="py-2 pr-3">{l.attempts}</td>
                  {canManage && <td className="py-2">
                    {canRetry(l.status, l.attempts) ? (
                      <form action={notificationRetry}><input type="hidden" name="id" value={l.id} />
                        <button className={ghost}>Retry</button></form>
                    ) : <span className="text-neutral-400">—</span>}
                  </td>}
                </tr>))}
              {logs.length === 0 && <tr><td colSpan={8} className="py-4 text-neutral-500">No notifications logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
