import { describe, expect, it } from 'vitest';
import { checkRedeem, DEFAULT_LOYALTY_SETTINGS, earnPoints, expiredPoints, tierFor, DEFAULT_TIERS } from '@/lib/loyalty';
import { bogoDiscount, evaluatePromotion, withinPromoSchedule } from '@/lib/promotions';
import { canRetry, renderTemplate, retryDelayMs } from '@/lib/notifications';
import { canPublish, moderateTransition, publicFeedback, ratingSummary } from '@/lib/feedback';

const settings = { ...DEFAULT_LOYALTY_SETTINGS };
describe('loyalty engine (§20.2)', () => {
  it('earns floor(amount/unit) points with tier multiplier', () => {
    expect(earnPoints(2500, settings, 0)).toBe(25);
    expect(earnPoints(99, settings, 0)).toBe(0);
    expect(earnPoints(2500, settings, 600)).toBe(31); // Silver 1.25x
    expect(earnPoints(2500, { ...settings, isEnabled: false }, 0)).toBe(0);
  });
  it('tiers progress by lifetime points', () => {
    expect(tierFor(0, DEFAULT_TIERS).current.name).toBe('Bronze');
    expect(tierFor(500, DEFAULT_TIERS).current.name).toBe('Silver');
    expect(tierFor(1400, DEFAULT_TIERS).pointsToNext).toBe(100);
    expect(tierFor(99999, DEFAULT_TIERS).next).toBeNull();
  });
  it('redeem enforces minimum, balance and max-% cap by trimming points', () => {
    expect(checkRedeem(50, 500, 2000, settings)).toHaveProperty('error'); // below min 100
    expect(checkRedeem(600, 500, 2000, settings)).toHaveProperty('error'); // over balance
    // cap = 50% of 1000 = 500 => 500 points max even if 800 requested... balance 900
    expect(checkRedeem(800, 900, 1000, settings)).toEqual({ points: 500, discount: 500 });
    expect(checkRedeem(200, 900, 1000, settings)).toEqual({ points: 200, discount: 200 });
    // order too small for minimum redemption under cap
    expect(checkRedeem(100, 900, 150, settings)).toHaveProperty('error');
  });
  it('expiry uses FIFO lots and respects redemptions', () => {
    const past = new Date(Date.now() - 864e5); const future = new Date(Date.now() + 864e5);
    const entries = [
      { type: 'EARN', points: 100, expiresAt: past },
      { type: 'EARN', points: 100, expiresAt: future },
      { type: 'REDEEM', points: -60 },
    ];
    expect(expiredPoints(entries)).toBe(40); // 60 of the expiring lot already spent
    expect(expiredPoints([{ type: 'EARN', points: 50, expiresAt: future }])).toBe(0);
  });
});

describe('promotion engine (§22)', () => {
  const lines = [
    { menuItemId: 'a', categoryId: 'cat1', unitPrice: 1000, quantity: 2 },
    { menuItemId: 'b', categoryId: 'cat2', unitPrice: 500, quantity: 1 },
  ];
  const base = { isActive: true, discountValue: 10 };
  it('percent scoped to category, fixed scoped to item, max cap', () => {
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', categoryId: 'cat1' }, lines,
      { service: 'PICKUP' })).toMatchObject({ discount: 200 });
    expect(evaluatePromotion({ ...base, discountType: 'FIXED', discountValue: 300, menuItemId: 'b' },
      lines, { service: 'PICKUP' })).toMatchObject({ discount: 300 });
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', maxDiscount: 100 }, lines,
      { service: 'PICKUP' })).toMatchObject({ discount: 100 });
  });
  it('BOGO: cheapest units free, complete groups only', () => {
    const bogo = { ...base, discountType: 'BOGO', buyQuantity: 2, getQuantity: 1, getDiscountPercent: 100 };
    expect(bogoDiscount(bogo, lines)).toBe(500); // 3 units, cheapest free
    expect(bogoDiscount(bogo, [{ menuItemId: 'a', unitPrice: 1000, quantity: 5 }])).toBe(1000);
    expect(evaluatePromotion(bogo, [{ menuItemId: 'a', unitPrice: 1000, quantity: 2 }],
      { service: 'PICKUP' })).toHaveProperty('error');
    expect(bogoDiscount({ ...bogo, getDiscountPercent: 50 }, lines)).toBe(250);
  });
  it('min order, service, branch, personal coupon and dates enforced', () => {
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', minOrderAmount: 3000 }, lines,
      { service: 'PICKUP' })).toHaveProperty('error');
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', serviceTypes: ['DELIVERY'] }, lines,
      { service: 'PICKUP' })).toHaveProperty('error');
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', branchId: 'b1' }, lines,
      { service: 'PICKUP', branchId: 'b2' })).toHaveProperty('error');
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', customerId: 'c1' }, lines,
      { service: 'PICKUP', customerId: 'c2' })).toHaveProperty('error');
    expect(evaluatePromotion({ ...base, discountType: 'PERCENT', endsAt: new Date(Date.now() - 1000) },
      lines, { service: 'PICKUP' })).toHaveProperty('error');
  });
  it('weekday/time windows incl. overnight', () => {
    const mon15 = new Date(2026, 11, 21, 15, 30); // Monday
    expect(withinPromoSchedule({ weekdays: [1], timeFrom: '15:00', timeTo: '18:00' }, mon15)).toBe(true);
    expect(withinPromoSchedule({ weekdays: [2], timeFrom: '15:00', timeTo: '18:00' }, mon15)).toBe(false);
    expect(withinPromoSchedule({ weekdays: [1], timeFrom: '18:00', timeTo: '02:00' },
      new Date(2026, 11, 22, 1, 0))).toBe(true); // Tue 01:00 belongs to Monday window
    expect(withinPromoSchedule({ weekdays: [], timeFrom: null, timeTo: null }, mon15)).toBe(true);
  });
});

describe('notifications (§25)', () => {
  it('renders variables, blanks unknown ones', () => {
    expect(renderTemplate('Hi {{customerName}}, order {{orderNumber}} {{missing}}',
      { customerName: 'Ayesha', orderNumber: 'MG-1' })).toBe('Hi Ayesha, order MG-1');
  });
  it('retry backoff and limits', () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(3)).toBe(25 * 60_000);
    expect(canRetry('FAILED', 4)).toBe(true);
    expect(canRetry('FAILED', 5)).toBe(false);
    expect(canRetry('LOGGED', 1)).toBe(false);
  });
});

describe('feedback moderation (§20.3)', () => {
  it('transitions and publish consent', () => {
    expect(moderateTransition('PENDING', 'APPROVED')).toBe(true);
    expect(moderateTransition('APPROVED', 'PENDING' as never)).toBe(false);
    expect(canPublish({ status: 'APPROVED', consentPublish: true })).toBe(true);
    expect(canPublish({ status: 'APPROVED', consentPublish: false })).toBe(false);
    expect(canPublish({ status: 'PENDING', consentPublish: true })).toBe(false);
  });
  it('public projection exposes first name only, no private fields', () => {
    const pub = publicFeedback({ id: '1', rating: 5, title: null, body: 'Great',
      displayName: 'Ayesha Khan', adminResponse: null, respondedAt: null,
      createdAt: new Date(), branchId: null });
    expect(pub.displayName).toBe('Ayesha');
    expect(JSON.stringify(pub)).not.toMatch(/phone|email|Khan/);
  });
  it('rating summary', () => {
    expect(ratingSummary([5, 4, 5])).toMatchObject({ count: 3, average: 4.7 });
    expect(ratingSummary([])).toMatchObject({ count: 0, average: 0 });
  });
});
