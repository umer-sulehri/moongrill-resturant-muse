import { describe, expect, it } from 'vitest';
import { formatPrice, formatTime, slugify } from '@/lib/format';
import { contactSchema, menuItemSchema, newsletterSchema, siteSettingsSchema } from '@/lib/validation/cms';

describe('format helpers', () => {
  it('formats PKR prices', () => {
    expect(formatPrice(1650)).toBe('PKR 1,650');
    expect(formatPrice('3499.50')).toBe('PKR 3,499.50');
  });
  it('slugifies names', () => {
    expect(slugify('Chicken Dum Biryani!')).toBe('chicken-dum-biryani');
    expect(slugify('  BBQ & Grill ')).toBe('bbq-grill');
  });
  it('formats opening times', () => {
    expect(formatTime('11:00')).toBe('11:00 AM');
    expect(formatTime('23:30')).toBe('11:30 PM');
    expect(formatTime('00:00')).toBe('12:00 AM');
  });
});

describe('CMS validation', () => {
  it('accepts valid site settings and drops empty optionals', () => {
    const parsed = siteSettingsSchema.parse({ name: 'Moon Grill', phone: '', facebookUrl: 'https://facebook.com/x' });
    expect(parsed.name).toBe('Moon Grill');
    expect(parsed.phone).toBeUndefined();
  });
  it('rejects non-URL social links and bad emails', () => {
    expect(siteSettingsSchema.safeParse({ name: 'X', facebookUrl: 'not a url' }).success).toBe(false);
    expect(newsletterSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(contactSchema.safeParse({ name: 'A', email: 'a@b.co', message: 'hi' }).success).toBe(false);
  });
  it('validates menu item price and defaults', () => {
    const item = menuItemSchema.parse({ categoryId: 'c1', name: 'Tikka', price: '650' });
    expect(item.price).toBe(650);
    expect(item.isAvailable).toBe(true);
    expect(menuItemSchema.safeParse({ categoryId: 'c1', name: 'Tikka', price: -5 }).success).toBe(false);
  });
});
