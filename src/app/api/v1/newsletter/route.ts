import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { subscribeNewsletter } from '@/server/cms';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    await subscribeNewsletter(body);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    return NextResponse.json({ error: 'Could not subscribe right now.' }, { status: 500 });
  }
}
