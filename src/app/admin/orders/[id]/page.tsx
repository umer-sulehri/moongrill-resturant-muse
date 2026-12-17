import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { orderAddItem, orderCombine, orderDiscount, orderPayment, orderSplitAmount,
  orderSplitItems, orderTransfer, orderTransition, receiptReprint } from '@/app/admin/orders-actions';
import { Flash } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { nextStatuses } from '@/lib/orders';
import { orderInclude } from '@/server/orders';
import { orderInternalNotes, receiptReview } from '@/app/admin/branch-actions';
import { branchScope } from '@/server/branches';
import LiveRefresh from '@/components/admin/LiveRefresh';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2 text-sm';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40';
const card = 'rounded-lg border border-neutral-200 bg-white p-5';
const pretty = (s: string) => s.toLowerCase().replace(/_/g, ' ');
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}

export default async function AdminOrderDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/orders');
  if (!hasPermission(user, 'orders.view')) return <p>Your role does not include <code>orders.view</code>.</p>;
  const { id } = await params;
  const sp = await searchParams;
  const order = await prisma.order.findFirst({ where: { id, restaurantId: user.restaurantId }, include: orderInclude });
  if (!order) notFound();
  const scope = await branchScope(user);
  if (scope && (!order.branchId || !scope.includes(order.branchId)))
    return <p>This order belongs to a branch you do not have access to.</p>;
  const staff = await prisma.user.findMany({ where: { restaurantId: user.restaurantId, status: 'ACTIVE' },
    select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: 'asc' } });
  const [restaurant, tables, menuItems, openOrders] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
    prisma.diningTable.findMany({ where: { restaurantId: user.restaurantId, isActive: true }, orderBy: { number: 'asc' } }),
    prisma.menuItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true, archivedAt: null }, orderBy: { name: 'asc' }, take: 200 }),
    prisma.order.findMany({ where: { restaurantId: user.restaurantId, id: { not: id },
      status: { notIn: ['COMPLETED', 'CANCELLED'] } }, orderBy: { createdAt: 'desc' }, take: 30 }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  const paid = order.payments.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = order.payments.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + Number(p.amount), 0);
  const balance = Math.round((Number(order.grandTotal) - paid + refunded) * 100) / 100;
  const canUpdate = hasPermission(user, 'orders.update');
  const closed = ['COMPLETED', 'CANCELLED'].includes(order.status);
  return (
    <div>
      <Link href="/admin/orders" className="text-sm text-blue-700 hover:underline">← All orders</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Order {order.number} <LiveRefresh /></h1>
        <div className="flex gap-2">
          <Link href={`/admin/orders/${order.id}/receipt`} className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Receipt</Link>
          <form action={receiptReprint}><input type="hidden" name="id" value={order.id} />
            <button className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm">Reprint ({order.receiptPrintCount})</button></form>
        </div>
      </div>
      <Flash searchParams={sp} />
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className={card}>
            <h2 className="font-semibold">Items</h2>
            <form action={orderSplitItems}>
              <input type="hidden" name="id" value={order.id} />
              <ul className="mt-3 divide-y divide-neutral-100">
                {order.items.map((i) => (
                  <li key={i.id} className="flex items-start gap-3 py-3 text-sm">
                    {canUpdate && !closed && !i.isAdjustment &&
                      <input type="checkbox" name="itemIds" value={i.id} aria-label={`Split ${i.nameSnapshot}`} className="mt-1" />}
                    <div className="flex-1">
                      <p className="font-medium">{i.quantity} × {i.nameSnapshot}
                        {i.kitchenStationSnapshot && <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs">{i.kitchenStationSnapshot}</span>}</p>
                      {i.options.length > 0 && <p className="text-neutral-500">{i.options.map((o) => `${o.groupName}: ${o.optionName}`).join(' · ')}</p>}
                      {i.notes && <p className="text-neutral-500">“{i.notes}”</p>}
                    </div>
                    <p>{formatPrice(i.lineTotal, currency)}</p>
                  </li>
                ))}
              </ul>
              {canUpdate && !closed && order.items.length > 1 &&
                <button className="mt-3 rounded border border-neutral-300 px-4 py-2 text-sm">Split selected items to new bill</button>}
            </form>
            <dl className="mt-4 space-y-1 border-t border-neutral-100 pt-4 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal, currency)}</dd></div>
              {Number(order.discountTotal) > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</dt><dd>− {formatPrice(order.discountTotal, currency)}</dd></div>}
              {Number(order.taxTotal) > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{formatPrice(order.taxTotal, currency)}</dd></div>}
              {Number(order.serviceChargeTotal) > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd>{formatPrice(order.serviceChargeTotal, currency)}</dd></div>}
              {Number(order.deliveryFee) > 0 && <div className="flex justify-between"><dt>Delivery fee</dt><dd>{formatPrice(order.deliveryFee, currency)}</dd></div>}
              <div className="flex justify-between border-t border-neutral-100 pt-2 text-base font-semibold"><dt>Total</dt><dd>{formatPrice(order.grandTotal, currency)}</dd></div>
              <div className="flex justify-between"><dt>Paid{refunded ? ` (refunded ${formatPrice(refunded, currency)})` : ''}</dt><dd>{formatPrice(paid, currency)}</dd></div>
              <div className="flex justify-between font-medium"><dt>Balance due</dt><dd>{formatPrice(balance, currency)}</dd></div>
            </dl>
          </section>
          {canUpdate && !closed && (
            <section className={card}>
              <h2 className="font-semibold">Add item / split / combine</h2>
              <form action={orderAddItem} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={order.id} />
                <div className="min-w-56 flex-1"><Field label="Dish">
                  <select name="menuItemId" className={inputCls} required>
                    {menuItems.map((m) => <option key={m.id} value={m.id}>{m.name} — {formatPrice(m.price, currency)}</option>)}
                  </select></Field></div>
                <div className="w-24"><Field label="Qty"><input name="quantity" type="number" min={1} defaultValue={1} className={inputCls} /></Field></div>
                <button className={btn}>Add item</button>
              </form>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <form action={orderSplitAmount} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={order.id} />
                  <div className="flex-1"><Field label="Split amount to new bill">
                    <input name="amount" type="number" step="0.01" min="0" className={inputCls} required /></Field></div>
                  <button className="rounded border border-neutral-300 px-4 py-2 text-sm">Split</button>
                </form>
                <form action={orderCombine} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={order.id} />
                  <div className="flex-1"><Field label="Combine another open bill into this">
                    <select name="sourceId" className={inputCls} required>
                      <option value="">Select order…</option>
                      {openOrders.map((o) => <option key={o.id} value={o.id}>{o.number} · {o.customerName} · {formatPrice(o.grandTotal, currency)}</option>)}
                    </select></Field></div>
                  <button className="rounded border border-neutral-300 px-4 py-2 text-sm">Combine</button>
                </form>
              </div>
            </section>
          )}
          <section className={card}>
            <h2 className="font-semibold">Payments</h2>
            {order.payments.length ? (
              <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex justify-between py-2">
                    <span>{p.kind === 'REFUND' ? 'Refund' : 'Payment'} · {pretty(p.method)}
                      {p.reference ? ` · ${p.reference}` : ''}{p.reason ? ` · ${p.reason}` : ''}
                      <span className="block text-xs text-neutral-500">{p.createdAt.toLocaleString('en-GB')}</span></span>
                    <span className={p.kind === 'REFUND' ? 'text-red-700' : ''}>{p.kind === 'REFUND' ? '−' : ''}{formatPrice(p.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-neutral-500">No payments recorded yet — order is {pretty(order.paymentStatus)}.</p>}
            {canUpdate && order.status !== 'CANCELLED' && (
              <form action={orderPayment} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={order.id} />
                <Field label="Type"><select name="kind" className={inputCls}>
                  <option value="PAYMENT">Record payment</option>
                  {hasPermission(user, 'orders.refund') && <option value="REFUND">Refund</option>}
                </select></Field>
                <Field label="Method"><select name="method" className={inputCls}>
                  <option>CASH</option><option>CARD</option><option>BANK</option><option>MANUAL</option><option>TEST</option>
                </select></Field>
                <Field label={`Amount (balance ${formatPrice(balance, currency)})`}>
                  <input name="amount" type="number" step="0.01" min="0" defaultValue={balance > 0 ? balance : ''} className={inputCls} required /></Field>
                <Field label="Reference (optional)"><input name="reference" className={inputCls} /></Field>
                <div className="sm:col-span-2"><Field label="Reason (required for refunds)">
                  <input name="reason" className={inputCls} placeholder="e.g. customer returned dish" /></Field></div>
                <button className={`${btn} sm:col-span-2`}>Save payment / refund</button>
              </form>
            )}
          </section>
        </div>
        <div className="space-y-5">
          <section className={card}>
            <h2 className="font-semibold">Details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="text-neutral-500">Status</dt><dd className="font-medium">{order.status === 'OUT_FOR_DELIVERY' ? 'dispatched' : pretty(order.status)} · {pretty(order.paymentStatus)}</dd></div>
              <div><dt className="text-neutral-500">Branch</dt><dd>{order.branch?.name ?? '—'}</dd></div>
              <div><dt className="text-neutral-500">Payment choice / verification</dt>
                <dd>{order.paymentMethodChoice ? pretty(order.paymentMethodChoice) : '—'} · {pretty(order.paymentVerificationStatus)}</dd></div>
              {order.estimatedReadyAt && <div><dt className="text-neutral-500">Estimated ready</dt><dd>{order.estimatedReadyAt.toLocaleString('en-GB')}</dd></div>}
              <div><dt className="text-neutral-500">Service / channel</dt><dd>{pretty(order.service)} · {pretty(order.channel)}</dd></div>
              <div><dt className="text-neutral-500">Customer</dt><dd>{order.customerName}<br />{order.customerPhone}{order.customerEmail ? <><br />{order.customerEmail}</> : null}</dd></div>
              {order.table && <div><dt className="text-neutral-500">Table</dt><dd>{order.table.number}</dd></div>}
              {order.pickupAt && <div><dt className="text-neutral-500">Pickup</dt><dd>{order.pickupAt.toLocaleString('en-GB')}</dd></div>}
              {order.deliveryAddress && <div><dt className="text-neutral-500">Delivery</dt>
                <dd>{order.deliveryAddress}{order.deliveryZone ? ` (${order.deliveryZone.name})` : ''}
                {order.deliveryInstructions ? <><br />{order.deliveryInstructions}</> : null}</dd></div>}
              {order.notes && <div><dt className="text-neutral-500">Notes</dt><dd>{order.notes}</dd></div>}
              {order.cancelReason && <div><dt className="text-neutral-500">Cancel reason</dt><dd>{order.cancelReason}</dd></div>}
              <div><dt className="text-neutral-500">Placed</dt><dd>{order.createdAt.toLocaleString('en-GB')}</dd></div>
            </dl>
          </section>
          {canUpdate && !closed && (
            <section className={card}>
              <h2 className="font-semibold">Update status</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {nextStatuses(order.status, order.service).filter((s) => s !== 'CANCELLED').map((s) => (
                  <form key={s} action={orderTransition}>
                    <input type="hidden" name="id" value={order.id} /><input type="hidden" name="to" value={s} />
                    <button className={btn}>{pretty(s)}</button>
                  </form>
                ))}
              </div>
              {hasPermission(user, 'orders.cancel') && nextStatuses(order.status, order.service).includes('CANCELLED') && (
                <form action={orderTransition} className="mt-4 space-y-2">
                  <input type="hidden" name="id" value={order.id} /><input type="hidden" name="to" value="CANCELLED" />
                  <Field label="Cancel / void reason"><input name="reason" className={inputCls} required /></Field>
                  <button className="rounded border border-red-300 px-4 py-2 text-sm text-red-700">Cancel order</button>
                </form>
              )}
              <form action={orderTransfer} className="mt-5 flex items-end gap-2">
                <input type="hidden" name="id" value={order.id} />
                <div className="flex-1"><Field label="Transfer to table">
                  <select name="tableId" className={inputCls} required>
                    <option value="">Select table…</option>
                    {tables.map((t) => <option key={t.id} value={t.id}>Table {t.number} · {pretty(t.status)}</option>)}
                  </select></Field></div>
                <button className="rounded border border-neutral-300 px-4 py-2 text-sm">Transfer</button>
              </form>
              {hasPermission(user, 'orders.apply_discount') && (
                <form action={orderDiscount} className="mt-4 flex items-end gap-2">
                  <input type="hidden" name="id" value={order.id} />
                  <div className="flex-1"><Field label="Manual discount (amount)">
                    <input name="amount" type="number" step="0.01" min="0" defaultValue={Number(order.manualDiscount)} className={inputCls} /></Field></div>
                  <button className="rounded border border-neutral-300 px-4 py-2 text-sm">Apply</button>
                </form>
              )}
            </section>
          )}
          {order.paymentReceipts.length > 0 && (
            <section className={card}>
              <h2 className="font-semibold">Payment receipts</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {order.paymentReceipts.map((r) => (
                  <li key={r.id} className="rounded border border-neutral-100 p-3">
                    <p>{pretty(r.method)} · {r.amount != null ? formatPrice(r.amount, currency) : 'amount pending'}
                      · <strong>{pretty(r.status)}</strong></p>
                    {r.transactionReference && <p className="text-neutral-500">Ref: {r.transactionReference}</p>}
                    <a className="text-blue-700 underline" href={`/api/v1/admin/receipts/${r.id}`} target="_blank" rel="noreferrer">
                      View receipt ({r.fileName})</a>
                    {canUpdate && r.status === 'PENDING_VERIFICATION' && (
                      <form action={receiptReview} className="mt-2 flex flex-wrap gap-2">
                        <input type="hidden" name="receiptId" value={r.id} />
                        <input type="hidden" name="orderId" value={order.id} />
                        <input name="notes" placeholder="Review notes" className="rounded border border-neutral-300 px-2 py-1 text-sm" />
                        <button name="approve" value="1" className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white">Verify payment</button>
                        <button name="approve" value="0" className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700">Reject</button>
                      </form>)}
                    {r.reviewNotes && <p className="mt-1 text-neutral-500">Review: {r.reviewNotes}</p>}
                  </li>))}
              </ul>
            </section>)}
          {canUpdate && (
            <section className={card}>
              <h2 className="font-semibold">Internal notes &amp; assignment</h2>
              <form action={orderInternalNotes} className="mt-3 space-y-3">
                <input type="hidden" name="orderId" value={order.id} />
                <Field label="Assign staff">
                  <select name="assignedStaffId" defaultValue={order.assignedStaffId ?? ''} className={inputCls}>
                    <option value="">Unassigned</option>
                    {staff.map((u) => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}
                  </select></Field>
                <Field label="Internal notes (staff only)">
                  <textarea name="internalNotes" rows={3} defaultValue={order.internalNotes ?? ''} className={inputCls} /></Field>
                <button className={btn}>Save notes / assignment</button>
              </form>
            </section>)}
          <section className={card}>
            <h2 className="font-semibold">History</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {order.history.map((h) => (
                <li key={h.id}>{h.fromStatus ? `${pretty(h.fromStatus)} → ` : ''}<strong>{pretty(h.toStatus)}</strong>
                  {h.reason ? ` — ${h.reason}` : ''}
                  <span className="block text-xs text-neutral-500">{h.createdAt.toLocaleString('en-GB')}</span></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
