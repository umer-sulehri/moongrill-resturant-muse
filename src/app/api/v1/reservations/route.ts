import { NextResponse } from 'next/server';
import { createReservation } from '@/server/reservations';
import { getCurrentCustomer } from '@/server/customer-auth';
import { guardPublicPost } from '@/lib/rate-limit';

export async function POST(req: Request) {
  const limited = guardPublicPost(req, 'reservations', 20); if (limited) return limited;
  try {
    const body = await req.json();
    const customer = await getCurrentCustomer(req);
    const r = await createReservation({ ...body, source: 'WEBSITE' }, undefined, customer?.id ?? null);
    return NextResponse.json({ reference: r.reference, status: r.status, table: r.table?.number ?? null,
      startsAt: r.startsAt, guestCount: r.guestCount });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not create reservation.' }, { status: 400 });
  }
}
