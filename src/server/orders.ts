import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { getRestaurant } from '@/server/cms';
import { discountedPrice, itemAvailability, servicePrice, validateAddOnSelection } from '@/lib/menu';
import { canTransition, computeTotals, derivePaymentStatus, expectedCash, round2, serviceKey,
  type OrderServiceKey, type OrderStatusKey } from '@/lib/orders';
import { evaluatePromotion, promoInWindow } from '@/lib/promotions';
import { checkRedeem } from '@/lib/loyalty';

import { deductOrderStock, reverseOrderStock, stockManagedShortages } from '@/server/inventory';

export const cartLineSchema = z.object({
  menuItemId: z.string().min(1), quantity: z.number().int().min(1).max(50),
  variantId: z.string().optional().nullable(), addOnIds: z.array(z.string()).max(30).default([]),
  notes: z.string().max(500).optional().nullable(),
});
export const checkoutSchema = z.object({
  service: z.enum(['DINE_IN', 'PICKUP', 'DELIVERY']),
  channel: z.enum(['WEBSITE', 'POS', 'ADMIN', 'PHONE']).default('WEBSITE'),
  customerName: z.string().min(1).max(120), customerPhone: z.string().min(5).max(30),
  customerEmail: z.string().email().optional().nullable(),
  lines: z.array(cartLineSchema).min(1).max(60),
  couponCode: z.string().max(40).optional().nullable(),
  manualDiscount: z.number().min(0).optional(),
  tableId: z.string().optional().nullable(), reservationId: z.string().optional().nullable(),
  tableSessionId: z.string().optional().nullable(),
  deliveryZoneId: z.string().optional().nullable(), deliveryAddress: z.string().max(500).optional().nullable(),
  deliveryInstructions: z.string().max(500).optional().nullable(),
  pickupAt: z.coerce.date().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  branchId: z.string().optional().nullable(),
  paymentMethodChoice: z.enum(['COD', 'CASH_AT_RESTAURANT', 'BANK_TRANSFER', 'QR']).optional().nullable(),
  receiptToken: z.string().max(200).optional().nullable(),
  transactionReference: z.string().max(120).optional().nullable(),
  walkIn: z.boolean().optional(),
  loyaltyPointsToRedeem: z.number().int().min(0).max(1000000).optional(),
  draft: z.boolean().optional(), idempotencyKey: z.string().max(80).optional().nullable(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type Actor = { id: string; restaurantId: string; permissions: Set<string> } | null;
/** Signed-in customer account (Phase 10), resolved server-side from the session cookie. */
export type CustomerActor = { customerId: string } | null;

const orderInclude = {
  items: { include: { options: true }, orderBy: { createdAt: 'asc' as const } },
  payments: { orderBy: { createdAt: 'asc' as const } },
  history: { orderBy: { createdAt: 'asc' as const } },
  table: true, deliveryZone: true, customer: true, branch: true, paymentReceipts: true,
} as const;

export async function getServiceSettings(restaurantId: string) {
  return prisma.serviceSettings.upsert({ where: { restaurantId }, update: {}, create: { restaurantId } });
}
async function audit(actorId: string | null, action: string, entityId: string, metadata?: object) {
  await prisma.auditLog.create({ data: { actorId, action, entityType: 'order', entityId, metadata } }).catch(() => {});
}
const ref = () => `MG-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

function serviceOpenNow(hours: { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean }[], now: Date) {
  const today = hours.find((h) => h.dayOfWeek === now.getDay());
  if (!today || today.isClosed) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = today.opensAt.split(':').map(Number); const [ch, cm] = today.closesAt.split(':').map(Number);
  const open = oh * 60 + om; let close = ch * 60 + cm; if (close <= open) close += 1440;
  return (mins >= open && mins < close) || (mins + 1440 >= open && mins + 1440 < close);
}

/** Price + validate cart lines server-side; snapshots immune to later menu edits (§12.5). */
async function buildLines(restaurantId: string, input: CheckoutInput, now: Date, branchId?: string | null) {
  const svc = serviceKey(input.service);
  const ids = [...new Set(input.lines.map((l) => l.menuItemId))];
  const [items, promos] = await Promise.all([
    prisma.menuItem.findMany({ where: { id: { in: ids }, restaurantId },
      include: { category: true, variants: true, addOnGroups: { include: { addOns: true } },
        addOnGroupAssignments: { include: { group: { include: { addOns: true } } } },
        branchMenuItems: branchId ? { where: { branchId } } : false } }),
    prisma.promotion.findMany({ where: { restaurantId, isActive: true, code: null, customerId: null } }),
  ]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const built = [];
  for (const line of input.lines) {
    const rawItem = byId.get(line.menuItemId);
    if (!rawItem) throw new Error('A dish in your cart is no longer on the menu.');
    const bi = branchId ? rawItem.branchMenuItems?.[0] : undefined;
    if (branchId && (!bi?.isEnabled || !bi.isPublished))
      throw new Error(`${rawItem.name} is not available at the selected branch.`);
    const item = { ...rawItem,
      price: bi?.priceOverride ?? rawItem.price,
      isAvailable: rawItem.isAvailable && (bi?.isAvailable ?? true),
      addOnGroups: [...rawItem.addOnGroups,
        ...rawItem.addOnGroupAssignments.map((a) => a.group)
          .filter((g) => !rawItem.addOnGroups.some((x) => x.id === g.id))] };
    const avail = itemAvailability(item, now, svc);
    if (!avail.available) throw new Error(`${item.name}: ${avail.reason}`);
    const variant = line.variantId ? item.variants.find((v) => v.id === line.variantId) : item.variants.find((v) => v.isDefault);
    if (line.variantId && (!variant || !variant.isAvailable)) throw new Error(`${item.name}: selected portion is unavailable.`);
    const options: { groupName: string; optionName: string; priceDelta: number }[] = [];
    if (variant) options.push({ groupName: 'Portion', optionName: variant.name, priceDelta: Number(variant.priceDelta) });
    for (const group of item.addOnGroups) {
      const chosen = group.addOns.filter((a) => line.addOnIds.includes(a.id));
      const err = validateAddOnSelection(group, chosen.length);
      if (err) throw new Error(`${item.name}: ${err}`);
      for (const a of chosen) {
        if (!a.isAvailable) throw new Error(`${item.name}: ${a.name} is unavailable.`);
        options.push({ groupName: group.name, optionName: a.name, priceDelta: Number(a.priceDelta) });
      }
    }
    const unknown = line.addOnIds.filter((id) => !item.addOnGroups.some((g) => g.addOns.some((a) => a.id === id)));
    if (unknown.length) throw new Error(`${item.name}: an add-on selection is invalid.`);
    const listUnit = round2(servicePrice(item, svc) + options.reduce((s, o) => s + o.priceDelta, 0));
    // Automatic item/category promotions (§22); BOGO is cart-level (quoteOrder).
    const promo = promos
      .filter((pr) => pr.discountType !== 'BOGO'
        && (!pr.menuItemId || pr.menuItemId === item.id)
        && (!pr.categoryId || pr.categoryId === item.categoryId)
        && promoInWindow(pr, { service: input.service, now, branchId: branchId ?? null }))
      .sort((a, b) => discountedPrice(listUnit, a) - discountedPrice(listUnit, b))[0] ?? null;
    const unitPrice = promo ? discountedPrice(listUnit, promo) : listUnit;
    if (item.stockManaged) {
      const shortages = await stockManagedShortages(item.id, line.quantity);
      if (shortages.length) throw new Error(`${item.name} is sold out (insufficient stock: ${shortages.join(', ')}).`);
    }
    built.push({ menuItemId: item.id, categoryId: item.categoryId, nameSnapshot: item.name, skuSnapshot: item.sku,
      categorySnapshot: item.category.name, kitchenStationSnapshot: item.kitchenStation,
      kitchenStationId: item.kitchenStationId, prepTimeSnapshot: item.prepTimeMinutes,
      unitPrice, listUnitPrice: listUnit, quantity: line.quantity,
      lineTotal: round2(unitPrice * line.quantity), notes: line.notes ?? null, options });
  }
  return built;
}

/** Quote without persisting — checkout page shows the same totals the server will charge. */
export async function quoteOrder(raw: unknown, actor: Actor = null, customer: CustomerActor = null) {
  const input = checkoutSchema.parse(raw);
  const restaurant = actor ? await prisma.restaurant.findUnique({ where: { id: actor.restaurantId } }) : await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  const settings = await getServiceSettings(restaurant.id);
  const branch = input.branchId ? await prisma.branch.findFirst({
    where: { id: input.branchId, restaurantId: restaurant.id, isActive: true },
    include: { openingHours: true } }) : null;
  if (input.branchId && !branch) throw new Error('Selected branch is not available.');
  if (branch) {
    const { branchStatus } = await import('@/lib/branches');
    const st = branchStatus(branch, branch.openingHours);
    if (!st.accepting && input.channel === 'WEBSITE' && !input.draft)
      throw new Error(`${branch.name} is ${st.label.toLowerCase()} — please choose another branch or try later.`);
    const svcOn = input.service === 'DINE_IN' ? branch.dineInEnabled
      : input.service === 'PICKUP' ? branch.pickupEnabled : branch.deliveryEnabled;
    if (!svcOn) throw new Error(`${input.service.replace('_', '-').toLowerCase()} is not available at ${branch.name}.`);
    if (input.paymentMethodChoice) {
      const { paymentOptions } = await import('@/lib/branches');
      if (!paymentOptions(branch, input.service).some((o) => o.key === input.paymentMethodChoice))
        throw new Error('That payment method is not available at the selected branch.');
    }
  }
  const lines = await buildLines(restaurant.id, input, new Date(), branch?.id ?? null);
  const subtotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const promoLines = lines.map((l) => ({ menuItemId: l.menuItemId, categoryId: l.categoryId,
    unitPrice: l.unitPrice, quantity: l.quantity }));
  const promoCtx = { service: input.service, branchId: branch?.id ?? null,
    customerId: customer?.customerId ?? null };
  let coupon = 0; let promotionId: string | null = null;
  // Automatic BOGO offers (no code) — best single offer wins (§22).
  const autoBogos = await prisma.promotion.findMany({ where: { restaurantId: restaurant.id,
    isActive: true, code: null, customerId: null, discountType: 'BOGO' } });
  for (const promo of autoBogos) {
    const res = evaluatePromotion(promo, promoLines, promoCtx);
    if (!('error' in res) && res.discount > coupon) { coupon = res.discount; promotionId = promo.id; }
  }
  if (input.couponCode) {
    const promo = await prisma.promotion.findFirst({ where: { restaurantId: restaurant.id,
      code: { equals: input.couponCode.trim(), mode: 'insensitive' } } });
    if (!promo) throw new Error('Coupon code not recognised.');
    const res = evaluatePromotion(promo, promoLines, promoCtx);
    if ('error' in res) throw new Error(res.error);
    if (promo.usageLimit != null) {
      const used = await prisma.promotionUsage.count({ where: { promotionId: promo.id } });
      if (used >= promo.usageLimit) throw new Error('This coupon has reached its usage limit.');
    }
    if (promo.perCustomerLimit != null) {
      const used = await prisma.promotionUsage.count({ where: { promotionId: promo.id,
        OR: [...(customer ? [{ customerId: customer.customerId }] : []),
          { customerPhone: input.customerPhone }] } });
      if (used >= promo.perCustomerLimit) throw new Error('You have already used this coupon the maximum number of times.');
    }
    coupon = round2(coupon + res.discount); promotionId = promo.id;
  }
  // Loyalty redemption (§20.2): account required, balance/min/cap enforced server-side.
  let loyaltyPoints = 0; let loyaltyDiscount = 0;
  if ((input.loyaltyPointsToRedeem ?? 0) > 0) {
    if (!customer) throw new Error('Sign in to your account to redeem loyalty points.');
    const account = await prisma.customer.findUnique({ where: { id: customer.customerId } });
    if (!account || account.restaurantId !== restaurant.id) throw new Error('Customer account not found.');
    if (account.status !== 'ACTIVE') throw new Error('This account is not active — please contact the restaurant.');
    const { getLoyaltySettings } = await import('@/server/loyalty');
    const loyaltySettings = await getLoyaltySettings(restaurant.id);
    const check = checkRedeem(input.loyaltyPointsToRedeem!, account.loyaltyPoints,
      Math.max(0, subtotal - coupon), loyaltySettings);
    if ('error' in check) throw new Error(check.error);
    loyaltyPoints = check.points; loyaltyDiscount = check.discount;
  }
  let zone = null;
  if (input.service === 'DELIVERY') {
    if (!input.deliveryZoneId || !input.deliveryAddress?.trim()) throw new Error('Delivery needs an address and a delivery zone.');
    zone = await prisma.deliveryZone.findFirst({ where: { id: input.deliveryZoneId, restaurantId: restaurant.id, isActive: true, ...(branch ? { OR: [{ branchId: branch.id }, { branchId: null }] } : {}) } });
    if (!zone) throw new Error('Selected delivery zone is not available.');
    const min = Math.max(Number(branch?.deliveryMinOrder ?? settings.deliveryMinOrder), Number(zone.minOrder ?? 0));
    if (subtotal < min) throw new Error(`Minimum delivery order is ${restaurant.currency} ${min}.`);
  }
  const totals = computeTotals({ lines, couponDiscount: round2(coupon + loyaltyDiscount), manualDiscount: input.manualDiscount ?? 0,
    taxRatePercent: Number(branch?.taxRatePercent ?? settings.taxRatePercent),
    serviceChargePercent: input.service === 'DINE_IN'
      ? Number(branch?.serviceChargePercent ?? settings.serviceChargePercent) : 0,
    deliveryFee: zone ? Number(zone.fee) : branch && input.service === 'DELIVERY' ? Number(branch.deliveryFee) : 0 });
  return { input, restaurant, settings, lines, totals, couponDiscount: coupon, promotionId, zone, branch, loyaltyPoints, loyaltyDiscount };
}

export async function createOrder(raw: unknown, actor: Actor = null, customer: CustomerActor = null) {
  const q = await quoteOrder(raw, actor, customer);
  const { input, restaurant, settings, lines, totals } = q;
  const now = new Date();
  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: orderInclude });
    if (existing) return existing;
  }
  const enabled = input.service === 'DINE_IN' ? settings.dineInEnabled : input.service === 'PICKUP' ? settings.pickupEnabled : settings.deliveryEnabled;
  if (!enabled) throw new Error(`${input.service.replace('_', '-').toLowerCase()} ordering is currently unavailable.`);
  if (!actor && !customer && !settings.guestCheckoutEnabled) throw new Error('Guest checkout is disabled — please sign in or call the restaurant to order.');
  if ((input.manualDiscount ?? 0) > 0 && !(actor && actor.permissions.has('orders.apply_discount')))
    throw new Error('Applying a manual discount needs the orders.apply_discount permission.');
  if (!input.draft && input.channel === 'WEBSITE') {
    const hours = await prisma.openingHours.findMany({ where: { restaurantId: restaurant.id } });
    if (hours.length && !serviceOpenNow(hours, now)) throw new Error('The restaurant is closed right now — please order during opening hours.');
  }
  if (input.service === 'DINE_IN' && input.channel === 'WEBSITE' && !input.tableId && !input.reservationId && !input.walkIn)
    throw new Error('Dine-in orders need a table, a reservation, or walk-in selected.');
  if (input.tableId) {
    const t = await prisma.diningTable.findFirst({ where: { id: input.tableId, restaurantId: restaurant.id, isActive: true } });
    if (!t) throw new Error('Selected table is not available.');
  }
  if (input.reservationId) {
    const r = await prisma.reservation.findFirst({ where: { id: input.reservationId, restaurantId: restaurant.id } });
    if (!r || ['CANCELLED', 'REJECTED', 'NO_SHOW'].includes(r.status)) throw new Error('Reservation reference is not valid for ordering.');
  }
  let pickupAt: Date | null = null;
  if (input.service === 'PICKUP') {
    pickupAt = input.pickupAt ?? new Date(now.getTime() + settings.pickupPrepMinutes * 60000);
    if (pickupAt.getTime() < now.getTime() + 5 * 60000) throw new Error('Pickup time must be at least a few minutes from now.');
    const slotMs = settings.pickupSlotMinutes * 60000;
    const slotStart = new Date(Math.floor(pickupAt.getTime() / slotMs) * slotMs);
    const inSlot = await prisma.order.count({ where: { restaurantId: restaurant.id,
      ...(input.branchId ? { branchId: input.branchId } : {}), service: 'PICKUP',
      status: { notIn: ['CANCELLED', 'COMPLETED'] }, pickupAt: { gte: slotStart, lt: new Date(slotStart.getTime() + slotMs) } } });
    if (inSlot >= settings.pickupMaxPerSlot) throw new Error('That pickup slot is full — please choose another time.');
  }
  const status = input.draft ? 'DRAFT' as const
    : settings.orderAcceptanceMode === 'MANUAL' && input.channel === 'WEBSITE' ? 'PENDING_CONFIRMATION' as const : 'CONFIRMED' as const;
  const order = await prisma.$transaction(async (tx) => {
    // Signed-in account wins; otherwise upsert a guest profile by phone.
    const account = customer ? await tx.customer.findUnique({ where: { id: customer.customerId } }) : null;
    if (customer && (!account || account.restaurantId !== restaurant.id))
      throw new Error('Customer account not found.');
    if (account && account.status !== 'ACTIVE')
      throw new Error('This account is not active — please contact the restaurant.');
    const cust = account ?? await tx.customer.upsert({
      where: { restaurantId_phone: { restaurantId: restaurant.id, phone: input.customerPhone } },
      update: { name: input.customerName, email: input.customerEmail ?? undefined,
        address: input.deliveryAddress ?? undefined },
      create: { restaurantId: restaurant.id, name: input.customerName, phone: input.customerPhone,
        email: input.customerEmail ?? null, address: input.deliveryAddress ?? null },
    });
    const created = await tx.order.create({

      data: { restaurantId: restaurant.id, branchId: q.branch?.id ?? null,
        paymentMethodChoice: input.paymentMethodChoice ?? null,
        paymentVerificationStatus: input.receiptToken ? 'PENDING_VERIFICATION' as const : 'UNPAID' as const,
        estimatedReadyAt: new Date(now.getTime() + ((q.branch?.prepMinutes ?? settings.pickupPrepMinutes)
          + (input.service === 'DELIVERY' ? (q.zone?.estimateMinutes ?? q.branch?.deliveryEstimateMinutes ?? settings.deliveryEstimateMinutes) : 0)) * 60000),
        number: ref(), channel: input.channel, service: input.service,
        status, customerId: cust.id, customerName: input.customerName, customerPhone: input.customerPhone,
        customerEmail: input.customerEmail ?? null, tableId: input.tableId ?? null,
        reservationId: input.reservationId ?? null, tableSessionId: input.tableSessionId ?? null,
        deliveryZoneId: q.zone?.id ?? null, deliveryAddress: input.deliveryAddress ?? null,
        deliveryInstructions: input.deliveryInstructions ?? null, pickupAt,
        subtotal: totals.subtotal, discountTotal: totals.discountTotal, taxTotal: totals.taxTotal,
        serviceChargeTotal: totals.serviceChargeTotal, deliveryFee: totals.deliveryFee, grandTotal: totals.grandTotal,
        couponCode: input.couponCode?.trim().toUpperCase() ?? null, promotionId: q.promotionId,
        loyaltyPointsRedeemed: q.loyaltyPoints, loyaltyDiscount: q.loyaltyDiscount,
        manualDiscount: input.manualDiscount ?? 0, notes: input.notes ?? null,
        createdById: actor?.id ?? null, idempotencyKey: input.idempotencyKey ?? null,
        items: { create: lines.map(({ options, categoryId: _c, ...l }) => { void _c; return { ...l, options: { create: options } }; }) },
        history: { create: { toStatus: status, actorId: actor?.id ?? null } },
      }, include: orderInclude });
    if (q.promotionId && q.couponDiscount > 0)
      await tx.promotionUsage.create({ data: { promotionId: q.promotionId, customerId: cust.id,
        orderId: created.id, customerPhone: input.customerPhone, discountAmount: q.couponDiscount } });
    if (q.loyaltyPoints > 0) {
      const { redeemInTx } = await import('@/server/loyalty');
      await redeemInTx(tx, { restaurantId: restaurant.id, customerId: cust.id,
        points: q.loyaltyPoints, discount: q.loyaltyDiscount, orderId: created.id });
    }
    return created;
  });
  if (input.receiptToken) {
    const { attachReceiptToOrder } = await import('@/server/branches');
    await attachReceiptToOrder(order.id, input.receiptToken, totals.grandTotal);
  }
  await audit(actor?.id ?? null, 'order.create', order.id, { number: order.number, channel: input.channel, branchId: q.branch?.id ?? null });
  if (status !== 'DRAFT') {
    const { notify } = await import('@/server/notifications');
    const vars = { customerName: order.customerName, orderNumber: order.number,
      service: order.service, total: `${restaurant.currency} ${Number(order.grandTotal)}` };
    await notify({ restaurantId: restaurant.id, event: 'order.created',
      recipient: order.customerEmail ?? order.customerPhone, customerId: order.customerId,
      branchId: order.branchId, orderId: order.id, vars,
      idempotencyKey: `order:${order.id}:created` }).catch(() => {});
    await notify({ restaurantId: restaurant.id, event: 'staff.new_order',
      recipient: 'staff', branchId: order.branchId, orderId: order.id, vars,
      idempotencyKey: `order:${order.id}:staff_new` }).catch(() => {});
  }
  await deductOrderStock(order.id, actor).catch(() => {}); // §16.3, idempotent
  if (order.tableId && status !== 'DRAFT')
    await prisma.diningTable.updateMany({ where: { id: order.tableId, status: { in: ['AVAILABLE', 'RESERVED', 'SEATED', 'WAITING_ORDER'] } },
      data: { status: 'ORDERING' } }).catch(() => {});
  return order;
}

async function recompute(orderId: string) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, payments: true } });
  const settings = await getServiceSettings(order.restaurantId);
  const totals = computeTotals({ lines: order.items.map((i) => ({ unitPrice: Number(i.unitPrice), quantity: i.quantity })),
    couponDiscount: Math.max(0, Number(order.discountTotal) - Number(order.manualDiscount)), // includes loyalty bucket
    manualDiscount: Number(order.manualDiscount), taxRatePercent: Number(settings.taxRatePercent),
    serviceChargePercent: order.service === 'DINE_IN' ? Number(settings.serviceChargePercent) : 0,
    deliveryFee: Number(order.deliveryFee) });
  const paid = order.payments.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = order.payments.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + Number(p.amount), 0);
  return prisma.order.update({ where: { id: orderId }, data: { subtotal: totals.subtotal,
    discountTotal: totals.discountTotal, taxTotal: totals.taxTotal, serviceChargeTotal: totals.serviceChargeTotal,
    grandTotal: totals.grandTotal, paymentStatus: derivePaymentStatus(totals.grandTotal, paid, refunded) },
    include: orderInclude });
}

export async function transitionOrder(orderId: string, to: OrderStatusKey, actor: Actor, reason?: string) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!canTransition(order.status, to, order.service))
    throw new Error(`Order cannot move from ${order.status} to ${to}.`);
  if (to === 'CANCELLED' && !reason?.trim()) throw new Error('Cancelling an order needs a reason.');
  const updated = await prisma.$transaction(async (tx) => {
    const o = await tx.order.update({ where: { id: orderId },
      data: { status: to, cancelReason: to === 'CANCELLED' ? reason : order.cancelReason }, include: orderInclude });
    await tx.orderStatusHistory.create({ data: { orderId, fromStatus: order.status, toStatus: to, actorId: actor?.id ?? null, reason: reason ?? null } });
    return o;
  });
  await audit(actor?.id ?? null, `order.${to.toLowerCase()}`, orderId, { reason });
  if (to === 'CANCELLED') {
    await reverseOrderStock(orderId, actor).catch(() => {});
    const { reverseOrderLoyalty } = await import('@/server/loyalty');
    await reverseOrderLoyalty(orderId).catch(() => {});
    await prisma.promotionUsage.deleteMany({ where: { orderId } }).catch(() => {});
  } else await deductOrderStock(orderId, actor).catch(() => {});
  let pointsEarned = 0;
  if (to === 'COMPLETED') {
    const { earnForOrder } = await import('@/server/loyalty');
    const entry = await earnForOrder(orderId).catch(() => null);
    pointsEarned = entry?.points ?? 0;
  }
  const eventByStatus: Record<string, string> = { ACCEPTED: 'order.accepted', READY: 'order.ready',
    OUT_FOR_DELIVERY: 'order.out_for_delivery', COMPLETED: 'order.completed', CANCELLED: 'order.cancelled' };
  if (eventByStatus[to]) {
    const { notify } = await import('@/server/notifications');
    await notify({ restaurantId: updated.restaurantId, event: eventByStatus[to],
      recipient: updated.customerEmail ?? updated.customerPhone, customerId: updated.customerId,
      branchId: updated.branchId, orderId,
      vars: { customerName: updated.customerName, orderNumber: updated.number,
        service: updated.service, total: Number(updated.grandTotal),
        pointsEarned, reason: reason ?? '' },
      idempotencyKey: `order:${orderId}:${to.toLowerCase()}` }).catch(() => {});
  }
  return prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
}

export async function recordPayment(orderId: string, input: { amount: number; method: string; kind?: 'PAYMENT' | 'REFUND'; reference?: string; reason?: string }, actor: Actor) {
  const kind = input.kind ?? 'PAYMENT';
  if (!(input.amount > 0)) throw new Error('Payment amount must be positive.');
  if (kind === 'REFUND') {
    if (!actor?.permissions.has('orders.refund')) throw new Error('Refunds need the orders.refund permission.');
    if (!input.reason?.trim()) throw new Error('A refund needs a reason.');
  }
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
  if (order.status === 'CANCELLED' && kind === 'PAYMENT') throw new Error('Cannot take payment on a cancelled order.');
  const paid = order.payments.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = order.payments.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + Number(p.amount), 0);
  if (kind === 'PAYMENT' && round2(paid - refunded + input.amount) > Number(order.grandTotal) + 0.005)
    throw new Error(`Amount exceeds the balance due (${round2(Number(order.grandTotal) - paid + refunded)}).`);
  if (kind === 'REFUND' && input.amount > round2(paid - refunded)) throw new Error('Refund exceeds the amount paid.');
  const shift = actor && input.method === 'CASH'
    ? await prisma.cashRegisterShift.findFirst({ where: { userId: actor.id, status: 'OPEN' } }) : null;
  const createdPayment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({ data: { orderId, kind, method: input.method as never, amount: input.amount,
      reference: input.reference ?? null, reason: input.reason ?? null, actorId: actor?.id ?? null,
      registerShiftId: shift?.id ?? null } });
    if (shift) await tx.cashMovement.create({ data: { shiftId: shift.id,
      type: kind === 'PAYMENT' ? 'SALE' : 'REFUND', amount: kind === 'PAYMENT' ? input.amount : -input.amount,
      orderId, actorId: actor?.id ?? null, reason: `Order ${order.number}` } });
    return created;
  });
  await import('@/server/finance').then((m) => m.syncOrderPayment(createdPayment.id, actor?.id ?? null)).catch(() => {});
  await audit(actor?.id ?? null, kind === 'PAYMENT' ? 'order.payment' : 'order.refund', orderId,
    { amount: input.amount, method: input.method, reason: input.reason });
  return recompute(orderId);
}

export async function addItemsToOrder(orderId: string, linesRaw: unknown, actor: Actor) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (['COMPLETED', 'CANCELLED'].includes(order.status)) throw new Error('Items cannot be added to a closed order.');
  const lines = z.array(cartLineSchema).min(1).parse(linesRaw);
  const built = await buildLines(order.restaurantId,
    { service: order.service, lines } as CheckoutInput, new Date());
  await prisma.$transaction(built.map(({ options, categoryId: _c, ...l }) => { void _c;
    return prisma.orderItem.create({ data: { ...l, orderId, options: { create: options } } }); }));
  await audit(actor?.id ?? null, 'order.add_items', orderId, { count: built.length });
  return recompute(orderId);
}

export async function applyManualDiscount(orderId: string, amount: number, actor: Actor) {
  if (!actor?.permissions.has('orders.apply_discount')) throw new Error('Discounts need the orders.apply_discount permission.');
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (['COMPLETED', 'CANCELLED'].includes(order.status)) throw new Error('Cannot discount a closed order.');
  if (amount < 0 || amount > Number(order.subtotal)) throw new Error('Discount must be between 0 and the subtotal.');
  await prisma.order.update({ where: { id: orderId }, data: { manualDiscount: amount } });
  await audit(actor.id, 'order.discount', orderId, { amount });
  return recompute(orderId);
}

export async function transferTable(orderId: string, tableId: string, actor: Actor) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const table = await prisma.diningTable.findFirst({ where: { id: tableId, restaurantId: order.restaurantId, isActive: true } });
  if (!table) throw new Error('Target table is not available.');
  const updated = await prisma.order.update({ where: { id: orderId },
    data: { tableId, service: 'DINE_IN' }, include: orderInclude });
  await prisma.diningTable.update({ where: { id: tableId }, data: { status: 'ORDERING' } }).catch(() => {});
  await audit(actor?.id ?? null, 'order.transfer_table', orderId, { to: table.number });
  return updated;
}

/** Split selected items into a new bill (§13.2). */
export async function splitOrderByItems(orderId: string, itemIds: string[], actor: Actor) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const moving = order.items.filter((i) => itemIds.includes(i.id));
  if (!moving.length || moving.length === order.items.length)
    throw new Error('Select some, but not all, items to split.');
  const child = await prisma.order.create({ data: { restaurantId: order.restaurantId, number: ref(),
    channel: order.channel, service: order.service, status: order.status, customerId: order.customerId,
    customerName: order.customerName, customerPhone: order.customerPhone, tableId: order.tableId,
    deliveryZoneId: order.deliveryZoneId, deliveryAddress: order.deliveryAddress, pickupAt: order.pickupAt,
    deliveryFee: 0, splitFromId: order.id, createdById: actor?.id ?? null,
    history: { create: { toStatus: order.status, actorId: actor?.id ?? null, reason: `Split from ${order.number}` } } } });
  await prisma.orderItem.updateMany({ where: { id: { in: moving.map((i) => i.id) } }, data: { orderId: child.id } });
  await audit(actor?.id ?? null, 'order.split_items', orderId, { child: child.number });
  await recompute(orderId);
  return recompute(child.id);
}

/** Split a fixed amount into a separate share bill (§13.2). */
export async function splitOrderByAmount(orderId: string, amount: number, actor: Actor) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
  const paid = order.payments.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + Number(p.amount), 0);
  const balance = round2(Number(order.grandTotal) - paid);
  if (!(amount > 0) || amount >= balance) throw new Error(`Split amount must be between 0 and the balance (${balance}).`);
  const child = await prisma.order.create({ data: { restaurantId: order.restaurantId, number: ref(),
    channel: order.channel, service: order.service, status: order.status, customerId: order.customerId,
    customerName: order.customerName, customerPhone: order.customerPhone, tableId: order.tableId,
    subtotal: amount, grandTotal: amount, splitFromId: order.id, createdById: actor?.id ?? null,
    items: { create: { nameSnapshot: `Split share of ${order.number}`, unitPrice: amount,
      listUnitPrice: amount, quantity: 1, lineTotal: amount, isAdjustment: true } },
    history: { create: { toStatus: order.status, actorId: actor?.id ?? null, reason: `Amount split from ${order.number}` } } },
    include: orderInclude });
  // Parent keeps its items; record the share as a negative adjustment so balances stay exact.
  await prisma.orderItem.create({ data: { orderId, nameSnapshot: `Split share moved to ${child.number}`,
    unitPrice: -amount, listUnitPrice: -amount, quantity: 1, lineTotal: -amount, isAdjustment: true } });
  await audit(actor?.id ?? null, 'order.split_amount', orderId, { child: child.number, amount });
  await recompute(orderId);
  return prisma.order.findUniqueOrThrow({ where: { id: child.id }, include: orderInclude });
}

/** Combine another open bill into this one (§13.2). */
export async function combineOrders(targetId: string, sourceId: string, actor: Actor) {
  if (targetId === sourceId) throw new Error('Choose a different order to combine.');
  const [target, source] = await Promise.all([
    prisma.order.findUniqueOrThrow({ where: { id: targetId } }),
    prisma.order.findUniqueOrThrow({ where: { id: sourceId }, include: { payments: true } })]);
  if (['COMPLETED', 'CANCELLED'].includes(target.status) || ['COMPLETED', 'CANCELLED'].includes(source.status))
    throw new Error('Only open orders can be combined.');
  if (source.payments.length) throw new Error('The other order already has payments — settle it separately.');
  await prisma.$transaction([
    prisma.orderItem.updateMany({ where: { orderId: sourceId }, data: { orderId: targetId } }),
    prisma.order.update({ where: { id: sourceId }, data: { status: 'CANCELLED',
      cancelReason: `Combined into ${target.number}`, combinedIntoId: targetId, subtotal: 0, grandTotal: 0 } }),
    prisma.orderStatusHistory.create({ data: { orderId: sourceId, fromStatus: source.status,
      toStatus: 'CANCELLED', actorId: actor?.id ?? null, reason: `Combined into ${target.number}` } }),
  ]);
  await audit(actor?.id ?? null, 'order.combine', targetId, { source: source.number });
  return recompute(targetId);
}

// ---------- Cash register / shift (§13.3) ----------
export async function openShift(actor: NonNullable<Actor>, openingCash: number) {
  if (!actor.permissions.has('register.manage')) throw new Error('Opening a register needs the register.manage permission.');
  const existing = await prisma.cashRegisterShift.findFirst({ where: { userId: actor.id, status: 'OPEN' } });
  if (existing) throw new Error('You already have an open register shift.');
  const shift = await prisma.cashRegisterShift.create({ data: { restaurantId: actor.restaurantId,
    userId: actor.id, openingCash,
    movements: { create: { type: 'OPENING', amount: 0, actorId: actor.id, reason: `Opening float ${openingCash}` } } },
    include: { movements: true } });
  await audit(actor.id, 'register.open', shift.id, { openingCash });
  return shift;
}
export async function cashMovement(shiftId: string, type: 'CASH_IN' | 'CASH_OUT', amount: number, reason: string, actor: NonNullable<Actor>) {
  if (!actor.permissions.has('register.manage')) throw new Error('Cash movements need the register.manage permission.');
  if (!(amount > 0) || !reason.trim()) throw new Error('Cash in/out needs a positive amount and a reason.');
  const shift = await prisma.cashRegisterShift.findFirst({ where: { id: shiftId, restaurantId: actor.restaurantId, status: 'OPEN' } });
  if (!shift) throw new Error('Register shift is not open.');
  const mv = await prisma.cashMovement.create({ data: { shiftId, type,
    amount: type === 'CASH_IN' ? amount : -amount, reason, actorId: actor.id } });
  await audit(actor.id, `register.${type.toLowerCase()}`, shiftId, { amount, reason });
  return mv;
}
export async function shiftSummary(shiftId: string) {
  const shift = await prisma.cashRegisterShift.findUniqueOrThrow({ where: { id: shiftId },
    include: { movements: { orderBy: { createdAt: 'asc' } }, user: true,
      payments: { include: { order: { select: { number: true } } } } } });
  const expected = expectedCash(Number(shift.openingCash), shift.movements);
  const byType = (t: string) => round2(shift.movements.filter((m) => m.type === t).reduce((s, m) => s + Number(m.amount), 0));
  return { shift, expected, sales: byType('SALE'), refunds: byType('REFUND'),
    cashIn: byType('CASH_IN'), cashOut: byType('CASH_OUT') };
}
export async function closeShift(shiftId: string, countedCash: number, actor: NonNullable<Actor>, approveVariance = false) {
  if (!actor.permissions.has('register.manage')) throw new Error('Closing a register needs the register.manage permission.');
  const { shift, expected } = await shiftSummary(shiftId);
  if (shift.status !== 'OPEN') throw new Error('Register shift is already closed.');
  const settings = await getServiceSettings(shift.restaurantId);
  const variance = round2(countedCash - expected);
  const overThreshold = Math.abs(variance) > Number(settings.registerVarianceThreshold);
  if (overThreshold && !(approveVariance && actor.permissions.has('finance.manage')))
    throw new Error(`Variance ${variance} exceeds the threshold (${settings.registerVarianceThreshold}) — a manager with finance permission must approve closing.`);
  const closed = await prisma.cashRegisterShift.update({ where: { id: shiftId }, data: { status: 'CLOSED',
    countedCash, expectedCash: expected, variance, closedAt: new Date(),
    varianceApprovedById: overThreshold ? actor.id : null } });
  await audit(actor.id, 'register.close', shiftId, { expected, countedCash, variance });
  return closed;
}

export { orderInclude };
export type { OrderServiceKey, OrderStatusKey };
