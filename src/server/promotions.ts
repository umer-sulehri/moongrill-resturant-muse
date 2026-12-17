import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { promoInWindow } from '@/lib/promotions';
import { notify } from '@/server/notifications';
import type { CurrentUser } from '@/lib/auth/session';

// Promotions & marketing admin (project.md §22): percentage/fixed/BOGO,
// coupon codes, category/item scope, min/max, usage + per-customer limits,
// dates, weekday/time, service + branch restrictions, banners, newsletter.
// Discount calculation itself lives in lib/promotions and runs server-side
// in the order quote — this service is CRUD + usage reporting.

const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'promotion', entityId, metadata } }).catch(() => {});
function requirePerm(actor: CurrentUser, key: string) {
  if (!actor.permissions.has(key)) throw new Error(`Missing permission: ${key}`);
}

export const promotionSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  code: z.string().trim().toUpperCase().max(40).nullable().optional()
    .transform((v) => v || null),
  discountType: z.enum(['PERCENT', 'FIXED', 'BOGO']),
  discountValue: z.number().min(0).max(100000).default(0),
  buyQuantity: z.number().int().min(1).max(50).nullable().optional(),
  getQuantity: z.number().int().min(1).max(50).nullable().optional(),
  getDiscountPercent: z.number().min(0).max(100).default(100),
  menuItemId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  branchId: z.string().nullable().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  minOrderAmount: z.number().min(0).nullable().optional(),
  maxDiscount: z.number().min(0).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  perCustomerLimit: z.number().int().min(1).nullable().optional(),
  serviceTypes: z.array(z.enum(['DINE_IN', 'PICKUP', 'DELIVERY'])).default([]),
  weekdays: z.array(z.number().int().min(0).max(6)).default([]),
  timeFrom: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  timeTo: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  bannerTitle: z.string().trim().max(120).nullable().optional(),
  bannerText: z.string().trim().max(300).nullable().optional(),
  bannerImagePath: z.string().trim().max(500).nullable().optional(),
  showBanner: z.boolean().default(false),
  isActive: z.boolean().default(true),
}).superRefine((d, ctx) => {
  if (d.discountType === 'PERCENT' && (d.discountValue <= 0 || d.discountValue > 100))
    ctx.addIssue({ code: 'custom', message: 'Percentage discount must be between 1 and 100.' });
  if (d.discountType === 'FIXED' && d.discountValue <= 0)
    ctx.addIssue({ code: 'custom', message: 'Fixed discount must be greater than zero.' });
  if (d.discountType === 'BOGO' && (!d.buyQuantity || !d.getQuantity))
    ctx.addIssue({ code: 'custom', message: 'BOGO needs buy and get quantities.' });
  if (d.menuItemId && d.categoryId)
    ctx.addIssue({ code: 'custom', message: 'Choose either an item or a category scope, not both.' });
  if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt)
    ctx.addIssue({ code: 'custom', message: 'End date must be after start date.' });
  if ((d.timeFrom && !d.timeTo) || (!d.timeFrom && d.timeTo))
    ctx.addIssue({ code: 'custom', message: 'Set both time-from and time-to, or neither.' });
});

export async function savePromotion(raw: unknown, actor: CurrentUser) {
  requirePerm(actor, 'promotions.manage');
  const data = promotionSchema.parse(raw);
  if (data.code) {
    const clash = await prisma.promotion.findFirst({ where: { restaurantId: actor.restaurantId,
      code: { equals: data.code, mode: 'insensitive' },
      ...(data.id ? { id: { not: data.id } } : {}) } });
    if (clash) throw new Error(`Coupon code ${data.code} is already used by "${clash.name}".`);
  }
  if (data.menuItemId && !await prisma.menuItem.findFirst({ where: { id: data.menuItemId,
    restaurantId: actor.restaurantId } })) throw new Error('Selected dish not found.');
  if (data.categoryId && !await prisma.menuCategory.findFirst({ where: { id: data.categoryId,
    restaurantId: actor.restaurantId } })) throw new Error('Selected category not found.');
  if (data.branchId && !await prisma.branch.findFirst({ where: { id: data.branchId,
    restaurantId: actor.restaurantId } })) throw new Error('Selected branch not found.');
  const { id, ...fields } = data;
  const row = id
    ? await prisma.promotion.update({ where: { id }, data: fields })
    : await prisma.promotion.create({ data: { restaurantId: actor.restaurantId, ...fields } });
  await audit(actor.id, id ? 'promotion.update' : 'promotion.create', row.id,
    { name: row.name, code: row.code, type: row.discountType });
  return row;
}

export async function deletePromotion(id: string, actor: CurrentUser) {
  requirePerm(actor, 'promotions.manage');
  const promo = await prisma.promotion.findFirst({ where: { id, restaurantId: actor.restaurantId },
    include: { _count: { select: { usages: true } } } });
  if (!promo) throw new Error('Promotion not found.');
  if (promo._count.usages > 0) {
    // Keep history: deactivate instead of deleting a used promotion.
    await prisma.promotion.update({ where: { id }, data: { isActive: false, showBanner: false } });
    await audit(actor.id, 'promotion.deactivate', id, { usages: promo._count.usages });
    return { deactivated: true };
  }
  await prisma.promotion.delete({ where: { id } });
  await audit(actor.id, 'promotion.delete', id, { name: promo.name });
  return { deactivated: false };
}

export async function listPromotionsForAdmin(actor: CurrentUser) {
  requirePerm(actor, 'promotions.view');
  const rows = await prisma.promotion.findMany({ where: { restaurantId: actor.restaurantId },
    orderBy: { createdAt: 'desc' },
    include: { menuItem: { select: { name: true } }, category: { select: { name: true } },
      branch: { select: { name: true } }, customer: { select: { name: true } },
      _count: { select: { usages: true } } } });
  const totals = await prisma.promotionUsage.groupBy({ by: ['promotionId'],
    where: { promotionId: { in: rows.map((r) => r.id) } }, _sum: { discountAmount: true } });
  const byId = new Map(totals.map((t) => [t.promotionId, Number(t._sum.discountAmount ?? 0)]));
  return rows.map((r) => ({ ...r, usageCount: r._count.usages,
    totalDiscountGiven: byId.get(r.id) ?? 0 }));
}

/** Active promotional banners for the public homepage (§22). */
export async function listPromoBanners(restaurantId: string, branchId?: string | null) {
  const rows = await prisma.promotion.findMany({ where: { restaurantId, isActive: true,
    showBanner: true, customerId: null }, orderBy: { createdAt: 'desc' } });
  return rows.filter((p) => promoInWindow(p, { service: 'PICKUP', branchId: branchId ?? null })
    || promoInWindow(p, { service: 'DELIVERY', branchId: branchId ?? null })
    || promoInWindow(p, { service: 'DINE_IN', branchId: branchId ?? null }));
}

// ---------- Newsletter (§22) ----------
export async function listNewsletterSubscribers(actor: CurrentUser) {
  requirePerm(actor, 'promotions.view');
  return prisma.newsletterSubscriber.findMany({ where: { restaurantId: actor.restaurantId },
    orderBy: { subscribedAt: 'desc' }, take: 500 });
}
export async function setSubscriberActive(id: string, isActive: boolean, actor: CurrentUser) {
  requirePerm(actor, 'promotions.manage');
  const sub = await prisma.newsletterSubscriber.findFirst({ where: { id,
    restaurantId: actor.restaurantId } });
  if (!sub) throw new Error('Subscriber not found.');
  const updated = await prisma.newsletterSubscriber.update({ where: { id }, data: {
    isActive, unsubscribedAt: isActive ? null : new Date() } });
  await audit(actor.id, isActive ? 'newsletter.reactivate' : 'newsletter.unsubscribe', id);
  return updated;
}

/** Send a campaign through the local console provider — logged per recipient,
 *  honestly reported; no real email leaves the server. */
export async function sendNewsletterCampaign(raw: unknown, actor: CurrentUser) {
  requirePerm(actor, 'promotions.manage');
  const data = z.object({ subject: z.string().trim().min(2).max(200),
    body: z.string().trim().min(2).max(5000) }).parse(raw);
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { restaurantId: actor.restaurantId, isActive: true, consent: true } });
  const campaign = await prisma.newsletterCampaign.create({ data: {
    restaurantId: actor.restaurantId, subject: data.subject, body: data.body,
    recipientCount: subscribers.length, provider: 'console', createdById: actor.id } });
  for (const sub of subscribers) {
    await notify({ restaurantId: actor.restaurantId, event: 'newsletter.campaign',
      recipient: sub.email, channels: ['console', 'email'],
      vars: { subject: data.subject, body: data.body },
      idempotencyKey: `newsletter:${campaign.id}:${sub.id}` }).catch(() => {});
  }
  await audit(actor.id, 'newsletter.campaign_send', campaign.id,
    { recipients: subscribers.length, provider: 'console' });
  return campaign;
}
