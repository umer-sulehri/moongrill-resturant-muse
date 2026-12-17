import { NextResponse } from 'next/server';
import { convertPointsToCoupon } from '@/server/loyalty';
import { err, requireCustomer } from '../../_helpers';
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const { points } = await req.json();
    const result = await convertPointsToCoupon(customer.id, Number(points));
    return NextResponse.json({ ok: true, code: result.code, points: result.points,
      value: result.value, expiresAt: result.promotion.endsAt });
  } catch (e) { return err(e, 'Could not convert points.'); }
}
