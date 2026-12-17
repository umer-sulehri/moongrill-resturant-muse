import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { holidaySave, leaveCancel, leaveDecide, leaveRequestCreate, leaveTypeSave } from '@/app/admin/hr-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { leaveBalance } from '@/lib/hr';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';

export default async function LeavePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees/leave');
  if (!hasPermission(user, 'leave.view')) return <p>Your role does not include <code>leave.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'leave.manage');
  const year = new Date().getUTCFullYear();
  const [employees, types, requests, balances, holidays] = await Promise.all([
    prisma.employee.findMany({ where: { restaurantId: user.restaurantId, status: { in: ['ACTIVE', 'ON_LEAVE'] } }, orderBy: { firstName: 'asc' } }),
    prisma.leaveType.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { name: 'asc' } }),
    prisma.leaveRequest.findMany({ where: { employee: { restaurantId: user.restaurantId } },
      include: { employee: true, leaveType: true }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 100 }),
    prisma.leaveBalance.findMany({ where: { year, employee: { restaurantId: user.restaurantId } },
      include: { employee: true, leaveType: true }, orderBy: [{ employee: { firstName: 'asc' } }] }),
    prisma.holiday.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { date: 'asc' } }),
  ]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Leave management</h1>
      <p className="mb-5 text-sm text-neutral-500">Types, requests, approval, balances ({year}), holidays and weekly offs.</p>
      <Flash searchParams={sp} />
      {canManage && (
        <div className="mb-8 grid gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">New leave request</h2>
            <form action={leaveRequestCreate} className="space-y-2">
              <label className={lbl}>Employee<select required name="employeeId" className={inp}>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select></label>
              <label className={lbl}>Leave type<select required name="leaveTypeId" className={inp}>
                {types.filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.name} ({Number(t.daysPerYear)}d/yr{t.isPaid ? ', paid' : ', unpaid'})</option>)}</select></label>
              <label className={lbl}>Start<input required type="date" name="startDate" className={inp} /></label>
              <label className={lbl}>End<input required type="date" name="endDate" className={inp} /></label>
              <label className={lbl}>Reason<input name="reason" className={inp} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Submit request</button>
            </form>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Leave types</h2>
            <ul className="mb-4 space-y-1 text-sm">{types.map((t) => (
              <li key={t.id}>{t.name}: {Number(t.daysPerYear)} days/yr · {t.isPaid ? 'paid' : 'unpaid'}{t.isActive ? '' : ' · inactive'}</li>))}</ul>
            <form action={leaveTypeSave} className="space-y-2">
              <label className={lbl}>Name<input required name="name" className={inp} /></label>
              <label className={lbl}>Days per year<input required type="number" step="0.5" min="0" name="daysPerYear" className={inp} /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPaid" defaultChecked /> Paid</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add type</button>
            </form>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Holidays</h2>
            <ul className="mb-4 space-y-1 text-sm">{holidays.map((h) => (
              <li key={h.id}>{h.date.toISOString().slice(0, 10)} — {h.name}</li>))}
              {holidays.length === 0 && <li className="text-neutral-500">No holidays configured.</li>}</ul>
            <form action={holidaySave} className="space-y-2">
              <label className={lbl}>Name<input required name="name" className={inp} /></label>
              <label className={lbl}>Date<input required type="date" name="date" className={inp} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add holiday</button>
            </form>
            <p className="mt-4 text-xs text-neutral-500">Weekly off days are set per employee (Employees → Edit). Leave day counts exclude weekly offs and holidays.</p>
          </section>
        </div>
      )}
      <section className="mb-6 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <h2 className="border-b px-3 py-2 font-semibold">Requests &amp; history</h2>
        <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50">
          {['Employee', 'Type', 'From', 'To', 'Days', 'Status', 'Reason', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{requests.map((r) => <tr key={r.id} className="border-b last:border-0">
            <td className="px-3 py-2">{r.employee.firstName} {r.employee.lastName}</td>
            <td className="px-3 py-2">{r.leaveType.name}</td>
            <td className="px-3 py-2">{r.startDate.toISOString().slice(0, 10)}</td>
            <td className="px-3 py-2">{r.endDate.toISOString().slice(0, 10)}</td>
            <td className="px-3 py-2">{Number(r.days)}</td><td className="px-3 py-2">{r.status}</td>
            <td className="px-3 py-2">{r.reason ?? '—'}</td>
            <td className="px-3 py-2">{canManage && r.status === 'PENDING' && (
              <form action={leaveDecide} className="flex gap-2"><input type="hidden" name="id" value={r.id} />
                <button name="approve" value="1" className="rounded bg-neutral-900 px-3 py-1 text-white">Approve</button>
                <button name="approve" value="0" className="rounded border border-neutral-300 px-3 py-1">Reject</button></form>)}
              {canManage && ['PENDING', 'APPROVED'].includes(r.status) && (
                <form action={leaveCancel} className="mt-1"><input type="hidden" name="id" value={r.id} />
                  <button className="text-red-700 underline">Cancel</button></form>)}</td></tr>)}
            {requests.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-neutral-500">No leave requests yet.</td></tr>}
          </tbody></table>
      </section>
      <section className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <h2 className="border-b px-3 py-2 font-semibold">Balances {year}</h2>
        <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50">
          {['Employee', 'Type', 'Entitled', 'Used', 'Remaining'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{balances.map((b) => { const bal = leaveBalance(Number(b.entitled), Number(b.used)); return (
            <tr key={b.id} className="border-b last:border-0">
              <td className="px-3 py-2">{b.employee.firstName} {b.employee.lastName}</td>
              <td className="px-3 py-2">{b.leaveType.name}</td><td className="px-3 py-2">{bal.entitled}</td>
              <td className="px-3 py-2">{bal.used}</td><td className="px-3 py-2 font-medium">{bal.remaining}</td></tr>); })}
            {balances.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-neutral-500">No balances yet — created when employees/types are saved.</td></tr>}
          </tbody></table>
      </section>
    </div>
  );
}
