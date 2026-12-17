import { describe, expect, it } from 'vitest';
import { canTransition, computeTotals, couponDiscount, derivePaymentStatus, expectedCash, nextStatuses } from '@/lib/orders';

describe('order totals', () => {
  it('discount before tax/service, delivery untaxed', () => {
    const t = computeTotals({ lines: [{ unitPrice: 1000, quantity: 2 }, { unitPrice: 500, quantity: 1 }],
      couponDiscount: 250, manualDiscount: 50, taxRatePercent: 5, serviceChargePercent: 10, deliveryFee: 150 });
    expect(t.subtotal).toBe(2500);
    expect(t.discountTotal).toBe(300);
    expect(t.taxTotal).toBe(110);
    expect(t.serviceChargeTotal).toBe(220);
    expect(t.grandTotal).toBe(2200 + 110 + 220 + 150);
  });
  it('discount never exceeds subtotal', () => {
    const t = computeTotals({ lines: [{ unitPrice: 100, quantity: 1 }], couponDiscount: 500 });
    expect(t.discountTotal).toBe(100);
    expect(t.grandTotal).toBe(0);
  });
});

describe('coupon rules (§22)', () => {
  const base = { discountType: 'PERCENT', discountValue: 10, isActive: true };
  it('percent with max cap', () => {
    expect(couponDiscount({ ...base, maxDiscount: 200 }, 5000, 'PICKUP')).toEqual({ discount: 200 });
    expect(couponDiscount(base, 1000, 'PICKUP')).toEqual({ discount: 100 });
  });
  it('fixed, minimum, expiry, service restriction', () => {
    expect(couponDiscount({ discountType: 'FIXED', discountValue: 300, isActive: true }, 1000, 'PICKUP')).toEqual({ discount: 300 });
    expect(couponDiscount({ ...base, minOrderAmount: 2000 }, 1000, 'PICKUP')).toHaveProperty('error');
    expect(couponDiscount({ ...base, endsAt: new Date(Date.now() - 1000) }, 1000, 'PICKUP')).toHaveProperty('error');
    expect(couponDiscount({ ...base, serviceTypes: ['DELIVERY'] }, 1000, 'PICKUP')).toHaveProperty('error');
    expect(couponDiscount({ ...base, isActive: false }, 1000, 'PICKUP')).toHaveProperty('error');
  });
});

describe('status workflow per service (§12.4)', () => {
  it('delivery passes through out-for-delivery, pickup does not', () => {
    expect(nextStatuses('READY', 'DELIVERY')).toContain('OUT_FOR_DELIVERY');
    expect(nextStatuses('READY', 'PICKUP')).toEqual(['COMPLETED']);
    expect(canTransition('READY', 'OUT_FOR_DELIVERY', 'DINE_IN')).toBe(false);
  });
  it('no skipping or leaving terminal states', () => {
    expect(canTransition('PENDING_CONFIRMATION', 'PREPARING', 'PICKUP')).toBe(false);
    expect(nextStatuses('COMPLETED', 'DELIVERY')).toEqual([]);
    expect(nextStatuses('CANCELLED', 'PICKUP')).toEqual([]);
    expect(canTransition('DRAFT', 'CONFIRMED', 'DINE_IN')).toBe(true);
  });
});

describe('payment status + register math', () => {
  it('partial, paid, refunded', () => {
    expect(derivePaymentStatus(1000, 0, 0)).toBe('UNPAID');
    expect(derivePaymentStatus(1000, 400, 0)).toBe('PARTIALLY_PAID');
    expect(derivePaymentStatus(1000, 1000, 0)).toBe('PAID');
    expect(derivePaymentStatus(1000, 1000, 300)).toBe('PARTIALLY_REFUNDED');
    expect(derivePaymentStatus(1000, 1000, 1000)).toBe('REFUNDED');
  });
  it('expected cash sums signed movements', () => {
    expect(expectedCash(5000, [{ amount: 1200 }, { amount: -300 }, { amount: 200 }, { amount: -100 }])).toBe(6000);
  });
});
