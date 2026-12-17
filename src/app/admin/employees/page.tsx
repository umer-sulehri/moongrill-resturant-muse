import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { departmentDelete, departmentSave, employeeSave } from '@/app/admin/hr-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { canSeeRestricted, listEmployees, redactEmployee } from '@/server/hr';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const STATUSES = ['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED', 'RESIGNED'];

export default async function EmployeesPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; q?: string; departmentId?: string; status?: string; page?: string; edit?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees');
  if (!hasPermission(user, 'employees.view')) return <p>Your role does not include <code>employees.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'employees.manage');
  const restricted = canSeeRestricted(user);
  const [{ items, total, page }, departments, users] = await Promise.all([
    listEmployees(user.restaurantId, { q: sp.q, departmentId: sp.departmentId, status: sp.status, page: Number(sp.page) || 1 }),
    prisma.department.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { name: 'asc' }, include: { _count: { select: { employees: true } } } }),
    prisma.user.findMany({ where: { restaurantId: user.restaurantId }, select: { id: true, email: true }, orderBy: { email: 'asc' } }),
  ]);
  const editing = sp.edit ? items.find((e) => e.id === sp.edit) : undefined;
  const rows = items.map((e) => redactEmployee({ ...e } as unknown as Record<string, unknown>, user));
  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Employees &amp; HR</h1>
          <p className="text-sm text-neutral-500">{total} employees{restricted ? '' : ' · restricted personal/payroll fields hidden for your role'}</p></div>
        <div className="flex gap-2">
          <Link href="/admin/employees/attendance" className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Attendance &amp; shifts</Link>
          <Link href="/admin/employees/leave" className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Leave</Link>
          <Link href="/admin/employees/payroll" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Payroll</Link>
        </div>
      </div>
      <Flash searchParams={sp} />
      <form className="mb-5 flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search name, code, designation" className={`${inp} max-w-xs`} />
        <select name="departmentId" defaultValue={sp.departmentId ?? ''} className={`${inp} max-w-48`}>
          <option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ''} className={`${inp} max-w-40`}>
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Filter</button>
      </form>

      <section className="mb-8 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b bg-neutral-50">{['Code', 'Name', 'Designation', 'Department', 'Status', 'Joined', ...(restricted ? ['Basic salary'] : []), ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={String(e.id)} className="border-b last:border-0">
              <td className="px-3 py-2">{String(e.employeeCode)}</td>
              <td className="px-3 py-2 font-medium">{String(e.firstName)} {String(e.lastName)}
                <span className="block text-xs font-normal text-neutral-500">{String(e.email ?? e.phone ?? '')}</span></td>
              <td className="px-3 py-2">{String(e.designation)}</td>
              <td className="px-3 py-2">{(e.department as { name?: string } | null)?.name ?? '—'}</td>
              <td className="px-3 py-2">{String(e.status)}</td>
              <td className="px-3 py-2">{new Date(e.joiningDate as string).toISOString().slice(0, 10)}</td>
              {restricted && <td className="px-3 py-2">{formatPrice(e.basicSalary as number)}</td>}
              <td className="px-3 py-2">{canManage && <Link className="underline" href={`/admin/employees?edit=${String(e.id)}`}>Edit</Link>}</td>
            </tr>))}
            {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-neutral-500">No employees match. Add the first employee below.</td></tr>}
          </tbody>
        </table>
      </section>
      <p className="mb-8 text-sm text-neutral-500">Page {page} · {total} total</p>

      {canManage && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-neutral-200 bg-white p-4 lg:col-span-2">
            <h2 className="mb-3 font-semibold">{editing ? `Edit ${editing.firstName} ${editing.lastName}` : 'Add employee'}</h2>
            <form action={employeeSave} className="grid grid-cols-2 gap-3">
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <label className={lbl}>Employee code<input required name="employeeCode" defaultValue={editing?.employeeCode} className={inp} /></label>
              <label className={lbl}>Designation<input required name="designation" defaultValue={editing?.designation} className={inp} /></label>
              <label className={lbl}>First name<input required name="firstName" defaultValue={editing?.firstName} className={inp} /></label>
              <label className={lbl}>Last name<input required name="lastName" defaultValue={editing?.lastName} className={inp} /></label>
              <label className={lbl}>Email<input type="email" name="email" defaultValue={editing?.email ?? ''} className={inp} /></label>
              <label className={lbl}>Phone<input name="phone" defaultValue={editing?.phone ?? ''} className={inp} /></label>
              <label className={lbl}>Department<select name="departmentId" defaultValue={editing?.departmentId ?? ''} className={inp}>
                <option value="">—</option>{departments.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
              <label className={lbl}>Linked user account<select name="userId" defaultValue={editing?.userId ?? ''} className={inp}>
                <option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}</select></label>
              <label className={lbl}>Joining date<input required type="date" name="joiningDate" defaultValue={editing?.joiningDate.toISOString().slice(0, 10)} className={inp} /></label>
              <label className={lbl}>Status<select name="status" defaultValue={editing?.status ?? 'ACTIVE'} className={inp}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label className={lbl}>Weekly off days (0=Sun)<input name="weeklyOffDays" defaultValue={editing?.weeklyOffDays.join(',') ?? '0'} className={inp} /></label>
              <label className={lbl}>Basic salary (PKR)<input type="number" step="0.01" min="0" name="basicSalary" defaultValue={editing ? Number(editing.basicSalary) : 0} className={inp} /></label>
              <label className={lbl}>Allowances<input type="number" step="0.01" min="0" name="allowances" defaultValue={editing ? Number(editing.allowances) : 0} className={inp} /></label>
              <label className={lbl}>Overtime rate / hour<input type="number" step="0.01" min="0" name="overtimeRatePerHour" defaultValue={editing ? Number(editing.overtimeRatePerHour) : 0} className={inp} /></label>
              <label className={`${lbl} col-span-2`}>Address (restricted)<input name="address" defaultValue={editing?.address ?? ''} className={inp} /></label>
              <label className={lbl}>Emergency contact (restricted)<input name="emergencyContactName" defaultValue={editing?.emergencyContactName ?? ''} className={inp} /></label>
              <label className={lbl}>Emergency phone<input name="emergencyContactPhone" defaultValue={editing?.emergencyContactPhone ?? ''} className={inp} /></label>
              <label className={`${lbl} col-span-2`}>Documents metadata — one per line: Name | URL
                <textarea name="documents" rows={2} className={inp} defaultValue={Array.isArray(editing?.documents) ? (editing.documents as { name: string; url?: string }[]).map((d) => `${d.name} | ${d.url ?? ''}`).join('\n') : ''} /></label>
              <button className="col-span-2 rounded bg-neutral-900 px-4 py-2 text-sm text-white">{editing ? 'Save employee' : 'Add employee'}</button>
            </form>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Departments</h2>
            <ul className="mb-4 space-y-2 text-sm">{departments.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2">
                <span>{d.name} <span className="text-neutral-500">({d._count.employees}){d.isActive ? '' : ' · inactive'}</span></span>
                <form action={departmentDelete}><input type="hidden" name="id" value={d.id} />
                  <button className="text-red-700 underline">Delete</button></form>
              </li>))}</ul>
            <form action={departmentSave} className="space-y-2">
              <label className={lbl}>New department<input required name="name" className={inp} /></label>
              <label className={lbl}>Description<input name="description" className={inp} /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add department</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
