import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import LiveRefresh from '@/components/admin/LiveRefresh';
import { branchScope } from '@/server/branches';

const inputCls = 'rounded border border-neutral-300 px-3 py-2 text-sm';
const STATUSES = ['DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'];
const pretty = (s: string) => s.toLowerCase().replace(/_/g, ' ');

export default async function AdminOrdersPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; q?: string; status?: string; service?: string; channel?: string; payment?: string; date?: string; branch?: string; verification?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/orders');
  if (!hasPermission(user, 'orders.view')) return <p>Your role does not include <code>orders.view</code>.</p>;
  const sp = await searchParams;
  const day = sp.date ? new Date(`${sp.date}T00:00:00`) : null;
  const scope = await branchScope(user);
  const branches = await prisma.branch.findMany({ where: { restaurantId: user.restaurantId,
    ...(scope ? { id: { in: scope } } : {}) }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  const orders = await prisma.order.findMany({
    where: { restaurantId: user.restaurantId,
      ...(scope ? { branchId: { in: scope } } : {}),
      ...(sp.branch ? { branchId: sp.branch } : {}),
      ...(sp.verification ? { paymentVerificationStatus: sp.verification as never } : {}),
      ...(sp.status ? { status: sp.status as never } : {}),
      ...(sp.service ? { service: sp.service as never } : {}),
      ...(sp.channel ? { channel: sp.channel as never } : {}),
      ...(sp.payment ? { paymentStatus: sp.payment as never } : {}),
      ...(day ? { createdAt: { gte: day, lt: new Date(day.getTime() + 86_400_000) } } : {}),
      ...(sp.q ? { OR: [
        { number: { contains: sp.q, mode: 'insensitive' as const } },
        { customerName: { contains: sp.q, mode: 'insensitive' as const } },
        { customerPhone: { contains: sp.q } },
      ] } : {}) },
    include: { table: true, branch: { select: { name: true } }, _count: { select: { items: true } } },
    orderBy: { createdAt: 'desc' }, take: 100,
  });
  const restaurant = await prisma.restaurant.findUnique({ where: { id: user.restaurantId } });
  const currency = restaurant?.currency ?? 'PKR';
  const open = orders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status)).length;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Orders</h1>
          <p className="text-sm text-neutral-500">{orders.length} shown · {open} open · newest first · <LiveRefresh /></p></div>
        {hasPermission(user, 'pos.view') && <Link href="/admin/pos" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Open POS</Link>}
      </div>
      <Flash searchParams={sp} />
      <form className="mt-5 flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q ?? ''} placeholder="Search number, name, phone…" className={`${inputCls} min-w-56`} />
        <select name="status" defaultValue={sp.status ?? ''} className={inputCls}>
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
        </select>
        <select name="service" defaultValue={sp.service ?? ''} className={inputCls}>
          <option value="">All services</option><option value="DINE_IN">Dine-in</option><option value="PICKUP">Pickup</option><option value="DELIVERY">Delivery</option>
        </select>
        <select name="channel" defaultValue={sp.channel ?? ''} className={inputCls}>
          <option value="">All channels</option><option>WEBSITE</option><option>POS</option><option>ADMIN</option><option>PHONE</option>
        </select>
        <select name="payment" defaultValue={sp.payment ?? ''} className={inputCls}>
          <option value="">Any payment</option><option value="UNPAID">Unpaid</option><option value="PARTIALLY_PAID">Partially paid</option>
          <option value="PAID">Paid</option><option value="PARTIALLY_REFUNDED">Partially refunded</option><option value="REFUNDED">Refunded</option>
        </select>
        <select name="branch" defaultValue={sp.branch ?? ''} className={inputCls}>
          <option value="">{scope ? 'My branches' : 'All branches'}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select name="verification" defaultValue={sp.verification ?? ''} className={inputCls}>
          <option value="">Any verification</option><option value="UNPAID">Unpaid</option>
          <option value="RECEIPT_SUBMITTED">Receipt submitted</option>
          <option value="PENDING_VERIFICATION">Pending verification</option>
          <option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option>
          <option value="REFUNDED">Refunded</option>
        </select>
        <input type="date" name="date" defaultValue={sp.date ?? ''} className={inputCls} />
        <button className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Filter</button>
        <Link href="/admin/orders" className="rounded px-3 py-2 text-sm text-neutral-500 hover:underline">Reset</Link>
      </form>
      <div className="mt-5 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>{['Order', 'Customer', 'Branch / Service', 'Status', 'Payment', 'Total', 'Placed'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-neutral-50">
                <td className="px-4 py-3"><Link href={`/admin/orders/${o.id}`} className="font-medium text-blue-700 hover:underline">{o.number}</Link>
                  <span className="block text-xs text-neutral-500">{o.channel.toLowerCase()} · {o._count.items} item(s)</span></td>
                <td className="px-4 py-3">{o.customerName}<span className="block text-xs text-neutral-500">{o.customerPhone}</span></td>
                <td className="px-4 py-3">{o.branch?.name ?? '—'}<span className="block text-xs text-neutral-500">{pretty(o.service)}{o.table ? ` · Table ${o.table.number}` : ''}</span></td>
                <td className="px-4 py-3"><span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium">{o.status === 'OUT_FOR_DELIVERY' ? 'dispatched' : pretty(o.status)}</span></td>
                <td className="px-4 py-3">{pretty(o.paymentStatus)}
                  {o.paymentVerificationStatus !== 'UNPAID' && <span className="block text-xs font-medium text-amber-700">{pretty(o.paymentVerificationStatus)}</span>}
                  {o.paymentMethodChoice && <span className="block text-xs text-neutral-500">{pretty(o.paymentMethodChoice)}</span>}</td>
                <td className="px-4 py-3 font-medium">{formatPrice(o.grandTotal, currency)}</td>
                <td className="px-4 py-3 text-neutral-500">{o.createdAt.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              </tr>
            ))}
            {!orders.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">No orders match these filters yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
