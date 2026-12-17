import { NextResponse } from 'next/server';
import { createOrder } from '@/server/orders';
import { getCurrentCustomer } from '@/server/customer-auth';
import { guardPublicPost } from '@/lib/rate-limit';

/** Guest/website checkout. Server revalidates price + availability; order starts UNPAID. */
export async function POST(req: Request) {
  const limited = guardPublicPost(req, 'orders', 30); if (limited) return limited;
  try {
    const body = await req.json();
    const customer = await getCurrentCustomer(req);
    const order = await createOrder({ ...body, channel: 'WEBSITE' }, null,
      customer ? { customerId: customer.id } : null);
    return NextResponse.json({ number: order.number, status: order.status,
      paymentStatus: order.paymentStatus, grandTotal: Number(order.grandTotal),
      service: order.service, pickupAt: order.pickupAt });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not place order.' }, { status: 400 });
  }
}
