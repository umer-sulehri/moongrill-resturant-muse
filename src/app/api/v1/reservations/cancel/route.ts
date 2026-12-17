import { NextResponse } from 'next/server';
import { cancelByReference } from '@/server/reservations';

export async function POST(req: Request) {
  try {
    const { reference, phone } = await req.json();
    const r = await cancelByReference(String(reference ?? ''), String(phone ?? ''));
    return NextResponse.json({ reference: r.reference, status: r.status });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not cancel.' }, { status: 400 });
  }
}
