import { describe, expect, it } from 'vitest';
import { allItemsReady, canKitchenTransition, compareTickets, delayLevel, deriveTicketStatus,
  expectedPrepMinutes, groupByStation, nextKitchenAction } from '@/lib/kitchen';

describe('kitchen transitions (§14.3)', () => {
  it('enforces forward flow and cancellation', () => {
    expect(canKitchenTransition('NEW', 'ACCEPTED')).toBe(true);
    expect(canKitchenTransition('NEW', 'PREPARING')).toBe(true);
    expect(canKitchenTransition('NEW', 'READY')).toBe(false);
    expect(canKitchenTransition('PREPARING', 'READY')).toBe(true);
    expect(canKitchenTransition('READY', 'SERVED')).toBe(true);
    expect(canKitchenTransition('READY', 'CANCELLED')).toBe(false);
    expect(canKitchenTransition('SERVED', 'PREPARING')).toBe(false);
    expect(canKitchenTransition('CANCELLED', 'NEW')).toBe(false);
    expect(nextKitchenAction('NEW')?.to).toBe('ACCEPTED');
    expect(nextKitchenAction('SERVED')).toBeNull();
  });
  it('derives ticket status from items', () => {
    expect(deriveTicketStatus(['NEW', 'PREPARING'])).toBe('NEW');
    expect(deriveTicketStatus(['READY', 'SERVED'])).toBe('READY');
    expect(deriveTicketStatus(['SERVED', 'SERVED'])).toBe('SERVED');
    expect(deriveTicketStatus(['CANCELLED', 'READY'])).toBe('READY');
    expect(deriveTicketStatus(['CANCELLED'])).toBe('CANCELLED');
  });
  it('all-ready sync ignores cancelled/served', () => {
    expect(allItemsReady(['READY', 'CANCELLED'])).toBe(true);
    expect(allItemsReady(['READY', 'PREPARING'])).toBe(false);
    expect(allItemsReady(['CANCELLED'])).toBe(false);
    expect(allItemsReady(['SERVED', 'READY'])).toBe(true);
  });
});

describe('delay + grouping (§14.1)', () => {
  it('expected prep is slowest dish or default', () => {
    expect(expectedPrepMinutes([10, 25, null], 20)).toBe(25);
    expect(expectedPrepMinutes([null, undefined], 20)).toBe(20);
  });
  it('delay thresholds', () => {
    expect(delayLevel(10, 20, 75)).toBe('ok');
    expect(delayLevel(15, 20, 75)).toBe('warning');
    expect(delayLevel(20, 20, 75)).toBe('delayed');
    expect(delayLevel(30, 20, 75)).toBe('critical');
  });
  it('groups by station in order, unassigned last; rush/delayed sort first', () => {
    const t = (stationId: string | null, stationName: string) => ({ stationId, stationName });
    const groups = groupByStation([t(null, 'Unassigned'), t('b', 'Main'), t('a', 'Grill'), t('a', 'Grill')], ['a', 'b']);
    expect(groups.map((g) => g.stationName)).toEqual(['Grill', 'Main', 'Unassigned']);
    expect(groups[0].tickets).toHaveLength(2);
    const now = new Date('2026-12-17T20:00:00Z');
    const old = { priority: 0, createdAt: new Date('2026-12-17T19:00:00Z'), expectedMinutes: 20 };
    const rush = { priority: 10, createdAt: new Date('2026-12-17T19:55:00Z'), expectedMinutes: 20 };
    expect([old, rush].sort((a, b) => compareTickets(a, b, now))[0]).toBe(rush);
  });
});
