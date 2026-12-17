import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let svc: any; let prisma: any; let actor: any; let item: any; let zone: any;
const created: string[] = []; const shifts: string[] = [];
const phone = '+92 300 9999999';

describe.skipIf(!hasDb)('Phase 5 ordering + POS (integration)', () => {
  beforeAll(async () => {
    svc = await import('@/server/orders');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId,
      permissions: new Set(['orders.create', 'orders.update', 'orders.cancel', 'orders.refund',
        'orders.apply_discount', 'register.manage', 'finance.manage']) };
    item = await prisma.menuItem.findFirst({ where: { restaurantId: admin.restaurantId, isActive: true, isAvailable: true },
      orderBy: { sortOrder: 'asc' }, include: { addOnGroups: { include: { addOns: true } }, variants: true } });
    zone = await prisma.deliveryZone.findFirst({ where: { restaurantId: admin.restaurantId, isActive: true } });
    // Ensure ordering is possible regardless of clock: open all day in settings checks use opening hours;
    // POS channel bypasses website-hours check, website tests use quote/validation paths.
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.payment.deleteMany({ where: { orderId: { in: created } } });
    await prisma.order.deleteMany({ where: { id: { in: created } } });
    await prisma.cashMovement.deleteMany({ where: { shiftId: { in: shifts } } });
    await prisma.cashRegisterShift.deleteMany({ where: { id: { in: shifts } } });
    await prisma.$disconnect();
  });

  it('creates POS order with snapshots immune to later menu price edits', async () => {
    const order = await svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone,
      lines: [{ menuItemId: item.id, quantity: 2, addOnIds: [] }] }, actor);
    created.push(order.id);
    expect(order.number).toMatch(/^MG-/);
    expect(order.paymentStatus).toBe('UNPAID');
    const unit = Number(order.items[0].unitPrice);
    const original = item.price;
    await prisma.menuItem.update({ where: { id: item.id }, data: { price: Number(original) + 777 } });
    const after = await prisma.order.findUnique({ where: { id: order.id }, include: { items: true } });
    expect(Number(after.items[0].unitPrice)).toBe(unit);
    expect(Number(after.grandTotal)).toBe(Number(order.grandTotal));
    await prisma.menuItem.update({ where: { id: item.id }, data: { price: original } });
  });

  it('coupon DEMO10, split/partial payment and refund with permission + reason', async () => {
    const order = await svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone, couponCode: 'DEMO10',
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor);
    created.push(order.id);
    expect(Number(order.discountTotal)).toBeGreaterThan(0);
    const total = Number(order.grandTotal);
    const half = Math.floor(total / 2);
    let o = await svc.recordPayment(order.id, { amount: half, method: 'CASH' }, actor);
    expect(o.paymentStatus).toBe('PARTIALLY_PAID');
    await expect(svc.recordPayment(order.id, { amount: total, method: 'CASH' }, actor)).rejects.toThrow(/exceeds the balance/);
    o = await svc.recordPayment(order.id, { amount: Math.round((total - half) * 100) / 100, method: 'CARD' }, actor);
    expect(o.paymentStatus).toBe('PAID');
    await expect(svc.recordPayment(order.id, { amount: 10, method: 'CASH', kind: 'REFUND' }, actor)).rejects.toThrow(/reason/);
    const noPerm = { ...actor, permissions: new Set(['orders.update']) };
    await expect(svc.recordPayment(order.id, { amount: 10, method: 'CASH', kind: 'REFUND', reason: 'x' }, noPerm))
      .rejects.toThrow(/orders.refund/);
    o = await svc.recordPayment(order.id, { amount: 10, method: 'CASH', kind: 'REFUND', reason: 'Vitest goodwill' }, actor);
    expect(o.paymentStatus).toBe('PARTIALLY_REFUNDED');
  });

  it('status transitions enforced; cancel needs reason', async () => {
    const order = await svc.createOrder({ service: 'DELIVERY', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone, deliveryZoneId: zone.id,
      deliveryAddress: 'Vitest Street 1', lines: [{ menuItemId: item.id, quantity: 3, addOnIds: [] }] }, actor);
    created.push(order.id);
    await expect(svc.transitionOrder(order.id, 'READY', actor)).rejects.toThrow(/cannot move/);
    await svc.transitionOrder(order.id, 'ACCEPTED', actor);
    await svc.transitionOrder(order.id, 'PREPARING', actor);
    await svc.transitionOrder(order.id, 'READY', actor);
    const out = await svc.transitionOrder(order.id, 'OUT_FOR_DELIVERY', actor);
    expect(out.status).toBe('OUT_FOR_DELIVERY');
    await expect(svc.transitionOrder(order.id, 'CANCELLED', actor)).rejects.toThrow(/reason/);
    const done = await svc.transitionOrder(order.id, 'COMPLETED', actor);
    expect(done.status).toBe('COMPLETED');
  });

  it('checkout validation: below delivery minimum and unavailable item rejected', async () => {
    const settings = await svc.getServiceSettings(actor.restaurantId);
    await prisma.serviceSettings.update({ where: { id: settings.id }, data: { deliveryMinOrder: 999999 } });
    await expect(svc.createOrder({ service: 'DELIVERY', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone, deliveryZoneId: zone.id,
      deliveryAddress: 'Vitest Street 1', lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor))
      .rejects.toThrow(/Minimum delivery order/);
    await prisma.serviceSettings.update({ where: { id: settings.id }, data: { deliveryMinOrder: 500 } });
    await prisma.menuItem.update({ where: { id: item.id }, data: { isAvailable: false } });
    await expect(svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone,
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor)).rejects.toThrow(/Sold out/);
    await prisma.menuItem.update({ where: { id: item.id }, data: { isAvailable: true } });
  });

  it('closed service rejected', async () => {
    const settings = await svc.getServiceSettings(actor.restaurantId);
    await prisma.serviceSettings.update({ where: { id: settings.id }, data: { pickupEnabled: false } });
    await expect(svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone,
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor)).rejects.toThrow(/unavailable/);
    await prisma.serviceSettings.update({ where: { id: settings.id }, data: { pickupEnabled: true } });
  });

  it('split by items and combine keep totals consistent', async () => {
    const other = await prisma.menuItem.findFirst({ where: { restaurantId: actor.restaurantId,
      isActive: true, isAvailable: true, id: { not: item.id } }, orderBy: { sortOrder: 'asc' } });
    const order = await svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone,
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] },
        { menuItemId: other.id, quantity: 1, addOnIds: [] }] }, actor);
    created.push(order.id);
    const child = await svc.splitOrderByItems(order.id, [order.items[1].id], actor);
    created.push(child.id);
    const parent = await prisma.order.findUnique({ where: { id: order.id } });
    expect(Number(parent.subtotal) + Number(child.subtotal)).toBeCloseTo(Number(order.subtotal), 2);
    const combined = await svc.combineOrders(order.id, child.id, actor);
    expect(Number(combined.subtotal)).toBeCloseTo(Number(order.subtotal), 2);
  });

  it('register shift: cash sale, variance threshold and close', async () => {
    await prisma.cashRegisterShift.updateMany({ where: { userId: actor.id, status: 'OPEN' },
      data: { status: 'CLOSED', closedAt: new Date() } });
    const shift = await svc.openShift(actor, 5000);
    shifts.push(shift.id);
    const order = await svc.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Vitest Guest', customerPhone: phone,
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor);
    created.push(order.id);
    await svc.recordPayment(order.id, { amount: Number(order.grandTotal), method: 'CASH' }, actor);
    await svc.cashMovement(shift.id, 'CASH_OUT', 200, 'Vitest supplies', actor);
    const summary = await svc.shiftSummary(shift.id);
    expect(summary.expected).toBeCloseTo(5000 + Number(order.grandTotal) - 200, 2);
    await expect(svc.closeShift(shift.id, summary.expected + 100000, actor)).rejects.toThrow(/threshold/);
    const closed = await svc.closeShift(shift.id, summary.expected - 50, actor);
    expect(closed.status).toBe('CLOSED');
    expect(Number(closed.variance)).toBe(-50);
  });
});
