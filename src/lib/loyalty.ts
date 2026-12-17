// Loyalty engine (project.md §20.2). Pure, unit-tested. Money via round2 (decimal-safe at 2dp).
import { round2 } from '@/lib/orders';

export type LoyaltyTier = { name: string; minLifetimePoints: number; earnMultiplier: number };
export const DEFAULT_TIERS: LoyaltyTier[] = [
  { name: 'Bronze', minLifetimePoints: 0, earnMultiplier: 1 },
  { name: 'Silver', minLifetimePoints: 500, earnMultiplier: 1.25 },
  { name: 'Gold', minLifetimePoints: 1500, earnMultiplier: 1.5 },
  { name: 'Platinum', minLifetimePoints: 4000, earnMultiplier: 2 },
];

export type LoyaltySettingsLike = {
  isEnabled: boolean; earnPointsPerAmount: number; earnAmountUnit: unknown;
  pointValue: unknown; minRedeemPoints: number; maxRedeemPercent: unknown;
  expiryDays?: number | null; tiers?: unknown;
};
export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettingsLike = {
  isEnabled: true, earnPointsPerAmount: 1, earnAmountUnit: 100, pointValue: 1,
  minRedeemPoints: 100, maxRedeemPercent: 50, expiryDays: 365, tiers: DEFAULT_TIERS,
};

export function parseTiers(raw: unknown): LoyaltyTier[] {
  if (!Array.isArray(raw)) return DEFAULT_TIERS;
  const tiers = raw.filter((t): t is LoyaltyTier =>
    !!t && typeof t === 'object' && typeof (t as LoyaltyTier).name === 'string'
    && Number.isFinite(Number((t as LoyaltyTier).minLifetimePoints))
    && Number.isFinite(Number((t as LoyaltyTier).earnMultiplier)))
    .map((t) => ({ name: t.name, minLifetimePoints: Math.max(0, Math.floor(Number(t.minLifetimePoints))),
      earnMultiplier: Math.max(0, Number(t.earnMultiplier)) }))
    .sort((a, b) => a.minLifetimePoints - b.minLifetimePoints);
  return tiers.length ? tiers : DEFAULT_TIERS;
}

/** Current tier + progress to the next tier, from lifetime earned points. */
export function tierFor(lifetimePoints: number, tiers: LoyaltyTier[]) {
  const sorted = [...tiers].sort((a, b) => a.minLifetimePoints - b.minLifetimePoints);
  let current = sorted[0] ?? DEFAULT_TIERS[0];
  for (const t of sorted) if (lifetimePoints >= t.minLifetimePoints) current = t;
  const next = sorted.find((t) => t.minLifetimePoints > lifetimePoints) ?? null;
  return { current, next, pointsToNext: next ? next.minLifetimePoints - lifetimePoints : 0 };
}

/** Points earned for a spend amount: floor(amount / unit) * pointsPerUnit * tier multiplier. */
export function earnPoints(amount: number, settings: LoyaltySettingsLike, lifetimePoints = 0): number {
  if (!settings.isEnabled || amount <= 0) return 0;
  const unit = Number(settings.earnAmountUnit);
  if (!(unit > 0) || settings.earnPointsPerAmount <= 0) return 0;
  const { current } = tierFor(lifetimePoints, parseTiers(settings.tiers));
  return Math.floor(Math.floor(amount / unit) * settings.earnPointsPerAmount * current.earnMultiplier);
}

/** Currency value of redeeming `points` (before caps). */
export const redeemValue = (points: number, settings: LoyaltySettingsLike) =>
  round2(Math.max(0, Math.floor(points)) * Number(settings.pointValue));

export type RedeemCheck = { points: number; discount: number } | { error: string };
/** Validate + cap a redemption against balance, minimum, and max-%-of-subtotal rule.
 *  Points are trimmed down to the cap so the customer never over-spends points. */
export function checkRedeem(requestedPoints: number, balance: number, subtotal: number,
  settings: LoyaltySettingsLike): RedeemCheck {
  if (!settings.isEnabled) return { error: 'Loyalty points are not currently available.' };
  const requested = Math.floor(requestedPoints);
  if (requested <= 0) return { error: 'Enter how many points to redeem.' };
  if (requested < settings.minRedeemPoints)
    return { error: `Redeem at least ${settings.minRedeemPoints} points.` };
  if (requested > balance) return { error: `You have ${balance} points available.` };
  const pointValue = Number(settings.pointValue);
  if (!(pointValue > 0)) return { error: 'Loyalty redemption is not configured.' };
  const cap = round2(subtotal * Number(settings.maxRedeemPercent) / 100);
  const maxPointsByCap = Math.floor(cap / pointValue);
  const points = Math.min(requested, maxPointsByCap);
  if (points < settings.minRedeemPoints)
    return { error: `Points can cover at most ${settings.maxRedeemPercent}% of this order — add more items or redeem on a larger order.` };
  return { points, discount: redeemValue(points, settings) };
}

export const pointsExpiryDate = (from: Date, settings: LoyaltySettingsLike): Date | null =>
  settings.expiryDays == null ? null : new Date(from.getTime() + settings.expiryDays * 864e5);

/** Points from earn lots that have lapsed and not yet been spent/expired.
 *  Chronological lot simulation: positive entries add lots (earn lots carry an
 *  expiry, adjustments never expire), negative entries consume oldest lots
 *  first. Entries must be in creation order. */
export function expiredPoints(entries: { type: string; points: number; expiresAt?: Date | string | null }[],
  now = new Date()): number {
  const lots: { remaining: number; expiresAt: Date | null }[] = [];
  for (const e of entries) {
    if (e.points > 0) {
      lots.push({ remaining: e.points,
        expiresAt: e.type === 'EARN' && e.expiresAt ? new Date(e.expiresAt) : null });
    } else if (e.points < 0) {
      let toConsume = -e.points;
      // Expiry entries consume lapsed lots specifically, not the oldest balance.
      const pool = e.type === 'EXPIRE'
        ? lots.filter((l) => l.expiresAt && l.expiresAt <= now) : lots;
      for (const lot of pool) {
        if (toConsume <= 0) break;
        const used = Math.min(lot.remaining, toConsume);
        lot.remaining -= used; toConsume -= used;
      }
    }
  }
  return lots.filter((l) => l.expiresAt && l.expiresAt <= now)
    .reduce((s, l) => s + l.remaining, 0);
}
