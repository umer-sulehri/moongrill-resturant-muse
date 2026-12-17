import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { createSession } from '@/lib/auth/session';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
// Simple in-memory login throttle (per instance; replace with Redis in production scale-out)
const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid email or password.' }, { status: 400 });
  const { email, password } = parsed.data;
  const key = email.toLowerCase();
  const now = Date.now();
  const rec = attempts.get(key);
  if (rec && rec.resetAt > now && rec.count >= 10) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });

  const user = await prisma.user.findFirst({ where: { email: key } });
  const ok = user && user.status === 'ACTIVE' && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    attempts.set(key, { count: (rec && rec.resetAt > now ? rec.count : 0) + 1, resetAt: now + 15 * 60_000 });
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }
  attempts.delete(key);
  const token = await createSession(user.id, { userAgent: req.headers.get('user-agent') ?? undefined, ipAddress: req.headers.get('x-forwarded-for') ?? undefined });
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
    prisma.auditLog.create({ data: { actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id } }),
  ]);
  return NextResponse.json({ ok: true, token });
}
