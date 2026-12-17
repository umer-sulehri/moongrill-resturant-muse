'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { createReservation, transitionReservation } from '@/server/reservations';

async function requirePerm(key: string) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/dashboard');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
async function audit(actorId: string, action: string, entityType: string, entityId?: string) {
  await prisma.auditLog.create({ data: { actorId, action, entityType, entityId } }).catch(() => {});
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string, d = 0) => { const v = Number(fd.get(k)); return Number.isFinite(v) ? v : d; };
const bool = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === 'true';
function done(path: string, error?: string): never {
  revalidatePath('/', 'layout');
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : `${path}?saved=1`);
}

export async function saveFloor(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const name = str(fd, 'name'); if (!name) done('/admin/tables', 'Floor name is required.');
  const id = str(fd, 'id');
  const data = { name: name!, sortOrder: num(fd, 'sortOrder'), isActive: bool(fd, 'isActive') };
  const row = id
    ? await prisma.floor.updateMany({ where: { id, restaurantId: user.restaurantId }, data }).then(() => ({ id }))
    : await prisma.floor.create({ data: { ...data, restaurantId: user.restaurantId } });
  await audit(user.id, id ? 'floor.update' : 'floor.create', 'floor', row.id);
  done('/admin/tables');
}
export async function saveSection(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const name = str(fd, 'name'); const floorId = str(fd, 'floorId');
  if (!name || !floorId) done('/admin/tables', 'Section name and floor are required.');
  const id = str(fd, 'id');
  const data = { name: name!, floorId: floorId!, sortOrder: num(fd, 'sortOrder'), isActive: bool(fd, 'isActive') };
  const row = id
    ? await prisma.diningSection.update({ where: { id }, data })
    : await prisma.diningSection.create({ data });
  await audit(user.id, id ? 'section.update' : 'section.create', 'diningSection', row.id);
  done('/admin/tables');
}
export async function saveTable(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const number = str(fd, 'number'); const floorId = str(fd, 'floorId');
  if (!number || !floorId) done('/admin/tables', 'Table number and floor are required.');
  const id = str(fd, 'id');
  const data = {
    number: number!, floorId: floorId!, sectionId: str(fd, 'sectionId'),
    capacity: Math.max(1, num(fd, 'capacity', 4)),
    shape: (str(fd, 'shape') ?? 'SQUARE') as never,
    status: (str(fd, 'status') ?? 'AVAILABLE') as never,
    description: str(fd, 'description'), waiterId: str(fd, 'waiterId'),
    posX: num(fd, 'posX'), posY: num(fd, 'posY'),
    width: Math.max(40, num(fd, 'width', 80)), height: Math.max(40, num(fd, 'height', 80)),
    rotation: num(fd, 'rotation'), isActive: bool(fd, 'isActive'),
  };
  try {
    const row = id
      ? await prisma.diningTable.updateMany({ where: { id, restaurantId: user.restaurantId }, data }).then(() => ({ id }))
      : await prisma.diningTable.create({ data: { ...data, restaurantId: user.restaurantId } });
    await audit(user.id, id ? 'table.update' : 'table.create', 'diningTable', row.id);
  } catch { done('/admin/tables', 'Could not save table — number must be unique.'); }
  done('/admin/tables');
}
export async function deleteTable(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const id = str(fd, 'id');
  if (id) {
    try { await prisma.diningTable.deleteMany({ where: { id, restaurantId: user.restaurantId } }); }
    catch { done('/admin/tables', 'Table has sessions/reservations — mark it unavailable instead.'); }
    await audit(user.id, 'table.delete', 'diningTable', id);
  }
  done('/admin/tables');
}
/** Drag-and-drop floor plan save (called from the client floor plan). */
export async function saveTablePosition(id: string, posX: number, posY: number) {
  const user = await requirePerm('tables.manage');
  await prisma.diningTable.updateMany({ where: { id, restaurantId: user.restaurantId },
    data: { posX: Math.max(0, Math.round(posX)), posY: Math.max(0, Math.round(posY)) } });
  await audit(user.id, 'table.move', 'diningTable', id);
  revalidatePath('/admin/tables');
}
export async function setTableStatus(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const id = str(fd, 'id'); const status = str(fd, 'status');
  if (id && status) {
    await prisma.diningTable.updateMany({ where: { id, restaurantId: user.restaurantId }, data: { status: status as never } });
    if (status === 'AVAILABLE') await prisma.tableSession.updateMany({ where: { tableId: id, endedAt: null }, data: { endedAt: new Date() } });
    await audit(user.id, 'table.status', 'diningTable', id);
  }
  done('/admin/tables');
}
export async function seatWalkIn(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const tableId = str(fd, 'tableId');
  if (!tableId) done('/admin/tables', 'Choose a table.');
  const open = await prisma.tableSession.findFirst({ where: { tableId: tableId!, endedAt: null } });
  if (open) done('/admin/tables', 'That table already has an open session.');
  await prisma.$transaction([
    prisma.tableSession.create({ data: { restaurantId: user.restaurantId, tableId: tableId!,
      guestName: str(fd, 'guestName'), guestCount: Math.max(1, num(fd, 'guestCount', 2)), waiterId: str(fd, 'waiterId') } }),
    prisma.diningTable.update({ where: { id: tableId! }, data: { status: 'SEATED', waiterId: str(fd, 'waiterId') } }),
  ]);
  await audit(user.id, 'table.seatWalkIn', 'diningTable', tableId!);
  done('/admin/tables');
}
export async function mergeTables(fd: FormData) {
  const user = await requirePerm('tables.manage');
  const tableId = str(fd, 'tableId'); const intoId = str(fd, 'intoId'); const split = bool(fd, 'split');
  if (!tableId) done('/admin/tables', 'Choose a table.');
  await prisma.diningTable.updateMany({ where: { id: tableId!, restaurantId: user.restaurantId },
    data: { mergedIntoId: split ? null : intoId } });
  await audit(user.id, split ? 'table.split' : 'table.merge', 'diningTable', tableId!);
  done('/admin/tables');
}

/* ---------- Reservations admin ---------- */
export async function adminCreateReservation(fd: FormData) {
  const user = await requirePerm('reservations.manage');
  try {
    const startsAt = new Date(`${str(fd, 'date')}T${str(fd, 'time')}:00`);
    const r = await createReservation({
      customerName: str(fd, 'customerName'), customerPhone: str(fd, 'customerPhone'),
      customerEmail: str(fd, 'customerEmail'), guestCount: num(fd, 'guestCount', 2),
      startsAt, tableId: str(fd, 'tableId'), specialRequests: str(fd, 'specialRequests'),
      source: (str(fd, 'source') ?? 'ADMIN') as never,
    }, user.id);
    await audit(user.id, 'reservation.create', 'reservation', r.id);
  } catch (e) { done('/admin/reservations', e instanceof Error ? e.message : 'Could not create reservation.'); }
  done('/admin/reservations');
}
export async function adminTransitionReservation(fd: FormData) {
  const user = await requirePerm('reservations.manage');
  const id = str(fd, 'id'); const to = str(fd, 'to');
  if (!id || !to) done('/admin/reservations', 'Missing reservation or status.');
  try {
    await transitionReservation(id!, to!, user.id, str(fd, 'reason') ?? undefined);
    await audit(user.id, `reservation.${to!.toLowerCase()}`, 'reservation', id!);
  } catch (e) { done('/admin/reservations', e instanceof Error ? e.message : 'Could not update reservation.'); }
  done('/admin/reservations');
}
export async function adminAssignTable(fd: FormData) {
  const user = await requirePerm('reservations.manage');
  const id = str(fd, 'id'); const tableId = str(fd, 'tableId');
  if (id && tableId) {
    const r = await prisma.reservation.findUnique({ where: { id } });
    const conflict = r && await prisma.reservation.findFirst({ where: { tableId, id: { not: id },
      status: { in: ['PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED'] },
      startsAt: { lt: r.endsAt }, endsAt: { gt: r.startsAt } } });
    if (conflict) done('/admin/reservations', 'That table already has a booking overlapping this reservation.');
    await prisma.reservation.update({ where: { id }, data: { tableId } });
    await audit(user.id, 'reservation.assignTable', 'reservation', id);
  }
  done('/admin/reservations');
}
export async function saveReservationSettings(fd: FormData) {
  const user = await requirePerm('reservations.manage');
  const data = {
    advanceWindowDays: num(fd, 'advanceWindowDays', 30), minNoticeMinutes: num(fd, 'minNoticeMinutes', 60),
    durationMinutes: num(fd, 'durationMinutes', 90), bufferMinutes: num(fd, 'bufferMinutes', 15),
    slotIntervalMinutes: num(fd, 'slotIntervalMinutes', 30), maxGuests: num(fd, 'maxGuests', 20),
    maxBookingsPerSlot: num(fd, 'maxBookingsPerSlot', 10),
    tableSelectionEnabled: bool(fd, 'tableSelectionEnabled'), depositRequired: bool(fd, 'depositRequired'),
    depositAmount: str(fd, 'depositAmount') ? num(fd, 'depositAmount') : null,
    cancellationCutoffMinutes: num(fd, 'cancellationCutoffMinutes', 120),
    noShowPolicy: str(fd, 'noShowPolicy'), confirmationMode: str(fd, 'confirmationMode') ?? 'AUTO',
    emailRequired: bool(fd, 'emailRequired'),
  };
  await prisma.reservationSettings.upsert({ where: { restaurantId: user.restaurantId },
    update: data, create: { restaurantId: user.restaurantId, ...data } });
  await audit(user.id, 'reservationSettings.update', 'reservationSettings');
  done('/admin/reservations');
}
