import { describe, expect, it } from 'vitest';
import { branchStatus, haversineKm, nearestBranch, paymentOptions, validateReceiptFile } from '@/lib/branches';
const base = { isActive: true, isAcceptingOrders: true, dineInEnabled: true, pickupEnabled: true,
  deliveryEnabled: true, codEnabled: true, cashAtRestaurantEnabled: true,
  bankTransferEnabled: true, qrPaymentEnabled: false };
const hours = [0,1,2,3,4,5,6].map((d) => ({ dayOfWeek: d, opensAt: '11:00', closesAt: '23:59', isClosed: false }));
describe('branch helpers', () => {
  it('open/closed/not-accepting status', () => {
    const noon = new Date('2026-12-17T12:00:00');
    expect(branchStatus(base, hours, noon).accepting).toBe(true);
    expect(branchStatus(base, hours, new Date('2026-12-17T08:00:00')).label).toBe('Closed now');
    expect(branchStatus({ ...base, isAcceptingOrders: false }, hours, noon).accepting).toBe(false);
    expect(branchStatus({ ...base, isActive: false }, hours, noon).open).toBe(false);
  });
  it('nearest branch by haversine', () => {
    expect(haversineKm(32.35, 74.9, 32.35, 74.9)).toBe(0);
    const near = nearestBranch([
      { name: 'Zafarwal', latitude: 32.35, longitude: 74.9 },
      { name: 'Jassar', latitude: 32.1, longitude: 74.87 }], 32.34, 74.9);
    expect(near?.name).toBe('Zafarwal');
  });
  it('payment options per service + receipt validation', () => {
    expect(paymentOptions(base, 'DELIVERY').map((o) => o.key)).toEqual(['COD', 'BANK_TRANSFER']);
    expect(paymentOptions(base, 'PICKUP').map((o) => o.key)).toEqual(['CASH_AT_RESTAURANT', 'BANK_TRANSFER']);
    expect(validateReceiptFile('image/png', 1000)).toBeNull();
    expect(validateReceiptFile('text/html', 1000)).toMatch(/JPG/);
    expect(validateReceiptFile('image/png', 6 * 1024 * 1024)).toMatch(/5 MB/);
  });
});
