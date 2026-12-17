import { NextResponse } from 'next/server';
import { loginCustomer, setCustomerCookie } from '@/server/customer-auth';
import { err, publicCustomer } from '../_helpers';
export async function POST(req: Request) {
  try {
    const { customer, token } = await loginCustomer(await req.json(),
      { userAgent: req.headers.get('user-agent') ?? undefined,
        ipAddress: req.headers.get('x-forwarded-for') ?? undefined });
    await setCustomerCookie(token);
    return NextResponse.json({ ok: true, customer: publicCustomer(customer), token });
  } catch (e) { return err(e, 'Could not sign you in.'); }
}
