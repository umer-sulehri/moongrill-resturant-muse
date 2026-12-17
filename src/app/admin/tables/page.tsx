import { redirect } from 'next/navigation';
import { deleteTable, mergeTables, saveFloor, saveSection, saveTable, seatWalkIn, setTableStatus } from '@/app/admin/tables-actions';
import { Flash } from '@/components/admin/EntityManager';
import FloorPlan from '@/components/admin/FloorPlan';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2';
const STATUSES = ['AVAILABLE','RESERVED','SEATED','WAITING_ORDER','ORDERING','SERVING','BILL_REQUESTED','PAYMENT_PENDING','CLEANING','UNAVAILABLE'];
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}

export default async function AdminTablesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; floor?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/tables');
  if (!hasPermission(user, 'tables.view')) return <p>Your role does not include <code>tables.view</code>.</p>;
  const canManage = hasPermission(user, 'tables.manage');
  const sp = await searchParams;
  const [floors, tables, staff, openSessions] = await Promise.all([
    prisma.floor.findMany({ where: { restaurantId: user.restaurantId }, include: { sections: { orderBy: { sortOrder: 'asc' } } }, orderBy: { sortOrder: 'asc' } }),
    prisma.diningTable.findMany({ where: { restaurantId: user.restaurantId }, include: { floor: true, section: true, waiter: true }, orderBy: { number: 'asc' } }),
    prisma.user.findMany({ where: { restaurantId: user.restaurantId, status: 'ACTIVE' }, orderBy: { firstName: 'asc' } }),
    prisma.tableSession.findMany({ where: { restaurantId: user.restaurantId, endedAt: null }, include: { table: true } }),
  ]);
  const activeFloor = floors.find((f) => f.id === sp.floor) ?? floors[0];
  const planTables = tables.filter((t) => t.floorId === activeFloor?.id).map((t) => ({
    id: t.id, number: t.number, capacity: t.capacity, shape: t.shape, status: t.status,
    posX: t.posX, posY: t.posY, width: t.width, height: t.height, rotation: t.rotation,
    section: t.section?.name ?? null, merged: Boolean(t.mergedIntoId),
  }));
  const counts = STATUSES.map((s) => [s, tables.filter((t) => t.status === s).length] as const).filter(([, n]) => n > 0);
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold">Tables &amp; Floor Plan</h1>
      <p className="mt-1 text-neutral-500">{tables.length} tables · {openSessions.length} open sessions · {counts.map(([s, n]) => `${n} ${s.replace(/_/g, ' ').toLowerCase()}`).join(' · ') || 'no tables yet'}</p>
      <div className="mt-6"><Flash searchParams={sp} /></div>
      {!canManage && <p className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">Read-only: changes require <code>tables.manage</code>.</p>}

      <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap gap-2">
          {floors.map((f) => (
            <a key={f.id} href={`/admin/tables?floor=${f.id}`}
              className={`rounded px-3 py-1.5 text-sm ${f.id === activeFloor?.id ? 'bg-neutral-900 text-white' : 'border border-neutral-300'}`}>{f.name}</a>
          ))}
        </div>
        {activeFloor ? <FloorPlan tables={planTables} canManage={canManage} />
          : <p className="text-sm text-neutral-500">Create a floor below to start the floor plan.</p>}
      </section>

      {canManage && (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Seat a walk-in</h2>
            <form action={seatWalkIn} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Table"><select name="tableId" required className={inputCls}>
                {tables.filter((t) => t.status === 'AVAILABLE').map((t) => <option key={t.id} value={t.id}>{t.number} · seats {t.capacity}</option>)}
              </select></Field>
              <Field label="Guests"><input name="guestCount" type="number" min={1} defaultValue={2} className={inputCls} /></Field>
              <Field label="Guest name (optional)"><input name="guestName" className={inputCls} /></Field>
              <Field label="Waiter"><select name="waiterId" className={inputCls}><option value="">— Unassigned —</option>
                {staff.map((u) => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}</select></Field>
              <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white sm:col-span-2">Seat walk-in</button>
            </form>
            {openSessions.length > 0 && (
              <ul className="mt-5 space-y-1 text-sm text-neutral-600">
                {openSessions.map((s) => <li key={s.id}>Table {s.table.number} — {s.guestName ?? 'Walk-in'}, {s.guestCount} guests, since {s.startedAt.toLocaleTimeString()}</li>)}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Floors &amp; sections</h2>
            <form action={saveFloor} className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="New floor"><input name="name" required className={inputCls} /></Field>
              <Field label="Order"><input name="sortOrder" type="number" defaultValue={floors.length + 1} className={inputCls} /></Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add floor</button>
            </form>
            <form action={saveSection} className="mt-5 grid gap-3 sm:grid-cols-3">
              <Field label="New section"><input name="name" required className={inputCls} /></Field>
              <Field label="Floor"><select name="floorId" className={inputCls}>{floors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add section</button>
            </form>
            <ul className="mt-4 text-sm text-neutral-600">
              {floors.map((f) => <li key={f.id}>{f.name}: {f.sections.map((s) => s.name).join(', ') || 'no sections'}</li>)}
            </ul>
          </section>
        </div>
      )}

      <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">All tables ({tables.length})</h2>
        <div className="mt-4 space-y-3">
          {tables.map((t) => (
            <details key={t.id} className="rounded-lg border border-neutral-200 p-4">
              <summary className="cursor-pointer font-medium">{t.number} <span className="text-sm font-normal text-neutral-500">
                · seats {t.capacity} · {t.floor.name}{t.section ? ` / ${t.section.name}` : ''} · {t.status.replace(/_/g, ' ')}
                {t.waiter ? ` · waiter ${t.waiter.firstName}` : ''}{t.mergedIntoId ? ' · merged' : ''}{!t.isActive ? ' · inactive' : ''}</span></summary>
              {canManage && (
                <>
                  <form action={saveTable} className="mt-4 grid gap-3 sm:grid-cols-3">
                    <input type="hidden" name="id" value={t.id} />
                    <Field label="Number"><input name="number" defaultValue={t.number} required className={inputCls} /></Field>
                    <Field label="Capacity"><input name="capacity" type="number" min={1} defaultValue={t.capacity} className={inputCls} /></Field>
                    <Field label="Shape"><select name="shape" defaultValue={t.shape} className={inputCls}>
                      {['ROUND','SQUARE','RECTANGLE','CUSTOM'].map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Floor"><select name="floorId" defaultValue={t.floorId} className={inputCls}>
                      {floors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
                    <Field label="Section"><select name="sectionId" defaultValue={t.sectionId ?? ''} className={inputCls}>
                      <option value="">— None —</option>
                      {floors.flatMap((f) => f.sections.map((s) => <option key={s.id} value={s.id}>{f.name} / {s.name}</option>))}</select></Field>
                    <Field label="Status"><select name="status" defaultValue={t.status} className={inputCls}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Waiter"><select name="waiterId" defaultValue={t.waiterId ?? ''} className={inputCls}>
                      <option value="">— Unassigned —</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}</select></Field>
                    <Field label="Width"><input name="width" type="number" defaultValue={t.width} className={inputCls} /></Field>
                    <Field label="Height"><input name="height" type="number" defaultValue={t.height} className={inputCls} /></Field>
                    <Field label="Rotation°"><input name="rotation" type="number" defaultValue={t.rotation} className={inputCls} /></Field>
                    <Field label="Description"><input name="description" defaultValue={t.description ?? ''} className={inputCls} /></Field>
                    <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={t.isActive} /> Active</label>
                    <input type="hidden" name="posX" value={t.posX} /><input type="hidden" name="posY" value={t.posY} />
                    <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save table</button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {t.status === 'CLEANING' && (
                      <form action={setTableStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="AVAILABLE" />
                        <button className="rounded border border-green-400 px-3 py-1.5 text-sm text-green-800">Cleaning done → Available</button></form>)}
                    {['SEATED','WAITING_ORDER','ORDERING','SERVING'].includes(t.status) && (
                      <form action={setTableStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="BILL_REQUESTED" />
                        <button className="rounded border border-blue-400 px-3 py-1.5 text-sm text-blue-800">Request bill</button></form>)}
                    {['BILL_REQUESTED','PAYMENT_PENDING'].includes(t.status) && (
                      <form action={setTableStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="CLEANING" />
                        <button className="rounded border border-cyan-400 px-3 py-1.5 text-sm text-cyan-800">Close session → Cleaning</button></form>)}
                    <form action={mergeTables} className="flex items-center gap-2">
                      <input type="hidden" name="tableId" value={t.id} />
                      {t.mergedIntoId
                        ? <><input type="hidden" name="split" value="true" /><button className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Split from merged</button></>
                        : <><select name="intoId" className="rounded border border-neutral-300 px-2 py-1.5 text-sm">
                            {tables.filter((x) => x.id !== t.id && !x.mergedIntoId).map((x) => <option key={x.id} value={x.id}>Merge into {x.number}</option>)}
                          </select><button className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Merge</button></>}
                    </form>
                    <form action={deleteTable}><input type="hidden" name="id" value={t.id} />
                      <button className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700">Delete</button></form>
                  </div>
                </>
              )}
            </details>
          ))}
        </div>
        {canManage && floors.length > 0 && (
          <details className="mt-5 rounded-lg border border-dashed border-neutral-300 p-4">
            <summary className="cursor-pointer font-medium">+ Add table</summary>
            <form action={saveTable} className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Number"><input name="number" required placeholder="T9" className={inputCls} /></Field>
              <Field label="Capacity"><input name="capacity" type="number" min={1} defaultValue={4} className={inputCls} /></Field>
              <Field label="Shape"><select name="shape" className={inputCls}>{['ROUND','SQUARE','RECTANGLE','CUSTOM'].map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Floor"><select name="floorId" className={inputCls}>{floors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
              <Field label="Section"><select name="sectionId" className={inputCls}><option value="">— None —</option>
                {floors.flatMap((f) => f.sections.map((s) => <option key={s.id} value={s.id}>{f.name} / {s.name}</option>))}</select></Field>
              <input type="hidden" name="status" value="AVAILABLE" />
              <input type="hidden" name="posX" value={40 + tables.length * 30} /><input type="hidden" name="posY" value={480} />
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Create table</button>
            </form>
          </details>
        )}
      </section>
    </div>
  );
}
