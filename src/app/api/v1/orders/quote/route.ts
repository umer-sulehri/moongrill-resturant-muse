import { NextResponse } from 'next/server';
import { quoteOrder } from '@/server/orders';
import { getCurrentCustomer } from '@/server/customer-auth';

/** Live totals preview for checkout — same engine that creates the order. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const customer = await getCurrentCustomer(req);
    const q = await quoteOrder({ ...body, channel: 'WEBSITE' }, null,
      customer ? { customerId: customer.id } : null);
    return NextResponse.json({ totals: q.totals, couponDiscount: q.couponDiscount,
      loyaltyPoints: q.loyaltyPoints, loyaltyDiscount: q.loyaltyDiscount,
      currency: q.restaurant.currency,
      lines: q.lines.map((l) => ({ name: l.nameSnapshot, quantity: l.quantity, lineTotal: l.lineTotal })) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not price this order.' }, { status: 400 });
  }
}
