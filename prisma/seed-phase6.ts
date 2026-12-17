// Phase 6 demo seed — kitchen stations, dish mapping, demo tickets. Idempotent, fictional.
import type { PrismaClient } from '@prisma/client';

const STATIONS = [
  { name: 'Grill', slug: 'grill', color: '#e4572e', sortOrder: 1 },
  { name: 'Main Kitchen', slug: 'main-kitchen', color: '#c9a45c', sortOrder: 2 },
  { name: 'Drinks', slug: 'drinks', color: '#2e86ab', sortOrder: 3 },
  { name: 'Dessert', slug: 'dessert', color: '#a26769', sortOrder: 4 },
  { name: 'Bakery', slug: 'bakery', color: '#d9a441', sortOrder: 5 },
];

export async function seedPhase6(prisma: PrismaClient, restaurantId: string) {
  const bySlug = new Map<string, string>();
  for (const s of STATIONS) {
    const station = await prisma.kitchenStation.upsert({
      where: { restaurantId_slug: { restaurantId, slug: s.slug } },
      update: {}, create: { restaurantId, ...s },
    });
    bySlug.set(s.slug, station.id);
  }
  // Map dishes: legacy label first, then category heuristics for the demo menu.
  const items = await prisma.menuItem.findMany({ where: { restaurantId }, include: { category: true } });
  for (const item of items) {
    if (item.kitchenStationId) continue;
    const label = (item.kitchenStation ?? '').toLowerCase();
    const cat = item.category.slug;
    const slug = label.includes('grill') || cat.includes('bbq') || cat.includes('grill') ? 'grill'
      : cat.includes('drink') || cat.includes('beverage') ? 'drinks'
      : cat.includes('dessert') || cat.includes('sweet') ? 'dessert'
      : cat.includes('bakery') || cat.includes('bread') ? 'bakery'
      : 'main-kitchen';
    const station = STATIONS.find((s) => s.slug === slug)!;
    await prisma.menuItem.update({ where: { id: item.id },
      data: { kitchenStationId: bySlug.get(slug), kitchenStation: station.name } });
  }
  // Demo open order with tickets across two stations (only once).
  const demo = await prisma.order.findFirst({ where: { restaurantId, number: 'MG-DEMO-KDS-001' } });
  if (!demo) {
    const dishes = await prisma.menuItem.findMany({ where: { restaurantId, isActive: true, kitchenStationId: { not: null } },
      orderBy: { sortOrder: 'asc' }, take: 12 });
    const grill = dishes.find((d) => d.kitchenStationId === bySlug.get('grill'));
    const main = dishes.find((d) => d.kitchenStationId === bySlug.get('main-kitchen'));
    const picks = [grill, main].filter(Boolean) as typeof dishes;
    if (picks.length) {
      const subtotal = picks.reduce((sum, d) => sum + Number(d.price), 0);
      const tax = Math.round(subtotal * 0.05 * 100) / 100;
      const order = await prisma.order.create({ data: { restaurantId, number: 'MG-DEMO-KDS-001',
        channel: 'POS', service: 'DINE_IN', status: 'ACCEPTED', paymentStatus: 'UNPAID',
        customerName: 'Demo Kitchen Guest', customerPhone: '+92 300 0000001',
        subtotal, taxTotal: tax, grandTotal: subtotal + tax,
        notes: 'Demo KDS order from seed — work it on the Kitchen board.',
        history: { create: { toStatus: 'ACCEPTED', reason: 'Seed demo kitchen order' } } } });
      for (const d of picks) {
        const ticket = await prisma.kitchenTicket.create({ data: { restaurantId, orderId: order.id,
          stationId: d.kitchenStationId, status: 'NEW' } });
        await prisma.orderItem.create({ data: { orderId: order.id, menuItemId: d.id,
          nameSnapshot: d.name, skuSnapshot: d.sku, categorySnapshot: null,
          kitchenStationSnapshot: d.kitchenStation, kitchenStationId: d.kitchenStationId,
          kitchenTicketId: ticket.id, kitchenStatus: 'NEW', prepTimeSnapshot: d.prepTimeMinutes,
          unitPrice: d.price, listUnitPrice: d.price, quantity: 1, lineTotal: d.price } });
      }
    }
  }
}
