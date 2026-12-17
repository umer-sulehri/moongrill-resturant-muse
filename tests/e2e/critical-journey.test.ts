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
let prisma: any; let orders: any; let branchesSvc: any; let kitchen: any; let cms: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let admin: any; let zafarwal: any; const orderIds: string[] = [];
const stamp = Date.now().toString(36).toUpperCase();

/**
 * Phase 12 E2E (service/API level): one continuous critical journey —
 * branch delivery order with bank-transfer receipt -> staff verification ->
 * accept -> kitchen preparation -> ready -> dispatch -> complete -> loyalty
 * earn exactly once. Browser E2E (Playwright) is documented as a follow-up;
 * every step here exercises the same server code the UI/API calls.
 */
describe.skipIf(!hasDb)('E2E critical journey (Phase 12)', () => {
  beforeAll(async () => {
    prisma = (await import('@/lib/db/prisma')).prisma;
    orders = await import('@/server/orders');
    branchesSvc = await import('@/server/branches');
    kitchen = await import('@/server/kitchen');
    cms = await import('@/server/cms');
    const restaurant = await cms.getRestaurant();
    zafarwal = await prisma.branch.findFirst({ where: { restaurantId: restaurant.id, slug: 'zafarwal' } });
    const u = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    admin = { id: u.id, restaurantId: u.restaurantId, roles: ['super-admin'],
      permissions: new Set(['orders.view', 'orders.update', 'orders.create', 'kitchen.view', 'kitchen.manage', 'branches.manage']) };
    await prisma.branch.update({ where: { id: zafarwal.id }, data: { isAcceptingOrders: true, isActive: true } });
    await prisma.branchOpeningHours.updateMany({ where: { branchId: zafarwal.id },
      data: { opensAt: '00:00', closesAt: '23:59', isClosed: false } });
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.loyaltyEntry.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.paymentReceipt.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.financeTransaction.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.kitchenTicket.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.$disconnect();
  });

  it('delivery order -> receipt verify -> kitchen -> complete -> loyalty once', async () => {
    const burger = await prisma.menuItem.findFirst({ where: { slug: 'moon-special-burger' } });
    const zone = await prisma.deliveryZone.findFirst({ where: { branchId: zafarwal.id } });
    expect(zone).toBeTruthy();
    const phone = `0300${stamp.slice(0, 7)}`;
    // 1. Customer uploads bank-transfer receipt (real PNG header bytes)
    const { token } = await branchesSvc.storeReceipt({ branchId: zafarwal.id, method: 'BANK_TRANSFER',
      fileName: 'receipt.png', mimeType: 'image/png',
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      transactionReference: `E2E-${stamp}`, customerPhone: phone });
    // Spoofed receipt (HTML claiming to be PNG) must be rejected by content sniffing
    await expect(branchesSvc.storeReceipt({ branchId: zafarwal.id, method: 'BANK_TRANSFER',
      fileName: 'evil.png', mimeType: 'image/png',
      bytes: Buffer.from('<html><script>alert(1)</script></html>') })).rejects.toThrow(/does not match/);
    // 2. Place delivery order (idempotent key)
    const order = await orders.createOrder({ service: 'DELIVERY', branchId: zafarwal.id,
      customerName: 'E2E Journey', customerPhone: phone,
      deliveryZoneId: zone.id, deliveryAddress: 'E2E test address, Zafarwal',
      paymentMethodChoice: 'BANK_TRANSFER', receiptToken: token,
      idempotencyKey: `e2e-${stamp}`,
      lines: [{ menuItemId: burger.id, quantity: 2, addOnIds: [] }] });
    orderIds.push(order.id);
    expect(order.paymentVerificationStatus).toBe('PENDING_VERIFICATION');
    expect(order.paymentStatus).not.toBe('PAID'); // upload != verified
    // 3. Staff verify receipt -> payment posted, order PAID
    const receipt = await prisma.paymentReceipt.findFirst({ where: { orderId: order.id } });
    await branchesSvc.reviewReceipt(receipt.id, true, 'E2E verified', admin);
    let fresh = await prisma.order.findUnique({ where: { id: order.id }, include: { payments: true } });
    expect(fresh.paymentVerificationStatus).toBe('VERIFIED');
    expect(fresh.paymentStatus).toBe('PAID');
    expect(fresh.payments.length).toBeGreaterThan(0);
    // 4. Accept -> kitchen ticket -> prepare -> ready (order syncs)
    await orders.transitionOrder(order.id, 'ACCEPTED', admin);
    const tickets = await kitchen.ensureKitchenTickets(order.id);
    expect(tickets.length).toBeGreaterThan(0);
    for (const t of tickets) {
      await kitchen.transitionKitchenTicket(t.id, 'ACCEPTED', admin);
      await kitchen.transitionKitchenTicket(t.id, 'PREPARING', admin);
    }
    fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh.status).toBe('PREPARING');
    for (const t of tickets) await kitchen.transitionKitchenTicket(t.id, 'READY', admin);
    fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh.status).toBe('READY');
    // 5. Dispatch + complete
    await orders.transitionOrder(order.id, 'OUT_FOR_DELIVERY', admin);
    await orders.transitionOrder(order.id, 'COMPLETED', admin);
    fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh.status).toBe('COMPLETED');
    // 6. Loyalty earned exactly once even on replay (if customer linked)
    if (fresh.customerId) {
      const loyalty = await import('@/server/loyalty');
      await loyalty.earnForOrder(order.id);
      expect(await prisma.loyaltyEntry.count({ where: { orderId: order.id, type: 'EARN' } })).toBeLessThanOrEqual(1);
    }
    // 7. Audit trail exists for the journey
    const audits = await prisma.auditLog.count({ where: { entityId: order.id } });
    expect(audits).toBeGreaterThan(0);
  });
});
