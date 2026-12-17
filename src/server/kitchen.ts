import { prisma } from '@/lib/db/prisma';
import { getServiceSettings, type Actor } from '@/server/orders';
import { deductOrderStock } from '@/server/inventory';
import {
  allItemsReady, canKitchenTransition, compareTickets, delayLevel, deriveTicketStatus,
  elapsedMinutes, expectedPrepMinutes, groupByStation, slugifyStation, type KitchenStatusKey,
} from '@/lib/kitchen';

const KITCHEN_ORDER_STATUSES = ['ACCEPTED', 'PREPARING', 'READY'] as const;

async function audit(actorId: string | null, action: string, entityId: string, metadata?: object) {
  await prisma.auditLog.create({ data: { actorId, action, entityType: 'kitchen', entityId, metadata } }).catch(() => {});
}
function requireKitchen(actor: Actor) {
  if (!actor?.permissions.has('kitchen.manage')) throw new Error('Kitchen actions need the kitchen.manage permission.');
}

/**
 * Idempotently create station tickets for an order's items (§14.1).
 * Adjustment/split-share lines are excluded; cancelled orders get cancelled tickets.
 */
export async function ensureKitchenTickets(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { where: { isAdjustment: false } } },
  });
  if (!order) return [];
  const byStation = new Map<string | null, typeof order.items>();
  for (const item of order.items) {
    const key = item.kitchenStationId ?? null;
    if (!byStation.has(key)) byStation.set(key, []);
    byStation.get(key)!.push(item);
  }
  const tickets = [];
  for (const [stationId, items] of byStation) {
    let ticket = await prisma.kitchenTicket.findFirst({ where: { orderId, stationId } });
    if (!ticket) {
      ticket = await prisma.kitchenTicket.create({
        data: { restaurantId: order.restaurantId, orderId, stationId,
          status: order.status === 'CANCELLED' ? 'CANCELLED' : 'NEW',
          cancelledAt: order.status === 'CANCELLED' ? new Date() : null },
      });
    }
    await prisma.orderItem.updateMany({
      where: { id: { in: items.map((i) => i.id) }, kitchenTicketId: null },
      data: { kitchenTicketId: ticket.id },
    });
    tickets.push(ticket);
  }
  return tickets;
}

/** Ensure tickets exist for every kitchen-visible order (catches orders accepted before Phase 6 / via any path). */
export async function ensureBoardTickets(restaurantId: string) {
  const orders = await prisma.order.findMany({
    where: { restaurantId, status: { in: [...KITCHEN_ORDER_STATUSES] },
      items: { some: { isAdjustment: false, kitchenTicketId: null } } },
    select: { id: true },
  });
  for (const o of orders) await ensureKitchenTickets(o.id);
}

export async function getKitchenBoard(restaurantId: string, stationId?: string | null, now = new Date()) {
  await ensureBoardTickets(restaurantId);
  const [settings, stations, tickets] = await Promise.all([
    getServiceSettings(restaurantId),
    prisma.kitchenStation.findMany({ where: { restaurantId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.kitchenTicket.findMany({
      where: { restaurantId, status: { in: ['NEW', 'ACCEPTED', 'PREPARING', 'READY'] },
        order: { status: { in: [...KITCHEN_ORDER_STATUSES] } },
        ...(stationId === 'unassigned' ? { stationId: null } : stationId ? { stationId } : {}) },
      include: {
        station: true,
        order: { include: { table: true } },
        items: { include: { options: true }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const enriched = tickets
    .filter((t) => t.items.some((i) => i.kitchenStatus !== 'CANCELLED'))
    .map((t) => {
      const expected = expectedPrepMinutes(t.items.map((i) => i.prepTimeSnapshot), settings.kitchenDefaultPrepMinutes);
      const elapsed = elapsedMinutes(t.createdAt, now);
      return { ...t, stationName: t.station?.name ?? 'Unassigned', expectedMinutes: expected,
        elapsedMinutes: elapsed, delay: delayLevel(elapsed, expected, settings.kitchenWarningPercent) };
    })
    .sort((a, b) => compareTickets(a, b, now));
  return { settings, stations, tickets: enriched,
    groups: groupByStation(enriched, stations.map((s) => s.id)) };
}

async function syncTicketAndOrder(ticketId: string, actor: Actor) {
  const ticket = await prisma.kitchenTicket.findUniqueOrThrow({
    where: { id: ticketId }, include: { items: true, order: { include: { items: true } } },
  });
  const status = deriveTicketStatus(ticket.items.map((i) => i.kitchenStatus));
  const now = new Date();
  await prisma.kitchenTicket.update({ where: { id: ticketId }, data: {
    status,
    acceptedAt: status !== 'NEW' && !ticket.acceptedAt ? now : ticket.acceptedAt,
    preparingAt: ['PREPARING', 'READY', 'SERVED'].includes(status) && !ticket.preparingAt ? now : ticket.preparingAt,
    readyAt: ['READY', 'SERVED'].includes(status) && !ticket.readyAt ? now : ticket.readyAt,
    servedAt: status === 'SERVED' && !ticket.servedAt ? now : ticket.servedAt,
    cancelledAt: status === 'CANCELLED' && !ticket.cancelledAt ? now : ticket.cancelledAt,
  } });

  // Order sync: any preparing -> PREPARING; all ready -> READY + notify (§14.1).
  const order = ticket.order;
  const statuses = order.items.filter((i) => !i.isAdjustment).map((i) => i.kitchenStatus);
  let to: 'PREPARING' | 'READY' | null = null;
  if (allItemsReady(statuses) && ['ACCEPTED', 'PREPARING'].includes(order.status)) to = 'READY';
  else if (statuses.some((s) => s === 'PREPARING' || s === 'READY') && order.status === 'ACCEPTED') to = 'PREPARING';
  if (to) {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: order.id }, data: { status: to! } });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status,
        toStatus: to!, actorId: actor?.id ?? null, reason: 'Kitchen display sync' } });
    });
    await audit(actor?.id ?? null, `order.${to.toLowerCase()}`, order.id, { via: 'kitchen' });
    await deductOrderStock(order.id, actor).catch(() => {}); // §16.3 PREPARING point
    if (to === 'READY') {
      const settings = await getServiceSettings(order.restaurantId);
      if (settings.kitchenNotifyOnReady) {
        const where = order.tableId ? 'waiter (table order)' : order.customerPhone;
        await prisma.notificationLog.create({ data: { restaurantId: order.restaurantId, orderId: order.id,
          event: 'order.ready', channel: 'console', recipient: where,
          subject: `Order ${order.number} is ready`,
          body: `Order ${order.number} (${order.service}) is ready for ${order.service === 'DINE_IN' ? 'service' : 'collection/dispatch'}. Local log only — no message sent.`,
          status: 'LOGGED' } }).catch(() => {});
      }
    }
  }
  return status;
}

export async function transitionKitchenItem(itemId: string, to: KitchenStatusKey, actor: Actor) {
  requireKitchen(actor);
  const item = await prisma.orderItem.findUniqueOrThrow({ where: { id: itemId }, include: { order: true } });
  if (item.order.restaurantId !== actor!.restaurantId) throw new Error('Item belongs to another restaurant.');
  if (!item.kitchenTicketId) await ensureKitchenTickets(item.orderId);
  const fresh = await prisma.orderItem.findUniqueOrThrow({ where: { id: itemId } });
  if (!canKitchenTransition(fresh.kitchenStatus, to))
    throw new Error(`Kitchen item cannot move from ${fresh.kitchenStatus} to ${to}.`);
  const now = new Date();
  await prisma.orderItem.update({ where: { id: itemId }, data: { kitchenStatus: to,
    kitchenReadyAt: to === 'READY' ? now : fresh.kitchenReadyAt,
    kitchenServedAt: to === 'SERVED' ? now : fresh.kitchenServedAt } });
  await audit(actor!.id, `kitchen.item.${to.toLowerCase()}`, itemId, { orderId: item.orderId });
  if (fresh.kitchenTicketId) await syncTicketAndOrder(fresh.kitchenTicketId, actor);
  return prisma.orderItem.findUniqueOrThrow({ where: { id: itemId } });
}

export async function transitionKitchenTicket(ticketId: string, to: KitchenStatusKey, actor: Actor) {
  requireKitchen(actor);
  const ticket = await prisma.kitchenTicket.findUniqueOrThrow({ where: { id: ticketId }, include: { items: true } });
  if (ticket.restaurantId !== actor!.restaurantId) throw new Error('Ticket belongs to another restaurant.');
  const movable = ticket.items.filter((i) => canKitchenTransition(i.kitchenStatus, to));
  if (!movable.length) throw new Error(`No items on this ticket can move to ${to}.`);
  const now = new Date();
  await prisma.orderItem.updateMany({ where: { id: { in: movable.map((i) => i.id) } },
    data: { kitchenStatus: to,
      ...(to === 'READY' ? { kitchenReadyAt: now } : {}),
      ...(to === 'SERVED' ? { kitchenServedAt: now } : {}) } });
  await audit(actor!.id, `kitchen.ticket.${to.toLowerCase()}`, ticketId, { items: movable.length });
  return syncTicketAndOrder(ticketId, actor);
}

export async function setTicketPriority(ticketId: string, rush: boolean, actor: Actor) {
  requireKitchen(actor);
  const ticket = await prisma.kitchenTicket.findUniqueOrThrow({ where: { id: ticketId } });
  if (ticket.restaurantId !== actor!.restaurantId) throw new Error('Ticket belongs to another restaurant.');
  await prisma.kitchenTicket.update({ where: { id: ticketId }, data: { priority: rush ? 10 : 0 } });
  await audit(actor!.id, rush ? 'kitchen.ticket.rush' : 'kitchen.ticket.unrush', ticketId);
}

// ---------- Stations CRUD + menu mapping (§14.2) ----------
export async function saveStation(
  input: { id?: string; name: string; color?: string | null; isActive: boolean; sortOrder: number }, actor: Actor,
) {
  requireKitchen(actor);
  const name = input.name.trim();
  if (!name) throw new Error('Station name is required.');
  const slug = slugifyStation(name);
  const clash = await prisma.kitchenStation.findFirst({
    where: { restaurantId: actor!.restaurantId, slug, ...(input.id ? { id: { not: input.id } } : {}) } });
  if (clash) throw new Error(`A station named “${clash.name}” already exists.`);
  const data = { name, slug, color: input.color || null, isActive: input.isActive, sortOrder: input.sortOrder };
  const station = input.id
    ? await prisma.kitchenStation.update({ where: { id: input.id }, data })
    : await prisma.kitchenStation.create({ data: { ...data, restaurantId: actor!.restaurantId } });
  // Keep legacy label in sync on mapped dishes.
  await prisma.menuItem.updateMany({ where: { kitchenStationId: station.id }, data: { kitchenStation: station.name } });
  await audit(actor!.id, input.id ? 'kitchen.station.update' : 'kitchen.station.create', station.id, { name });
  return station;
}

export async function deleteStation(id: string, actor: Actor) {
  requireKitchen(actor);
  const station = await prisma.kitchenStation.findUniqueOrThrow({ where: { id },
    include: { _count: { select: { tickets: true, menuItems: true } } } });
  if (station.restaurantId !== actor!.restaurantId) throw new Error('Station belongs to another restaurant.');
  if (station._count.tickets > 0) throw new Error('Station has kitchen tickets — deactivate it instead of deleting.');
  await prisma.menuItem.updateMany({ where: { kitchenStationId: id }, data: { kitchenStationId: null, kitchenStation: null } });
  await prisma.kitchenStation.delete({ where: { id } });
  await audit(actor!.id, 'kitchen.station.delete', id, { name: station.name });
}

export async function saveKitchenSettings(
  input: { defaultPrepMinutes: number; warningPercent: number; soundEnabled: boolean; notifyOnReady: boolean },
  actor: Actor,
) {
  requireKitchen(actor);
  if (input.defaultPrepMinutes < 1 || input.defaultPrepMinutes > 240) throw new Error('Default prep must be 1–240 minutes.');
  if (input.warningPercent < 10 || input.warningPercent > 100) throw new Error('Warning threshold must be 10–100%.');
  await getServiceSettings(actor!.restaurantId);
  const updated = await prisma.serviceSettings.update({ where: { restaurantId: actor!.restaurantId }, data: {
    kitchenDefaultPrepMinutes: input.defaultPrepMinutes, kitchenWarningPercent: input.warningPercent,
    kitchenSoundEnabled: input.soundEnabled, kitchenNotifyOnReady: input.notifyOnReady } });
  await audit(actor!.id, 'kitchen.settings.update', updated.id, input);
  return updated;
}
