import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthenticated.' }, { status: 401 });
  return NextResponse.json({ id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, roles: user.roles, permissions: [...user.permissions] });
}
