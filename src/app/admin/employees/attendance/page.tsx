import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { attendanceCheck, attendanceManual, correctionDecide, correctionRequest, shiftAssign, shiftSave } from '@/app/admin/hr-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { attendanceReport } from '@/server/hr';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const hm = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

export default async function AttendancePage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; from?: string; to?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees/attendance');
  if (!hasPermission(user, 'attendance.view')) return <p>Your role does not include <code>attendance.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'attendance.manage');
  const to = sp.to ? new Date(sp.to) : new Date();
  const from = sp.from ? new Date(sp.from) : new Date(to.getTime() - 30 * 864e5);
  const [employees, shifts, report, corrections] = await Promise.all([
    prisma.employee.findMany({ where: { restaurantId: user.restaurantId, status: { in: ['ACTIVE', 'ON_LEAVE'] } }, orderBy: { firstName: 'asc' } }),
    prisma.shift.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { name: 'asc' } }),
    attendanceReport(user.restaurantId, from, to),
    prisma.attendanceCorrection.findMany({ where: { status: 'PENDING' },
      include: { attendance: { include: { employee: true } } }, orderBy: { createdAt: 'desc' } }),
  ]);
  const empOptions = employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Attendance &amp; shifts</h1>
      <p className="mb-5 text-sm text-neutral-500">Check-in/out, manual entry with reason, corrections with approval, shift assignment.</p>
      <Flash searchParams={sp} />
      {canManage && (
        <div className="mb-8 grid gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Check in / out (today)</h2>
            <form action={attendanceCheck} className="space-y-2">
              <label className={lbl}>Employee<select required name="employeeId" className={inp}>{empOptions}</select></label>
              <div className="flex gap-2">
                <button name="kind" value="in" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Check in</button>
                <button name="kind" value="out" className="rounded border border-neutral-300 px-4 py-2 text-sm">Check out</button>
              </div>
            </form>
            <h2 className="mb-3 mt-6 font-semibold">Manual entry</h2>
            <form action={attendanceManual} className="space-y-2">
              <label className={lbl}>Employee<select required name="employeeId" className={inp}>{empOptions}</select></label>
              <label className={lbl}>Date<input required type="date" name="date" className={inp} /></label>
              <label className={lbl}>Check-in<input type="datetime-local" name="checkIn" className={inp} /></label>
              <label className={lbl}>Check-out<input type="datetime-local" name="checkOut" className={inp} /></label>
              <label className={lbl}>Break minutes<input type="number" name="breakMinutes" min="0" className={inp} /></label>
              <label className={lbl}>Status override<select name="status" className={inp}>
                <option value="">Auto (from times/shift)</option>
                {['PRESENT', 'LATE', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'WEEKLY_OFF', 'HOLIDAY'].map((s) => <option key={s}>{s}</option>)}
              </select></label>
              <label className={lbl}>Reason (required)<input required name="notes" className={inp} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save attendance</button>
            </form>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Shifts</h2>
            <ul className="mb-4 space-y-1 text-sm">{shifts.map((s) => (
              <li key={s.id}>{s.name}: {s.startTime}–{s.endTime} · break {s.breakMinutes}m · grace {s.graceMinutes}m{s.isActive ? '' : ' · inactive'}</li>))}
              {shifts.length === 0 && <li className="text-neutral-500">No shifts yet.</li>}</ul>
            <form action={shiftSave} className="space-y-2">
              <label className={lbl}>Name<input required name="name" className={inp} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className={lbl}>Start<input required type="time" name="startTime" className={inp} /></label>
                <label className={lbl}>End<input required type="time" name="endTime" className={inp} /></label>
                <label className={lbl}>Break (min)<input type="number" name="breakMinutes" defaultValue={30} className={inp} /></label>
                <label className={lbl}>Grace (min)<input type="number" name="graceMinutes" defaultValue={10} className={inp} /></label>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked /> Active</label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Add shift</button>
            </form>
            <h2 className="mb-3 mt-6 font-semibold">Assign shift</h2>
            <form action={shiftAssign} className="space-y-2">
              <label className={lbl}>Employee<select required name="employeeId" className={inp}>{empOptions}</select></label>
              <label className={lbl}>Shift<select required name="shiftId" className={inp}>
                {shifts.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className={lbl}>Effective from<input required type="date" name="effectiveFrom" className={inp} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Assign</button>
            </form>
          </section>
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 font-semibold">Pending corrections ({corrections.length})</h2>
            {corrections.map((c) => (
              <div key={c.id} className="mb-3 border-b pb-3 text-sm">
                <p className="font-medium">{c.attendance.employee.firstName} {c.attendance.employee.lastName} · {c.attendance.date.toISOString().slice(0, 10)}</p>
                <p className="text-neutral-600">{c.reason}</p>
                <p className="text-xs text-neutral-500">Proposed in {c.proposedCheckIn?.toISOString() ?? '—'} · out {c.proposedCheckOut?.toISOString() ?? '—'}</p>
                <form action={correctionDecide} className="mt-2 flex gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <button name="approve" value="1" className="rounded bg-neutral-900 px-3 py-1 text-white">Approve</button>
                  <button name="approve" value="0" className="rounded border border-neutral-300 px-3 py-1">Reject</button>
                </form>
              </div>))}
            {corrections.length === 0 && <p className="text-sm text-neutral-500">None pending.</p>}
            <h2 className="mb-3 mt-6 font-semibold">Request correction</h2>
            <form action={correctionRequest} className="space-y-2">
              <label className={lbl}>Attendance record<select required name="attendanceId" className={inp}>
                {report.rows.slice(0, 50).map((r) => <option key={r.id} value={r.id}>{r.employee.employeeCode} {r.date.toISOString().slice(0, 10)} {r.status}</option>)}
              </select></label>
              <label className={lbl}>Proposed check-in<input type="datetime-local" name="proposedCheckIn" className={inp} /></label>
              <label className={lbl}>Proposed check-out<input type="datetime-local" name="proposedCheckOut" className={inp} /></label>
              <label className={lbl}>Reason<input required name="reason" className={inp} /></label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Request</button>
            </form>
          </section>
        </div>
      )}
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <label className={lbl}>From<input type="date" name="from" defaultValue={from.toISOString().slice(0, 10)} className={inp} /></label>
        <label className={lbl}>To<input type="date" name="to" defaultValue={to.toISOString().slice(0, 10)} className={inp} /></label>
        <button className="rounded bg-neutral-900 px-4 py-1.5 text-sm text-white">Report</button>
      </form>
      <section className="mb-6 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50">
          {['Employee', 'Present', 'Late', 'Absent', 'Worked', 'Overtime'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{report.summary.map((s) => <tr key={s.code} className="border-b last:border-0">
            <td className="px-3 py-2">{s.code} {s.name}</td><td className="px-3 py-2">{s.present}</td>
            <td className="px-3 py-2">{s.late}</td><td className="px-3 py-2">{s.absent}</td>
            <td className="px-3 py-2">{hm(s.workedMinutes)}</td><td className="px-3 py-2">{hm(s.overtimeMinutes)}</td></tr>)}
            {report.summary.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-neutral-500">No attendance in this range.</td></tr>}
          </tbody></table>
      </section>
      <section className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm"><thead><tr className="border-b bg-neutral-50">
          {['Date', 'Employee', 'Status', 'In', 'Out', 'Worked', 'Late', 'Early', 'OT', 'Source'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{report.rows.slice(0, 100).map((r) => <tr key={r.id} className="border-b last:border-0">
            <td className="px-3 py-2">{r.date.toISOString().slice(0, 10)}</td>
            <td className="px-3 py-2">{r.employee.firstName} {r.employee.lastName}</td>
            <td className="px-3 py-2">{r.status}</td>
            <td className="px-3 py-2">{r.checkIn?.toISOString().slice(11, 16) ?? '—'}</td>
            <td className="px-3 py-2">{r.checkOut?.toISOString().slice(11, 16) ?? '—'}</td>
            <td className="px-3 py-2">{hm(r.workedMinutes)}</td><td className="px-3 py-2">{r.lateMinutes}m</td>
            <td className="px-3 py-2">{r.earlyMinutes}m</td><td className="px-3 py-2">{hm(r.overtimeMinutes)}</td>
            <td className="px-3 py-2">{r.source}</td></tr>)}</tbody></table>
      </section>
    </div>
  );
}
