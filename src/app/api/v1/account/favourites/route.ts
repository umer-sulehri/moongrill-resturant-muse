import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { toggleFavourite } from '@/server/customers';
import { err, requireCustomer } from '../_helpers';
export async function GET(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  const rows = await prisma.customerFavourite.findMany({ where: { customerId: customer.id },
    select: { menuItemId: true } });
  return NextResponse.json({ menuItemIds: rows.map((r) => r.menuItemId) });
}
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const { menuItemId } = await req.json();
    return NextResponse.json(await toggleFavourite(customer.id, String(menuItemId ?? '')));
  } catch (e) { return err(e, 'Could not update favourites.'); }
}
