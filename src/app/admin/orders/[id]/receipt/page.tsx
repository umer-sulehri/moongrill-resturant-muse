import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { orderInclude } from '@/server/orders';
import PrintButton from '@/components/admin/PrintButton';

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/orders');
  if (!hasPermission(user, 'orders.view')) return <p>Your role does not include <code>orders.view</code>.</p>;
  const { id } = await params;
  const [order, restaurant, settings] = await Promise.all([
    prisma.order.findFirst({ where: { id, restaurantId: user.restaurantId }, include: orderInclude }),
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
    prisma.siteSettings.findUnique({ where: { restaurantId: user.restaurantId } }),
  ]);
  if (!order) notFound();
  const currency = restaurant?.currency ?? 'PKR';
  const paid = order.payments.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = order.payments.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + Number(p.amount), 0);
  return (
    <div>
      <div className="mb-5 flex gap-3 print:hidden">
        <Link href={`/admin/orders/${order.id}`} className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">← Order</Link>
        <PrintButton />
      </div>
      <div className="mx-auto max-w-sm rounded-lg border border-neutral-200 bg-white p-6 font-mono text-sm">
        <div className="text-center">
          <p className="text-lg font-bold">{settings?.name ?? restaurant?.name ?? 'Moon Grill'}</p>
          {settings?.address && <p>{settings.address}{settings.city ? `, ${settings.city}` : ''}</p>}
          {settings?.phone && <p>{settings.phone}</p>}
          <p className="mt-2">Order {order.number}</p>
          <p>{order.createdAt.toLocaleString('en-GB')} · {order.service.replace('_', '-').toLowerCase()}
            {order.table ? ` · Table ${order.table.number}` : ''}</p>
          <p>{order.customerName} · {order.customerPhone}</p>
        </div>
        <ul className="mt-4 space-y-2 border-y border-dashed border-neutral-300 py-3">
          {order.items.map((i) => (
            <li key={i.id}>
              <div className="flex justify-between"><span>{i.quantity} × {i.nameSnapshot}</span><span>{formatPrice(i.lineTotal, currency)}</span></div>
              {i.options.map((o) => <p key={o.id} className="pl-4 text-xs text-neutral-500">{o.groupName}: {o.optionName}</p>)}
              {i.notes && <p className="pl-4 text-xs text-neutral-500">“{i.notes}”</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal, currency)}</dd></div>
          {Number(order.discountTotal) > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>− {formatPrice(order.discountTotal, currency)}</dd></div>}
          {Number(order.taxTotal) > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{formatPrice(order.taxTotal, currency)}</dd></div>}
          {Number(order.serviceChargeTotal) > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{formatPrice(order.serviceChargeTotal, currency)}</dd></div>}
          {Number(order.deliveryFee) > 0 && <div className="flex justify-between"><dt>Delivery fee</dt><dd>{formatPrice(order.deliveryFee, currency)}</dd></div>}
          <div className="flex justify-between border-t border-dashed border-neutral-300 pt-2 font-bold"><dt>Total</dt><dd>{formatPrice(order.grandTotal, currency)}</dd></div>
          <div className="flex justify-between"><dt>Paid</dt><dd>{formatPrice(paid - refunded, currency)}</dd></div>
          <div className="flex justify-between"><dt>Balance</dt><dd>{formatPrice(Number(order.grandTotal) - paid + refunded, currency)}</dd></div>
        </dl>
        <p className="mt-4 text-center">Thank you for dining with us!</p>
      </div>
    </div>
  );
}
