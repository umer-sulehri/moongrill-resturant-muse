import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { kitchenSettingsSave, kitchenStationDelete, kitchenStationSave } from '@/app/admin/kitchen-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { getServiceSettings } from '@/server/orders';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2 text-sm';

export default async function KitchenStationsPage({ searchParams }:
  { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/kitchen/stations');
  if (!hasPermission(user, 'kitchen.view')) return <p>Your role does not include <code>kitchen.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'kitchen.manage');
  const [stations, settings, unassigned] = await Promise.all([
    prisma.kitchenStation.findMany({ where: { restaurantId: user.restaurantId },
      include: { _count: { select: { menuItems: true, tickets: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    getServiceSettings(user.restaurantId),
    prisma.menuItem.count({ where: { restaurantId: user.restaurantId, kitchenStationId: null, archivedAt: null } }),
  ]);

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Kitchen stations &amp; settings</h1>
          <p className="text-sm text-neutral-500">{stations.length} stations · {unassigned} dishes unassigned (map dishes in Menu → dish → Kitchen station)</p></div>
        <Link href="/admin/kitchen" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Back to board</Link>
      </div>
      <Flash searchParams={sp} />

      <div className="mt-6 space-y-4">
        {stations.map((s) => (
          <form key={s.id} action={kitchenStationSave} className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-[1fr_110px_90px_auto_auto] sm:items-end">
            <input type="hidden" name="id" value={s.id} />
            <label className="text-sm"><span className="mb-1 block font-medium">Name</span>
              <input name="name" defaultValue={s.name} required disabled={!canManage} className={inputCls} />
              <span className="mt-1 block text-xs text-neutral-500">{s._count.menuItems} dishes · {s._count.tickets} tickets</span></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Colour</span>
              <input name="color" type="color" defaultValue={s.color ?? '#c9a45c'} disabled={!canManage} className="h-10 w-full rounded border border-neutral-300" /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Order</span>
              <input name="sortOrder" type="number" defaultValue={s.sortOrder} disabled={!canManage} className={inputCls} /></label>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input name="isActive" type="checkbox" defaultChecked={s.isActive} disabled={!canManage} /> Active</label>
            {canManage && <div className="flex gap-2">
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save</button>
              <button formAction={kitchenStationDelete} className="rounded border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50">Delete</button>
            </div>}
          </form>
        ))}
        {stations.length === 0 && <p className="rounded border border-dashed border-neutral-300 bg-white px-4 py-8 text-center text-neutral-500">No stations yet — add your first below.</p>}
      </div>

      {canManage && (
        <form action={kitchenStationSave} className="mt-6 grid gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-[1fr_110px_90px_auto_auto] sm:items-end">
          <label className="text-sm"><span className="mb-1 block font-medium">New station</span>
            <input name="name" placeholder="e.g. Grill" required className={inputCls} /></label>
          <label className="text-sm"><span className="mb-1 block font-medium">Colour</span>
            <input name="color" type="color" defaultValue="#c9a45c" className="h-10 w-full rounded border border-neutral-300" /></label>
          <label className="text-sm"><span className="mb-1 block font-medium">Order</span>
            <input name="sortOrder" type="number" defaultValue={stations.length + 1} className={inputCls} /></label>
          <label className="flex items-center gap-2 pb-2 text-sm"><input name="isActive" type="checkbox" defaultChecked /> Active</label>
          <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add station</button>
        </form>
      )}

      <h2 className="mt-10 text-lg font-semibold">Board settings</h2>
      <form action={kitchenSettingsSave} className="mt-3 grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-2">
        <label className="text-sm"><span className="mb-1 block font-medium">Default prep time (minutes)</span>
          <input name="defaultPrepMinutes" type="number" min={1} max={240} defaultValue={settings.kitchenDefaultPrepMinutes} disabled={!canManage} className={inputCls} />
          <span className="mt-1 block text-xs text-neutral-500">Used when a dish has no prep time; expected time = slowest dish on the ticket.</span></label>
        <label className="text-sm"><span className="mb-1 block font-medium">Warning at (% of expected)</span>
          <input name="warningPercent" type="number" min={10} max={100} defaultValue={settings.kitchenWarningPercent} disabled={!canManage} className={inputCls} />
          <span className="mt-1 block text-xs text-neutral-500">Delayed past 100%, critical past 150%.</span></label>
        <label className="flex items-center gap-2 text-sm"><input name="soundEnabled" type="checkbox" defaultChecked={settings.kitchenSoundEnabled} disabled={!canManage} /> Sound + flash on new ticket</label>
        <label className="flex items-center gap-2 text-sm"><input name="notifyOnReady" type="checkbox" defaultChecked={settings.kitchenNotifyOnReady} disabled={!canManage} /> Log waiter/customer notification when order is ready</label>
        {canManage && <button className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save settings</button>}
      </form>
    </div>
  );
}
