import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  availableTables, canTransition, DEFAULT_SETTINGS, makeReference, slotBookingCount,
  validateBookingWindow, withinOpeningHours,
} from '@/lib/reservations';
import { getRestaurant } from '@/server/cms';

export const bookingSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(30),
  customerEmail: z.string().trim().email().max(200).optional().nullable().or(z.literal('')),
  guestCount: z.coerce.number().int().min(1).max(100),
  startsAt: z.coerce.date(),
  tableId: z.string().optional().nullable(),
  seatingPreference: z.string().trim().max(200).optional().nullable(),
  specialRequests: z.string().trim().max(1000).optional().nullable(),
  source: z.enum(['WEBSITE', 'ADMIN', 'WALK_IN', 'PHONE']).default('WEBSITE'),
  branchId: z.string().nullable().optional(),
});

export async function getReservationSettings(restaurantId: string) {
  const row = await prisma.reservationSettings.findUnique({ where: { restaurantId } });
  return row ?? { restaurantId, ...DEFAULT_SETTINGS, tableSelectionEnabled: true, depositRequired: false,
    depositAmount: null, noShowPolicy: null, confirmationMode: 'AUTO', emailRequired: false };
}

async function logNotification(r: { id: string; restaurantId: string; branchId: string | null;
  customerId: string | null; customerName: string; customerEmail: string | null;
  customerPhone: string; reference: string; guestCount: number; startsAt: Date; status: string },
  event: string, keySuffix: string) {
  // Templates/settings/idempotency via notification service (§25); console provider locally.
  const { notify } = await import('@/server/notifications');
  await notify({ restaurantId: r.restaurantId, event, reservationId: r.id, branchId: r.branchId,
    customerId: r.customerId, recipient: r.customerEmail ?? r.customerPhone,
    vars: { customerName: r.customerName, reference: r.reference, guestCount: r.guestCount,
      startsAt: r.startsAt.toISOString(), status: r.status },
    idempotencyKey: `reservation:${r.id}:${keySuffix}` }).catch(() => {});
}

export async function checkAvailability(restaurantId: string, startsAt: Date, guestCount: number) {
  const settings = await getReservationSettings(restaurantId);
  const endsAt = new Date(startsAt.getTime() + settings.durationMinutes * 60_000);
  const [tables, bookings, hours, openSessions] = await Promise.all([
    prisma.diningTable.findMany({ where: { restaurantId, isActive: true }, include: { floor: true, section: true }, orderBy: { number: 'asc' } }),
    prisma.reservation.findMany({ where: { restaurantId, startsAt: { lt: new Date(endsAt.getTime() + settings.bufferMinutes * 60_000) },
      endsAt: { gt: new Date(startsAt.getTime() - settings.bufferMinutes * 60_000) } } }),
    prisma.openingHours.findMany({ where: { restaurantId } }),
    prisma.tableSession.findMany({ where: { restaurantId, endedAt: null }, select: { tableId: true } }),
  ]);
  const soon = startsAt.getTime() - Date.now() < settings.durationMinutes * 60_000;
  const occupied = soon ? new Set(openSessions.map((s) => s.tableId)) : new Set<string>();
  return {
    settings, endsAt,
    withinHours: hours.length === 0 || withinOpeningHours(startsAt, endsAt, hours),
    tables: availableTables(tables, bookings, startsAt, endsAt, guestCount, settings.bufferMinutes, occupied),
    slotCount: slotBookingCount(bookings, startsAt),
  };
}

/** Create a reservation with transactional double-booking prevention (§11.3):
 *  serializable transaction + advisory lock per restaurant, conflict re-check inside. */
export async function createReservation(input: unknown, actorId?: string, customerId?: string | null) {
  const data = bookingSchema.parse(input);
  const restaurant = await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  const settings = await getReservationSettings(restaurant.id);
  if (settings.emailRequired && !data.customerEmail) throw new Error('Email is required for reservations.');
  const windowError = validateBookingWindow(data.startsAt, data.guestCount, settings);
  if (windowError && data.source === 'WEBSITE') throw new Error(windowError);
  if (data.branchId && !await prisma.branch.findFirst({ where: { id: data.branchId,
    restaurantId: restaurant.id, isActive: true } })) throw new Error('Selected branch is not available.');
  const endsAt = new Date(data.startsAt.getTime() + settings.durationMinutes * 60_000);

  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${restaurant.id}))`;
    const hours = await tx.openingHours.findMany({ where: { restaurantId: restaurant.id } });
    if (data.source === 'WEBSITE' && hours.length && !withinOpeningHours(data.startsAt, endsAt, hours))
      throw new Error('That time is outside our opening hours.');
    const bookings = await tx.reservation.findMany({ where: { restaurantId: restaurant.id,
      startsAt: { lt: new Date(endsAt.getTime() + settings.bufferMinutes * 60_000) },
      endsAt: { gt: new Date(data.startsAt.getTime() - settings.bufferMinutes * 60_000) } } });
    if (slotBookingCount(bookings, data.startsAt) >= settings.maxBookingsPerSlot)
      throw new Error('That time slot is fully booked. Please choose another time.');
    const tables = await tx.diningTable.findMany({ where: { restaurantId: restaurant.id, isActive: true } });
    const openSessions = await tx.tableSession.findMany({ where: { restaurantId: restaurant.id, endedAt: null }, select: { tableId: true } });
    const soon = data.startsAt.getTime() - Date.now() < settings.durationMinutes * 60_000;
    const free = availableTables(tables, bookings, data.startsAt, endsAt, data.guestCount,
      settings.bufferMinutes, soon ? new Set(openSessions.map((s) => s.tableId)) : new Set());
    let table = free[0];
    if (data.tableId) {
      table = free.find((t) => t.id === data.tableId) as typeof table;
      if (!table) throw new Error('The selected table is no longer available for that time. Please pick another table or time.');
    }
    if (!table) throw new Error('No table is available for that party size and time.');
    const status = settings.confirmationMode === 'ADMIN' && data.source === 'WEBSITE' ? 'PENDING' : 'CONFIRMED';
    const created = await tx.reservation.create({ data: {
      restaurantId: restaurant.id, branchId: data.branchId ?? null, customerId: customerId ?? null,
      reference: makeReference(), tableId: table.id,
      customerName: data.customerName, customerPhone: data.customerPhone,
      customerEmail: data.customerEmail || null, guestCount: data.guestCount,
      startsAt: data.startsAt, endsAt, status, source: data.source,
      seatingPreference: data.seatingPreference || null, specialRequests: data.specialRequests || null,
    }, include: { table: true } });
    await tx.reservationHistory.create({ data: { reservationId: created.id, toStatus: status, actorId: actorId ?? null } });
    return created;
  }, { isolationLevel: 'Serializable' });

  await logNotification(reservation, 'reservation.created', 'created');
  if (reservation.status === 'CONFIRMED')
    await logNotification(reservation, 'reservation.confirmed', 'confirmed');
  return reservation;
}

export async function transitionReservation(id: string, to: string, actorId?: string, reason?: string) {
  const current = await prisma.reservation.findUnique({ where: { id }, include: { table: true } });
  if (!current) throw new Error('Reservation not found.');
  if (!canTransition(current.status, to)) throw new Error(`Cannot move a ${current.status} reservation to ${to}.`);
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.reservation.update({ where: { id },
      data: { status: to as never, cancelReason: to === 'CANCELLED' ? reason ?? null : current.cancelReason },
      include: { table: true } });
    await tx.reservationHistory.create({ data: { reservationId: id, fromStatus: current.status, toStatus: to as never, actorId: actorId ?? null, reason: reason ?? null } });
    if (to === 'SEATED' && r.tableId) {
      await tx.tableSession.create({ data: { restaurantId: r.restaurantId, tableId: r.tableId, reservationId: r.id,
        guestName: r.customerName, guestCount: r.guestCount } });
      await tx.diningTable.update({ where: { id: r.tableId }, data: { status: 'SEATED' } });
    }
    if (to === 'COMPLETED' && r.tableId) {
      await tx.tableSession.updateMany({ where: { reservationId: r.id, endedAt: null }, data: { endedAt: new Date() } });
      await tx.diningTable.update({ where: { id: r.tableId }, data: { status: 'CLEANING' } });
    }
    if ((to === 'CANCELLED' || to === 'NO_SHOW' || to === 'REJECTED') && r.tableId && r.table?.status === 'RESERVED') {
      await tx.diningTable.update({ where: { id: r.tableId }, data: { status: 'AVAILABLE' } });
    }
    return r;
  });
  const event = to === 'CONFIRMED' ? 'reservation.confirmed'
    : to === 'CANCELLED' ? 'reservation.cancelled' : `reservation.${to.toLowerCase()}`;
  await logNotification(updated, event, to.toLowerCase());
  return updated;
}

export async function cancelByReference(reference: string, phone: string) {
  const r = await prisma.reservation.findFirst({ where: { reference, customerPhone: phone } });
  if (!r) throw new Error('No reservation found for that reference and phone number.');
  const settings = await getReservationSettings(r.restaurantId);
  if (r.startsAt.getTime() - Date.now() < settings.cancellationCutoffMinutes * 60_000)
    throw new Error(`Online cancellation closes ${settings.cancellationCutoffMinutes} minutes before the booking — please call us.`);
  return transitionReservation(r.id, 'CANCELLED', undefined, 'Cancelled by customer');
}
