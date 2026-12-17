import { NextResponse } from 'next/server';
import { exportCustomerData } from '@/server/customers';
import { err, requireCustomer } from '../_helpers';
export async function GET(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  try {
    const data = await exportCustomerData(customer.id);
    return new NextResponse(JSON.stringify(data, null, 2), { headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="moon-grill-my-data.json"' } });
  } catch (e) { return err(e, 'Could not export your data.'); }
}
