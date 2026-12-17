import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { transitionOrder, createOrder, type OrderStatusKey } from '@/server/orders';
import { assertBranchAccess } from '@/server/branches';
import { jsonErr, requireStaff } from '../../_helpers';
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) =>
  x && typeof x === 'object' && x.constructor?.name === 'Decimal' ? Number(x) : x));
export async function GET(req: Request) {
  const { user, scope, response } = await requireStaff(req, 'orders.view');
  if (!user) return response;
  const u = new URL(req.url);
  const orders = await prisma.order.findMany({
    where: { restaurantId: user.restaurantId,
      ...(scope ? { branchId: { in: scope } } : {}),
      ...(u.searchParams.get('branchId') ? { branchId: u.searchParams.get('branchId')! } : {}),
      ...(u.searchParams.get('status') ? { status: u.searchParams.get('status') as never } : {}) },
    orderBy: { createdAt: 'desc' }, take: 100,
    include: { items: { include: { options: true } }, branch: { select: { name: true } },
      table: { select: { number: true } }, paymentReceipts: true } });
  return NextResponse.json(plain({ orders }));
}
/** PATCH {orderId,to,reason} status transition; POST = POS-lite order creation. */
export async function PATCH(req: Request) {
  const { user, response } = await requireStaff(req, 'orders.update');
  if (!user) return response;
  try {
    const b = await req.json();
    const order = await prisma.order.findUniqueOrThrow({ where: { id: String(b.orderId) } });
    if (order.restaurantId !== user.restaurantId) throw new Error('Order not found.');
    await assertBranchAccess(user, order.branchId);
    const updated = await transitionOrder(order.id, b.to as OrderStatusKey,
      { id: user.id, restaurantId: user.restaurantId, permissions: user.permissions }, b.reason);
    return NextResponse.json(plain({ order: updated }));
  } catch (e) { return jsonErr(e, 'Could not update order.'); }
}
export async function POST(req: Request) {
  const { user, response } = await requireStaff(req, 'orders.create');
  if (!user) return response;
  try {
    const b = await req.json();
    if (b.branchId) await assertBranchAccess(user, b.branchId);
    const order = await createOrder({ ...b, channel: 'POS' },
      { id: user.id, restaurantId: user.restaurantId, permissions: user.permissions });
    return NextResponse.json(plain({ order }));
  } catch (e) { return jsonErr(e, 'Could not create order.'); }
}
