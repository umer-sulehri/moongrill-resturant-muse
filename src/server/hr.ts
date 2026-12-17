import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { assertPayrollMutable, calculateAttendance, calculatePayroll, leaveDays, round2 } from '@/lib/hr';
import type { CurrentUser } from '@/lib/auth/session';

const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'hr', entityId, metadata } }).catch(() => {});
const dateOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const canSeeRestricted = (u: CurrentUser) => u.permissions.has('employees.manage') || u.permissions.has('payroll.view');

export async function saveDepartment(input: { id?: string; name: string; description?: string | null; isActive: boolean }, actor: CurrentUser) {
  const v = z.object({ name: z.string().min(2), description: z.string().nullable().optional(), isActive: z.boolean() }).parse(input);
  const dept = input.id
    ? await prisma.department.update({ where: { id: input.id }, data: v })
    : await prisma.department.create({ data: { ...v, restaurantId: actor.restaurantId } });
  await audit(actor.id, input.id ? 'department.update' : 'department.create', dept.id, { name: dept.name });
  return dept;
}
export async function deleteDepartment(id: string, actor: CurrentUser) {
  const used = await prisma.employee.count({ where: { departmentId: id } });
  if (used) await prisma.department.update({ where: { id }, data: { isActive: false } });
  else await prisma.department.delete({ where: { id } });
  await audit(actor.id, used ? 'department.deactivate' : 'department.delete', id);
}

const employeeSchema = z.object({
  employeeCode: z.string().min(1), firstName: z.string().min(1), lastName: z.string().min(1),
  email: z.string().email().nullable().optional(), phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(), emergencyContactName: z.string().nullable().optional(),
  emergencyContactPhone: z.string().nullable().optional(), designation: z.string().min(1),
  departmentId: z.string().nullable().optional(), userId: z.string().nullable().optional(),
  joiningDate: z.coerce.date(), status: z.enum(['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED', 'RESIGNED']),
  weeklyOffDays: z.array(z.number().int().min(0).max(6)).default([0]),
  basicSalary: z.number().min(0), allowances: z.number().min(0), overtimeRatePerHour: z.number().min(0),
  documents: z.string().nullable().optional(),
});
export async function saveEmployee(input: z.input<typeof employeeSchema> & { id?: string }, actor: CurrentUser) {
  const v = employeeSchema.parse(input);
  const docs = v.documents ? v.documents.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => { const [name, url] = l.split('|').map((x) => x.trim()); return { name, url: url ?? null }; }) : undefined;
  const data = { ...v, documents: docs, joiningDate: v.joiningDate };
  const emp = input.id
    ? await prisma.employee.update({ where: { id: input.id }, data })
    : await prisma.employee.create({ data: { ...data, restaurantId: actor.restaurantId } });
  // Ensure current-year balances for all active leave types.
  const types = await prisma.leaveType.findMany({ where: { restaurantId: actor.restaurantId, isActive: true } });
  for (const t of types) await prisma.leaveBalance.upsert({
    where: { employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: t.id, year: new Date().getUTCFullYear() } },
    update: {}, create: { employeeId: emp.id, leaveTypeId: t.id, year: new Date().getUTCFullYear(), entitled: t.daysPerYear } });
  await audit(actor.id, input.id ? 'employee.update' : 'employee.create', emp.id, { code: emp.employeeCode });
  return emp;
}
export async function listEmployees(restaurantId: string, opts: { q?: string; departmentId?: string; status?: string; page?: number }) {
  const page = Math.max(1, opts.page ?? 1), pageSize = 20;
  const where = { restaurantId, ...(opts.departmentId ? { departmentId: opts.departmentId } : {}),
    ...(opts.status ? { status: opts.status as never } : {}),
    ...(opts.q ? { OR: [{ firstName: { contains: opts.q, mode: 'insensitive' as const } },
      { lastName: { contains: opts.q, mode: 'insensitive' as const } },
      { employeeCode: { contains: opts.q, mode: 'insensitive' as const } },
      { designation: { contains: opts.q, mode: 'insensitive' as const } }] } : {}) };
  const [items, total] = await Promise.all([
    prisma.employee.findMany({ where, include: { department: true, user: { select: { email: true } } },
      orderBy: [{ status: 'asc' }, { firstName: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.employee.count({ where })]);
  return { items, total, page, pageSize };
}
/** Strip restricted personal/payroll fields unless viewer is authorised. */
export function redactEmployee<T extends Record<string, unknown>>(e: T, viewer: CurrentUser): T {
  if (canSeeRestricted(viewer)) return e;
  return { ...e, address: null, emergencyContactName: null, emergencyContactPhone: null,
    basicSalary: null, allowances: null, overtimeRatePerHour: null, documents: null };
}

export async function saveShift(input: { id?: string; name: string; startTime: string; endTime: string; breakMinutes: number; graceMinutes: number; isActive: boolean }, actor: CurrentUser) {
  const v = z.object({ name: z.string().min(2), startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/), breakMinutes: z.number().int().min(0).max(480),
    graceMinutes: z.number().int().min(0).max(120), isActive: z.boolean() }).parse(input);
  const shift = input.id ? await prisma.shift.update({ where: { id: input.id }, data: v })
    : await prisma.shift.create({ data: { ...v, restaurantId: actor.restaurantId } });
  await audit(actor.id, input.id ? 'shift.update' : 'shift.create', shift.id);
  return shift;
}
export async function assignShift(input: { employeeId: string; shiftId: string; effectiveFrom: Date }, actor: CurrentUser) {
  const a = await prisma.shiftAssignment.create({ data: input });
  await audit(actor.id, 'shift.assign', input.employeeId, { shiftId: input.shiftId });
  return a;
}
async function shiftFor(employeeId: string, date: Date) {
  const a = await prisma.shiftAssignment.findFirst({
    where: { employeeId, effectiveFrom: { lte: date }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }] },
    include: { shift: true }, orderBy: { effectiveFrom: 'desc' } });
  return a?.shift ?? null;
}

export async function recordAttendance(input: {
  employeeId: string; date: Date; checkIn?: Date | null; checkOut?: Date | null;
  breakMinutes?: number; status?: string; source: 'CHECK_IN' | 'MANUAL'; notes?: string | null;
}, actor: CurrentUser) {
  if (input.source === 'MANUAL' && !input.notes?.trim()) throw new Error('Manual attendance entry requires a reason.');
  if (input.checkIn && input.checkOut && input.checkOut <= input.checkIn) throw new Error('Check-out must be after check-in.');
  const date = dateOnly(input.date);
  const emp = await prisma.employee.findUniqueOrThrow({ where: { id: input.employeeId } });
  const shift = await shiftFor(emp.id, date);
  const holiday = await prisma.holiday.findFirst({ where: { restaurantId: emp.restaurantId, date } });
  const calc = calculateAttendance({ date, checkIn: input.checkIn, checkOut: input.checkOut, breakMinutes: input.breakMinutes, shift });
  const status = (input.status as never) ?? (holiday && !input.checkIn ? 'HOLIDAY'
    : emp.weeklyOffDays.includes(date.getUTCDay()) && !input.checkIn ? 'WEEKLY_OFF' : calc.status);
  const data = { employeeId: emp.id, date, checkIn: input.checkIn ?? null, checkOut: input.checkOut ?? null,
    breakMinutes: input.breakMinutes ?? shift?.breakMinutes ?? 0, status, source: input.source,
    lateMinutes: calc.lateMinutes, earlyMinutes: calc.earlyMinutes, workedMinutes: calc.workedMinutes,
    overtimeMinutes: calc.overtimeMinutes, notes: input.notes ?? null };
  const row = await prisma.attendance.upsert({ where: { employeeId_date: { employeeId: emp.id, date } },
    update: data, create: data });
  await audit(actor.id, 'attendance.record', row.id, { employee: emp.employeeCode, status });
  return row;
}
export async function checkInOut(employeeId: string, kind: 'in' | 'out', actor: CurrentUser) {
  const now = new Date(); const date = dateOnly(now);
  const existing = await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId, date } } });
  if (kind === 'in') {
    if (existing?.checkIn) throw new Error('Already checked in today.');
    return recordAttendance({ employeeId, date, checkIn: now, checkOut: existing?.checkOut, source: 'CHECK_IN' }, actor);
  }
  if (!existing?.checkIn) throw new Error('No check-in recorded today.');
  if (existing.checkOut) throw new Error('Already checked out today.');
  return recordAttendance({ employeeId, date, checkIn: existing.checkIn, checkOut: now, source: 'CHECK_IN' }, actor);
}
export async function requestCorrection(input: { attendanceId: string; reason: string; proposedCheckIn?: Date | null; proposedCheckOut?: Date | null }, actor: CurrentUser) {
  if (!input.reason.trim()) throw new Error('Correction reason is required.');
  const c = await prisma.attendanceCorrection.create({ data: { ...input, requestedById: actor.id } });
  await audit(actor.id, 'attendance.correction.request', input.attendanceId);
  return c;
}
export async function decideCorrection(id: string, approve: boolean, actor: CurrentUser) {
  const c = await prisma.attendanceCorrection.findUniqueOrThrow({ where: { id }, include: { attendance: true } });
  if (c.status !== 'PENDING') throw new Error('Correction already decided.');
  await prisma.$transaction(async (tx) => {
    await tx.attendanceCorrection.update({ where: { id },
      data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: actor.id, decidedAt: new Date() } });
    if (approve) {
      const a = c.attendance;
      const checkIn = c.proposedCheckIn ?? a.checkIn, checkOut = c.proposedCheckOut ?? a.checkOut;
      const shift = await shiftFor(a.employeeId, a.date);
      const calc = calculateAttendance({ date: a.date, checkIn, checkOut, breakMinutes: a.breakMinutes, shift });
      await tx.attendance.update({ where: { id: a.id }, data: { checkIn, checkOut, status: calc.status,
        lateMinutes: calc.lateMinutes, earlyMinutes: calc.earlyMinutes,
        workedMinutes: calc.workedMinutes, overtimeMinutes: calc.overtimeMinutes } });
    }
  });
  await audit(actor.id, approve ? 'attendance.correction.approve' : 'attendance.correction.reject', c.attendanceId);
}
export async function attendanceReport(restaurantId: string, from: Date, to: Date) {
  const rows = await prisma.attendance.findMany({
    where: { employee: { restaurantId }, date: { gte: dateOnly(from), lte: dateOnly(to) } },
    include: { employee: { select: { firstName: true, lastName: true, employeeCode: true } } },
    orderBy: [{ date: 'desc' }] });
  const byEmployee = new Map<string, { name: string; present: number; late: number; absent: number; workedMinutes: number; overtimeMinutes: number }>();
  for (const r of rows) {
    const k = r.employee.employeeCode;
    const cur = byEmployee.get(k) ?? { name: `${r.employee.firstName} ${r.employee.lastName}`, present: 0, late: 0, absent: 0, workedMinutes: 0, overtimeMinutes: 0 };
    if (['PRESENT', 'HALF_DAY'].includes(r.status)) cur.present += 1;
    if (r.status === 'LATE') { cur.present += 1; cur.late += 1; }
    if (r.status === 'ABSENT') cur.absent += 1;
    cur.workedMinutes += r.workedMinutes; cur.overtimeMinutes += r.overtimeMinutes;
    byEmployee.set(k, cur);
  }
  return { rows, summary: [...byEmployee.entries()].map(([code, v]) => ({ code, ...v })) };
}

// Leave
export async function saveLeaveType(input: { id?: string; name: string; daysPerYear: number; isPaid: boolean; isActive: boolean }, actor: CurrentUser) {
  const v = z.object({ name: z.string().min(2), daysPerYear: z.number().min(0).max(366), isPaid: z.boolean(), isActive: z.boolean() }).parse(input);
  const t = input.id ? await prisma.leaveType.update({ where: { id: input.id }, data: v })
    : await prisma.leaveType.create({ data: { ...v, restaurantId: actor.restaurantId } });
  await audit(actor.id, input.id ? 'leave_type.update' : 'leave_type.create', t.id);
  return t;
}
export async function saveHoliday(input: { name: string; date: Date }, actor: CurrentUser) {
  const h = await prisma.holiday.upsert({ where: { restaurantId_date: { restaurantId: actor.restaurantId, date: dateOnly(input.date) } },
    update: { name: input.name }, create: { name: input.name, date: dateOnly(input.date), restaurantId: actor.restaurantId } });
  await audit(actor.id, 'holiday.save', h.id, { name: h.name });
  return h;
}
export async function requestLeave(input: { employeeId: string; leaveTypeId: string; startDate: Date; endDate: Date; reason?: string | null }, actor: CurrentUser) {
  const emp = await prisma.employee.findUniqueOrThrow({ where: { id: input.employeeId } });
  const holidays = await prisma.holiday.findMany({ where: { restaurantId: emp.restaurantId,
    date: { gte: dateOnly(input.startDate), lte: dateOnly(input.endDate) } } });
  const days = leaveDays(input.startDate, input.endDate, emp.weeklyOffDays,
    holidays.map((h) => h.date.toISOString().slice(0, 10)));
  if (days <= 0) throw new Error('Selected dates contain no working days (weekly off / holiday).');
  const overlap = await prisma.leaveRequest.findFirst({ where: { employeeId: emp.id, status: { in: ['PENDING', 'APPROVED'] },
    startDate: { lte: dateOnly(input.endDate) }, endDate: { gte: dateOnly(input.startDate) } } });
  if (overlap) throw new Error('Overlapping leave request already exists.');
  const req = await prisma.leaveRequest.create({ data: { employeeId: emp.id, leaveTypeId: input.leaveTypeId,
    startDate: dateOnly(input.startDate), endDate: dateOnly(input.endDate), days, reason: input.reason ?? null } });
  await audit(actor.id, 'leave.request', req.id, { days });
  return req;
}
export async function decideLeave(id: string, approve: boolean, actor: CurrentUser) {
  const req = await prisma.leaveRequest.findUniqueOrThrow({ where: { id }, include: { leaveType: true, employee: true } });
  if (req.status !== 'PENDING') throw new Error('Leave request already decided.');
  await prisma.$transaction(async (tx) => {
    if (approve) {
      const year = req.startDate.getUTCFullYear();
      const bal = await tx.leaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: req.employeeId, leaveTypeId: req.leaveTypeId, year } },
        update: {}, create: { employeeId: req.employeeId, leaveTypeId: req.leaveTypeId, year, entitled: req.leaveType.daysPerYear } });
      if (Number(bal.used) + Number(req.days) > Number(bal.entitled))
        throw new Error(`Insufficient leave balance: ${round2(Number(bal.entitled) - Number(bal.used))} day(s) remaining.`);
      await tx.leaveBalance.update({ where: { id: bal.id }, data: { used: { increment: req.days } } });
      // Mark attendance ON_LEAVE for each working day in range.
      for (let t = req.startDate.getTime(); t <= req.endDate.getTime(); t += 864e5) {
        const d = new Date(t);
        if (req.employee.weeklyOffDays.includes(d.getUTCDay())) continue;
        await tx.attendance.upsert({ where: { employeeId_date: { employeeId: req.employeeId, date: d } },
          update: { status: 'ON_LEAVE' }, create: { employeeId: req.employeeId, date: d, status: 'ON_LEAVE', source: 'MANUAL', notes: `Leave: ${req.leaveType.name}` } });
      }
    }
    await tx.leaveRequest.update({ where: { id },
      data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: actor.id, decidedAt: new Date() } });
  });
  await audit(actor.id, approve ? 'leave.approve' : 'leave.reject', id, { days: Number(req.days) });
}
export async function cancelLeave(id: string, actor: CurrentUser) {
  const req = await prisma.leaveRequest.findUniqueOrThrow({ where: { id } });
  if (!['PENDING', 'APPROVED'].includes(req.status)) throw new Error('Only pending/approved leave can be cancelled.');
  await prisma.$transaction(async (tx) => {
    if (req.status === 'APPROVED') {
      const year = req.startDate.getUTCFullYear();
      await tx.leaveBalance.updateMany({ where: { employeeId: req.employeeId, leaveTypeId: req.leaveTypeId, year },
        data: { used: { decrement: req.days } } });
      await tx.attendance.deleteMany({ where: { employeeId: req.employeeId, status: 'ON_LEAVE',
        date: { gte: req.startDate, lte: req.endDate } } });
    }
    await tx.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED', decidedById: actor.id, decidedAt: new Date() } });
  });
  await audit(actor.id, 'leave.cancel', id);
}

// Payroll
export async function recordAdvance(input: { employeeId: string; amount: number; date: Date; notes?: string | null }, actor: CurrentUser) {
  if (!(input.amount > 0)) throw new Error('Advance amount must be positive.');
  const a = await prisma.salaryAdvance.create({ data: input });
  await audit(actor.id, 'payroll.advance', input.employeeId, { amount: input.amount });
  return a;
}
export async function generatePayroll(periodStart: Date, periodEnd: Date, actor: CurrentUser,
  adjustments: Record<string, { bonuses?: number; deductions?: number }> = {}) {
  const start = dateOnly(periodStart), end = dateOnly(periodEnd);
  if (end < start) throw new Error('Payroll period end is before start.');
  const existing = await prisma.payrollRun.findUnique({
    where: { restaurantId_periodStart_periodEnd: { restaurantId: actor.restaurantId, periodStart: start, periodEnd: end } } });
  if (existing) { assertPayrollMutable(existing.status); throw new Error('Payroll for this period already exists (draft). Delete lines by regenerating is not allowed silently — review the existing run.'); }
  const periodDays = Math.round((end.getTime() - start.getTime()) / 864e5) + 1;
  const employees = await prisma.employee.findMany({ where: { restaurantId: actor.restaurantId, status: { in: ['ACTIVE', 'ON_LEAVE'] } } });
  const run = await prisma.$transaction(async (tx) => {
    const created = await tx.payrollRun.create({ data: { restaurantId: actor.restaurantId, periodStart: start, periodEnd: end } });
    for (const emp of employees) {
      const [attendance, unpaidLeave, advances] = await Promise.all([
        tx.attendance.findMany({ where: { employeeId: emp.id, date: { gte: start, lte: end } } }),
        tx.leaveRequest.findMany({ where: { employeeId: emp.id, status: 'APPROVED',
          leaveType: { isPaid: false }, startDate: { lte: end }, endDate: { gte: start } } }),
        tx.salaryAdvance.findMany({ where: { employeeId: emp.id, recoveredInPayrollLineId: null, date: { lte: end } } }),
      ]);
      const overtimeHours = round2(attendance.reduce((s, a) => s + a.overtimeMinutes, 0) / 60);
      const absentDays = attendance.filter((a) => a.status === 'ABSENT').length;
      const unpaidLeaveDays = unpaidLeave.reduce((s, l) => s + Number(l.days), 0);
      const advanceTotal = round2(advances.reduce((s, a) => s + Number(a.amount), 0));
      const adj = adjustments[emp.id] ?? {};
      const calc = calculatePayroll({ basicSalary: Number(emp.basicSalary), allowances: Number(emp.allowances),
        overtimeHours, overtimeRatePerHour: Number(emp.overtimeRatePerHour), bonuses: adj.bonuses ?? 0,
        advances: advanceTotal, deductions: adj.deductions ?? 0, unpaidLeaveDays, absentDays, periodDays });
      const line = await tx.payrollLine.create({ data: { payrollRunId: created.id, employeeId: emp.id,
        basicSalary: emp.basicSalary, allowances: emp.allowances, overtimeHours, overtimePay: calc.overtimePay,
        bonuses: adj.bonuses ?? 0, advances: advanceTotal, deductions: adj.deductions ?? 0,
        unpaidLeaveDays, unpaidLeaveDeduction: calc.unpaidLeaveDeduction, absentDays,
        netPayable: calc.netPayable, breakdown: { ...calc, periodDays } } });
      if (advances.length) await tx.salaryAdvance.updateMany({
        where: { id: { in: advances.map((a) => a.id) } }, data: { recoveredInPayrollLineId: line.id } });
    }
    return created;
  });
  await audit(actor.id, 'payroll.generate', run.id, { employees: employees.length });
  return run;
}
export async function adjustPayrollLine(lineId: string, input: { bonuses: number; deductions: number }, actor: CurrentUser) {
  const line = await prisma.payrollLine.findUniqueOrThrow({ where: { id: lineId }, include: { payrollRun: true } });
  assertPayrollMutable(line.payrollRun.status); assertPayrollMutable(line.status);
  const calc = calculatePayroll({ basicSalary: Number(line.basicSalary), allowances: Number(line.allowances),
    overtimeHours: Number(line.overtimeHours), overtimeRatePerHour: Number(line.overtimeHours) ? Number(line.overtimePay) / Number(line.overtimeHours) : 0,
    bonuses: input.bonuses, advances: Number(line.advances), deductions: input.deductions,
    unpaidLeaveDays: Number(line.unpaidLeaveDays), absentDays: line.absentDays,
    periodDays: (line.breakdown as { periodDays?: number } | null)?.periodDays ?? 30 });
  const updated = await prisma.payrollLine.update({ where: { id: lineId },
    data: { bonuses: input.bonuses, deductions: input.deductions, netPayable: calc.netPayable } });
  await audit(actor.id, 'payroll.line.adjust', lineId, input);
  return updated;
}
export async function approvePayroll(runId: string, actor: CurrentUser) {
  const run = await prisma.payrollRun.findUniqueOrThrow({ where: { id: runId } });
  if (run.status !== 'DRAFT') throw new Error('Only draft payroll can be approved.');
  await prisma.$transaction([
    prisma.payrollRun.update({ where: { id: runId }, data: { status: 'APPROVED', approvedById: actor.id, approvedAt: new Date() } }),
    prisma.payrollLine.updateMany({ where: { payrollRunId: runId }, data: { status: 'APPROVED' } }),
  ]);
  await audit(actor.id, 'payroll.approve', runId);
}
export async function payPayrollLine(lineId: string, input: { paymentMethod: string; paymentReference?: string | null }, actor: CurrentUser) {
  const line = await prisma.payrollLine.findUniqueOrThrow({ where: { id: lineId }, include: { payrollRun: true } });
  if (line.status === 'PAID') throw new Error('This salary is already paid.');
  if (line.payrollRun.status === 'DRAFT') throw new Error('Approve payroll before recording payment.');
  const updated = await prisma.payrollLine.update({ where: { id: lineId },
    data: { status: 'PAID', paymentMethod: input.paymentMethod, paymentReference: input.paymentReference ?? null, paidAt: new Date() } });
  const remaining = await prisma.payrollLine.count({ where: { payrollRunId: line.payrollRunId, status: { not: 'PAID' } } });
  if (remaining === 0) await prisma.payrollRun.update({ where: { id: line.payrollRunId }, data: { status: 'PAID', paidAt: new Date() } });
  await import('@/server/finance').then((m) => m.syncPayrollLine(lineId, actor.id)).catch(() => {});
  await audit(actor.id, 'payroll.line.pay', lineId, { amount: Number(line.netPayable), method: input.paymentMethod });
  return updated;
}
