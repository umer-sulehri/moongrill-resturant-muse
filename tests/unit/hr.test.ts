import { describe, expect, it } from 'vitest';
import { assertPayrollMutable, calculateAttendance, calculatePayroll, leaveBalance, leaveDays, shiftMinutes } from '@/lib/hr';

const d = (s: string) => new Date(s);
describe('Phase 8 HR calculations', () => {
  it('shift minutes incl overnight', () => {
    expect(shiftMinutes('09:00', '17:00', 30)).toBe(450);
    expect(shiftMinutes('16:00', '00:00', 30)).toBe(450);
  });
  it('late, early, worked and overtime', () => {
    const shift = { startTime: '09:00', endTime: '17:00', breakMinutes: 30, graceMinutes: 10 };
    const late = calculateAttendance({ date: d('2026-12-14T00:00:00Z'), shift,
      checkIn: d('2026-12-14T09:25:00Z'), checkOut: d('2026-12-14T16:30:00Z') });
    expect(late.lateMinutes).toBe(15); expect(late.earlyMinutes).toBe(30);
    expect(late.workedMinutes).toBe(395); expect(late.status).toBe('LATE');
    const ot = calculateAttendance({ date: d('2026-12-14T00:00:00Z'), shift,
      checkIn: d('2026-12-14T09:00:00Z'), checkOut: d('2026-12-14T19:00:00Z') });
    expect(ot.workedMinutes).toBe(570); expect(ot.overtimeMinutes).toBe(120); expect(ot.status).toBe('PRESENT');
    expect(calculateAttendance({ date: d('2026-12-14T00:00:00Z'), shift }).status).toBe('ABSENT');
    const half = calculateAttendance({ date: d('2026-12-14T00:00:00Z'), shift,
      checkIn: d('2026-12-14T09:00:00Z'), checkOut: d('2026-12-14T12:00:00Z') });
    expect(half.status).toBe('HALF_DAY');
  });
  it('leave days exclude weekly offs and holidays; balance', () => {
    // 2026-12-13 is Sunday; Mon 14 – Fri 18 = 5 working days
    expect(leaveDays(d('2026-12-13T00:00:00Z'), d('2026-12-18T00:00:00Z'), [0])).toBe(5);
    expect(leaveDays(d('2026-12-14T00:00:00Z'), d('2026-12-18T00:00:00Z'), [0], ['2026-12-16'])).toBe(4);
    expect(leaveBalance(14, 5)).toEqual({ entitled: 14, used: 5, remaining: 9 });
  });
  it('payroll net calculation', () => {
    const c = calculatePayroll({ basicSalary: 60000, allowances: 5000, overtimeHours: 4,
      overtimeRatePerHour: 500, bonuses: 2000, advances: 10000, deductions: 1000,
      unpaidLeaveDays: 1, absentDays: 1, periodDays: 30 });
    expect(c.dailyRate).toBe(2000); expect(c.overtimePay).toBe(2000);
    expect(c.unpaidLeaveDeduction).toBe(4000); expect(c.gross).toBe(69000);
    expect(c.netPayable).toBe(54000);
  });
  it('paid/approved payroll immutability guard', () => {
    expect(() => assertPayrollMutable('PAID')).toThrow(/immutable/);
    expect(() => assertPayrollMutable('APPROVED')).toThrow(/cannot be edited/);
    expect(() => assertPayrollMutable('DRAFT')).not.toThrow();
  });
});
