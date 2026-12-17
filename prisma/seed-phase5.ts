// Phase 5 demo seed — fictional zones/settings/orders. Idempotent.
import type { PrismaClient } from '@prisma/client';

export async function seedPhase5(prisma: PrismaClient, restaurantId: string) {
  await prisma.serviceSettings.upsert({ where: { restaurantId }, update: {},
    create: { restaurantId, taxRatePercent: 5, serviceChargePercent: 5,
      pickupPrepMinutes: 30, deliveryMinOrder: 500, deliveryEstimateMinutes: 45,
      pickupInstructions: 'Demo: collect from the front counter.',
      deliveryInstructions: 'Demo: rider will call on arrival.' } });
  const zones = [
    { name: 'Nearby (demo)', areas: 'Within 3 km', fee: 150, minOrder: 500, estimateMinutes: 35, sortOrder: 1 },
    { name: 'City wide (demo)', areas: 'Rest of the city', fee: 300, minOrder: 1000, estimateMinutes: 55, sortOrder: 2 },
  ];
  for (const z of zones) {
    const existing = await prisma.deliveryZone.findFirst({ where: { restaurantId, name: z.name } });
    if (!existing) await prisma.deliveryZone.create({ data: { restaurantId, ...z } });
  }
  const demo = await prisma.order.findFirst({ where: { restaurantId, number: 'MG-DEMO-001' } });
  if (!demo) {
    const item = await prisma.menuItem.findFirst({ where: { restaurantId, isActive: true }, orderBy: { sortOrder: 'asc' } });
    if (item) {
      const unit = Number(item.price); const subtotal = unit * 2;
      const tax = Math.round(subtotal * 0.05 * 100) / 100;
      await prisma.order.create({ data: { restaurantId, number: 'MG-DEMO-001', channel: 'POS',
        service: 'PICKUP', status: 'COMPLETED', paymentStatus: 'PAID',
        customerName: 'Demo Customer', customerPhone: '+92 300 0000000',
        subtotal, taxTotal: tax, grandTotal: subtotal + tax,
        notes: 'Demo order from seed — safe to ignore.',
        items: { create: { menuItemId: item.id, nameSnapshot: item.name, skuSnapshot: item.sku,
          unitPrice: unit, listUnitPrice: unit, quantity: 2, lineTotal: subtotal } },
        payments: { create: { method: 'CASH', amount: subtotal + tax, reference: 'demo' } },
        history: { create: { toStatus: 'COMPLETED', reason: 'Seed demo order' } } } });
    }
  }
}
