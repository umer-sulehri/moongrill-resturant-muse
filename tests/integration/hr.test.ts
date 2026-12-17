import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let svc: any; let prisma: any; let actor: any; let empId: string; let leaveTypeId: string;
const stamp = Date.now().toString(36).toUpperCase();

describe.skipIf(!hasDb)('Phase 8 employees/HR (integration)', () => {
  beforeAll(async () => {
    svc = await import('@/server/hr');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId, permissions: new Set([
      'employees.view', 'employees.manage', 'attendance.view', 'attendance.manage',
      'leave.view', 'leave.manage', 'payroll.view', 'payroll.manage']) };
    const emp = await svc.saveEmployee({ employeeCode: `TST-${stamp}`, firstName: 'Test', lastName: 'Worker',
      designation: 'Waiter', joiningDate: new Date('2026-01-01'), status: 'ACTIVE', weeklyOffDays: [0],
      basicSalary: 60000, allowances: 5000, overtimeRatePerHour: 500,
      address: 'Restricted address', emergencyContactName: 'Kin' }, actor);
    empId = emp.id;
    const lt = await svc.saveLeaveType({ name: `Test Annual ${stamp}`, daysPerYear: 5, isPaid: true, isActive: true }, actor);
    leaveTypeId = lt.id;
    await svc.saveEmployee({ id: empId, employeeCode: `TST-${stamp}`, firstName: 'Test', lastName: 'Worker',
      designation: 'Waiter', joiningDate: new Date('2026-01-01'), status: 'ACTIVE', weeklyOffDays: [0],
      basicSalary: 60000, allowances: 5000, overtimeRatePerHour: 500 }, actor);
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.payrollRun.deleteMany({ where: { lines: { some: { employeeId: empId } } } });
    await prisma.employee.deleteMany({ where: { id: empId } });
    await prisma.leaveType.deleteMany({ where: { id: leaveTypeId } });
    await prisma.$disconnect();
  });

  it('restricted fields redacted without employees.manage/payroll.view', async () => {
    const emp = await prisma.employee.findUnique({ where: { id: empId } });
    const viewer = { ...actor, permissions: new Set(['employees.view']) };
    const redacted = svc.redactEmployee({ ...emp }, viewer);
    expect(redacted.address).toBeNull(); expect(redacted.basicSalary).toBeNull();
    expect(svc.redactEmployee({ ...emp }, actor).address).toBe('Restricted address');
  });

  it('attendance manual requires reason; late/overtime computed with shift', async () => {
    await expect(svc.recordAttendance({ employeeId: empId, date: new Date('2026-11-02'),
      source: 'MANUAL' }, actor)).rejects.toThrow(/reason/);
    const shift = await svc.saveShift({ name: `Test Shift ${stamp}`, startTime: '09:00', endTime: '17:00',
      breakMinutes: 30, graceMinutes: 10, isActive: true }, actor);
    await svc.assignShift({ employeeId: empId, shiftId: shift.id, effectiveFrom: new Date('2026-01-01') }, actor);
    const row = await svc.recordAttendance({ employeeId: empId, date: new Date('2026-11-02T00:00:00Z'),
      checkIn: new Date('2026-11-02T09:25:00Z'), checkOut: new Date('2026-11-02T19:00:00Z'),
      source: 'MANUAL', notes: 'Test entry' }, actor);
    expect(row.lateMinutes).toBe(15); expect(row.status).toBe('LATE'); expect(row.overtimeMinutes).toBeGreaterThan(0);
    await prisma.shift.delete({ where: { id: shift.id } }).catch(() => {});
  });

  it('leave approval deducts balance, marks attendance, over-balance rejected', async () => {
    const req = await svc.requestLeave({ employeeId: empId, leaveTypeId,
      startDate: new Date('2026-11-09T00:00:00Z'), endDate: new Date('2026-11-10T00:00:00Z'), reason: 'Test' }, actor);
    expect(Number(req.days)).toBe(2);
    await svc.decideLeave(req.id, true, actor);
    const bal = await prisma.leaveBalance.findFirst({ where: { employeeId: empId, leaveTypeId } });
    expect(Number(bal.used)).toBe(2);
    const att = await prisma.attendance.findFirst({ where: { employeeId: empId, status: 'ON_LEAVE' } });
    expect(att).toBeTruthy();
    const big = await svc.requestLeave({ employeeId: empId, leaveTypeId,
      startDate: new Date('2026-11-16T00:00:00Z'), endDate: new Date('2026-11-20T00:00:00Z') }, actor);
    await expect(svc.decideLeave(big.id, true, actor)).rejects.toThrow(/Insufficient/);
    await svc.cancelLeave(big.id, actor);
  });

  it('payroll generate → approve → pay; paid immutable; advance recovered', async () => {
    await svc.recordAdvance({ employeeId: empId, amount: 10000, date: new Date('2026-11-05') }, actor);
    const run = await svc.generatePayroll(new Date('2026-11-01'), new Date('2026-11-30'), actor);
    const line = await prisma.payrollLine.findFirst({ where: { payrollRunId: run.id, employeeId: empId } });
    expect(line).toBeTruthy();
    expect(Number(line.advances)).toBe(10000);
    expect(Number(line.netPayable)).toBeLessThan(65000);
    const adjusted = await svc.adjustPayrollLine(line.id, { bonuses: 2000, deductions: 0 }, actor);
    expect(Number(adjusted.netPayable)).toBe(Number(line.netPayable) + 2000);
    await expect(svc.payPayrollLine(line.id, { paymentMethod: 'Cash' }, actor)).rejects.toThrow(/Approve/);
    await svc.approvePayroll(run.id, actor);
    await expect(svc.adjustPayrollLine(line.id, { bonuses: 0, deductions: 0 }, actor)).rejects.toThrow(/cannot be edited/);
    const paid = await svc.payPayrollLine(line.id, { paymentMethod: 'Bank transfer', paymentReference: 'TST-1' }, actor);
    expect(paid.status).toBe('PAID');
    await expect(svc.payPayrollLine(line.id, { paymentMethod: 'Cash' }, actor)).rejects.toThrow(/already paid/);
    await expect(svc.generatePayroll(new Date('2026-11-01'), new Date('2026-11-30'), actor)).rejects.toThrow();
    const adv = await prisma.salaryAdvance.findFirst({ where: { employeeId: empId } });
    expect(adv.recoveredInPayrollLineId).toBe(line.id);
  });
});
