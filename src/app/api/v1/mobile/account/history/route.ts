import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireCustomer } from '../../../account/_helpers';
export async function GET(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  const [orders, reservations, favourites] = await Promise.all([
    prisma.order.findMany({ where: { customerId: customer.id }, orderBy: { createdAt: 'desc' }, take: 50,
      include: { items: { include: { options: true } }, branch: { select: { name: true } } } }),
    prisma.reservation.findMany({ where: { customerId: customer.id }, orderBy: { startsAt: 'desc' }, take: 50,
      include: { table: { select: { number: true } }, branch: { select: { name: true } } } }),
    prisma.customerFavourite.findMany({ where: { customerId: customer.id }, select: { menuItemId: true } }),
  ]);
  return NextResponse.json(JSON.parse(JSON.stringify({ orders, reservations,
    favouriteIds: favourites.map((f) => f.menuItemId) },
    (_k, x) => x && typeof x === 'object' && x.constructor?.name === 'Decimal' ? Number(x) : x)));
}
