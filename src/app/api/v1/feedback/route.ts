import { NextResponse } from 'next/server';
import { submitFeedback } from '@/server/feedback';
import { getCurrentCustomer } from '@/server/customer-auth';
import { err } from '../account/_helpers';
import { guardPublicPost } from '@/lib/rate-limit';
/** Public feedback submission (guest with order verification, or signed-in). */
export async function POST(req: Request) {
  const limited = guardPublicPost(req, 'feedback', 10); if (limited) return limited;
  try {
    const customer = await getCurrentCustomer(req);
    const fb = await submitFeedback(await req.json(), customer?.id ?? null);
    return NextResponse.json({ ok: true, id: fb.id, status: fb.status,
      message: 'Thanks — your feedback is awaiting moderation.' });
  } catch (e) { return err(e, 'Could not submit feedback.'); }
}
