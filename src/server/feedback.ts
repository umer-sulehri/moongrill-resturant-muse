import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { canPublish, moderateTransition, publicFeedback, ratingSummary } from '@/lib/feedback';
import { branchScope } from '@/server/branches';
import { getRestaurant } from '@/server/cms';
import { notify } from '@/server/notifications';
import type { CurrentUser } from '@/lib/auth/session';

// Feedback (project.md §20.3): rating + text, optional linked order,
// moderation before publication, admin response, no private details public.

const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'feedback', entityId, metadata } }).catch(() => {});
function requirePerm(actor: CurrentUser, key: string) {
  if (!actor.permissions.has(key)) throw new Error(`Missing permission: ${key}`);
}

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(3).max(2000),
  displayName: z.string().trim().min(1).max(80),
  consentPublish: z.boolean().default(false),
  orderNumber: z.string().trim().max(40).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(), // verifies guest order link
  branchId: z.string().nullable().optional(),
});

export async function submitFeedback(raw: unknown, customerId?: string | null) {
  const data = feedbackSchema.parse(raw);
  const restaurant = await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  let order = null;
  if (data.orderNumber) {
    order = await prisma.order.findFirst({ where: { number: data.orderNumber,
      restaurantId: restaurant.id } });
    if (!order) throw new Error('Order number not recognised.');
    const owns = customerId ? order.customerId === customerId
      : data.phone && order.customerPhone === data.phone;
    if (!owns) throw new Error('That order does not match your account/phone number.');
    const existing = await prisma.feedback.findFirst({ where: { orderId: order.id,
      ...(customerId ? { customerId } : {}) } });
    if (existing) throw new Error('You have already reviewed this order.');
  }
  const feedback = await prisma.feedback.create({ data: {
    restaurantId: restaurant.id, branchId: order?.branchId ?? data.branchId ?? null,
    customerId: customerId ?? order?.customerId ?? null, orderId: order?.id ?? null,
    rating: data.rating, title: data.title ?? null, body: data.body,
    displayName: data.displayName, consentPublish: data.consentPublish,
    status: 'PENDING', isPublished: false } });
  await audit(null, 'feedback.submit', feedback.id, { rating: data.rating });
  return feedback;
}

export async function listPublishedFeedback(restaurantId: string, branchId?: string | null, take = 12) {
  const rows = await prisma.feedback.findMany({ where: { restaurantId, status: 'APPROVED',
    isPublished: true, consentPublish: true,
    ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}) },
    orderBy: { createdAt: 'desc' }, take });
  const all = await prisma.feedback.findMany({ where: { restaurantId, status: 'APPROVED',
    isPublished: true, consentPublish: true }, select: { rating: true } });
  return { items: rows.map(publicFeedback), summary: ratingSummary(all.map((r) => r.rating)) };
}

export async function listFeedbackForAdmin(actor: CurrentUser,
  filters: { status?: string; branchId?: string } = {}) {
  requirePerm(actor, 'feedback.view');
  const scope = await branchScope(actor);
  const branchFilter = filters.branchId ? [filters.branchId] : scope;
  return prisma.feedback.findMany({ where: { restaurantId: actor.restaurantId,
    ...(filters.status ? { status: filters.status as never } : {}),
    ...(branchFilter ? { OR: [{ branchId: { in: branchFilter } }, { branchId: null }] } : {}) },
    orderBy: { createdAt: 'desc' }, take: 200,
    include: { customer: { select: { id: true, name: true, email: true, phone: true } },
      order: { select: { number: true } }, branch: { select: { name: true } } } });
}

export async function moderateFeedback(id: string, to: 'APPROVED' | 'REJECTED', actor: CurrentUser) {
  requirePerm(actor, 'feedback.moderate');
  const fb = await prisma.feedback.findFirst({ where: { id, restaurantId: actor.restaurantId } });
  if (!fb) throw new Error('Feedback not found.');
  if (!moderateTransition(fb.status, to)) throw new Error(`Feedback is already ${fb.status}.`);
  const updated = await prisma.feedback.update({ where: { id }, data: {
    status: to, moderatedById: actor.id, moderatedAt: new Date(),
    // Rejecting always unpublishes; approving does not auto-publish.
    ...(to === 'REJECTED' ? { isPublished: false } : {}) } });
  await audit(actor.id, `feedback.${to.toLowerCase()}`, id);
  return updated;
}

export async function setFeedbackPublished(id: string, publish: boolean, actor: CurrentUser) {
  requirePerm(actor, 'feedback.moderate');
  const fb = await prisma.feedback.findFirst({ where: { id, restaurantId: actor.restaurantId },
    include: { customer: true } });
  if (!fb) throw new Error('Feedback not found.');
  if (publish && !canPublish(fb))
    throw new Error(fb.status !== 'APPROVED'
      ? 'Approve the feedback before publishing it.'
      : 'The customer did not consent to publication.');
  const updated = await prisma.feedback.update({ where: { id }, data: { isPublished: publish } });
  await audit(actor.id, publish ? 'feedback.publish' : 'feedback.unpublish', id);
  if (publish && fb.customerId) {
    await notify({ restaurantId: actor.restaurantId, event: 'feedback.published',
      recipient: fb.customer?.email ?? fb.customer?.phone, customerId: fb.customerId,
      vars: { customerName: fb.displayName },
      idempotencyKey: `feedback:${id}:published` }).catch(() => {});
  }
  return updated;
}

export async function respondToFeedback(id: string, response: string, actor: CurrentUser) {
  requirePerm(actor, 'feedback.moderate');
  const text = z.string().trim().min(1).max(1000).parse(response);
  const fb = await prisma.feedback.findFirst({ where: { id, restaurantId: actor.restaurantId } });
  if (!fb) throw new Error('Feedback not found.');
  const updated = await prisma.feedback.update({ where: { id }, data: {
    adminResponse: text, respondedById: actor.id, respondedAt: new Date() } });
  await audit(actor.id, 'feedback.respond', id);
  return updated;
}
