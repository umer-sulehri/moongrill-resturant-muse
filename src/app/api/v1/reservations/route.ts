import { NextResponse } from 'next/server';
import { createReservation } from '@/server/reservations';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const r = await createReservation({ ...body, source: 'WEBSITE' });
    return NextResponse.json({ reference: r.reference, status: r.status, table: r.table?.number ?? null,
      startsAt: r.startsAt, guestCount: r.guestCount });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not create reservation.' }, { status: 400 });
  }
}
