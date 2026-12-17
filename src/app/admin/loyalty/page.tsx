import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { loyaltyExpireRun, loyaltySettingsSave } from '@/app/admin/customers-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { parseTiers } from '@/lib/loyalty';
import { getLoyaltySettings } from '@/server/loyalty';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';

export default async function LoyaltyPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/loyalty');
  if (!hasPermission(user, 'loyalty.view'))
    return <p>Loyalty is restricted. Your role does not include <code>loyalty.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'loyalty.manage');
  const [settings, entries, totals] = await Promise.all([
    getLoyaltySettings(user.restaurantId),
    prisma.loyaltyEntry.findMany({ where: { restaurantId: user.restaurantId },
      orderBy: { createdAt: 'desc' }, take: 50,
      include: { customer: { select: { id: true, name: true } } } }),
    prisma.customer.aggregate({ where: { restaurantId: user.restaurantId },
      _sum: { loyaltyPoints: true }, _count: true }) ]);
  const tiers = parseTiers(settings.tiers);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Loyalty</h1>
      <p className="mb-4 text-sm text-neutral-500">Earning, redemption, expiry and tiers (§20.2).
        Points are earned when an order completes; manual adjustments are audited on the customer profile.
        Outstanding balance: <strong>{totals._sum.loyaltyPoints ?? 0} points</strong> across {totals._count} customers.</p>
      <Flash searchParams={sp} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Programme settings</h2>
          <form action={loyaltySettingsSave} className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isEnabled" defaultChecked={settings.isEnabled} disabled={!canManage} />
              Loyalty programme enabled</label>
            <div className="grid grid-cols-2 gap-3">
              <label className={lbl}>Points earned
                <input name="earnPointsPerAmount" type="number" min={0} disabled={!canManage}
                  defaultValue={settings.earnPointsPerAmount} className={inp} /></label>
              <label className={lbl}>Per amount spent
                <input name="earnAmountUnit" type="number" min={1} step="0.01" disabled={!canManage}
                  defaultValue={Number(settings.earnAmountUnit)} className={inp} /></label>
              <label className={lbl}>Value of 1 point
                <input name="pointValue" type="number" min={0} step="0.0001" disabled={!canManage}
                  defaultValue={Number(settings.pointValue)} className={inp} /></label>
              <label className={lbl}>Minimum redeem (points)
                <input name="minRedeemPoints" type="number" min={0} disabled={!canManage}
                  defaultValue={settings.minRedeemPoints} className={inp} /></label>
              <label className={lbl}>Max redeem (% of order)
                <input name="maxRedeemPercent" type="number" min={0} max={100} step="0.01" disabled={!canManage}
                  defaultValue={Number(settings.maxRedeemPercent)} className={inp} /></label>
              <label className={lbl}>Points expire after (days)
                <input name="expiryDays" type="number" min={1} disabled={!canManage}
                  defaultValue={settings.expiryDays ?? 365} className={inp} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="neverExpires" defaultChecked={settings.expiryDays == null} disabled={!canManage} />
              Points never expire</label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="earnOnDiscountedTotal" defaultChecked={settings.earnOnDiscountedTotal} disabled={!canManage} />
              Earn on discounted total (excl. tax/delivery)</label>
            <h3 className="pt-2 font-semibold">Membership tiers</h3>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid grid-cols-3 gap-3">
                <label className={lbl}>Tier name
                  <input name={`tier${i + 1}Name`} disabled={!canManage}
                    defaultValue={tiers[i]?.name ?? ''} className={inp} /></label>
                <label className={lbl}>From lifetime points
                  <input name={`tier${i + 1}Min`} type="number" min={0} disabled={!canManage}
                    defaultValue={tiers[i]?.minLifetimePoints ?? 0} className={inp} /></label>
                <label className={lbl}>Earn multiplier
                  <input name={`tier${i + 1}Mult`} type="number" min={0} step="0.05" disabled={!canManage}
                    defaultValue={tiers[i]?.earnMultiplier ?? 1} className={inp} /></label>
              </div>))}
            {canManage
              ? <button className={btn}>Save settings</button>
              : <p className="text-sm text-neutral-500">Read-only — needs <code>loyalty.manage</code>.</p>}
          </form>
          {canManage && (
            <form action={loyaltyExpireRun} className="mt-5 border-t border-neutral-100 pt-4">
              <p className="mb-2 text-sm text-neutral-500">Run points expiry now (also safe to schedule).</p>
              <button className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Expire lapsed points</button>
            </form>)}
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">Recent loyalty activity</h2>
          <ul className="space-y-2 text-sm">
            {entries.map((e) => (
              <li key={e.id} className="flex justify-between gap-3 border-b border-neutral-100 pb-2">
                <span>{e.type} · {e.customer.name} · {e.reason ?? ''}
                  <span className="block text-xs text-neutral-500">{e.createdAt.toLocaleString()}
                    {e.expiresAt ? ` · expires ${e.expiresAt.toLocaleDateString()}` : ''}</span></span>
                <span>{e.points >= 0 ? '+' : ''}{e.points}</span>
              </li>))}
            {entries.length === 0 && <li className="text-neutral-500">No activity yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
