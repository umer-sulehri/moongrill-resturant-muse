import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { createContactMessage } from '@/server/cms';
import { guardPublicPost } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  const limited = guardPublicPost(req, 'contact', 10); if (limited) return limited;
  try {
    const body = await req.json().catch(() => null);
    await createContactMessage(body);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return NextResponse.json({ error: 'Please complete the form with a valid email and message.' }, { status: 400 });
    return NextResponse.json({ error: 'Could not send your message right now.' }, { status: 500 });
  }
}
