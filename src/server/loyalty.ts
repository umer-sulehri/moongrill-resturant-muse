import { randomBytes } from 'crypto';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { checkRedeem, DEFAULT_LOYALTY_SETTINGS, earnPoints, expiredPoints,
  parseTiers, pointsExpiryDate, redeemValue, tierFor } from '@/lib/loyalty';
import { notify } from '@/server/notifications';
import type { CurrentUser } from '@/lib/auth/session';

// Loyalty service (project.md §20.2). Ledger-first: every balance change is a
// loyalty_entries row; customers.loyaltyPoints/lifetimePoints are cached
// balances updated in the same transaction. Earn/redeem are idempotent per
// order via sourceKey. Manual adjustments need loyalty.manage + reason + audit.

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'loyalty', entityId, metadata } }).catch(() => {});

export async function getLoyaltySettings(restaurantId: string) {
  const row = await prisma.loyaltySettings.findUnique({ where: { restaurantId } });
  if (row) return row;
  return prisma.loyaltySettings.create({ data: { restaurantId,
    tiers: JSON.parse(JSON.stringify(DEFAULT_LOYALTY_SETTINGS.tiers)) } });
}

export function loyaltySummary(customer: { loyaltyPoints: number; lifetimePoints: number },
  settings: Awaited<ReturnType<typeof getLoyaltySettings>>) {
  const tiers = parseTiers(settings.tiers);
  const { current, next, pointsToNext } = tierFor(customer.lifetimePoints, tiers);
  return { balance: customer.loyaltyPoints, lifetimePoints: customer.lifetimePoints,
    balanceValue: redeemValue(customer.loyaltyPoints, settings),
    tier: current, nextTier: next, pointsToNext, tiers };
}

/** Append a ledger entry + update cached balances atomically. Caller owns tx. */
async function applyEntry(tx: Tx, input: {
  restaurantId: string; customerId: string; type: 'EARN' | 'REDEEM' | 'EXPIRE' | 'ADJUST' | 'REVERSAL';
  points: number; orderId?: string | null; promotionId?: string | null; reason?: string | null;
  actorId?: string | null; sourceKey?: string | null; expiresAt?: Date | null;
}) {
  if (input.sourceKey) {
    const existing = await tx.loyaltyEntry.findUnique({ where: { sourceKey: input.sourceKey } });
    if (existing) return existing; // idempotent replay
  }
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`loyalty:${input.customerId}`}))`;
  const customer = await tx.customer.findUniqueOrThrow({ where: { id: input.customerId } });
  const balanceAfter = customer.loyaltyPoints + input.points;
  if (balanceAfter < 0) throw new Error(`Insufficient loyalty points (balance ${customer.loyaltyPoints}).`);
  const entry = await tx.loyaltyEntry.create({ data: {
    restaurantId: input.restaurantId, customerId: input.customerId, type: input.type,
    points: input.points, balanceAfter, orderId: input.orderId ?? null,
    promotionId: input.promotionId ?? null, reason: input.reason ?? null,
    actorId: input.actorId ?? null, sourceKey: input.sourceKey ?? null,
    expiresAt: input.expiresAt ?? null } });
  await tx.customer.update({ where: { id: input.customerId }, data: {
    loyaltyPoints: balanceAfter,
    ...(input.type === 'EARN' && input.points > 0
      ? { lifetimePoints: customer.lifetimePoints + input.points } : {}),
    ...(input.type === 'REVERSAL' && input.points < 0
      ? { lifetimePoints: Math.max(0, customer.lifetimePoints + input.points) } : {}) } });
  return entry;
}

/** Earn points when an order completes. Idempotent per order. */
export async function earnForOrder(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId },
    include: { customer: true } });
  if (!order?.customerId || !order.customer || order.status !== 'COMPLETED') return null;
  const settings = await getLoyaltySettings(order.restaurantId);
  if (!settings.isEnabled) return null;
  const spendBase = settings.earnOnDiscountedTotal
    ? Number(order.subtotal) - Number(order.discountTotal) : Number(order.subtotal);
  const points = earnPoints(Math.max(0, spendBase), settings, order.customer.lifetimePoints);
  if (points <= 0) return null;
  const entry = await prisma.$transaction(async (tx) => {
    const e = await applyEntry(tx, { restaurantId: order.restaurantId, customerId: order.customerId!,
      type: 'EARN', points, orderId, reason: `Order ${order.number}`,
      sourceKey: `earn:${orderId}`, expiresAt: pointsExpiryDate(new Date(), settings) });
    await tx.order.update({ where: { id: orderId }, data: { loyaltyPointsEarned: e.points } });
    return e;
  });
  await notify({ restaurantId: order.restaurantId, event: 'loyalty.points_earned',
    recipient: order.customer.email ?? order.customer.phone, customerId: order.customerId,
    branchId: order.branchId, orderId,
    vars: { customerName: order.customer.name, points: entry.points, balance: entry.balanceAfter },
    idempotencyKey: `loyalty:earn:${orderId}` }).catch(() => {});
  return entry;
}

/** Redeem points inside the order-creation transaction (atomic with the order). */
export async function redeemInTx(tx: Tx, input: { restaurantId: string; customerId: string;
  points: number; discount: number; orderId: string }) {
  return applyEntry(tx, { restaurantId: input.restaurantId, customerId: input.customerId,
    type: 'REDEEM', points: -Math.abs(input.points), orderId: input.orderId,
    reason: `Redeemed on order (value ${input.discount})`, sourceKey: `redeem:${input.orderId}` });
}

/** Reverse earn/redeem when an order is cancelled. Idempotent. */
export async function reverseOrderLoyalty(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order?.customerId) return;
  await prisma.$transaction(async (tx) => {
    const entries = await tx.loyaltyEntry.findMany({ where: { orderId,
      type: { in: ['EARN', 'REDEEM'] } } });
    for (const e of entries) {
      await applyEntry(tx, { restaurantId: order.restaurantId, customerId: order.customerId!,
        type: 'REVERSAL', points: -e.points, orderId,
        reason: `Order ${order.number} cancelled`, sourceKey: `reverse:${e.id}` })
        .catch(() => null); // earn already spent: balance floor keeps us honest, audit below
    }
    await tx.order.update({ where: { id: orderId },
      data: { loyaltyPointsEarned: 0, loyaltyPointsRedeemed: 0, loyaltyDiscount: 0 } });
  });
  await audit(null, 'loyalty.order_reversed', orderId, { number: order.number });
}

/** Expire lapsed points for one customer (or all with a balance). */
export async function expirePoints(restaurantId: string, customerId?: string) {
  const settings = await getLoyaltySettings(restaurantId);
  if (settings.expiryDays == null) return { customers: 0, pointsExpired: 0 };
  const customers = await prisma.customer.findMany({ where: { restaurantId,
    loyaltyPoints: { gt: 0 }, ...(customerId ? { id: customerId } : {}) },
    select: { id: true, name: true, email: true, phone: true } });
  let total = 0; let touched = 0;
  for (const c of customers) {
    const entries = await prisma.loyaltyEntry.findMany({ where: { customerId: c.id },
      orderBy: { createdAt: 'asc' }, select: { type: true, points: true, expiresAt: true } });
    const expired = Math.min(expiredPoints(entries), (await prisma.customer.findUniqueOrThrow({
      where: { id: c.id }, select: { loyaltyPoints: true } })).loyaltyPoints);
    if (expired <= 0) continue;
    await prisma.$transaction((tx) => applyEntry(tx, { restaurantId, customerId: c.id,
      type: 'EXPIRE', points: -expired, reason: `Points expired after ${settings.expiryDays} days`,
      sourceKey: `expire:${c.id}:${new Date().toISOString().slice(0, 10)}:${expired}` }));
    total += expired; touched++;
    await notify({ restaurantId, event: 'loyalty.points_expiring',
      recipient: c.email ?? c.phone, customerId: c.id,
      vars: { customerName: c.name, points: expired, expiresAt: new Date().toISOString().slice(0, 10) },
      idempotencyKey: `loyalty:expired:${c.id}:${new Date().toISOString().slice(0, 10)}` }).catch(() => {});
  }
  return { customers: touched, pointsExpired: total };
}

const adjustSchema = z.object({ customerId: z.string().min(1),
  points: z.number().int().refine((n) => n !== 0, 'Points cannot be zero.'),
  reason: z.string().trim().min(3).max(300) });
export async function manualAdjust(raw: unknown, actor: CurrentUser) {
  if (!actor.permissions.has('loyalty.manage')) throw new Error('Missing permission: loyalty.manage');
  const data = adjustSchema.parse(raw);
  const customer = await prisma.customer.findFirst({
    where: { id: data.customerId, restaurantId: actor.restaurantId } });
  if (!customer) throw new Error('Customer not found.');
  const settings = await getLoyaltySettings(actor.restaurantId);
  const entry = await prisma.$transaction((tx) => applyEntry(tx, {
    restaurantId: actor.restaurantId, customerId: customer.id, type: 'ADJUST',
    points: data.points, reason: data.reason, actorId: actor.id,
    expiresAt: data.points > 0 ? pointsExpiryDate(new Date(), settings) : null }));
  await audit(actor.id, 'loyalty.manual_adjust', customer.id,
    { points: data.points, reason: data.reason, balanceAfter: entry.balanceAfter });
  return entry;
}

/** Coupon integration (§20.2): convert points into a personal single-use coupon. */
export async function convertPointsToCoupon(customerId: string, requestedPoints: number) {
  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
  const settings = await getLoyaltySettings(customer.restaurantId);
  const check = checkRedeem(requestedPoints, customer.loyaltyPoints, Number.MAX_SAFE_INTEGER, {
    ...settings, maxRedeemPercent: 100 });
  if ('error' in check) throw new Error(check.error);
  const code = `LOYAL-${randomBytes(4).toString('hex').toUpperCase()}`;
  const promotion = await prisma.$transaction(async (tx) => {
    const promo = await tx.promotion.create({ data: { restaurantId: customer.restaurantId,
      customerId, name: `Loyalty reward (${check.points} points)`,
      description: 'Personal loyalty coupon — single use.', code,
      discountType: 'FIXED', discountValue: check.discount,
      usageLimit: 1, perCustomerLimit: 1,
      endsAt: new Date(Date.now() + 30 * 864e5), isActive: true } });
    await applyEntry(tx, { restaurantId: customer.restaurantId, customerId, type: 'REDEEM',
      points: -check.points, promotionId: promo.id,
      reason: `Converted to coupon ${code}`, sourceKey: `coupon:${promo.id}` });
    return promo;
  });
  await audit(null, 'loyalty.coupon_convert', customerId,
    { points: check.points, value: check.discount, code });
  return { promotion, code, points: check.points, value: check.discount };
}

const settingsSchema = z.object({
  isEnabled: z.boolean(), earnPointsPerAmount: z.number().int().min(0).max(1000),
  earnAmountUnit: z.number().positive().max(100000), pointValue: z.number().positive().max(1000),
  minRedeemPoints: z.number().int().min(0).max(100000),
  maxRedeemPercent: z.number().min(0).max(100),
  expiryDays: z.number().int().min(1).max(3650).nullable(),
  earnOnDiscountedTotal: z.boolean(),
  tiers: z.array(z.object({ name: z.string().min(1).max(40),
    minLifetimePoints: z.number().int().min(0), earnMultiplier: z.number().min(0).max(10) })).max(10),
});
export async function saveLoyaltySettings(raw: unknown, actor: CurrentUser) {
  if (!actor.permissions.has('loyalty.manage')) throw new Error('Missing permission: loyalty.manage');
  const data = settingsSchema.parse(raw);
  const row = await prisma.loyaltySettings.upsert({ where: { restaurantId: actor.restaurantId },
    update: data, create: { restaurantId: actor.restaurantId, ...data } });
  await audit(actor.id, 'loyalty.settings_save', row.id, { isEnabled: data.isEnabled });
  return row;
}
