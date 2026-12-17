'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import {
  adjustPayrollLine, approvePayroll, assignShift, cancelLeave, checkInOut, decideCorrection,
  decideLeave, deleteDepartment, generatePayroll, payPayrollLine, recordAdvance, recordAttendance,
  requestCorrection, requestLeave, saveDepartment, saveEmployee, saveHoliday, saveLeaveType, saveShift,
} from '@/server/hr';

async function requirePerm(key: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/employees');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string) => Number(fd.get(k)) || 0;
const dt = (fd: FormData, k: string) => { const v = str(fd, k); return v ? new Date(v) : null; };
async function run(path: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`${path}${path.includes('?') ? '&' : '?'}error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}saved=1`);
}

export async function departmentSave(fd: FormData) {
  const u = await requirePerm('employees.manage');
  await run('/admin/employees', () => saveDepartment({ id: str(fd, 'id') ?? undefined,
    name: str(fd, 'name') ?? '', description: str(fd, 'description'), isActive: fd.get('isActive') === 'on' }, u));
}
export async function departmentDelete(fd: FormData) {
  const u = await requirePerm('employees.manage');
  await run('/admin/employees', () => deleteDepartment(str(fd, 'id')!, u));
}
export async function employeeSave(fd: FormData) {
  const u = await requirePerm('employees.manage');
  await run('/admin/employees', () => saveEmployee({ id: str(fd, 'id') ?? undefined,
    employeeCode: str(fd, 'employeeCode') ?? '', firstName: str(fd, 'firstName') ?? '',
    lastName: str(fd, 'lastName') ?? '', email: str(fd, 'email'), phone: str(fd, 'phone'),
    address: str(fd, 'address'), emergencyContactName: str(fd, 'emergencyContactName'),
    emergencyContactPhone: str(fd, 'emergencyContactPhone'), designation: str(fd, 'designation') ?? '',
    departmentId: str(fd, 'departmentId'), userId: str(fd, 'userId'),
    joiningDate: dt(fd, 'joiningDate') ?? new Date(), status: (str(fd, 'status') ?? 'ACTIVE') as never,
    weeklyOffDays: String(fd.get('weeklyOffDays') ?? '0').split(',').map((x) => Number(x.trim())).filter((n) => n >= 0 && n <= 6),
    basicSalary: num(fd, 'basicSalary'), allowances: num(fd, 'allowances'),
    overtimeRatePerHour: num(fd, 'overtimeRatePerHour'), documents: str(fd, 'documents') }, u));
}
export async function shiftSave(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => saveShift({ id: str(fd, 'id') ?? undefined,
    name: str(fd, 'name') ?? '', startTime: str(fd, 'startTime') ?? '', endTime: str(fd, 'endTime') ?? '',
    breakMinutes: num(fd, 'breakMinutes'), graceMinutes: num(fd, 'graceMinutes'), isActive: fd.get('isActive') === 'on' }, u));
}
export async function shiftAssign(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => assignShift({ employeeId: str(fd, 'employeeId') ?? '',
    shiftId: str(fd, 'shiftId') ?? '', effectiveFrom: dt(fd, 'effectiveFrom') ?? new Date() }, u));
}
export async function attendanceCheck(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => checkInOut(str(fd, 'employeeId') ?? '', (str(fd, 'kind') ?? 'in') as 'in' | 'out', u));
}
export async function attendanceManual(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => recordAttendance({ employeeId: str(fd, 'employeeId') ?? '',
    date: dt(fd, 'date') ?? new Date(), checkIn: dt(fd, 'checkIn'), checkOut: dt(fd, 'checkOut'),
    breakMinutes: fd.get('breakMinutes') ? num(fd, 'breakMinutes') : undefined,
    status: str(fd, 'status') ?? undefined, source: 'MANUAL', notes: str(fd, 'notes') }, u));
}
export async function correctionRequest(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => requestCorrection({ attendanceId: str(fd, 'attendanceId') ?? '',
    reason: str(fd, 'reason') ?? '', proposedCheckIn: dt(fd, 'proposedCheckIn'), proposedCheckOut: dt(fd, 'proposedCheckOut') }, u));
}
export async function correctionDecide(fd: FormData) {
  const u = await requirePerm('attendance.manage');
  await run('/admin/employees/attendance', () => decideCorrection(str(fd, 'id')!, fd.get('approve') === '1', u));
}
export async function leaveTypeSave(fd: FormData) {
  const u = await requirePerm('leave.manage');
  await run('/admin/employees/leave', () => saveLeaveType({ id: str(fd, 'id') ?? undefined,
    name: str(fd, 'name') ?? '', daysPerYear: num(fd, 'daysPerYear'),
    isPaid: fd.get('isPaid') === 'on', isActive: fd.get('isActive') === 'on' }, u));
}
export async function holidaySave(fd: FormData) {
  const u = await requirePerm('leave.manage');
  await run('/admin/employees/leave', () => saveHoliday({ name: str(fd, 'name') ?? '', date: dt(fd, 'date') ?? new Date() }, u));
}
export async function leaveRequestCreate(fd: FormData) {
  const u = await requirePerm('leave.manage');
  await run('/admin/employees/leave', () => requestLeave({ employeeId: str(fd, 'employeeId') ?? '',
    leaveTypeId: str(fd, 'leaveTypeId') ?? '', startDate: dt(fd, 'startDate') ?? new Date(),
    endDate: dt(fd, 'endDate') ?? new Date(), reason: str(fd, 'reason') }, u));
}
export async function leaveDecide(fd: FormData) {
  const u = await requirePerm('leave.manage');
  await run('/admin/employees/leave', () => decideLeave(str(fd, 'id')!, fd.get('approve') === '1', u));
}
export async function leaveCancel(fd: FormData) {
  const u = await requirePerm('leave.manage');
  await run('/admin/employees/leave', () => cancelLeave(str(fd, 'id')!, u));
}
export async function advanceCreate(fd: FormData) {
  const u = await requirePerm('payroll.manage');
  await run('/admin/employees/payroll', () => recordAdvance({ employeeId: str(fd, 'employeeId') ?? '',
    amount: num(fd, 'amount'), date: dt(fd, 'date') ?? new Date(), notes: str(fd, 'notes') }, u));
}
export async function payrollGenerate(fd: FormData) {
  const u = await requirePerm('payroll.manage');
  await run('/admin/employees/payroll', () => generatePayroll(dt(fd, 'periodStart') ?? new Date(), dt(fd, 'periodEnd') ?? new Date(), u));
}
export async function payrollLineAdjust(fd: FormData) {
  const u = await requirePerm('payroll.manage');
  await run('/admin/employees/payroll', () => adjustPayrollLine(str(fd, 'id')!,
    { bonuses: num(fd, 'bonuses'), deductions: num(fd, 'deductions') }, u));
}
export async function payrollApprove(fd: FormData) {
  const u = await requirePerm('payroll.manage');
  await run('/admin/employees/payroll', () => approvePayroll(str(fd, 'id')!, u));
}
export async function payrollLinePay(fd: FormData) {
  const u = await requirePerm('payroll.manage');
  await run('/admin/employees/payroll', () => payPayrollLine(str(fd, 'id')!,
    { paymentMethod: str(fd, 'paymentMethod') ?? 'Cash', paymentReference: str(fd, 'paymentReference') }, u));
}
