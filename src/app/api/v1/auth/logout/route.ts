import { NextResponse } from 'next/server';
import { destroySession, getCurrentUser } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
export async function POST() {
  const user = await getCurrentUser();
  await destroySession();
  if (user) await prisma.auditLog.create({ data: { actorId: user.id, action: 'auth.logout', entityType: 'user', entityId: user.id } });
  return NextResponse.json({ ok: true });
}
