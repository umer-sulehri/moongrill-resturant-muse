// Menu availability + pricing engine (project.md §6.3, §8.3–§8.4). Pure, unit-tested.
export type ServiceType = 'dine-in' | 'pickup' | 'delivery';
export const SERVICES: ServiceType[] = ['dine-in', 'pickup', 'delivery'];

export type MenuItemLike = {
  price: unknown; dineInPrice?: unknown; pickupPrice?: unknown; deliveryPrice?: unknown;
  isAvailable: boolean; isActive: boolean; archivedAt?: Date | string | null;
  dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean;
  availableDays?: number[]; availableFrom?: string | null; availableTo?: string | null;
  soldOutUntil?: Date | string | null;
  category?: { isActive: boolean; showOnWebsite: boolean; archivedAt?: Date | string | null;
    dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean } | null;
};

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };

/** Is `now` inside the item's weekday/time schedule? Empty days = every day; overnight windows supported. */
export function withinSchedule(item: Pick<MenuItemLike, 'availableDays' | 'availableFrom' | 'availableTo'>, now: Date): boolean {
  const days = item.availableDays ?? [];
  const mins = now.getHours() * 60 + now.getMinutes();
  const from = item.availableFrom ? toMin(item.availableFrom) : null;
  const to = item.availableTo ? toMin(item.availableTo) : null;
  if (from != null && to != null && from > to) { // overnight, e.g. 18:00–02:00
    if (mins >= from) return days.length === 0 || days.includes(now.getDay());
    if (mins < to) { const prev = (now.getDay() + 6) % 7; return days.length === 0 || days.includes(prev); }
    return false;
  }
  if (days.length && !days.includes(now.getDay())) return false;
  if (from != null && mins < from) return false;
  if (to != null && mins >= to) return false;
  return true;
}

export type Availability = { available: boolean; reason: string | null; services: ServiceType[] };

export function itemAvailability(item: MenuItemLike, now = new Date(), service?: ServiceType): Availability {
  const cat = item.category;
  const services = SERVICES.filter((s) => {
    const itemOn = s === 'dine-in' ? item.dineInEnabled : s === 'pickup' ? item.pickupEnabled : item.deliveryEnabled;
    const catOn = !cat || (s === 'dine-in' ? cat.dineInEnabled : s === 'pickup' ? cat.pickupEnabled : cat.deliveryEnabled);
    return itemOn && catOn;
  });
  const fail = (reason: string): Availability => ({ available: false, reason, services });
  if (item.archivedAt || !item.isActive) return fail('Not currently on the menu.');
  if (cat && (cat.archivedAt || !cat.isActive || !cat.showOnWebsite)) return fail('Not currently on the menu.');
  if (!item.isAvailable) return fail('Sold out — please check back later.');
  if (item.soldOutUntil && new Date(item.soldOutUntil) > now) return fail('Temporarily sold out — please check back later.');
  if (!withinSchedule(item, now)) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const when = [item.availableDays?.length ? item.availableDays.map((d) => days[d]).join(', ') : null,
      item.availableFrom && item.availableTo ? `${item.availableFrom}–${item.availableTo}` : null].filter(Boolean).join(' ');
    return fail(`Available ${when || 'at set times'} only.`);
  }
  if (services.length === 0) return fail('Not available for ordering right now.');
  if (service && !services.includes(service)) return fail(`Not available for ${service} — available for ${services.join(', ')}.`);
  return { available: true, reason: null, services };
}

/** Service-specific price override wins over base price (§8.4). */
export function servicePrice(item: Pick<MenuItemLike, 'price' | 'dineInPrice' | 'pickupPrice' | 'deliveryPrice'>, service?: ServiceType): number {
  const override = service === 'dine-in' ? item.dineInPrice : service === 'pickup' ? item.pickupPrice : service === 'delivery' ? item.deliveryPrice : null;
  return Number(override ?? item.price);
}

export type PromotionLike = { discountType: string; discountValue: unknown; startsAt?: Date | string | null; endsAt?: Date | string | null; isActive: boolean; menuItemId?: string | null; categoryId?: string | null; branchId?: string | null; code?: string | null; serviceTypes?: string[]; weekdays?: number[]; timeFrom?: string | null; timeTo?: string | null };
/** Best automatic (no-code, non-BOGO) promotion for display pricing; BOGO and
 *  coupons are cart-level and applied by the server quote (§22). */
export function activePromotion<T extends PromotionLike>(promos: T[], itemId: string, now = new Date(),
  opts: { categoryId?: string | null; branchId?: string | null; service?: string } = {}): T | null {
  const mins = now.getHours() * 60 + now.getMinutes();
  const inWindow = (p: T) => {
    const days = p.weekdays ?? [];
    const from = p.timeFrom ? toMin(p.timeFrom) : null;
    const to = p.timeTo ? toMin(p.timeTo) : null;
    if (from != null && to != null && from > to) {
      if (mins >= from) return !days.length || days.includes(now.getDay());
      if (mins < to) return !days.length || days.includes((now.getDay() + 6) % 7);
      return false;
    }
    if (days.length && !days.includes(now.getDay())) return false;
    if (from != null && mins < from) return false;
    if (to != null && mins >= to) return false;
    return true;
  };
  return promos.filter((p) => p.isActive && !p.code && p.discountType !== 'BOGO'
    && (!p.menuItemId || p.menuItemId === itemId)
    && (!p.categoryId || p.categoryId === opts.categoryId)
    && (!p.branchId || !opts.branchId || p.branchId === opts.branchId)
    && (!p.serviceTypes?.length || !opts.service || p.serviceTypes.includes(opts.service))
    && (!p.startsAt || new Date(p.startsAt) <= now) && (!p.endsAt || new Date(p.endsAt) >= now)
    && inWindow(p))
    .sort((a, b) => discountedPrice(1000, a) - discountedPrice(1000, b))[0] ?? null;
}
export function discountedPrice(price: number, promo: PromotionLike | null): number {
  if (!promo) return price;
  const v = Number(promo.discountValue);
  const out = promo.discountType === 'PERCENT' ? price * (1 - v / 100) : price - v;
  return Math.max(0, Math.round(out * 100) / 100);
}

export type AddOnGroupLike = { name: string; minSelect: number; maxSelect: number; isRequired: boolean };
/** Validate a customer's add-on selection against group rules (§8.3). Returns error or null. */
export function validateAddOnSelection(group: AddOnGroupLike, selectedCount: number): string | null {
  const min = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
  if (selectedCount < min) return `${group.name}: choose at least ${min}.`;
  if (group.maxSelect > 0 && selectedCount > group.maxSelect) return `${group.name}: choose at most ${group.maxSelect}.`;
  return null;
}
export function validateGroupRules(g: AddOnGroupLike): string | null {
  if (g.minSelect < 0 || g.maxSelect < 0) return `${g.name}: selections cannot be negative.`;
  if (g.maxSelect > 0 && g.minSelect > g.maxSelect) return `${g.name}: minimum cannot exceed maximum.`;
  if (g.isRequired && g.maxSelect === 0) return `${g.name}: required group must allow a selection.`;
  return null;
}
