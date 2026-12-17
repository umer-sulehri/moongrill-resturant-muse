import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { orderInclude } from '@/server/orders';

/** Order tracking: reference + phone must match (no account needed for guests). */
export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const phone = new URL(req.url).searchParams.get('phone') ?? '';
  const order = await prisma.order.findFirst({ where: { number, customerPhone: phone }, include: orderInclude });
  if (!order) return NextResponse.json({ error: 'Order not found for that reference and phone.' }, { status: 404 });
  return NextResponse.json({ number: order.number, status: order.status, paymentStatus: order.paymentStatus,
    paymentVerificationStatus: order.paymentVerificationStatus, paymentMethodChoice: order.paymentMethodChoice,
    branch: order.branch ? { name: order.branch.name, address: order.branch.address, phone: order.branch.phone } : null,
    estimatedReadyAt: order.estimatedReadyAt,
    service: order.service, grandTotal: Number(order.grandTotal), pickupAt: order.pickupAt,
    table: order.table?.number ?? null, createdAt: order.createdAt,
    items: order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.nameSnapshot, quantity: i.quantity,
      lineTotal: Number(i.lineTotal), notes: i.notes,
      options: i.options.map((o) => `${o.groupName}: ${o.optionName}`) })) });
}
