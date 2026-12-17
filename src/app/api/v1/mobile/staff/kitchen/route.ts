import { NextResponse } from 'next/server';
import { getKitchenBoard, transitionKitchenTicket } from '@/server/kitchen';
import type { KitchenStatusKey } from '@/lib/kitchen';
import { jsonErr, requireStaff } from '../../_helpers';
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) =>
  x && typeof x === 'object' && x.constructor?.name === 'Decimal' ? Number(x) : x));
export async function GET(req: Request) {
  const { user, scope, response } = await requireStaff(req, 'kitchen.view');
  if (!user) return response;
  const board = await getKitchenBoard(user.restaurantId, new URL(req.url).searchParams.get('stationId'));
  const tickets = scope ? board.tickets.filter((t) => t.order.branchId && scope.includes(t.order.branchId)) : board.tickets;
  return NextResponse.json(plain({ stations: board.stations, tickets }));
}
export async function PATCH(req: Request) {
  const { user, response } = await requireStaff(req, 'kitchen.manage');
  if (!user) return response;
  try {
    const b = await req.json();
    const status = await transitionKitchenTicket(String(b.ticketId), b.to as KitchenStatusKey,
      { id: user.id, restaurantId: user.restaurantId, permissions: user.permissions });
    return NextResponse.json({ ok: true, status });
  } catch (e) { return jsonErr(e, 'Could not update ticket.'); }
}
