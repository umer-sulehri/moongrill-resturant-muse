'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { addItemsToOrder, applyManualDiscount, cashMovement, closeShift, combineOrders, createOrder,
  openShift, recordPayment, splitOrderByAmount, splitOrderByItems, transferTable, transitionOrder } from '@/server/orders';
import type { OrderStatusKey } from '@/lib/orders';

async function requirePerm(key: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/dashboard');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string, d = 0) => { const v = Number(fd.get(k)); return Number.isFinite(v) ? v : d; };
function done(path: string, error?: string): never {
  revalidatePath('/admin', 'layout'); revalidatePath('/', 'layout');
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : `${path}?saved=1`);
}
async function run(path: string, fn: () => Promise<unknown>, okPath = path) {
  try { await fn(); } catch (e) { done(path, e instanceof Error ? e.message : 'Action failed.'); }
  done(okPath);
}

export async function orderTransition(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!; const to = str(fd, 'to') as OrderStatusKey;
  if (to === 'CANCELLED' && !hasPermission(user, 'orders.cancel')) done(`/admin/orders/${id}`, 'Cancelling needs the orders.cancel permission.');
  await run(`/admin/orders/${id}`, () => transitionOrder(id, to, user, str(fd, 'reason') ?? undefined));
}
export async function orderPayment(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  await run(`/admin/orders/${id}`, () => recordPayment(id,
    { amount: num(fd, 'amount'), method: str(fd, 'method') ?? 'CASH',
      kind: (str(fd, 'kind') ?? 'PAYMENT') as 'PAYMENT' | 'REFUND',
      reference: str(fd, 'reference') ?? undefined, reason: str(fd, 'reason') ?? undefined }, user));
}
export async function orderDiscount(fd: FormData) {
  const user = await requirePerm('orders.apply_discount');
  const id = str(fd, 'id')!;
  await run(`/admin/orders/${id}`, () => applyManualDiscount(id, num(fd, 'amount'), user));
}
export async function orderTransfer(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  await run(`/admin/orders/${id}`, () => transferTable(id, str(fd, 'tableId')!, user));
}
export async function orderSplitItems(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  const itemIds = fd.getAll('itemIds').map(String);
  let childId = '';
  try { childId = (await splitOrderByItems(id, itemIds, user)).id; }
  catch (e) { done(`/admin/orders/${id}`, e instanceof Error ? e.message : 'Split failed.'); }
  done(`/admin/orders/${childId}`);
}
export async function orderSplitAmount(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  let childId = '';
  try { childId = (await splitOrderByAmount(id, num(fd, 'amount'), user)).id; }
  catch (e) { done(`/admin/orders/${id}`, e instanceof Error ? e.message : 'Split failed.'); }
  done(`/admin/orders/${childId}`);
}
export async function orderCombine(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  await run(`/admin/orders/${id}`, () => combineOrders(id, str(fd, 'sourceId')!, user));
}
export async function orderAddItem(fd: FormData) {
  const user = await requirePerm('orders.update');
  const id = str(fd, 'id')!;
  await run(`/admin/orders/${id}`, () => addItemsToOrder(id,
    [{ menuItemId: str(fd, 'menuItemId'), quantity: Math.max(1, num(fd, 'quantity', 1)), addOnIds: [] }], user));
}
export async function receiptReprint(fd: FormData) {
  const user = await requirePerm('orders.view');
  const id = str(fd, 'id')!;
  await prisma.order.update({ where: { id }, data: { receiptPrintCount: { increment: 1 } } });
  await prisma.auditLog.create({ data: { actorId: user.id, action: 'order.receipt_reprint', entityType: 'order', entityId: id } }).catch(() => {});
  redirect(`/admin/orders/${id}/receipt`);
}
/** POS create (also used for draft/open ticket). Returns JSON for the POS screen. */
export async function posCreateOrder(payload: unknown) {
  const user = await requirePerm('orders.create');
  const order = await createOrder(payload, user);
  revalidatePath('/admin', 'layout');
  return { id: order.id, number: order.number, status: order.status,
    grandTotal: Number(order.grandTotal), paymentStatus: order.paymentStatus };
}
export async function posPay(orderId: string, amount: number, method: string) {
  const user = await requirePerm('orders.update');
  const order = await recordPayment(orderId, { amount, method }, user);
  revalidatePath('/admin', 'layout');
  return { paymentStatus: order.paymentStatus, grandTotal: Number(order.grandTotal) };
}
export async function registerOpen(fd: FormData) {
  const user = await requirePerm('register.manage');
  await run('/admin/pos', () => openShift(user, num(fd, 'openingCash')));
}
export async function registerCash(fd: FormData) {
  const user = await requirePerm('register.manage');
  await run('/admin/pos', () => cashMovement(str(fd, 'shiftId')!,
    (str(fd, 'type') ?? 'CASH_IN') as 'CASH_IN' | 'CASH_OUT', num(fd, 'amount'), str(fd, 'reason') ?? '', user));
}
export async function registerClose(fd: FormData) {
  const user = await requirePerm('register.manage');
  await run('/admin/pos', () => closeShift(str(fd, 'shiftId')!, num(fd, 'countedCash'), user, str(fd, 'approveVariance') === 'on'));
}
export async function saveServiceSettings(fd: FormData) {
  const user = await requirePerm('settings.manage');
  const bool = (k: string) => fd.get(k) === 'on';
  const data = {
    dineInEnabled: bool('dineInEnabled'), pickupEnabled: bool('pickupEnabled'), deliveryEnabled: bool('deliveryEnabled'),
    guestCheckoutEnabled: bool('guestCheckoutEnabled'),
    taxRatePercent: num(fd, 'taxRatePercent'), serviceChargePercent: num(fd, 'serviceChargePercent'),
    pickupPrepMinutes: Math.max(0, num(fd, 'pickupPrepMinutes', 30)),
    pickupSlotMinutes: Math.max(1, num(fd, 'pickupSlotMinutes', 15)),
    pickupMaxPerSlot: Math.max(1, num(fd, 'pickupMaxPerSlot', 10)),
    pickupInstructions: str(fd, 'pickupInstructions'),
    deliveryMinOrder: num(fd, 'deliveryMinOrder'), deliveryEstimateMinutes: Math.max(0, num(fd, 'deliveryEstimateMinutes', 45)),
    deliveryInstructions: str(fd, 'deliveryInstructions'),
    orderAcceptanceMode: str(fd, 'orderAcceptanceMode') ?? 'AUTO',
    paymentMode: str(fd, 'paymentMode') ?? 'MANUAL',
    registerVarianceThreshold: num(fd, 'registerVarianceThreshold', 500),
  };
  await run('/admin/settings', async () => {
    await prisma.serviceSettings.upsert({ where: { restaurantId: user.restaurantId }, update: data,
      create: { restaurantId: user.restaurantId, ...data } });
    await prisma.auditLog.create({ data: { actorId: user.id, action: 'settings.services', entityType: 'serviceSettings' } }).catch(() => {});
  });
}
export async function saveDeliveryZone(fd: FormData) {
  const user = await requirePerm('settings.manage');
  const id = str(fd, 'id');
  const data = { name: str(fd, 'name') ?? '', areas: str(fd, 'areas'), fee: num(fd, 'fee'),
    minOrder: str(fd, 'minOrder') ? num(fd, 'minOrder') : null,
    estimateMinutes: str(fd, 'estimateMinutes') ? num(fd, 'estimateMinutes') : null,
    sortOrder: num(fd, 'sortOrder'), isActive: fd.get('isActive') === 'on' };
  if (!data.name) done('/admin/settings', 'Zone name is required.');
  await run('/admin/settings', async () => {
    if (id) await prisma.deliveryZone.updateMany({ where: { id, restaurantId: user.restaurantId }, data });
    else await prisma.deliveryZone.create({ data: { ...data, restaurantId: user.restaurantId } });
  });
}
export async function deleteDeliveryZone(fd: FormData) {
  const user = await requirePerm('settings.manage');
  const id = str(fd, 'id');
  await run('/admin/settings', async () => {
    try { await prisma.deliveryZone.deleteMany({ where: { id: id!, restaurantId: user.restaurantId } }); }
    catch { await prisma.deliveryZone.updateMany({ where: { id: id!, restaurantId: user.restaurantId }, data: { isActive: false } }); }
  });
}
