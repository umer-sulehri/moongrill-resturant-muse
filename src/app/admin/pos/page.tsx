import { redirect } from 'next/navigation';
import { registerCash, registerClose, registerOpen } from '@/app/admin/orders-actions';
import { Flash } from '@/components/admin/EntityManager';
import PosTerminal from '@/components/admin/PosTerminal';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { shiftSummary } from '@/server/orders';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2 text-sm';
const card = 'rounded-lg border border-neutral-200 bg-white p-5';

export default async function PosPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/pos');
  if (!hasPermission(user, 'pos.view')) return <p>Your role does not include <code>pos.view</code>.</p>;
  const sp = await searchParams;
  const [restaurant, categories, items, tables, zones, myShift, recentShifts] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
    prisma.menuCategory.findMany({ where: { restaurantId: user.restaurantId, isActive: true, archivedAt: null }, orderBy: { sortOrder: 'asc' } }),
    prisma.menuItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true, archivedAt: null },
      include: { category: true, variants: { orderBy: { sortOrder: 'asc' } },
        addOnGroups: { orderBy: { sortOrder: 'asc' }, include: { addOns: { orderBy: { sortOrder: 'asc' } } } } },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.diningTable.findMany({ where: { restaurantId: user.restaurantId, isActive: true }, orderBy: { number: 'asc' } }),
    prisma.deliveryZone.findMany({ where: { restaurantId: user.restaurantId, isActive: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.cashRegisterShift.findFirst({ where: { userId: user.id, status: 'OPEN' } }),
    prisma.cashRegisterShift.findMany({ where: { restaurantId: user.restaurantId, status: 'CLOSED' },
      include: { user: true }, orderBy: { closedAt: 'desc' }, take: 5 }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  const summary = myShift ? await shiftSummary(myShift.id) : null;
  const canRegister = hasPermission(user, 'register.manage');
  return (
    <div>
      <h1 className="text-2xl font-semibold">Point of Sale</h1>
      <p className="text-sm text-neutral-500">Dine-in, pickup and delivery tickets · drafts stay open until sent</p>
      <Flash searchParams={sp} />
      <div className="mt-5">
        <PosTerminal currency={currency} canDiscount={hasPermission(user, 'orders.apply_discount')}
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          tables={tables.map((t) => ({ id: t.id, number: t.number, status: t.status }))}
          zones={zones.map((z) => ({ id: z.id, name: z.name, fee: Number(z.fee) }))}
          items={items.map((i) => ({ id: i.id, name: i.name, price: Number(i.price), imagePath: i.imagePath,
            categoryId: i.categoryId, categoryName: i.category.name, isAvailable: i.isAvailable && !i.soldOutUntil,
            variants: i.variants.map((v) => ({ id: v.id, name: v.name, priceDelta: Number(v.priceDelta), isDefault: v.isDefault, isAvailable: v.isAvailable })),
            addOnGroups: i.addOnGroups.map((g) => ({ id: g.id, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect,
              isRequired: g.isRequired, addOns: g.addOns.map((a) => ({ id: a.id, name: a.name, priceDelta: Number(a.priceDelta), isAvailable: a.isAvailable })) })) }))} />
      </div>
      <section className={`${card} mt-6`}>
        <h2 className="font-semibold">Cash register</h2>
        {!canRegister ? <p className="mt-2 text-sm text-neutral-500">Your role cannot manage the register (<code>register.manage</code>).</p>
        : !summary ? (
          <form action={registerOpen} className="mt-3 flex max-w-md items-end gap-2">
            <label className="flex-1 text-sm"><span className="mb-1 block font-medium">Opening cash</span>
              <input name="openingCash" type="number" step="0.01" min="0" defaultValue={0} className={inputCls} /></label>
            <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Open shift</button>
          </form>
        ) : (
          <div className="mt-3 grid gap-5 lg:grid-cols-3">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt>Opened</dt><dd>{summary.shift.openedAt.toLocaleString('en-GB')}</dd></div>
              <div className="flex justify-between"><dt>Opening float</dt><dd>{formatPrice(summary.shift.openingCash, currency)}</dd></div>
              <div className="flex justify-between"><dt>Cash sales</dt><dd>{formatPrice(summary.sales, currency)}</dd></div>
              <div className="flex justify-between"><dt>Cash refunds</dt><dd>{formatPrice(summary.refunds, currency)}</dd></div>
              <div className="flex justify-between"><dt>Cash in / out</dt><dd>{formatPrice(summary.cashIn, currency)} / {formatPrice(summary.cashOut, currency)}</dd></div>
              <div className="flex justify-between border-t border-neutral-100 pt-2 font-semibold"><dt>Expected in drawer</dt><dd>{formatPrice(summary.expected, currency)}</dd></div>
            </dl>
            <form action={registerCash} className="space-y-2">
              <input type="hidden" name="shiftId" value={summary.shift.id} />
              <select name="type" className={inputCls}><option value="CASH_IN">Cash in</option><option value="CASH_OUT">Cash out</option></select>
              <input name="amount" type="number" step="0.01" min="0" placeholder="Amount" required className={inputCls} />
              <input name="reason" placeholder="Reason (required)" required className={inputCls} />
              <button className="rounded border border-neutral-300 px-4 py-2 text-sm">Record movement</button>
            </form>
            <form action={registerClose} className="space-y-2">
              <input type="hidden" name="shiftId" value={summary.shift.id} />
              <label className="block text-sm"><span className="mb-1 block font-medium">Counted cash</span>
                <input name="countedCash" type="number" step="0.01" min="0" required className={inputCls} /></label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="approveVariance" /> Manager approves variance over threshold (finance permission)
              </label>
              <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Close shift</button>
            </form>
            <div className="lg:col-span-3">
              <h3 className="text-sm font-medium">Movements</h3>
              <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                {summary.shift.movements.map((m) => (
                  <li key={m.id} className="flex justify-between py-1.5">
                    <span>{m.type.replace('_', ' ').toLowerCase()}{m.reason ? ` — ${m.reason}` : ''}
                      <span className="text-neutral-400"> · {m.createdAt.toLocaleTimeString('en-GB')}</span></span>
                    <span>{formatPrice(m.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {recentShifts.length > 0 && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <h3 className="text-sm font-medium">Recent closed shifts</h3>
            <ul className="mt-2 space-y-1 text-sm text-neutral-600">
              {recentShifts.map((s) => (
                <li key={s.id}>{s.user.firstName} {s.user.lastName} · closed {s.closedAt?.toLocaleString('en-GB')} ·
                  expected {formatPrice(s.expectedCash, currency)} · counted {formatPrice(s.countedCash, currency)} ·
                  variance {formatPrice(s.variance, currency)}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
