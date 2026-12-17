import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getCurrentCustomer } from '@/server/customer-auth';

export const err = (e: unknown, fallback: string) =>
  NextResponse.json({ error: e instanceof ZodError
    ? e.issues[0]?.message ?? 'Please check the form.'
    : e instanceof Error ? e.message : fallback }, { status: 400 });
export async function requireCustomer(req?: Request) {
  const customer = await getCurrentCustomer(req);
  if (!customer) return { customer: null, response: NextResponse.json(
    { error: 'Please sign in to your account.' }, { status: 401 }) };
  return { customer, response: null };
}
export const publicCustomer = (c: { id: string; name: string; email: string | null;
  phone: string; loyaltyPoints: number; lifetimePoints: number; marketingOptIn: boolean }) => ({
  id: c.id, name: c.name, email: c.email, phone: c.phone,
  loyaltyPoints: c.loyaltyPoints, lifetimePoints: c.lifetimePoints,
  marketingOptIn: c.marketingOptIn });
