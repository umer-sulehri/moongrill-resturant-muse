// Promotion engine (project.md §22). Pure, unit-tested.
// Server validates eligibility and calculates the discount; browser totals are never trusted.
import { round2 } from '@/lib/orders';

export type PromoLine = { menuItemId: string; categoryId?: string | null; unitPrice: number; quantity: number };
export type PromotionLike = {
  discountType: string; discountValue: unknown; isActive: boolean;
  menuItemId?: string | null; categoryId?: string | null; branchId?: string | null;
  customerId?: string | null; code?: string | null;
  buyQuantity?: number | null; getQuantity?: number | null; getDiscountPercent?: unknown;
  startsAt?: Date | string | null; endsAt?: Date | string | null;
  minOrderAmount?: unknown; maxDiscount?: unknown;
  serviceTypes?: string[]; weekdays?: number[]; timeFrom?: string | null; timeTo?: string | null;
};
export type PromoContext = {
  service: string; now?: Date; branchId?: string | null; customerId?: string | null;
};

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };

/** Weekday + time-window check; overnight windows (18:00–02:00) belong to the start day. */
export function withinPromoSchedule(p: Pick<PromotionLike, 'weekdays' | 'timeFrom' | 'timeTo'>, now: Date): boolean {
  const days = p.weekdays ?? [];
  const mins = now.getHours() * 60 + now.getMinutes();
  const from = p.timeFrom ? toMin(p.timeFrom) : null;
  const to = p.timeTo ? toMin(p.timeTo) : null;
  if (from != null && to != null && from > to) {
    if (mins >= from) return days.length === 0 || days.includes(now.getDay());
    if (mins < to) return days.length === 0 || days.includes((now.getDay() + 6) % 7);
    return false;
  }
  if (days.length && !days.includes(now.getDay())) return false;
  if (from != null && mins < from) return false;
  if (to != null && mins >= to) return false;
  return true;
}

export function eligibleLines(p: PromotionLike, lines: PromoLine[]): PromoLine[] {
  if (p.menuItemId) return lines.filter((l) => l.menuItemId === p.menuItemId);
  if (p.categoryId) return lines.filter((l) => l.categoryId === p.categoryId);
  return lines;
}

/** BOGO: for every (buy+get) eligible units, the cheapest `get` units are discounted.
 *  Leftover units beyond complete groups earn nothing. */
export function bogoDiscount(p: PromotionLike, lines: PromoLine[]): number {
  const buy = Math.max(1, p.buyQuantity ?? 1);
  const get = Math.max(1, p.getQuantity ?? 1);
  const pct = Math.min(100, Math.max(0, Number(p.getDiscountPercent ?? 100)));
  const units = eligibleLines(p, lines)
    .flatMap((l) => Array.from({ length: l.quantity }, () => l.unitPrice))
    .sort((a, b) => a - b); // cheapest first = the free ones
  const groups = Math.floor(units.length / (buy + get));
  const freeUnits = units.slice(0, groups * get);
  return round2(freeUnits.reduce((s, u) => s + u, 0) * pct / 100);
}

export type PromoResult = { discount: number; eligibleSubtotal: number } | { error: string };

/** Full eligibility + discount for a promotion against priced cart lines. */
export function evaluatePromotion(p: PromotionLike, lines: PromoLine[], ctx: PromoContext): PromoResult {
  const now = ctx.now ?? new Date();
  if (!p.isActive) return { error: 'This promotion is not active.' };
  if (p.startsAt && new Date(p.startsAt) > now) return { error: 'This promotion is not valid yet.' };
  if (p.endsAt && new Date(p.endsAt) < now) return { error: 'This promotion has expired.' };
  if (p.serviceTypes?.length && !p.serviceTypes.includes(ctx.service))
    return { error: `This promotion does not apply to ${ctx.service.replace('_', '-').toLowerCase()} orders.` };
  if (p.branchId && ctx.branchId && p.branchId !== ctx.branchId)
    return { error: 'This promotion is only valid at another branch.' };
  if (p.customerId && p.customerId !== ctx.customerId)
    return { error: 'This coupon belongs to another customer account.' };
  if (!withinPromoSchedule(p, now))
    return { error: 'This promotion is not available at this day/time.' };

  const subtotal = round2(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  const min = p.minOrderAmount == null ? 0 : Number(p.minOrderAmount);
  if (subtotal < min) return { error: `This promotion needs a minimum order of ${min}.` };

  const eligible = eligibleLines(p, lines);
  const eligibleSubtotal = round2(eligible.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  if (eligibleSubtotal <= 0)
    return { error: p.menuItemId ? 'Add the qualifying dish to use this promotion.'
      : p.categoryId ? 'Add an item from the qualifying category to use this promotion.'
      : 'Your cart is empty.' };

  let discount: number;
  if (p.discountType === 'BOGO') {
    discount = bogoDiscount(p, lines);
    if (discount <= 0) {
      const buy = Math.max(1, p.buyQuantity ?? 1); const get = Math.max(1, p.getQuantity ?? 1);
      return { error: `Buy ${buy} get ${get} — add ${(buy + get)} qualifying items to use this offer.` };
    }
  } else if (p.discountType === 'PERCENT') {
    discount = eligibleSubtotal * Number(p.discountValue) / 100;
  } else {
    discount = Number(p.discountValue);
  }
  if (p.maxDiscount != null) discount = Math.min(discount, Number(p.maxDiscount));
  return { discount: round2(Math.min(eligibleSubtotal, subtotal, Math.max(0, discount))), eligibleSubtotal };
}

/** Is an automatic (no-code) promotion currently in its window for display/pricing? */
export function promoInWindow(p: PromotionLike, ctx: PromoContext): boolean {
  const now = ctx.now ?? new Date();
  return p.isActive && (!p.startsAt || new Date(p.startsAt) <= now)
    && (!p.endsAt || new Date(p.endsAt) >= now)
    && (!p.serviceTypes?.length || p.serviceTypes.includes(ctx.service))
    && (!p.branchId || !ctx.branchId || p.branchId === ctx.branchId)
    && withinPromoSchedule(p, now);
}
