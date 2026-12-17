import { createHash, randomBytes } from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db/prisma';
import { resolvePermissions } from '@/lib/permissions/permissions';

export const SESSION_COOKIE = 'mg_session';
const SESSION_DAYS = 7;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

export async function createSession(userId: string, meta?: { userAgent?: string; ipAddress?: string }) {
  const token = randomBytes(32).toString('base64url');
  await prisma.session.create({ data: { userId, tokenHash: hash(token), userAgent: meta?.userAgent, ipAddress: meta?.ipAddress, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86400 });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hash(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hash(token) },
    include: { user: { include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } }, overrides: { include: { permission: true } } } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') return null;
  const u = session.user;
  const roleKeys = u.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key));
  const permissions = resolvePermissions(roleKeys, u.overrides.map((o) => ({ key: o.permission.key, granted: o.granted })));
  return { id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, restaurantId: u.restaurantId,
    roles: u.roles.map((r) => r.role.slug), permissions };
}
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
export const hasPermission = (u: CurrentUser, key: string) => u.permissions.has(key);
