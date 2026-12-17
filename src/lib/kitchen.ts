// Kitchen Display engine (project.md §14). Pure, unit-tested.
export type KitchenStatusKey = 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

export const KITCHEN_FLOW: KitchenStatusKey[] = ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

/** Enforced transitions (§14.3): forward through the flow, cancel from any open state. */
export function nextKitchenStatuses(from: KitchenStatusKey): KitchenStatusKey[] {
  switch (from) {
    case 'NEW': return ['ACCEPTED', 'PREPARING', 'CANCELLED'];
    case 'ACCEPTED': return ['PREPARING', 'CANCELLED'];
    case 'PREPARING': return ['READY', 'CANCELLED'];
    case 'READY': return ['SERVED'];
    default: return [];
  }
}
export const canKitchenTransition = (from: KitchenStatusKey, to: KitchenStatusKey) =>
  nextKitchenStatuses(from).includes(to);

/** Next single-step action label for board buttons; null when terminal. */
export function nextKitchenAction(from: KitchenStatusKey): { to: KitchenStatusKey; label: string } | null {
  switch (from) {
    case 'NEW': return { to: 'ACCEPTED', label: 'Accept' };
    case 'ACCEPTED': return { to: 'PREPARING', label: 'Start preparing' };
    case 'PREPARING': return { to: 'READY', label: 'Mark ready' };
    case 'READY': return { to: 'SERVED', label: 'Served / collected' };
    default: return null;
  }
}

const RANK: Record<KitchenStatusKey, number> = { NEW: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, SERVED: 4, CANCELLED: 5 };

/**
 * Ticket status derived from its items: the least-advanced open item wins;
 * all served -> SERVED, all cancelled -> CANCELLED, ready+served mix -> READY.
 */
export function deriveTicketStatus(itemStatuses: KitchenStatusKey[]): KitchenStatusKey {
  const open = itemStatuses.filter((s) => s !== 'CANCELLED');
  if (!open.length) return 'CANCELLED';
  if (open.every((s) => s === 'SERVED')) return 'SERVED';
  const active = open.filter((s) => s !== 'SERVED');
  if (!active.length) return 'SERVED';
  return active.reduce((min, s) => (RANK[s] < RANK[min] ? s : min), active[0]);
}

/** True when every non-cancelled item is READY or beyond (order can flip to READY). */
export function allItemsReady(itemStatuses: KitchenStatusKey[]): boolean {
  const open = itemStatuses.filter((s) => s !== 'CANCELLED' && s !== 'SERVED');
  return itemStatuses.some((s) => s === 'READY' || s === 'SERVED') && open.every((s) => s === 'READY');
}

/** Expected prep minutes for a ticket = slowest item, else the configured default. */
export function expectedPrepMinutes(prepTimes: (number | null | undefined)[], defaultMinutes: number): number {
  const known = prepTimes.filter((t): t is number => typeof t === 'number' && t > 0);
  return known.length ? Math.max(...known) : Math.max(1, defaultMinutes);
}

export type DelayLevel = 'ok' | 'warning' | 'delayed' | 'critical';
/** Delay vs expected prep (§14.1): warning at warningPercent, delayed past expected, critical past 150%. */
export function delayLevel(elapsedMinutes: number, expectedMinutes: number, warningPercent = 75): DelayLevel {
  if (expectedMinutes <= 0) return 'ok';
  const ratio = elapsedMinutes / expectedMinutes;
  if (ratio >= 1.5) return 'critical';
  if (ratio >= 1) return 'delayed';
  if (ratio * 100 >= warningPercent) return 'warning';
  return 'ok';
}

export const elapsedMinutes = (from: Date | string, now = new Date()) =>
  Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / 60000));

export type StationGroup<T> = { stationId: string | null; stationName: string; tickets: T[] };
/** Group board tickets by station, preserving station sort order; unassigned last. */
export function groupByStation<T extends { stationId: string | null; stationName: string }>(
  tickets: T[], stationOrder: string[],
): StationGroup<T>[] {
  const groups = new Map<string, StationGroup<T>>();
  for (const t of tickets) {
    const key = t.stationId ?? '__unassigned__';
    if (!groups.has(key)) groups.set(key, { stationId: t.stationId, stationName: t.stationName, tickets: [] });
    groups.get(key)!.tickets.push(t);
  }
  return [...groups.values()].sort((a, b) => {
    const ia = a.stationId ? stationOrder.indexOf(a.stationId) : 999;
    const ib = b.stationId ? stationOrder.indexOf(b.stationId) : 999;
    return (ia === -1 ? 998 : ia) - (ib === -1 ? 998 : ib);
  });
}

/** Board sort: rush first, then most delayed, then oldest. */
export function ticketSortKey(t: { priority: number; createdAt: Date | string; expectedMinutes: number }, now = new Date()) {
  const overdue = elapsedMinutes(t.createdAt, now) - t.expectedMinutes;
  return { priority: t.priority, overdue, age: elapsedMinutes(t.createdAt, now) };
}
export function compareTickets(
  a: { priority: number; createdAt: Date | string; expectedMinutes: number },
  b: { priority: number; createdAt: Date | string; expectedMinutes: number },
  now = new Date(),
) {
  const ka = ticketSortKey(a, now); const kb = ticketSortKey(b, now);
  return kb.priority - ka.priority || kb.overdue - ka.overdue || kb.age - ka.age;
}

export const KITCHEN_LABEL: Record<KitchenStatusKey, string> = {
  NEW: 'New', ACCEPTED: 'Accepted', PREPARING: 'Preparing', READY: 'Ready',
  SERVED: 'Served / collected', CANCELLED: 'Cancelled',
};
export const slugifyStation = (name: string) =>
  name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'station';
