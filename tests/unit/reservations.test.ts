import { describe, expect, it } from 'vitest';
import { availableTables, canTransition, DEFAULT_SETTINGS, overlaps, validateBookingWindow, withinOpeningHours } from '@/lib/reservations';

const t = (id: string, capacity: number, extra = {}) => ({ id, number: id, capacity, isActive: true, status: 'AVAILABLE', ...extra });
const at = (h: number, m = 0) => new Date(2026, 11, 20, h, m);

describe('reservation availability engine', () => {
  it('buffer-aware overlap prevents back-to-back conflicts', () => {
    expect(overlaps(at(19), at(20, 30), at(20, 30), at(22), 15)).toBe(true);  // inside buffer
    expect(overlaps(at(19), at(20, 30), at(20, 45), at(22), 15)).toBe(false); // after buffer
  });
  it('capacity, merged, unavailable and conflicting tables excluded; smallest fit first', () => {
    const tables = [t('T1', 2), t('T2', 4), t('T3', 6), t('T4', 8, { mergedIntoId: 'T3' }), t('T5', 8, { status: 'UNAVAILABLE' })];
    const bookings = [{ tableId: 'T2', startsAt: at(19), endsAt: at(20, 30), status: 'CONFIRMED' }];
    const free = availableTables(tables, bookings, at(19), at(20, 30), 4, 15);
    expect(free.map((x) => x.id)).toEqual(['T3']);
    const free2 = availableTables(tables, bookings, at(21), at(22, 30), 2, 15);
    expect(free2[0].id).toBe('T1');
  });
  it('booking window + opening hours validation', () => {
    const now = at(12);
    expect(validateBookingWindow(at(12, 30), 2, DEFAULT_SETTINGS, now)).toMatch(/notice/);
    expect(validateBookingWindow(at(19), 99, DEFAULT_SETTINGS, now)).toMatch(/Guest count/);
    expect(validateBookingWindow(at(19), 4, DEFAULT_SETTINGS, now)).toBeNull();
    const hours = [{ dayOfWeek: at(19).getDay(), opensAt: '11:00', closesAt: '23:00', isClosed: false }];
    expect(withinOpeningHours(at(19), at(20, 30), hours)).toBe(true);
    expect(withinOpeningHours(at(22), at(23, 30), hours)).toBe(false);
    expect(withinOpeningHours(at(10), at(11, 30), hours)).toBe(false);
  });
  it('status transitions enforced', () => {
    expect(canTransition('CONFIRMED', 'SEATED')).toBe(true);
    expect(canTransition('COMPLETED', 'SEATED')).toBe(false);
    expect(canTransition('PENDING', 'CONFIRMED')).toBe(true);
  });
});
