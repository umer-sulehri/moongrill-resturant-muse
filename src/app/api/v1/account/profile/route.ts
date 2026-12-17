import { NextResponse } from 'next/server';
import { updateProfile } from '@/server/customers';
import { err, publicCustomer, requireCustomer } from '../_helpers';
export async function POST(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const updated = await updateProfile(customer.id, await req.json());
    return NextResponse.json({ ok: true, customer: publicCustomer(updated) });
  } catch (e) { return err(e, 'Could not save your profile.'); }
}
