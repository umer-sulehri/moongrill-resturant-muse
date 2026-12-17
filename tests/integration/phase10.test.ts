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
const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
const email = `phase10-${suffix}@example.test`;
const phone = `+92 3${String(Date.now()).slice(-9)}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
let prisma: any; let auth: any; let customers: any; let loyalty: any; let feedback: any;
let notifications: any; let orders: any; let actor: any; let item: any; let customerId: string;
/* eslint-enable @typescript-eslint/no-explicit-any */
const orderIds: string[] = []; const promoIds: string[] = []; const customerIds: string[] = [];
const logKeys: string[] = [];

describe.skipIf(!hasDb)('Phase 10 customers/loyalty/feedback/promotions/notifications (integration)', () => {
  beforeAll(async () => {
    prisma = (await import('@/lib/db/prisma')).prisma;
    auth = await import('@/server/customer-auth');
    customers = await import('@/server/customers');
    loyalty = await import('@/server/loyalty');
    feedback = await import('@/server/feedback');
    notifications = await import('@/server/notifications');
    orders = await import('@/server/orders');
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId, roles: ['super-admin'],
      permissions: new Set(['customers.view', 'customers.manage', 'customers.notes',
        'loyalty.view', 'loyalty.manage', 'feedback.view', 'feedback.moderate',
        'promotions.view', 'promotions.manage', 'notifications.view', 'notifications.manage',
        'orders.create', 'orders.update', 'orders.cancel']) };
    item = await prisma.menuItem.findFirst({ where: { restaurantId: admin.restaurantId,
      isActive: true, isAvailable: true }, orderBy: { sortOrder: 'asc' } });
    await notifications.ensureNotificationTemplates(admin.restaurantId);
    await loyalty.getLoyaltySettings(admin.restaurantId);
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.promotionUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.loyaltyEntry.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.feedback.deleteMany({ where: { customerId: { in: customerIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.promotion.deleteMany({ where: { id: { in: promoIds } } });
    await prisma.notificationLog.deleteMany({ where: { idempotencyKey: { in: logKeys } } });
    await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    await prisma.$disconnect();
  });

  it('account auth: register, duplicate rejected, login, reset via console token', async () => {
    const { customer, token } = await auth.registerCustomer(
      { name: 'Phase Ten', email, phone, password: 'Password123!', marketingOptIn: true });
    customerId = customer.id; customerIds.push(customer.id);
    expect(token).toBeTruthy();
    expect((await auth.customerFromToken(token))?.id).toBe(customer.id);
    await expect(auth.registerCustomer(
      { name: 'Phase Ten', email, phone, password: 'Password123!' })).rejects.toThrow(/already exists/);
    await expect(auth.loginCustomer({ email, password: 'wrong-password' }))
      .rejects.toThrow(/Invalid email or password/);
    const login = await auth.loginCustomer({ email, password: 'Password123!' });
    expect(login.customer.id).toBe(customer.id);
    const reset = await auth.requestPasswordReset(email);
    expect(reset.devToken).toBeTruthy(); // local console provider token
    await auth.resetPassword(reset.devToken, 'NewPassword123!');
    await expect(auth.loginCustomer({ email, password: 'Password123!' }))
      .rejects.toThrow(/Invalid email or password/);
    expect((await auth.loginCustomer({ email, password: 'NewPassword123!' })).customer.id)
      .toBe(customer.id);
    // reset token is single-use
    await expect(auth.resetPassword(reset.devToken, 'Another123!')).rejects.toThrow(/invalid or has expired/);
  });

  it('profile, addresses, favourites, restricted notes RBAC', async () => {
    await customers.updateProfile(customerId, { name: 'Phase Ten Updated', phone,
      preferences: { dietary: 'Halal', spiceLevel: 'Hot' },
      notificationPrefs: { email: true, whatsapp: false } });
    const address = await customers.saveAddress(customerId,
      { label: 'Home', line1: '1 Test Street', city: 'Lahore', isDefault: true });
    expect(address.isDefault).toBe(true);
    expect(await customers.toggleFavourite(customerId, item.id)).toEqual({ favourite: true });
    expect(await customers.toggleFavourite(customerId, item.id)).toEqual({ favourite: false });
    await customers.toggleFavourite(customerId, item.id);
    await customers.addCustomerNote(customerId, 'Restricted test note', actor);
    const withNotes = await customers.getCustomerForAdmin(actor, customerId);
    expect(withNotes.notes).toHaveLength(1);
    const noNotesActor = { ...actor, permissions: new Set(['customers.view']) };
    const withoutNotes = await customers.getCustomerForAdmin(noNotesActor, customerId);
    expect(withoutNotes.notes).toHaveLength(0); // restricted notes hidden without permission
    await expect(customers.addCustomerNote(customerId, 'nope', noNotesActor))
      .rejects.toThrow(/customers.notes/);
  });

  it('loyalty: manual adjust audit, redeem at checkout, earn on completion, cancel reverses', async () => {
    const entry = await loyalty.manualAdjust(
      { customerId, points: 1000, reason: 'Phase 10 test grant' }, actor);
    expect(entry.balanceAfter).toBe(1000);
    const auditRow = await prisma.auditLog.findFirst({ where: { action: 'loyalty.manual_adjust',
      entityId: customerId }, orderBy: { createdAt: 'desc' } });
    expect(auditRow).toBeTruthy();
    await expect(loyalty.manualAdjust({ customerId, points: 10, reason: 'x' },
      { ...actor, permissions: new Set(['loyalty.view']) })).rejects.toThrow(/loyalty.manage/);

    const order = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Phase Ten', customerPhone: phone, customerEmail: email,
      loyaltyPointsToRedeem: 200,
      lines: [{ menuItemId: item.id, quantity: 2, addOnIds: [] }] },
      actor, { customerId });
    orderIds.push(order.id);
    expect(order.customerId).toBe(customerId);
    expect(order.loyaltyPointsRedeemed).toBeGreaterThanOrEqual(100);
    expect(Number(order.loyaltyDiscount)).toBeGreaterThan(0);
    let me = await prisma.customer.findUnique({ where: { id: customerId } });
    expect(me.loyaltyPoints).toBe(1000 - order.loyaltyPointsRedeemed);

    // Complete the order -> points earned exactly once (idempotent)
    for (const to of ['ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'])
      await orders.transitionOrder(order.id, to, actor);
    const earned = await prisma.loyaltyEntry.findMany({ where: { orderId: order.id, type: 'EARN' } });
    expect(earned).toHaveLength(1);
    expect(earned[0].points).toBeGreaterThan(0);
    await loyalty.earnForOrder(order.id); // replay must not double-earn
    expect(await prisma.loyaltyEntry.count({ where: { orderId: order.id, type: 'EARN' } })).toBe(1);

    // Second order redeemed then cancelled -> points restored
    me = await prisma.customer.findUnique({ where: { id: customerId } });
    const before = me.loyaltyPoints;
    const order2 = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'Phase Ten', customerPhone: phone, loyaltyPointsToRedeem: 100,
      lines: [{ menuItemId: item.id, quantity: 1, addOnIds: [] }] }, actor, { customerId });
    orderIds.push(order2.id);
    await orders.transitionOrder(order2.id, 'CANCELLED', actor, 'Phase 10 test cancel');
    me = await prisma.customer.findUnique({ where: { id: customerId } });
    expect(me.loyaltyPoints).toBe(before);
  });

  it('loyalty expiry removes lapsed points once', async () => {
    const me = await prisma.customer.findUnique({ where: { id: customerId } });
    await prisma.$transaction([
      prisma.loyaltyEntry.create({ data: { restaurantId: actor.restaurantId, customerId,
        type: 'EARN', points: 50, balanceAfter: me.loyaltyPoints + 50,
        reason: 'Old points (test)', sourceKey: `test:old:${suffix}`,
        expiresAt: new Date(Date.now() - 864e5) } }),
      prisma.customer.update({ where: { id: customerId },
        data: { loyaltyPoints: me.loyaltyPoints + 50 } }) ]);
    const first = await loyalty.expirePoints(actor.restaurantId, customerId);
    expect(first.pointsExpired).toBeGreaterThanOrEqual(50);
    const after = await prisma.customer.findUnique({ where: { id: customerId } });
    expect(after.loyaltyPoints).toBe(me.loyaltyPoints + 50 - first.pointsExpired);
    const second = await loyalty.expirePoints(actor.restaurantId, customerId);
    expect(second.pointsExpired).toBe(0);
  });

  it('promotions: BOGO quote, usage + per-customer limits', async () => {
    const code = `BOGO${suffix.toUpperCase()}`;
    const promo = await prisma.promotion.create({ data: { restaurantId: actor.restaurantId,
      name: 'Phase 10 BOGO test', code, discountType: 'BOGO', discountValue: 0,
      buyQuantity: 2, getQuantity: 1, getDiscountPercent: 100, menuItemId: item.id,
      usageLimit: 1, perCustomerLimit: 1, isActive: true } });
    promoIds.push(promo.id);
    const base = { service: 'PICKUP', channel: 'POS', customerName: 'Phase Ten',
      customerPhone: phone, couponCode: code };
    await expect(orders.quoteOrder({ ...base,
      lines: [{ menuItemId: item.id, quantity: 2, addOnIds: [] }] }, actor, { customerId }))
      .rejects.toThrow(/Buy 2 get 1/);
    const quote = await orders.quoteOrder({ ...base,
      lines: [{ menuItemId: item.id, quantity: 3, addOnIds: [] }] }, actor, { customerId });
    expect(quote.couponDiscount).toBeGreaterThan(0);
    const order = await orders.createOrder({ ...base,
      lines: [{ menuItemId: item.id, quantity: 3, addOnIds: [] }] }, actor, { customerId });
    orderIds.push(order.id);
    expect(await prisma.promotionUsage.count({ where: { promotionId: promo.id } })).toBe(1);
    await expect(orders.quoteOrder({ ...base,
      lines: [{ menuItemId: item.id, quantity: 3, addOnIds: [] }] }, actor, { customerId }))
      .rejects.toThrow(/usage limit|maximum number/);
  });

  it('feedback moderation: publish needs approval + consent, public view hides private data', async () => {
    const fb = await feedback.submitFeedback({ rating: 5, body: 'Phase 10 test review',
      displayName: 'Phase Ten', consentPublish: true }, customerId);
    await expect(feedback.setFeedbackPublished(fb.id, true, actor)).rejects.toThrow(/Approve/);
    await feedback.moderateFeedback(fb.id, 'APPROVED', actor);
    await feedback.respondToFeedback(fb.id, 'Thank you for the test review!', actor);
    await feedback.setFeedbackPublished(fb.id, true, actor);
    const pub = await feedback.listPublishedFeedback(actor.restaurantId);
    const mine = pub.items.find((i: { id: string }) => i.id === fb.id);
    expect(mine).toBeTruthy();
    expect(mine.displayName).toBe('Phase');
    expect(JSON.stringify(mine)).not.toContain(phone);
    expect(JSON.stringify(mine)).not.toContain(email);
    const noConsent = await feedback.submitFeedback({ rating: 4, body: 'Private feedback',
      displayName: 'Phase Ten', consentPublish: false }, customerId);
    await feedback.moderateFeedback(noConsent.id, 'APPROVED', actor);
    await expect(feedback.setFeedbackPublished(noConsent.id, true, actor)).rejects.toThrow(/consent/);
    await feedback.moderateFeedback(noConsent.id, 'REJECTED', actor);
  });

  it('notifications: idempotent, disabled channel skipped, failure retry', async () => {
    const key = `test:${suffix}:idem`;
    logKeys.push(`${key}:console`);
    const first = await notifications.notify({ restaurantId: actor.restaurantId,
      event: 'order.created', recipient: email, customerId,
      vars: { customerName: 'Phase Ten', orderNumber: 'MG-TEST', service: 'PICKUP', total: '100' },
      idempotencyKey: key });
    const second = await notifications.notify({ restaurantId: actor.restaurantId,
      event: 'order.created', recipient: email, customerId,
      vars: { customerName: 'Phase Ten', orderNumber: 'MG-TEST', service: 'PICKUP', total: '100' },
      idempotencyKey: key });
    expect(first[0].id).toBe(second[0].id); // no duplicate for retried event
    expect(first[0].status).toBe('LOGGED'); // console provider, honestly not SENT
    expect(await prisma.notificationLog.count({ where: { idempotencyKey: `${key}:console` } })).toBe(1);

    const failKey = `test:${suffix}:fail`;
    logKeys.push(`${failKey}:console`);
    const failed = await notifications.notify({ restaurantId: actor.restaurantId,
      event: 'order.ready', recipient: email, customerId, simulateFailure: true,
      vars: { customerName: 'Phase Ten', orderNumber: 'MG-TEST' }, idempotencyKey: failKey });
    expect(failed[0].status).toBe('FAILED');
    expect(failed[0].nextRetryAt).toBeTruthy();
    const retried = await notifications.retryNotification(failed[0].id, actor);
    expect(retried.status).toBe('LOGGED');
    expect(retried.attempts).toBe(2);

    // Disabled template -> nothing created
    await notifications.saveNotificationTemplate({ event: 'staff.low_stock', channel: 'console',
      subject: 'Low', body: 'Low {{itemName}}', isEnabled: false }, actor);
    const skipped = await notifications.notify({ restaurantId: actor.restaurantId,
      event: 'staff.low_stock', recipient: 'staff', vars: { itemName: 'Rice' },
      idempotencyKey: `test:${suffix}:disabled` });
    expect(skipped).toHaveLength(0);
    await notifications.saveNotificationTemplate({ event: 'staff.low_stock', channel: 'console',
      subject: 'Low stock: {{itemName}}', body: '{{itemName}} is low on stock ({{quantity}} left).',
      isEnabled: true }, actor);
  });

  it('reorder + account history + privacy export', async () => {
    const account = await customers.getAccount(customerId);
    expect(account.orders.length).toBeGreaterThan(0);
    expect(account.loyalty.balance).toBeGreaterThan(0);
    const reorder = await customers.reorderLines(customerId, account.orders[0].id);
    expect(reorder.lines.length).toBeGreaterThan(0);
    const exported = await customers.exportCustomerData(customerId);
    expect(exported.profile.email).toBe(email);
    expect(JSON.stringify(exported)).not.toMatch(/passwordHash|tokenHash/);
  });
});
