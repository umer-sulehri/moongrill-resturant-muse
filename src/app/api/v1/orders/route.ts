import { NextResponse } from 'next/server';
import { createOrder } from '@/server/orders';

/** Guest/website checkout. Server revalidates price + availability; order starts UNPAID. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const order = await createOrder({ ...body, channel: 'WEBSITE' });
    return NextResponse.json({ number: order.number, status: order.status,
      paymentStatus: order.paymentStatus, grandTotal: Number(order.grandTotal),
      service: order.service, pickupAt: order.pickupAt });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not place order.' }, { status: 400 });
  }
}
