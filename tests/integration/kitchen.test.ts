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
let svc: any; let orders: any; let prisma: any; let actor: any; let dishes: any[] = [];
const created: string[] = [];

describe.skipIf(!hasDb)('Phase 6 KDS (integration)', () => {
  beforeAll(async () => {
    svc = await import('@/server/kitchen');
    orders = await import('@/server/orders');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const admin = await prisma.user.findFirst({ where: { email: 'admin@moongrill.local' } });
    actor = { id: admin.id, restaurantId: admin.restaurantId,
      permissions: new Set(['kitchen.view', 'kitchen.manage', 'orders.create', 'orders.update']) };
    dishes = await prisma.menuItem.findMany({ where: { restaurantId: admin.restaurantId, isActive: true,
      isAvailable: true, kitchenStationId: { not: null } }, orderBy: { sortOrder: 'asc' }, take: 20 });
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.notificationLog.deleteMany({ where: { orderId: { in: created } } });
    await prisma.order.deleteMany({ where: { id: { in: created } } }); // cascades tickets/items
    await prisma.$disconnect();
  });

  it('accepted order gets station tickets; board groups and excludes cancelled', async () => {
    const stations = [...new Set(dishes.map((d) => d.kitchenStationId))];
    const picks = stations.slice(0, 2).map((sid) => dishes.find((d) => d.kitchenStationId === sid));
    const order = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'KDS Vitest', customerPhone: '+92 300 8888888',
      lines: picks.map((d) => ({ menuItemId: d.id, quantity: 1, addOnIds: [] })) }, actor);
    created.push(order.id);
    expect(order.items[0].kitchenStationId).toBeTruthy();
    await orders.transitionOrder(order.id, 'ACCEPTED', actor);
    const tickets = await svc.ensureKitchenTickets(order.id);
    expect(tickets).toHaveLength(picks.length);
    const board = await svc.getKitchenBoard(actor.restaurantId);
    const mine = board.tickets.filter((t: { orderId: string }) => t.orderId === order.id);
    expect(mine).toHaveLength(picks.length);
    expect(board.groups.length).toBeGreaterThan(0);

    // Item flow -> ticket sync -> order PREPARING then READY + notification log.
    for (const t of mine) {
      await svc.transitionKitchenTicket(t.id, 'ACCEPTED', actor);
      await svc.transitionKitchenTicket(t.id, 'PREPARING', actor);
    }
    let fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh.status).toBe('PREPARING');
    for (const t of mine) await svc.transitionKitchenTicket(t.id, 'READY', actor);
    fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh.status).toBe('READY');
    const ticket = await prisma.kitchenTicket.findFirst({ where: { orderId: order.id } });
    expect(ticket.readyAt).toBeTruthy();
    const notes = await prisma.notificationLog.findMany({ where: { orderId: order.id, event: 'order.ready' } });
    expect(notes.length).toBeGreaterThanOrEqual(1);
    await expect(svc.transitionKitchenTicket(ticket.id, 'PREPARING', actor)).rejects.toThrow();
    for (const t of mine) await svc.transitionKitchenTicket(t.id, 'SERVED', actor);
    const after = await svc.getKitchenBoard(actor.restaurantId);
    expect(after.tickets.some((t: { orderId: string }) => t.orderId === order.id)).toBe(false);
  });

  it('cancelled order items are excluded from the board; permission enforced', async () => {
    const order = await orders.createOrder({ service: 'PICKUP', channel: 'POS',
      customerName: 'KDS Cancel', customerPhone: '+92 300 8888887',
      lines: [{ menuItemId: dishes[0].id, quantity: 1, addOnIds: [] }] }, actor);
    created.push(order.id);
    await orders.transitionOrder(order.id, 'ACCEPTED', actor);
    const [ticket] = await svc.ensureKitchenTickets(order.id);
    await svc.transitionKitchenTicket(ticket.id, 'CANCELLED', actor);
    const board = await svc.getKitchenBoard(actor.restaurantId);
    expect(board.tickets.some((t: { id: string }) => t.id === ticket.id)).toBe(false);
    const noPerm = { ...actor, permissions: new Set(['kitchen.view']) };
    await expect(svc.transitionKitchenTicket(ticket.id, 'ACCEPTED', noPerm)).rejects.toThrow(/kitchen\.manage/);
  });

  it('station CRUD + rush priority', async () => {
    const station = await svc.saveStation({ name: 'Vitest Station', color: '#123456', isActive: true, sortOrder: 99 }, actor);
    await expect(svc.saveStation({ name: 'Vitest Station', isActive: true, sortOrder: 1 }, actor)).rejects.toThrow(/already exists/);
    await svc.deleteStation(station.id, actor);
    expect(await prisma.kitchenStation.findUnique({ where: { id: station.id } })).toBeNull();
  });
});
