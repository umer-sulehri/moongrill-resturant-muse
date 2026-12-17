// Phase 8 pure HR calculations (project.md §19) — unit-tested, no DB.
export const round2 = (n: number) => Math.round(n * 100) / 100;

export function parseTimeOnDate(date: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), h || 0, m || 0));
  return d;
}
/** Shift length minutes, handling overnight shifts. */
export function shiftMinutes(startTime: string, endTime: string, breakMinutes = 0): number {
  const base = new Date(Date.UTC(2026, 0, 1));
  let end = parseTimeOnDate(base, endTime).getTime();
  const start = parseTimeOnDate(base, startTime).getTime();
  if (end <= start) end += 864e5;
  return Math.max(0, Math.round((end - start) / 60000) - breakMinutes);
}

export interface AttendanceCalc {
  workedMinutes: number; lateMinutes: number; earlyMinutes: number;
  overtimeMinutes: number; status: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT';
}
export function calculateAttendance(input: {
  date: Date; checkIn?: Date | null; checkOut?: Date | null; breakMinutes?: number;
  shift?: { startTime: string; endTime: string; breakMinutes: number; graceMinutes: number } | null;
}): AttendanceCalc {
  if (!input.checkIn) return { workedMinutes: 0, lateMinutes: 0, earlyMinutes: 0, overtimeMinutes: 0, status: 'ABSENT' };
  const brk = input.breakMinutes ?? input.shift?.breakMinutes ?? 0;
  const worked = input.checkOut
    ? Math.max(0, Math.round((input.checkOut.getTime() - input.checkIn.getTime()) / 60000) - brk) : 0;
  let late = 0, early = 0, overtime = 0;
  if (input.shift) {
    const start = parseTimeOnDate(input.date, input.shift.startTime);
    let end = parseTimeOnDate(input.date, input.shift.endTime);
    if (end <= start) end = new Date(end.getTime() + 864e5);
    late = Math.max(0, Math.round((input.checkIn.getTime() - start.getTime()) / 60000) - input.shift.graceMinutes);
    if (input.checkOut) {
      early = Math.max(0, Math.round((end.getTime() - input.checkOut.getTime()) / 60000));
      const expected = shiftMinutes(input.shift.startTime, input.shift.endTime, input.shift.breakMinutes);
      overtime = Math.max(0, worked - expected);
    }
  }
  const expected = input.shift ? shiftMinutes(input.shift.startTime, input.shift.endTime, input.shift.breakMinutes) : 480;
  const status = input.checkOut && worked > 0 && worked < expected / 2 ? 'HALF_DAY' : late > 0 ? 'LATE' : 'PRESENT';
  return { workedMinutes: worked, lateMinutes: late, earlyMinutes: early, overtimeMinutes: overtime, status };
}

/** Inclusive day count excluding weekly-off days and holidays. */
export function leaveDays(start: Date, end: Date, weeklyOffDays: number[] = [], holidays: string[] = []): number {
  if (end < start) throw new Error('Leave end date is before start date.');
  const holidaySet = new Set(holidays);
  let days = 0;
  for (let t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
       t <= Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()); t += 864e5) {
    const d = new Date(t);
    if (weeklyOffDays.includes(d.getUTCDay())) continue;
    if (holidaySet.has(d.toISOString().slice(0, 10))) continue;
    days += 1;
  }
  return days;
}
export function leaveBalance(entitled: number, used: number) {
  return { entitled: round2(entitled), used: round2(used), remaining: round2(entitled - used) };
}

export interface PayrollCalcInput {
  basicSalary: number; allowances?: number; overtimeHours?: number; overtimeRatePerHour?: number;
  bonuses?: number; advances?: number; deductions?: number;
  unpaidLeaveDays?: number; absentDays?: number; periodDays?: number;
}
export function calculatePayroll(i: PayrollCalcInput) {
  const periodDays = i.periodDays && i.periodDays > 0 ? i.periodDays : 30;
  const dailyRate = round2(i.basicSalary / periodDays);
  const overtimePay = round2((i.overtimeHours ?? 0) * (i.overtimeRatePerHour ?? 0));
  const unpaidLeaveDeduction = round2(dailyRate * ((i.unpaidLeaveDays ?? 0) + (i.absentDays ?? 0)));
  const gross = round2(i.basicSalary + (i.allowances ?? 0) + overtimePay + (i.bonuses ?? 0));
  const totalDeductions = round2((i.advances ?? 0) + (i.deductions ?? 0) + unpaidLeaveDeduction);
  return { dailyRate, overtimePay, unpaidLeaveDeduction, gross, totalDeductions,
    netPayable: Math.max(0, round2(gross - totalDeductions)) };
}
export function assertPayrollMutable(status: string) {
  if (status === 'PAID') throw new Error('Paid payroll is immutable and cannot be recalculated or edited.');
  if (status === 'APPROVED') throw new Error('Approved payroll cannot be edited; it can only be paid.');
}
