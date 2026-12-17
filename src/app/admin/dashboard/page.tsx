import { prisma } from '@/lib/db/prisma';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { dashboardFinance } from '@/server/reports';
import { formatPrice } from '@/lib/format';
import Link from 'next/link';

// Real database-driven counts only (no fake KPIs). Sales/order metrics arrive with Phase 5.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = [7, 14, 30, 90].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 14;
  const user = await getCurrentUser();
  const [users, roles, permissions, branches, auditCount, menuItems, categories, subscribers, messages] = await Promise.all([
    prisma.user.count(), prisma.role.count(), prisma.permission.count(), prisma.branch.count(), prisma.auditLog.count(),
    prisma.menuItem.count(), prisma.menuCategory.count(), prisma.newsletterSubscriber.count(),
    prisma.contactMessage.count({ where: { isRead: false } }),
  ]);
  const cards = [
    { label: 'Staff users', value: users }, { label: 'Roles', value: roles },
    { label: 'Permissions', value: permissions }, { label: 'Branches', value: branches },
    { label: 'Audit events', value: auditCount }, { label: 'Menu dishes', value: menuItems },
    { label: 'Menu categories', value: categories }, { label: 'Newsletter subscribers', value: subscribers },
    { label: 'Unread messages', value: messages },
  ];
  const fin = user && (hasPermission(user, 'finance.view') || hasPermission(user, 'reports.view'))
    ? await dashboardFinance(user.restaurantId, days) : null;
  const maxRev = fin ? Math.max(1, ...fin.series.map((d) => d.revenue)) : 1;
  return (
    <div>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="text-neutral-500 mt-1">Welcome, {user?.firstName}. Manage the website, menu, orders, kitchen, inventory, HR, finance and reports from the sidebar.</p>
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl bg-white p-5 shadow-sm border border-neutral-200">
            <p className="text-3xl font-semibold">{c.value}</p>
            <p className="text-sm text-neutral-500 mt-1">{c.label}</p>
          </div>
        ))}
      </div>
      {fin && (
        <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Sales revenue — last {days} days</h2>
            <span className="flex gap-2 text-sm">{[7, 14, 30, 90].map((d) => (
              <Link key={d} href={`/admin/dashboard?days=${d}`} className={`rounded border px-2 py-0.5 ${d === days ? 'bg-neutral-900 text-white' : ''}`}>{d}d</Link>))}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-500">{fin.from} → {fin.to} · {fin.totalOrders} orders · {formatPrice(fin.totalRevenue)} revenue (excl. tax) · data as of {new Date(fin.generatedAt).toLocaleString('en-PK')}</p>
          {fin.totalOrders === 0
            ? <p className="py-8 text-center text-neutral-500">No sales in this range yet.</p>
            : <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Daily sales revenue chart">
                {fin.series.map((d) => (
                  <div key={d.day} className="group flex flex-1 flex-col items-center justify-end" title={`${d.day}: ${formatPrice(d.revenue)}`}>
                    <div className="w-full rounded-t bg-amber-500" style={{ height: `${Math.max(2, (d.revenue / maxRev) * 100)}%` }} />
                    <span className="mt-1 hidden text-[9px] text-neutral-400 lg:block">{d.day.slice(5)}</span>
                  </div>))}
              </div>}
          {fin.byService.length > 0 && <p className="mt-3 text-sm text-neutral-600">
            {fin.byService.map((s) => `${s.service}: ${s.orders} orders · ${formatPrice(s.revenue)}`).join('  |  ')}</p>}
        </section>
      )}
      {user && !hasPermission(user, 'settings.manage') && <p className="mt-6 text-sm text-neutral-500">Your role has limited access; contact the owner for additional permissions.</p>}
    </div>
  );
}
