import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { advanceCreate, payrollApprove, payrollGenerate, payrollLineAdjust, payrollLinePay } from '@/app/admin/hr-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees/payroll');
  if (!hasPermission(user, 'payroll.view')) return <p>Payroll is restricted. Your role does not include <code>payroll.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'payroll.manage');
  const [employees, runs, advances] = await Promise.all([
    prisma.employee.findMany({ where: { restaurantId: user.restaurantId, status: { in: ['ACTIVE', 'ON_LEAVE'] } }, orderBy: { firstName: 'asc' } }),
    prisma.payrollRun.findMany({ where: { restaurantId: user.restaurantId },
      include: { lines: { include: { employee: true }, orderBy: { employee: { firstName: 'asc' } } } },
      orderBy: { periodStart: 'desc' }, take: 12 }),
    prisma.salaryAdvance.findMany({ where: { recoveredInPayrollLineId: null, employee: { restaurantId: user.restaurantId } },
      include: { employee: true }, orderBy: { date: 'desc' }, take: 20 }),
  ]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Payroll</h1>
      <p className="mb-5 text-sm text-neutral-500">Basic + allowances + overtime + bonuses − advances − deductions − unpaid leave/absent. Paid payroll is immutable.</p>
      <Flash searchParams={sp} />
      {canManage && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Generate payroll</h2>
            <form action={payrollGenerate} className="grid grid-cols-2 gap-2">
              <label className={lbl}>Period start<input required type="date" name="periodStart" className={inp} /></label>
              <label className={lbl}>Period end<input required type="date" name="periodEnd" className={inp} /></label>
              <button className="col-span-2 rounded bg-neutral-900 px-4 py-2 text-sm text-white">Generate from attendance, leave &amp; advances</button>
            </form>
            <p className="mt-2 text-xs text-neutral-500">Overtime from attendance, unpaid-leave/absent deductions at daily basic rate, unrecovered advances recovered automatically.</p>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Record salary advance</h2>
            <form action={advanceCreate} className="grid grid-cols-2 gap-2">
              <label className={lbl}>Employee<select required name="employeeId" className={inp}>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select></label>
              <label className={lbl}>Amount<input required type="number" step="0.01" min="0.01" name="amount" className={inp} /></label>
              <label className={lbl}>Date<input required type="date" name="date" className={inp} /></label>
              <label className={lbl}>Notes<input name="notes" className={inp} /></label>
              <button className="col-span-2 rounded bg-neutral-900 px-4 py-2 text-sm text-white">Record advance</button>
            </form>
            {advances.length > 0 && <ul className="mt-3 space-y-1 text-sm">{advances.map((a) => (
              <li key={a.id}>Unrecovered: {a.employee.firstName} {a.employee.lastName} — {formatPrice(a.amount)} ({a.date.toISOString().slice(0, 10)})</li>))}</ul>}
          </section>
        </div>
      )}
      {runs.length === 0 && <p className="rounded-lg border border-neutral-200 bg-white px-4 py-8 text-center text-neutral-500">No payroll runs yet. Generate the first period above.</p>}
      {runs.map((run) => {
        const total = run.lines.reduce((s, l) => s + Number(l.netPayable), 0);
        return (
          <section key={run.id} className="mb-8 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-2">
              <h2 className="font-semibold">{run.periodStart.toISOString().slice(0, 10)} → {run.periodEnd.toISOString().slice(0, 10)}
                <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs">{run.status}</span>
                <span className="ml-2 text-sm font-normal text-neutral-500">Total net {formatPrice(total)}</span></h2>
              {canManage && run.status === 'DRAFT' && (
                <form action={payrollApprove}><input type="hidden" name="id" value={run.id} />
                  <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Approve payroll</button></form>)}
            </div>
            <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50">
              {['Employee', 'Basic', 'Allow.', 'OT', 'Bonus', 'Advances', 'Deduct.', 'Unpaid/absent', 'Net payable', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>{run.lines.map((l) => <tr key={l.id} className="border-b last:border-0 align-top">
                <td className="px-3 py-2 font-medium">{l.employee.firstName} {l.employee.lastName}
                  <span className="block text-xs font-normal text-neutral-500">{l.employee.designation}</span></td>
                <td className="px-3 py-2">{formatPrice(l.basicSalary)}</td>
                <td className="px-3 py-2">{formatPrice(l.allowances)}</td>
                <td className="px-3 py-2">{Number(l.overtimeHours)}h · {formatPrice(l.overtimePay)}</td>
                <td className="px-3 py-2">{formatPrice(l.bonuses)}</td>
                <td className="px-3 py-2">{formatPrice(l.advances)}</td>
                <td className="px-3 py-2">{formatPrice(l.deductions)}</td>
                <td className="px-3 py-2">{Number(l.unpaidLeaveDays)}d + {l.absentDays} absent · {formatPrice(l.unpaidLeaveDeduction)}</td>
                <td className="px-3 py-2 font-semibold">{formatPrice(l.netPayable)}</td>
                <td className="px-3 py-2">{l.status}{l.paidAt ? <span className="block text-xs text-neutral-500">{l.paymentMethod} {l.paidAt.toISOString().slice(0, 10)}</span> : null}</td>
                <td className="px-3 py-2">
                  <Link className="underline" href={`/admin/employees/slip?line=${l.id}`}>Salary slip</Link>
                  {canManage && run.status === 'DRAFT' && (
                    <form action={payrollLineAdjust} className="mt-2 flex gap-1">
                      <input type="hidden" name="id" value={l.id} />
                      <input name="bonuses" type="number" step="0.01" min="0" defaultValue={Number(l.bonuses)} title="Bonuses" className="w-24 rounded border border-neutral-300 px-1 py-1 text-xs" />
                      <input name="deductions" type="number" step="0.01" min="0" defaultValue={Number(l.deductions)} title="Deductions" className="w-24 rounded border border-neutral-300 px-1 py-1 text-xs" />
                      <button className="rounded border border-neutral-300 px-2 py-1 text-xs">Adjust</button>
                    </form>)}
                  {canManage && run.status !== 'DRAFT' && l.status !== 'PAID' && (
                    <form action={payrollLinePay} className="mt-2 flex gap-1">
                      <input type="hidden" name="id" value={l.id} />
                      <select name="paymentMethod" className="rounded border border-neutral-300 px-1 py-1 text-xs">
                        {['Cash', 'Bank transfer', 'Cheque'].map((m) => <option key={m}>{m}</option>)}</select>
                      <input name="paymentReference" placeholder="Ref" className="w-24 rounded border border-neutral-300 px-1 py-1 text-xs" />
                      <button className="rounded bg-neutral-900 px-2 py-1 text-xs text-white">Mark paid</button>
                    </form>)}
                </td></tr>)}
                {run.lines.length === 0 && <tr><td colSpan={11} className="px-3 py-6 text-center text-neutral-500">No active employees in this run.</td></tr>}
              </tbody></table>
          </section>
        );
      })}
    </div>
  );
}
