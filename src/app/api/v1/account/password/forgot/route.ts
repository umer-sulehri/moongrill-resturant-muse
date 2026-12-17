import { NextResponse } from 'next/server';
import { requestPasswordReset } from '@/server/customer-auth';
import { err } from '../../_helpers';
import { guardPublicPost } from '@/lib/rate-limit';
export async function POST(req: Request) {
  const limited = guardPublicPost(req, 'forgot-password', 5); if (limited) return limited;
  try {
    const { email } = await req.json();
    const result = await requestPasswordReset(String(email ?? ''));
    // Local development only: token is delivered via the console notification
    // provider; devToken lets the local flow complete without an email service.
    return NextResponse.json({ ok: true,
      message: 'If an account exists for that email, a reset token has been issued (local console provider — check the server log).',
      devToken: result.devToken });
  } catch (e) { return err(e, 'Could not request a password reset.'); }
}
