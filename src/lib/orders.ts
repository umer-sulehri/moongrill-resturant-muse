// Order money/status engine (project.md §12–§13, §22). Pure, unit-tested.
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type TotalsInput = {
  lines: { unitPrice: number; quantity: number }[];
  couponDiscount?: number;
  manualDiscount?: number;
  taxRatePercent?: number;
  serviceChargePercent?: number;
  deliveryFee?: number;
};
export type Totals = {
  subtotal: number; discountTotal: number; taxable: number;
  taxTotal: number; serviceChargeTotal: number; deliveryFee: number; grandTotal: number;
};
/** Transparent totals: discount before tax/service; delivery fee untaxed (§6.4). */
export function computeTotals(i: TotalsInput): Totals {
  const subtotal = round2(i.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  const discountTotal = round2(Math.min(subtotal, Math.max(0, (i.couponDiscount ?? 0) + (i.manualDiscount ?? 0))));
  const taxable = round2(subtotal - discountTotal);
  const taxTotal = round2(taxable * (i.taxRatePercent ?? 0) / 100);
  const serviceChargeTotal = round2(taxable * (i.serviceChargePercent ?? 0) / 100);
  const deliveryFee = round2(Math.max(0, i.deliveryFee ?? 0));
  return { subtotal, discountTotal, taxable, taxTotal, serviceChargeTotal, deliveryFee,
    grandTotal: round2(taxable + taxTotal + serviceChargeTotal + deliveryFee) };
}

export type CouponLike = {
  discountType: string; discountValue: unknown; minOrderAmount?: unknown; maxDiscount?: unknown;
  startsAt?: Date | string | null; endsAt?: Date | string | null; isActive: boolean; serviceTypes?: string[];
};
/** Coupon discount for a subtotal, or an error string (§22). */
export function couponDiscount(p: CouponLike, subtotal: number, service: string, now = new Date()): { discount: number } | { error: string } {
  if (!p.isActive) return { error: 'This coupon is not active.' };
  if (p.startsAt && new Date(p.startsAt) > now) return { error: 'This coupon is not valid yet.' };
  if (p.endsAt && new Date(p.endsAt) < now) return { error: 'This coupon has expired.' };
  if (p.serviceTypes?.length && !p.serviceTypes.includes(service)) return { error: `This coupon does not apply to ${service}.` };
  const min = p.minOrderAmount == null ? 0 : Number(p.minOrderAmount);
  if (subtotal < min) return { error: `This coupon needs a minimum order of ${min}.` };
  const v = Number(p.discountValue);
  let d = p.discountType === 'PERCENT' ? subtotal * v / 100 : v;
  if (p.maxDiscount != null) d = Math.min(d, Number(p.maxDiscount));
  return { discount: round2(Math.min(subtotal, Math.max(0, d))) };
}

export type OrderServiceKey = 'DINE_IN' | 'PICKUP' | 'DELIVERY';
export type OrderStatusKey = 'DRAFT' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'ACCEPTED' | 'PREPARING'
  | 'READY' | 'OUT_FOR_DELIVERY' | 'COMPLETED' | 'CANCELLED';

/** Controlled workflow per service (§12.4): delivery-only step never forced on others. */
export function nextStatuses(status: OrderStatusKey, service: OrderServiceKey): OrderStatusKey[] {
  switch (status) {
    case 'DRAFT': return ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'];
    case 'PENDING_CONFIRMATION': return ['CONFIRMED', 'ACCEPTED', 'CANCELLED'];
    case 'CONFIRMED': return ['ACCEPTED', 'PREPARING', 'CANCELLED'];
    case 'ACCEPTED': return ['PREPARING', 'CANCELLED'];
    case 'PREPARING': return ['READY', 'CANCELLED'];
    case 'READY': return service === 'DELIVERY' ? ['OUT_FOR_DELIVERY', 'COMPLETED'] : ['COMPLETED'];
    case 'OUT_FOR_DELIVERY': return ['COMPLETED', 'CANCELLED'];
    default: return [];
  }
}
export const canTransition = (from: OrderStatusKey, to: OrderStatusKey, service: OrderServiceKey) =>
  nextStatuses(from, service).includes(to);

export type PaymentStatusKey = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
export function derivePaymentStatus(grandTotal: number, paid: number, refunded: number): PaymentStatusKey {
  const net = round2(paid - refunded);
  if (refunded > 0 && net <= 0) return 'REFUNDED';
  if (refunded > 0 && net < grandTotal) return paid >= grandTotal ? 'PARTIALLY_REFUNDED' : 'PARTIALLY_PAID';
  if (net >= grandTotal && grandTotal >= 0 && paid > 0) return 'PAID';
  if (net > 0) return 'PARTIALLY_PAID';
  return 'UNPAID';
}

/** Expected drawer cash = opening + signed movements (§13.3). */
export function expectedCash(opening: number, movements: { amount: unknown }[]): number {
  return round2(opening + movements.reduce((s, m) => s + Number(m.amount), 0));
}
export const SERVICE_LABEL: Record<OrderServiceKey, string> = { DINE_IN: 'Dine-in', PICKUP: 'Pickup', DELIVERY: 'Delivery' };
export const serviceKey = (s: OrderServiceKey) => s === 'DINE_IN' ? 'dine-in' as const : s === 'PICKUP' ? 'pickup' as const : 'delivery' as const;
