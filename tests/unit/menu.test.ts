import { describe, expect, it } from 'vitest';
import { activePromotion, discountedPrice, itemAvailability, servicePrice, validateAddOnSelection, validateGroupRules, withinSchedule } from '@/lib/menu';

const base = {
  price: 550, isAvailable: true, isActive: true, dineInEnabled: true, pickupEnabled: true, deliveryEnabled: true,
  category: { isActive: true, showOnWebsite: true, dineInEnabled: true, pickupEnabled: true, deliveryEnabled: true },
};
const at = (day: number, h: number, m = 0) => { const d = new Date(2026, 11, 13 + day, h, m); return d; }; // 2026-12-13 = Sunday

describe('menu availability engine', () => {
  it('available normally; sold out and sold-out-until block with reason', () => {
    expect(itemAvailability(base, at(1, 12)).available).toBe(true);
    expect(itemAvailability({ ...base, isAvailable: false }, at(1, 12)).reason).toMatch(/Sold out/);
    expect(itemAvailability({ ...base, soldOutUntil: at(1, 18) }, at(1, 12)).available).toBe(false);
    expect(itemAvailability({ ...base, soldOutUntil: at(1, 11) }, at(1, 12)).available).toBe(true);
  });
  it('weekday/time schedule incl. overnight', () => {
    const weekend = { availableDays: [5, 6, 0], availableFrom: '17:00', availableTo: '23:00' };
    expect(withinSchedule(weekend, at(5, 18))).toBe(true);   // Fri evening
    expect(withinSchedule(weekend, at(1, 18))).toBe(false);  // Mon
    expect(withinSchedule(weekend, at(5, 12))).toBe(false);  // Fri noon
    const late = { availableDays: [5], availableFrom: '18:00', availableTo: '02:00' };
    expect(withinSchedule(late, at(5, 23))).toBe(true);
    expect(withinSchedule(late, at(6, 1))).toBe(true);       // Sat 01:00 belongs to Fri window
    expect(withinSchedule(late, at(6, 23))).toBe(false);
  });
  it('category service rules and archived state block ordering but explain', () => {
    const noDelivery = { ...base, category: { ...base.category, deliveryEnabled: false } };
    expect(itemAvailability(noDelivery, at(1, 12), 'delivery').available).toBe(false);
    expect(itemAvailability(noDelivery, at(1, 12), 'pickup').available).toBe(true);
    expect(itemAvailability({ ...base, archivedAt: new Date() }, at(1, 12)).available).toBe(false);
  });
  it('service price override wins; promotion discount applies', () => {
    const item = { ...base, deliveryPrice: 620 };
    expect(servicePrice(item, 'delivery')).toBe(620);
    expect(servicePrice(item, 'pickup')).toBe(550);
    const promo = { discountType: 'PERCENT', discountValue: 10, isActive: true, menuItemId: null };
    expect(discountedPrice(550, promo)).toBe(495);
    expect(activePromotion([{ ...promo, endsAt: at(0, 1) }], 'x', at(1, 12))).toBeNull();
  });
  it('add-on selection + group rules validation', () => {
    const required = { name: 'Drink', minSelect: 1, maxSelect: 1, isRequired: true };
    expect(validateAddOnSelection(required, 0)).toMatch(/at least 1/);
    expect(validateAddOnSelection(required, 2)).toMatch(/at most 1/);
    expect(validateAddOnSelection(required, 1)).toBeNull();
    expect(validateGroupRules({ name: 'X', minSelect: 3, maxSelect: 2, isRequired: false })).toMatch(/minimum/);
    expect(validateGroupRules(required)).toBeNull();
  });
});
