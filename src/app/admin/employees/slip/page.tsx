import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';

export default async function SalarySlipPage({ searchParams }: { searchParams: Promise<{ line?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees/payroll');
  if (!hasPermission(user, 'payroll.view')) return <p>Payroll is restricted.</p>;
  const { line: lineId } = await searchParams;
  if (!lineId) return <p>Missing salary line.</p>;
  const line = await prisma.payrollLine.findUnique({ where: { id: lineId },
    include: { employee: { include: { department: true } }, payrollRun: true } });
  if (!line || line.employee.restaurantId !== user.restaurantId) return <p>Salary slip not found.</p>;
  const rows: [string, string][] = [
    ['Basic salary', formatPrice(line.basicSalary)],
    ['Allowances', formatPrice(line.allowances)],
    [`Overtime (${Number(line.overtimeHours)}h)`, formatPrice(line.overtimePay)],
    ['Bonuses', formatPrice(line.bonuses)],
    ['Salary advances recovered', `− ${formatPrice(line.advances)}`],
    ['Deductions', `− ${formatPrice(line.deductions)}`],
    [`Unpaid leave ${Number(line.unpaidLeaveDays)}d + absent ${line.absentDays}d`, `− ${formatPrice(line.unpaidLeaveDeduction)}`],
  ];
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-neutral-300 bg-white p-8 print:border-0">
      <h1 className="text-2xl font-semibold">Moon Grill — Salary Slip</h1>
      <p className="mt-1 text-sm text-neutral-500">
        {line.payrollRun.periodStart.toISOString().slice(0, 10)} → {line.payrollRun.periodEnd.toISOString().slice(0, 10)} · {line.status}
      </p>
      <dl className="mt-6 space-y-1 text-sm">
        <div className="flex justify-between"><dt>Employee</dt><dd className="font-medium">{line.employee.firstName} {line.employee.lastName} ({line.employee.employeeCode})</dd></div>
        <div className="flex justify-between"><dt>Designation</dt><dd>{line.employee.designation}</dd></div>
        <div className="flex justify-between"><dt>Department</dt><dd>{line.employee.department?.name ?? '—'}</dd></div>
      </dl>
      <table className="mt-6 w-full text-sm"><tbody>
        {rows.map(([k, v]) => <tr key={k} className="border-b"><td className="py-2">{k}</td><td className="py-2 text-right">{v}</td></tr>)}
        <tr className="font-semibold"><td className="py-3">Net payable</td><td className="py-3 text-right">{formatPrice(line.netPayable)}</td></tr>
      </tbody></table>
      {line.paidAt && <p className="mt-4 text-sm text-neutral-600">Paid {line.paidAt.toISOString().slice(0, 10)} via {line.paymentMethod}{line.paymentReference ? ` · ref ${line.paymentReference}` : ''}</p>}
      <p className="mt-6 text-xs text-neutral-500 print:hidden">Use your browser&apos;s Print (Ctrl/Cmd+P) to print or save this slip as PDF.</p>
    </div>
  );
}
