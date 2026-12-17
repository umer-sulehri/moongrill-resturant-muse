import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { listCustomers } from '@/server/customers';

const inp = 'rounded border border-neutral-300 px-2 py-1.5 text-sm';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';

export default async function CustomersPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; search?: string; status?: string; branchId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/customers');
  if (!hasPermission(user, 'customers.view'))
    return <p>Customers are restricted. Your role does not include <code>customers.view</code>.</p>;
  const sp = await searchParams;
  const [customers, branches] = await Promise.all([
    listCustomers(user, { search: sp.search, status: sp.status, branchId: sp.branchId }),
    prisma.branch.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } }) ]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Customers</h1>
      <p className="mb-4 text-sm text-neutral-500">Customer profiles, order/reservation history,
        preferences and loyalty (§20). Branch-scoped staff only see their branch&apos;s customers.</p>
      <Flash searchParams={sp} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-neutral-600">Search name / phone / email
          <input name="search" defaultValue={sp.search ?? ''} className={`${inp} block w-64`} /></label>
        <label className="text-xs font-medium text-neutral-600">Status
          <select name="status" defaultValue={sp.status ?? ''} className={`${inp} block`}>
            <option value="">All</option><option>ACTIVE</option><option>SUSPENDED</option><option>BLOCKED</option>
          </select></label>
        <label className="text-xs font-medium text-neutral-600">Branch
          <select name="branchId" defaultValue={sp.branchId ?? ''} className={`${inp} block`}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
        <button className={btn}>Filter</button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-neutral-200 text-neutral-500">
            <th className="px-4 py-3">Customer</th><th className="px-4 py-3">Contact</th>
            <th className="px-4 py-3">Status</th><th className="px-4 py-3">Account</th>
            <th className="px-4 py-3">Orders</th><th className="px-4 py-3">Reservations</th>
            <th className="px-4 py-3">Loyalty</th><th className="px-4 py-3">Preferred branch</th>
          </tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                <td className="px-4 py-3"><Link className="font-medium underline" href={`/admin/customers/${c.id}`}>{c.name}</Link></td>
                <td className="px-4 py-3">{c.phone}{c.email ? <span className="block text-neutral-500">{c.email}</span> : null}</td>
                <td className="px-4 py-3">{c.status}</td>
                <td className="px-4 py-3">{c.passwordHash ? 'Registered' : 'Guest'}</td>
                <td className="px-4 py-3">{c._count.orders}</td>
                <td className="px-4 py-3">{c._count.reservations}</td>
                <td className="px-4 py-3">{c.loyaltyPoints} pts</td>
                <td className="px-4 py-3">{c.preferredBranch?.name ?? '—'}</td>
              </tr>))}
            {customers.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-neutral-500">No customers match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
