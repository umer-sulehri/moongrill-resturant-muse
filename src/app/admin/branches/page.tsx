import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { branchHoursSave, branchSave, branchUserAssign } from '@/app/admin/branch-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { DAY_NAMES } from '@/lib/format';
import { branchScope } from '@/server/branches';
import { branchStatus } from '@/lib/branches';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';

type BranchRow = Awaited<ReturnType<typeof loadBranches>>[number];
async function loadBranches(restaurantId: string, scope: string[] | null) {
  return prisma.branch.findMany({
    where: { restaurantId, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { openingHours: { orderBy: { dayOfWeek: 'asc' } },
      userBranches: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
      _count: { select: { orders: true, menuItems: true } } } });
}

function BranchForm({ branch }: { branch?: BranchRow }) {
  const b = branch;
  const check = (name: string, label: string, def = true) => (
    <label className="flex items-center gap-1.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={b ? Boolean(b[name as keyof BranchRow]) : def} /> {label}</label>);
  return (
    <form action={branchSave} className="grid grid-cols-2 gap-2">
      {b && <input type="hidden" name="id" value={b.id} />}
      <label className={`${lbl} col-span-2`}>Branch name<input required name="name" defaultValue={b?.name ?? ''} className={inp} placeholder="Moon Grill — Zafarwal" /></label>
      <label className={lbl}>Address<input name="address" defaultValue={b?.address ?? ''} className={inp} /></label>
      <label className={lbl}>City / area<input name="city" defaultValue={b?.city ?? ''} className={inp} /></label>
      <label className={lbl}>Phone<input name="phone" defaultValue={b?.phone ?? ''} className={inp} /></label>
      <label className={lbl}>WhatsApp<input name="whatsappNumber" defaultValue={b?.whatsappNumber ?? ''} className={inp} /></label>
      <label className={lbl}>Email<input name="email" type="email" defaultValue={b?.email ?? ''} className={inp} /></label>
      <label className={lbl}>Sort order<input name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} className={inp} /></label>
      <label className={lbl}>Latitude<input name="latitude" type="number" step="any" defaultValue={b?.latitude ?? ''} className={inp} /></label>
      <label className={lbl}>Longitude<input name="longitude" type="number" step="any" defaultValue={b?.longitude ?? ''} className={inp} /></label>
      <label className={lbl}>Delivery fee<input name="deliveryFee" type="number" step="0.01" min="0" defaultValue={b ? Number(b.deliveryFee) : 0} className={inp} /></label>
      <label className={lbl}>Delivery minimum<input name="deliveryMinOrder" type="number" step="0.01" min="0" defaultValue={b ? Number(b.deliveryMinOrder) : 0} className={inp} /></label>
      <label className={lbl}>Delivery ETA (min)<input name="deliveryEstimateMinutes" type="number" min="5" defaultValue={b?.deliveryEstimateMinutes ?? 45} className={inp} /></label>
      <label className={lbl}>Prep time (min)<input name="prepMinutes" type="number" min="5" defaultValue={b?.prepMinutes ?? 30} className={inp} /></label>
      <label className={lbl}>Tax % override<input name="taxRatePercent" type="number" step="0.01" min="0" defaultValue={b?.taxRatePercent != null ? Number(b.taxRatePercent) : ''} className={inp} placeholder="blank = global" /></label>
      <label className={lbl}>Service % override<input name="serviceChargePercent" type="number" step="0.01" min="0" defaultValue={b?.serviceChargePercent != null ? Number(b.serviceChargePercent) : ''} className={inp} placeholder="blank = global" /></label>
      <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1">
        {check('isActive', 'Active')}{check('isMain', 'Main branch', false)}
        {check('isAcceptingOrders', 'Accepting online orders')}
        {check('dineInEnabled', 'Dine-in')}{check('pickupEnabled', 'Pickup')}{check('deliveryEnabled', 'Delivery')}
      </div>
      <p className="col-span-2 mt-2 text-sm font-semibold">Payments at this branch</p>
      <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1">
        {check('codEnabled', 'Cash on delivery')}{check('cashAtRestaurantEnabled', 'Cash at restaurant')}
        {check('bankTransferEnabled', 'Bank transfer', false)}{check('qrPaymentEnabled', 'QR payment', false)}
      </div>
      <label className={lbl}>Bank name<input name="bankName" defaultValue={b?.bankName ?? ''} className={inp} /></label>
      <label className={lbl}>Account title<input name="bankAccountTitle" defaultValue={b?.bankAccountTitle ?? ''} className={inp} /></label>
      <label className={lbl}>Account number<input name="bankAccountNumber" defaultValue={b?.bankAccountNumber ?? ''} className={inp} /></label>
      <label className={lbl}>IBAN<input name="bankIban" defaultValue={b?.bankIban ?? ''} className={inp} /></label>
      <label className={lbl}>QR image path<input name="qrImagePath" defaultValue={b?.qrImagePath ?? ''} className={inp} placeholder="/uploads/qr.png" /></label>
      <label className={lbl}>QR label<input name="qrLabel" defaultValue={b?.qrLabel ?? ''} className={inp} /></label>
      <button className={`${btn} col-span-2`}>{b ? 'Save branch' : 'Create branch (full menu enabled)'}</button>
    </form>
  );
}

export default async function BranchesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/branches');
  if (!hasPermission(user, 'branches.view'))
    return <p>Branches are restricted. Your role does not include <code>branches.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'branches.manage');
  const scope = await branchScope(user);
  const [branches, users] = await Promise.all([
    loadBranches(user.restaurantId, scope),
    prisma.user.findMany({ where: { restaurantId: user.restaurantId, status: 'ACTIVE' },
      select: { id: true, firstName: true, lastName: true, email: true }, orderBy: { firstName: 'asc' } }),
  ]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Branches</h1>
      <p className="mb-4 text-sm text-neutral-500">
        Each branch has its own menu, prices, hours, delivery and payment settings.
        {scope ? ' You can only access your assigned branch(es).' : ' Super Admin / Owner sees all branches.'}
        {' '}Menu per branch: <Link className="underline" href="/admin/menu">Admin → Menu</Link> (branch selector there).</p>
      <Flash searchParams={sp} />
      <div className="grid gap-6">
        {branches.map((b) => {
          const status = branchStatus(b, b.openingHours);
          const hours = [0, 1, 2, 3, 4, 5, 6].map((d) => b.openingHours.find((h) => h.dayOfWeek === d)
            ?? { dayOfWeek: d, opensAt: '11:00', closesAt: '23:59', isClosed: false });
          return (
            <section key={b.id} className={card}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{b.name}{b.isMain ? ' · main' : ''}</h2>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.accepting ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{status.label}</span>
              </div>
              <p className="mb-4 text-sm text-neutral-500">{b.address ?? ''} · {b._count.orders} orders · {b._count.menuItems} menu assignments</p>
              {canManage ? <BranchForm branch={b} /> : <p className="text-sm text-neutral-500">View only.</p>}
              {canManage && (
                <form action={branchHoursSave} className="mt-5 border-t border-neutral-100 pt-4">
                  <input type="hidden" name="branchId" value={b.id} />
                  <h3 className="mb-2 font-semibold">Opening hours</h3>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {hours.map((h) => (
                      <div key={h.dayOfWeek} className="flex items-center gap-1 text-sm">
                        <span className="w-20">{DAY_NAMES[h.dayOfWeek].slice(0, 3)}</span>
                        <input type="time" name={`opens-${h.dayOfWeek}`} defaultValue={h.opensAt} className="rounded border border-neutral-300 px-1 py-1" />
                        <input type="time" name={`closes-${h.dayOfWeek}`} defaultValue={h.closesAt} className="rounded border border-neutral-300 px-1 py-1" />
                        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name={`closed-${h.dayOfWeek}`} defaultChecked={h.isClosed} /> Closed</label>
                      </div>))}
                  </div>
                  <button className={`${btn} mt-3`}>Save hours</button>
                </form>)}
              <div className="mt-5 border-t border-neutral-100 pt-4">
                <h3 className="mb-2 font-semibold">Branch staff access</h3>
                {b.userBranches.length === 0
                  ? <p className="text-sm text-neutral-500">No branch-restricted staff assigned.</p>
                  : <ul className="space-y-1 text-sm">{b.userBranches.map((ub) => (
                    <li key={ub.id} className="flex items-center justify-between">
                      {ub.user.firstName} {ub.user.lastName} ({ub.user.email})
                      {canManage && !scope && <form action={branchUserAssign}>
                        <input type="hidden" name="userId" value={ub.user.id} />
                        <input type="hidden" name="branchId" value={b.id} />
                        <input type="hidden" name="assign" value="0" />
                        <button className="text-xs text-red-600 underline">Remove</button></form>}
                    </li>))}</ul>}
                {canManage && !scope && (
                  <form action={branchUserAssign} className="mt-3 flex gap-2">
                    <input type="hidden" name="branchId" value={b.id} /><input type="hidden" name="assign" value="1" />
                    <select name="userId" className={inp} required>
                      <option value="">Assign staff member…</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>)}
                    </select>
                    <button className={btn}>Assign</button>
                  </form>)}
              </div>
            </section>
          );
        })}
        {canManage && !scope && (
          <section className={card}><h2 className="mb-3 text-lg font-semibold">Add branch</h2><BranchForm /></section>)}
      </div>
    </div>
  );
}
