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
let prisma: any; let cms: any; let orders: any; let branchesSvc: any; let zafarwal: any; let jassar: any; let admin: any;
const stamp = Date.now().toString(36).toUpperCase();
const orderIds: string[] = [];

describe.skipIf(!hasDb)('Branch ordering flow (integration)', () => {
  beforeAll(async () => {
    prisma = (await import('@/lib/db/prisma')).prisma;
    cms = await import('@/server/cms');
    orders = await import('@/server/orders');
    branchesSvc = await import('@/server/branches');
    const restaurant = await cms.getRestaurant();
    zafarwal = await prisma.branch.findFirst({ where: { restaurantId: restaurant.id, slug: 'zafarwal' } });
    jassar = await prisma.branch.findFirst({ where: { restaurantId: restaurant.id, slug: 'jassar-narowal' } });
    const u = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    admin = { id: u.id, restaurantId: u.restaurantId, roles: ['super-admin'],
      permissions: new Set(['orders.view', 'orders.update', 'branches.manage', 'menu.manage']) };
    // Ensure branches accepting + open for order tests regardless of clock: widen hours.
    for (const b of [zafarwal, jassar]) {
      await prisma.branch.update({ where: { id: b.id }, data: { isAcceptingOrders: true, isActive: true } });
      await prisma.branchOpeningHours.updateMany({ where: { branchId: b.id },
        data: { opensAt: '00:00', closesAt: '23:59', isClosed: false } });
    }
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.paymentReceipt.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.financeTransaction.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.kitchenTicket.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.userBranch.deleteMany({ where: { userId: admin.id } });
    await prisma.$disconnect();
  });

  it('branch menu isolation: branch-only dishes and branch prices', async () => {
    const zMenu = await cms.getMenu({ branchId: zafarwal.id });
    const jMenu = await cms.getMenu({ branchId: jassar.id });
    const zNames = zMenu.items.map((i: { name: string }) => i.name);
    const jNames = jMenu.items.map((i: { name: string }) => i.name);
    expect(zNames).toContain('Mushroom Steak'); expect(zNames).not.toContain('Tawa Fish');
    expect(jNames).toContain('Tawa Fish'); expect(jNames).not.toContain('Mushroom Steak');
    const burgerJ = jMenu.items.find((i: { name: string }) => i.name === 'Moon Special Burger');
    expect(Number(burgerJ.price)).toBe(700); // branch override
    const burgerZ = zMenu.items.find((i: { name: string }) => i.name === 'Moon Special Burger');
    expect(Number(burgerZ.price)).toBe(650);
    // reusable groups merged
    expect(burgerZ.addOnGroups.map((g: { name: string }) => g.name)).toContain('Extra Cheese');
  });

  it('customization pricing: Full/Half variant + add-ons in server quote', async () => {
    const item = await prisma.menuItem.findFirst({ where: { slug: 'mutton-patyala-karahi' },
      include: { variants: true } });
    const half = item.variants.find((v: { name: string }) => v.name === 'Half');
    const drinks = await prisma.addOnGroup.findFirst({ where: { name: 'Drinks', isReusable: true },
      include: { addOns: true } });
    const quote = await orders.quoteOrder({ service: 'PICKUP', branchId: zafarwal.id,
      customerName: 'Test', customerPhone: '03000000000', paymentMethodChoice: 'CASH_AT_RESTAURANT',
      lines: [{ menuItemId: item.id, quantity: 1, variantId: half.id,
        addOnIds: [drinks.addOns[0].id], notes: 'less spicy' }] });
    // 3200 - 1400 (Half) + 120 (soft drink) = 1920 subtotal before tax/service
    expect(quote.totals.subtotal).toBe(1920);
    expect(quote.branch.id).toBe(zafarwal.id);
  });

  it('delivery, pickup and dine-in walk-in orders carry branch; duplicate prevented', async () => {
    const burger = await prisma.menuItem.findFirst({ where: { slug: 'moon-special-burger' } });
    const zone = await prisma.deliveryZone.findFirst({ where: { branchId: jassar.id } });
    const key = `test-${stamp}`;
    const delivery = await orders.createOrder({ service: 'DELIVERY', branchId: jassar.id,
      customerName: 'Branch Test', customerPhone: `03${stamp.slice(0, 8)}`,
      deliveryZoneId: zone.id, deliveryAddress: 'Test address, Jassar',
      paymentMethodChoice: 'COD', idempotencyKey: key,
      lines: [{ menuItemId: burger.id, quantity: 2, addOnIds: [] }] });
    orderIds.push(delivery.id);
    expect(delivery.branchId).toBe(jassar.id);
    expect(Number(delivery.deliveryFee)).toBe(Number(zone.fee));
    expect(delivery.estimatedReadyAt).toBeTruthy();
    const dup = await orders.createOrder({ service: 'DELIVERY', branchId: jassar.id,
      customerName: 'Branch Test', customerPhone: `03${stamp.slice(0, 8)}`,
      deliveryZoneId: zone.id, deliveryAddress: 'Test address, Jassar',
      paymentMethodChoice: 'COD', idempotencyKey: key,
      lines: [{ menuItemId: burger.id, quantity: 2, addOnIds: [] }] });
    expect(dup.id).toBe(delivery.id);
    const pickup = await orders.createOrder({ service: 'PICKUP', branchId: zafarwal.id,
      customerName: 'Branch Test', customerPhone: '03001112223', paymentMethodChoice: 'CASH_AT_RESTAURANT',
      lines: [{ menuItemId: burger.id, quantity: 1, addOnIds: [] }] });
    orderIds.push(pickup.id); expect(pickup.branchId).toBe(zafarwal.id);
    const dineIn = await orders.createOrder({ service: 'DINE_IN', branchId: zafarwal.id, walkIn: true,
      customerName: 'Branch Test', customerPhone: '03001112224', paymentMethodChoice: 'CASH_AT_RESTAURANT',
      lines: [{ menuItemId: burger.id, quantity: 1, addOnIds: [] }] });
    orderIds.push(dineIn.id); expect(dineIn.service).toBe('DINE_IN');
    // branch-only dish rejected at wrong branch
    const tawa = await prisma.menuItem.findFirst({ where: { slug: 'tawa-fish' } });
    await expect(orders.createOrder({ service: 'PICKUP', branchId: zafarwal.id,
      customerName: 'X', customerPhone: '03001112225',
      lines: [{ menuItemId: tawa.id, quantity: 1, addOnIds: [] }] }))
      .rejects.toThrow(/not available at the selected branch/);
  });

  it('receipt upload validation + verification flow posts payment', async () => {
    await expect(branchesSvc.storeReceipt({ method: 'BANK_TRANSFER', fileName: 'x.html',
      mimeType: 'text/html', bytes: Buffer.from('<html>') })).rejects.toThrow(/JPG/);
    const burger = await prisma.menuItem.findFirst({ where: { slug: 'moon-special-burger' } });
    const { token } = await branchesSvc.storeReceipt({ branchId: zafarwal.id, method: 'BANK_TRANSFER',
      fileName: 'receipt.png', mimeType: 'image/png',
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      transactionReference: `TXN-${stamp}`, customerPhone: '03001112226' });
    const order = await orders.createOrder({ service: 'PICKUP', branchId: zafarwal.id,
      customerName: 'Receipt Test', customerPhone: '03001112226',
      paymentMethodChoice: 'BANK_TRANSFER', receiptToken: token,
      lines: [{ menuItemId: burger.id, quantity: 1, addOnIds: [] }] });
    orderIds.push(order.id);
    expect(order.paymentVerificationStatus).toBe('PENDING_VERIFICATION');
    const receipt = await prisma.paymentReceipt.findFirst({ where: { orderId: order.id } });
    expect(receipt.status).toBe('PENDING_VERIFICATION');
    await branchesSvc.reviewReceipt(receipt.id, true, 'verified in test', admin);
    const after = await prisma.order.findUnique({ where: { id: order.id }, include: { payments: true } });
    expect(after.paymentVerificationStatus).toBe('VERIFIED');
    expect(after.payments.length).toBeGreaterThan(0);
    expect(after.paymentStatus).toBe('PAID');
  });

  it('branch permissions: branch manager scoped to assigned branch only', async () => {
    const manager = { ...admin, roles: ['branch-manager'] };
    await prisma.userBranch.upsert({ where: { userId_branchId: { userId: admin.id, branchId: zafarwal.id } },
      update: {}, create: { userId: admin.id, branchId: zafarwal.id } });
    expect(await branchesSvc.branchScope(manager)).toEqual([zafarwal.id]);
    await expect(branchesSvc.assertBranchAccess(manager, jassar.id)).rejects.toThrow(/do not have access/);
    await expect(branchesSvc.assertBranchAccess(manager, zafarwal.id)).resolves.toBeTruthy();
    expect(await branchesSvc.branchScope(admin)).toBeNull(); // super admin unrestricted
    await prisma.userBranch.deleteMany({ where: { userId: admin.id } });
  });
});
