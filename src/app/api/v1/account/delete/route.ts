import { NextResponse } from 'next/server';
import { clearCustomerCookie } from '@/server/customer-auth';
import { deleteCustomerAccount } from '@/server/customers';
import { err, requireCustomer } from '../_helpers';
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const { confirm } = await req.json().catch(() => ({}));
    if (confirm !== 'DELETE') return NextResponse.json(
      { error: 'Type DELETE to confirm account deletion.' }, { status: 400 });
    await deleteCustomerAccount(customer.id);
    await clearCustomerCookie();
    return NextResponse.json({ ok: true });
  } catch (e) { return err(e, 'Could not delete your account.'); }
}
