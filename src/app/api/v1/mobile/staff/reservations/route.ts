import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { transitionReservation } from '@/server/reservations';
import { assertBranchAccess } from '@/server/branches';
import { jsonErr, requireStaff } from '../../_helpers';
export async function GET(req: Request) {
  const { user, scope, response } = await requireStaff(req, 'reservations.view');
  if (!user) return response;
  const reservations = await prisma.reservation.findMany({
    where: { restaurantId: user.restaurantId, ...(scope ? { branchId: { in: scope } } : {}) },
    orderBy: { startsAt: 'asc' }, take: 100,
    include: { table: { select: { number: true } }, branch: { select: { name: true } } } });
  return NextResponse.json({ reservations });
}
export async function PATCH(req: Request) {
  const { user, response } = await requireStaff(req, 'reservations.manage');
  if (!user) return response;
  try {
    const b = await req.json();
    const r = await prisma.reservation.findUniqueOrThrow({ where: { id: String(b.reservationId) } });
    if (r.restaurantId !== user.restaurantId) throw new Error('Reservation not found.');
    await assertBranchAccess(user, r.branchId);
    return NextResponse.json({ reservation: await transitionReservation(r.id, String(b.to), user.id, b.reason) });
  } catch (e) { return jsonErr(e, 'Could not update reservation.'); }
}
