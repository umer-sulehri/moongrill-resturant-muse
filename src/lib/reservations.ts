// Reservation availability engine (project.md §11.2–§11.3). Pure logic, unit-tested.
export type Settings = {
  advanceWindowDays: number; minNoticeMinutes: number; durationMinutes: number;
  bufferMinutes: number; slotIntervalMinutes: number; maxGuests: number;
  maxBookingsPerSlot: number; cancellationCutoffMinutes: number;
};
export const DEFAULT_SETTINGS: Settings = {
  advanceWindowDays: 30, minNoticeMinutes: 60, durationMinutes: 90, bufferMinutes: 15,
  slotIntervalMinutes: 30, maxGuests: 20, maxBookingsPerSlot: 10, cancellationCutoffMinutes: 120,
};
export type TableLike = { id: string; number: string; capacity: number; isActive: boolean; status: string; mergedIntoId?: string | null };
export type BookingLike = { tableId: string | null; startsAt: Date; endsAt: Date; status: string };
export const BLOCKING = ['PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED'];

/** Overlap incl. cleaning buffer after each booking. */
export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date, bufferMinutes: number): boolean {
  const buf = bufferMinutes * 60_000;
  return aStart.getTime() < bEnd.getTime() + buf && bStart.getTime() < aEnd.getTime() + buf;
}

export function validateBookingWindow(startsAt: Date, guestCount: number, s: Settings, now = new Date()): string | null {
  if (guestCount < 1 || guestCount > s.maxGuests) return `Guest count must be between 1 and ${s.maxGuests}.`;
  if (startsAt.getTime() < now.getTime() + s.minNoticeMinutes * 60_000)
    return `Bookings need at least ${s.minNoticeMinutes} minutes' notice.`;
  if (startsAt.getTime() > now.getTime() + s.advanceWindowDays * 86_400_000)
    return `Bookings open ${s.advanceWindowDays} days in advance.`;
  return null;
}

/** Opening-hours check. closesAt <= opensAt means past-midnight closing. */
export function withinOpeningHours(startsAt: Date, endsAt: Date,
  hours: { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean }[]): boolean {
  const day = hours.find((h) => h.dayOfWeek === startsAt.getDay());
  if (!day || day.isClosed) return false;
  const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const open = toMin(day.opensAt); let close = toMin(day.closesAt);
  if (close <= open) close += 24 * 60;
  const start = startsAt.getHours() * 60 + startsAt.getMinutes();
  let end = start + (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (end <= start) end += 24 * 60;
  return start >= open && end <= close;
}

/** Tables that can seat `guestCount` at the slot: capacity, active, not merged away,
 *  not unavailable/cleaning/occupied for walk-in-now slots, no conflicting booking. */
export function availableTables<T extends TableLike>(tables: T[], bookings: BookingLike[],
  startsAt: Date, endsAt: Date, guestCount: number, bufferMinutes: number,
  occupiedTableIds: Set<string> = new Set()): T[] {
  return tables
    .filter((t) => t.isActive && !t.mergedIntoId && t.capacity >= guestCount && t.status !== 'UNAVAILABLE')
    .filter((t) => !occupiedTableIds.has(t.id))
    .filter((t) => !bookings.some((b) => b.tableId === t.id && BLOCKING.includes(b.status)
      && overlaps(startsAt, endsAt, new Date(b.startsAt), new Date(b.endsAt), bufferMinutes)))
    .sort((a, b) => a.capacity - b.capacity || a.number.localeCompare(b.number, undefined, { numeric: true }));
}

export function slotBookingCount(bookings: BookingLike[], startsAt: Date): number {
  return bookings.filter((b) => BLOCKING.includes(b.status)
    && new Date(b.startsAt).getTime() === startsAt.getTime()).length;
}

export const TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['ARRIVED', 'SEATED', 'CANCELLED', 'NO_SHOW'],
  ARRIVED: ['SEATED', 'CANCELLED', 'NO_SHOW'],
  SEATED: ['COMPLETED'],
  COMPLETED: [], CANCELLED: [], REJECTED: [], NO_SHOW: [],
};
export function canTransition(from: string, to: string): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}
export function makeReference(date = new Date()): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `MG-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}-${rand}`;
}
