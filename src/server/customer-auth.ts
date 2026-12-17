import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db/prisma';
import { getRestaurant } from '@/server/cms';
import { notify } from '@/server/notifications';

// Customer accounts (project.md §6.5). Separate from staff auth: own session
// table + cookie. Passwords bcrypt-hashed; session/reset tokens stored hashed.
// Password reset locally: token is delivered through the console notification
// provider (server log + notification_logs) — no real email is sent.

export const CUSTOMER_COOKIE = 'mg_customer';
const SESSION_DAYS = 30;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const audit = (action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId: null, action, entityType: 'customer', entityId, metadata } }).catch(() => {});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: z.string().trim().min(7).max(30),
  password: z.string().min(8).max(100),
  marketingOptIn: z.boolean().default(false),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100),
});

async function createCustomerSession(customerId: string, meta?: { userAgent?: string; ipAddress?: string }) {
  const token = randomBytes(32).toString('base64url');
  await prisma.customerSession.create({ data: { customerId, tokenHash: hash(token),
    userAgent: meta?.userAgent, ipAddress: meta?.ipAddress,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) } });
  return token;
}
export async function setCustomerCookie(token: string) {
  const jar = await cookies();
  jar.set(CUSTOMER_COOKIE, token, { httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86400 });
}
export async function clearCustomerCookie() {
  const jar = await cookies();
  const token = jar.get(CUSTOMER_COOKIE)?.value;
  if (token) await prisma.customerSession.deleteMany({ where: { tokenHash: hash(token) } });
  jar.delete(CUSTOMER_COOKIE);
}

export async function registerCustomer(raw: unknown, meta?: { userAgent?: string; ipAddress?: string }) {
  const data = registerSchema.parse(raw);
  const restaurant = await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  const passwordHash = await bcrypt.hash(data.password, 12);
  const customer = await prisma.$transaction(async (tx) => {
    const byEmail = await tx.customer.findUnique({
      where: { restaurantId_email: { restaurantId: restaurant.id, email: data.email } } });
    if (byEmail?.passwordHash) throw new Error('An account with this email already exists — please sign in.');
    const byPhone = await tx.customer.findUnique({
      where: { restaurantId_phone: { restaurantId: restaurant.id, phone: data.phone } } });
    if (byPhone?.passwordHash && byPhone.id !== byEmail?.id)
      throw new Error('An account with this phone number already exists — please sign in.');
    // Claim an existing guest profile (same email or phone, no password yet)
    // so past orders/reservations stay attached to the new account.
    const guest = byEmail ?? byPhone;
    if (guest) {
      if (guest.status !== 'ACTIVE') throw new Error('This account is not active — please contact the restaurant.');
      return tx.customer.update({ where: { id: guest.id }, data: {
        name: data.name, email: data.email, phone: data.phone, passwordHash,
        marketingOptIn: data.marketingOptIn, lastLoginAt: new Date() } });
    }
    return tx.customer.create({ data: { restaurantId: restaurant.id, name: data.name,
      email: data.email, phone: data.phone, passwordHash,
      marketingOptIn: data.marketingOptIn, lastLoginAt: new Date() } });
  });
  const token = await createCustomerSession(customer.id, meta);
  await audit('customer.register', customer.id);
  await notify({ restaurantId: restaurant.id, event: 'customer.welcome',
    recipient: customer.email, customerId: customer.id,
    vars: { customerName: customer.name },
    idempotencyKey: `customer:${customer.id}:welcome` }).catch(() => {});
  return { customer, token };
}

// Simple in-memory login throttle (per instance; mirrors staff login).
const attempts = new Map<string, { count: number; resetAt: number }>();
export async function loginCustomer(raw: unknown, meta?: { userAgent?: string; ipAddress?: string }) {
  const data = loginSchema.parse(raw);
  const now = Date.now();
  const rec = attempts.get(data.email);
  if (rec && rec.resetAt > now && rec.count >= 10)
    throw new Error('Too many attempts. Try again later.');
  const customer = await prisma.customer.findFirst({ where: { email: data.email } });
  const ok = customer?.passwordHash && customer.status === 'ACTIVE'
    && (await bcrypt.compare(data.password, customer.passwordHash));
  if (!ok) {
    attempts.set(data.email, { count: (rec && rec.resetAt > now ? rec.count : 0) + 1,
      resetAt: now + 15 * 60_000 });
    throw new Error(customer && customer.status !== 'ACTIVE'
      ? 'This account is not active — please contact the restaurant.'
      : 'Invalid email or password.');
  }
  attempts.delete(data.email);
  const token = await createCustomerSession(customer.id, meta);
  await prisma.customer.update({ where: { id: customer.id }, data: { lastLoginAt: new Date() } });
  await audit('customer.login', customer.id);
  return { customer, token };
}

export async function logoutCustomer(token?: string) {
  if (token) await prisma.customerSession.deleteMany({ where: { tokenHash: hash(token) } });
}

export async function customerFromToken(token: string | undefined | null) {
  if (!token) return null;
  const session = await prisma.customerSession.findUnique({
    where: { tokenHash: hash(token) }, include: { customer: true } });
  if (!session || session.expiresAt < new Date() || session.customer.status !== 'ACTIVE') return null;
  return session.customer;
}
export async function getCurrentCustomer(req?: Request) {
  const h = req?.headers.get('authorization');
  const bearer = h?.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : null;
  if (bearer) return customerFromToken(bearer);
  try { const jar = await cookies(); return customerFromToken(jar.get(CUSTOMER_COOKIE)?.value); }
  catch { return null; }
}

/** Request a reset. Always succeeds outwardly (no account enumeration).
 *  Locally the token goes to the console notification log; in non-production
 *  it is also returned so the flow can be completed without an email provider. */
export async function requestPasswordReset(emailRaw: string) {
  const email = z.string().trim().toLowerCase().email().parse(emailRaw);
  const customer = await prisma.customer.findFirst({ where: { email } });
  if (!customer?.passwordHash || customer.status !== 'ACTIVE')
    return { ok: true as const, devToken: null as string | null };
  const token = randomBytes(32).toString('base64url');
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { customerId: customer.id, usedAt: null },
      data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({ data: { customerId: customer.id, tokenHash: hash(token),
      expiresAt: new Date(Date.now() + 60 * 60_000) } }),
  ]);
  await notify({ restaurantId: customer.restaurantId, event: 'customer.password_reset',
    recipient: customer.email, customerId: customer.id,
    vars: { customerName: customer.name, resetToken: token },
    idempotencyKey: `customer:${customer.id}:reset:${hash(token).slice(0, 16)}` }).catch(() => {});
  await audit('customer.password_reset_requested', customer.id);
  return { ok: true as const,
    devToken: process.env.NODE_ENV === 'production' ? null : token };
}

export async function resetPassword(token: string, newPassword: string) {
  z.string().min(8).max(100).parse(newPassword);
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hash(token) }, include: { customer: true } });
  if (!row || row.usedAt || row.expiresAt < new Date())
    throw new Error('This reset link is invalid or has expired — request a new one.');
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction([
    prisma.customer.update({ where: { id: row.customerId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    prisma.customerSession.deleteMany({ where: { customerId: row.customerId } }), // sign out everywhere
  ]);
  await audit('customer.password_reset', row.customerId);
  return row.customer;
}
