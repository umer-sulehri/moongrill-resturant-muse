import type { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_TIERS } from '../src/lib/loyalty';
import { NOTIFICATION_CHANNELS, NOTIFICATION_EVENTS } from '../src/lib/notifications';

// Phase 10 demo seed (§6.5, §20, §22, §25) — fictional data, idempotent.
// Demo customer: demo@moongrill.local / DemoCustomer123! (local dev only).
export async function seedPhase10(prisma: PrismaClient, restaurantId: string) {
  // Loyalty settings + tiers
  await prisma.loyaltySettings.upsert({ where: { restaurantId }, update: {},
    create: { restaurantId, isEnabled: true, earnPointsPerAmount: 1, earnAmountUnit: 100,
      pointValue: 1, minRedeemPoints: 100, maxRedeemPercent: 50, expiryDays: 365,
      tiers: JSON.parse(JSON.stringify(DEFAULT_TIERS)) } });

  // Notification templates: console enabled, other channels present but off
  // (no real provider locally — messages are logged, never sent).
  for (const e of NOTIFICATION_EVENTS) {
    for (const channel of NOTIFICATION_CHANNELS) {
      await prisma.notificationTemplate.upsert({
        where: { restaurantId_event_channel: { restaurantId, event: e.event, channel } },
        update: {}, create: { restaurantId, event: e.event, channel,
          subject: e.defaultSubject, body: e.defaultBody, isEnabled: channel === 'console' } });
    }
  }

  const branch = await prisma.branch.findFirst({ where: { restaurantId, isMain: true } });
  const item = await prisma.menuItem.findFirst({ where: { restaurantId, isActive: true },
    orderBy: { sortOrder: 'asc' }, include: { category: true } });

  // Demo customer account with address, favourite and loyalty balance
  const passwordHash = await bcrypt.hash('DemoCustomer123!', 12);
  const demo = await prisma.customer.upsert({
    where: { restaurantId_email: { restaurantId, email: 'demo@moongrill.local' } },
    update: { passwordHash, status: 'ACTIVE' },
    create: { restaurantId, name: 'Demo Customer', email: 'demo@moongrill.local',
      phone: '+92 300 0000001', passwordHash, marketingOptIn: true,
      preferredBranchId: branch?.id ?? null,
      preferences: { dietary: 'Halal', spiceLevel: 'Medium', seating: 'Window' },
      notificationPrefs: { email: true, whatsapp: true, push: false, marketing: true } } });
  const existingAddress = await prisma.customerAddress.findFirst({ where: { customerId: demo.id } });
  if (!existingAddress) await prisma.customerAddress.create({ data: { customerId: demo.id,
    branchId: branch?.id ?? null, label: 'Home', line1: '12 Demo Street', area: 'Gulberg',
    city: 'Lahore', instructions: 'Call on arrival (demo address)', isDefault: true } });
  if (item) await prisma.customerFavourite.upsert({
    where: { customerId_menuItemId: { customerId: demo.id, menuItemId: item.id } },
    update: {}, create: { customerId: demo.id, menuItemId: item.id } });
  const welcome = await prisma.loyaltyEntry.findUnique({ where: { sourceKey: `seed:welcome:${demo.id}` } });
  if (!welcome) {
    await prisma.$transaction([
      prisma.loyaltyEntry.create({ data: { restaurantId, customerId: demo.id, type: 'EARN',
        points: 250, balanceAfter: demo.loyaltyPoints + 250,
        reason: 'Welcome bonus (demo seed)', sourceKey: `seed:welcome:${demo.id}`,
        expiresAt: new Date(Date.now() + 365 * 864e5) } }),
      prisma.customer.update({ where: { id: demo.id }, data: {
        loyaltyPoints: demo.loyaltyPoints + 250, lifetimePoints: demo.lifetimePoints + 250 } }) ]);
  }

  // Promotions: BOGO, category %, weekday/time, banner (demo, clearly labelled)
  const promos = [
    { code: 'BOGO-DEMO', name: 'Demo BOGO — buy 2 get 1 free', discountType: 'BOGO' as const,
      discountValue: 0, buyQuantity: 2, getQuantity: 1, getDiscountPercent: 100,
      menuItemId: item?.id ?? null, description: 'Demo BOGO on the first menu item — edit in Admin → Promotions.' },
    { code: 'CAT15', name: 'Demo 15% off a category', discountType: 'PERCENT' as const,
      discountValue: 15, categoryId: item?.categoryId ?? null, maxDiscount: 500,
      description: 'Demo category promotion.' },
    { code: 'HAPPYHOUR', name: 'Demo weekday happy hour 20% off', discountType: 'PERCENT' as const,
      discountValue: 20, weekdays: [1, 2, 3, 4], timeFrom: '15:00', timeTo: '18:00',
      serviceTypes: ['DINE_IN', 'PICKUP'], maxDiscount: 750,
      description: 'Demo Mon–Thu 15:00–18:00 promotion.' },
    { code: null, name: 'Demo banner — free delivery weekend', discountType: 'FIXED' as const,
      discountValue: 200, serviceTypes: ['DELIVERY'], minOrderAmount: 1500,
      showBanner: true, bannerTitle: 'Weekend treat (demo)',
      bannerText: 'PKR 200 off delivery orders over PKR 1,500 — applied automatically.',
      description: 'Demo promotional banner + automatic fixed discount.' },
  ];
  for (const promo of promos) {
    const existing = promo.code
      ? await prisma.promotion.findFirst({ where: { restaurantId, code: promo.code } })
      : await prisma.promotion.findFirst({ where: { restaurantId, name: promo.name } });
    if (!existing) await prisma.promotion.create({ data: { restaurantId, isActive: true, ...promo } });
  }

  // Feedback: one published (with consent), one pending moderation
  const published = await prisma.feedback.findFirst({ where: { restaurantId,
    displayName: 'Demo Customer', status: 'APPROVED' } });
  if (!published) await prisma.feedback.create({ data: { restaurantId, branchId: branch?.id ?? null,
    customerId: demo.id, rating: 5, title: 'Great demo experience',
    body: 'Demo review seeded for Phase 10 — food and service were excellent.',
    displayName: 'Demo Customer', consentPublish: true, status: 'APPROVED', isPublished: true,
    adminResponse: 'Thank you! We look forward to serving you again.',
    respondedAt: new Date(), moderatedAt: new Date() } });
  const pending = await prisma.feedback.findFirst({ where: { restaurantId, status: 'PENDING',
    displayName: 'Pending Demo' } });
  if (!pending) await prisma.feedback.create({ data: { restaurantId, branchId: branch?.id ?? null,
    rating: 4, body: 'Demo pending review awaiting moderation in Admin → Feedback.',
    displayName: 'Pending Demo', consentPublish: true, status: 'PENDING' } });

  // Backfill promotion usages for pre-Phase-10 orders so limits stay accurate
  const legacy = await prisma.order.findMany({ where: { restaurantId,
    promotionId: { not: null }, status: { not: 'CANCELLED' } },
    select: { id: true, promotionId: true, customerId: true, customerPhone: true, discountTotal: true } });
  for (const o of legacy) {
    const exists = await prisma.promotionUsage.findFirst({ where: { orderId: o.id } });
    if (!exists) await prisma.promotionUsage.create({ data: { promotionId: o.promotionId!,
      customerId: o.customerId, orderId: o.id, customerPhone: o.customerPhone,
      discountAmount: o.discountTotal } });
  }

  // Newsletter demo subscriber
  await prisma.newsletterSubscriber.upsert({
    where: { restaurantId_email: { restaurantId, email: 'demo@moongrill.local' } },
    update: {}, create: { restaurantId, email: 'demo@moongrill.local', source: 'seed' } });
}
