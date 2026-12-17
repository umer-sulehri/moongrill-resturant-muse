import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { checkInOut } from '@/server/hr';
import { jsonErr, requireStaff } from '../../_helpers';
export async function GET(req: Request) {
  const { user, response } = await requireStaff(req, 'attendance.view');
  if (!user) return response;
  const employee = await prisma.employee.findFirst({ where: { userId: user.id } });
  if (!employee) return NextResponse.json({ employee: null, today: null });
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const row = await prisma.attendance.findFirst({ where: { employeeId: employee.id, date: today } });
  return NextResponse.json({ employee: { id: employee.id, name: employee.firstName + ' ' + employee.lastName }, today: row });
}
export async function POST(req: Request) {
  const { user, response } = await requireStaff(req, 'attendance.view');
  if (!user) return response;
  try {
    const employee = await prisma.employee.findFirst({ where: { userId: user.id } });
    if (!employee) throw new Error('No employee profile is linked to your account.');
    const b = await req.json();
    return NextResponse.json({ attendance: await checkInOut(employee.id, b.kind === 'out' ? 'out' : 'in', user) });
  } catch (e) { return jsonErr(e, 'Could not record attendance.'); }
}
