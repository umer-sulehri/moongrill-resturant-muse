import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { deleteAddress, saveAddress } from '@/server/customers';
import { err, requireCustomer } from '../_helpers';
export async function GET(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  const addresses = await prisma.customerAddress.findMany({ where: { customerId: customer.id },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
  return NextResponse.json({ addresses });
}
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try { return NextResponse.json({ ok: true, address: await saveAddress(customer.id, await req.json()) }); }
  catch (e) { return err(e, 'Could not save the address.'); }
}
export async function DELETE(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const { id } = await req.json();
    await deleteAddress(customer.id, String(id ?? ''));
    return NextResponse.json({ ok: true });
  } catch (e) { return err(e, 'Could not delete the address.'); }
}
