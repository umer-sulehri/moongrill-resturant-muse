import { NextResponse } from 'next/server';
import { clearCustomerCookie } from '@/server/customer-auth';
export async function POST() { await clearCustomerCookie(); return NextResponse.json({ ok: true }); }
