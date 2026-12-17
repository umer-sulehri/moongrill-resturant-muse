import type { PrismaClient } from '@prisma/client';
// Phase 8 demo HR data — clearly fictional.
export async function seedPhase8(prisma: PrismaClient, restaurantId: string) {
  const deptNames = ['Management', 'Front of House', 'Kitchen', 'Inventory', 'Delivery', 'Finance', 'HR'];
  const depts = new Map<string, string>();
  for (const name of deptNames) {
    const d = await prisma.department.upsert({ where: { restaurantId_name: { restaurantId, name } },
      update: {}, create: { restaurantId, name } });
    depts.set(name, d.id);
  }
  const shifts = [
    { name: 'Morning (demo)', startTime: '09:00', endTime: '17:00' },
    { name: 'Evening (demo)', startTime: '16:00', endTime: '00:00' },
  ];
  const shiftIds: string[] = [];
  for (const s of shifts) {
    const sh = await prisma.shift.upsert({ where: { restaurantId_name: { restaurantId, name: s.name } },
      update: {}, create: { restaurantId, ...s, breakMinutes: 30, graceMinutes: 10 } });
    shiftIds.push(sh.id);
  }
  const leaveTypes = [
    { name: 'Annual Leave', daysPerYear: 14, isPaid: true },
    { name: 'Sick Leave', daysPerYear: 8, isPaid: true },
    { name: 'Unpaid Leave', daysPerYear: 30, isPaid: false },
  ];
  const typeIds: string[] = [];
  for (const t of leaveTypes) {
    const lt = await prisma.leaveType.upsert({ where: { restaurantId_name: { restaurantId, name: t.name } },
      update: {}, create: { restaurantId, ...t } });
    typeIds.push(lt.id);
  }
  const employees = [
    { employeeCode: 'MG-001', firstName: 'Demo', lastName: 'Manager', designation: 'Restaurant Manager', dept: 'Management', basicSalary: 120000, allowances: 15000 },
    { employeeCode: 'MG-002', firstName: 'Demo', lastName: 'Chef', designation: 'Head Chef', dept: 'Kitchen', basicSalary: 90000, allowances: 10000 },
    { employeeCode: 'MG-003', firstName: 'Demo', lastName: 'Waiter', designation: 'Waiter', dept: 'Front of House', basicSalary: 45000, allowances: 5000 },
    { employeeCode: 'MG-004', firstName: 'Demo', lastName: 'Cashier', designation: 'Cashier', dept: 'Front of House', basicSalary: 50000, allowances: 5000 },
  ];
  const today = new Date(); const dateOnly = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  for (const [i, e] of employees.entries()) {
    const emp = await prisma.employee.upsert({
      where: { restaurantId_employeeCode: { restaurantId, employeeCode: e.employeeCode } },
      update: {}, create: { restaurantId, employeeCode: e.employeeCode, firstName: e.firstName, lastName: e.lastName,
        designation: e.designation, departmentId: depts.get(e.dept), joiningDate: new Date(Date.UTC(2026, 0, 1)),
        basicSalary: e.basicSalary, allowances: e.allowances, overtimeRatePerHour: 500, weeklyOffDays: [0] } });
    const existingAssign = await prisma.shiftAssignment.findFirst({ where: { employeeId: emp.id } });
    if (!existingAssign) await prisma.shiftAssignment.create({
      data: { employeeId: emp.id, shiftId: shiftIds[i % 2], effectiveFrom: new Date(Date.UTC(2026, 0, 1)) } });
    for (const [j, lt] of leaveTypes.entries()) await prisma.leaveBalance.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: typeIds[j], year: dateOnly.getUTCFullYear() } },
      update: {}, create: { employeeId: emp.id, leaveTypeId: typeIds[j], year: dateOnly.getUTCFullYear(), entitled: lt.daysPerYear } });
    await prisma.attendance.upsert({ where: { employeeId_date: { employeeId: emp.id, date: dateOnly } },
      update: {}, create: { employeeId: emp.id, date: dateOnly, status: 'PRESENT', source: 'MANUAL',
        checkIn: new Date(dateOnly.getTime() + 9 * 3600e3), checkOut: new Date(dateOnly.getTime() + 17 * 3600e3),
        workedMinutes: 450, notes: 'Seed demo attendance' } });
  }
  const waiter = await prisma.employee.findUnique({ where: { restaurantId_employeeCode: { restaurantId, employeeCode: 'MG-003' } } });
  if (waiter && !(await prisma.leaveRequest.findFirst({ where: { employeeId: waiter.id } }))) {
    const start = new Date(dateOnly.getTime() + 7 * 864e5);
    await prisma.leaveRequest.create({ data: { employeeId: waiter.id, leaveTypeId: typeIds[0],
      startDate: start, endDate: new Date(start.getTime() + 864e5), days: 2, reason: 'Demo leave request (seed)' } });
  }
  await prisma.holiday.upsert({ where: { restaurantId_date: { restaurantId, date: new Date(Date.UTC(dateOnly.getUTCFullYear(), 0, 1)) } },
    update: {}, create: { restaurantId, name: 'New Year (demo)', date: new Date(Date.UTC(dateOnly.getUTCFullYear(), 0, 1)) } });
}
