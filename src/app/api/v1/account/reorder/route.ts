import { NextResponse } from 'next/server';
import { reorderLines } from '@/server/customers';
import { err, requireCustomer } from '../_helpers';
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const { orderId } = await req.json();
    return NextResponse.json(await reorderLines(customer.id, String(orderId ?? '')));
  } catch (e) { return err(e, 'Could not reorder.'); }
}
