import { NextResponse } from 'next/server';
import { registerCustomer, setCustomerCookie } from '@/server/customer-auth';
import { err, publicCustomer } from '../_helpers';
export async function POST(req: Request) {
  try {
    const { customer, token } = await registerCustomer(await req.json(),
      { userAgent: req.headers.get('user-agent') ?? undefined,
        ipAddress: req.headers.get('x-forwarded-for') ?? undefined });
    await setCustomerCookie(token);
    return NextResponse.json({ ok: true, customer: publicCustomer(customer), token });
  } catch (e) { return err(e, 'Could not create your account.'); }
}
