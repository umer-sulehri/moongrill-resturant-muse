import { NextResponse } from 'next/server';
import { resetPassword } from '@/server/customer-auth';
import { err } from '../../_helpers';
export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();
    await resetPassword(String(token ?? ''), String(password ?? ''));
    return NextResponse.json({ ok: true });
  } catch (e) { return err(e, 'Could not reset your password.'); }
}
