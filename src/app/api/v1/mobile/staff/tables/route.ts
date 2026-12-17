import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireStaff } from '../../_helpers';
export async function GET(req: Request) {
  const { user, scope, response } = await requireStaff(req, 'tables.view');
  if (!user) return response;
  const tables = await prisma.diningTable.findMany({
    where: { restaurantId: user.restaurantId, isActive: true,
      ...(scope ? { branchId: { in: scope } } : {}) },
    orderBy: { number: 'asc' },
    include: { section: { select: { name: true } }, branch: { select: { name: true } },
      waiter: { select: { firstName: true, lastName: true } } } });
  return NextResponse.json({ tables });
}
