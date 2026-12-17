'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { assignUserToBranch, reviewReceipt, saveBranch, saveBranchHours,
  saveBranchMenuCategory, saveBranchMenuItem } from '@/server/branches';
import { prisma } from '@/lib/db/prisma';
async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/branches');
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string) => Number(fd.get(k)) || 0;
const numOrNull = (fd: FormData, k: string) => { const v = str(fd, k); return v == null ? null : Number(v); };
const on = (fd: FormData, k: string) => fd.get(k) === 'on';
async function run(path: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`${path}${path.includes('?') ? '&' : '?'}error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout'); revalidatePath('/', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}saved=1`);
}
export async function branchSave(fd: FormData) {
  const u = await requireUser();
  if (!hasPermission(u, 'branches.manage')) throw new Error('Missing permission: branches.manage');
  await run('/admin/branches', () => saveBranch({
    id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '', address: str(fd, 'address'),
    city: str(fd, 'city'), phone: str(fd, 'phone'), email: str(fd, 'email'),
    whatsappNumber: str(fd, 'whatsappNumber'), latitude: numOrNull(fd, 'latitude'),
    longitude: numOrNull(fd, 'longitude'), isMain: on(fd, 'isMain'), isActive: on(fd, 'isActive'),
    isAcceptingOrders: on(fd, 'isAcceptingOrders'), dineInEnabled: on(fd, 'dineInEnabled'),
    pickupEnabled: on(fd, 'pickupEnabled'), deliveryEnabled: on(fd, 'deliveryEnabled'),
    deliveryFee: num(fd, 'deliveryFee'), deliveryMinOrder: num(fd, 'deliveryMinOrder'),
    deliveryEstimateMinutes: num(fd, 'deliveryEstimateMinutes') || 45,
    prepMinutes: num(fd, 'prepMinutes') || 30,
    taxRatePercent: numOrNull(fd, 'taxRatePercent'), serviceChargePercent: numOrNull(fd, 'serviceChargePercent'),
    codEnabled: on(fd, 'codEnabled'), cashAtRestaurantEnabled: on(fd, 'cashAtRestaurantEnabled'),
    bankTransferEnabled: on(fd, 'bankTransferEnabled'), bankName: str(fd, 'bankName'),
    bankAccountTitle: str(fd, 'bankAccountTitle'), bankAccountNumber: str(fd, 'bankAccountNumber'),
    bankIban: str(fd, 'bankIban'), qrPaymentEnabled: on(fd, 'qrPaymentEnabled'),
    qrImagePath: str(fd, 'qrImagePath'), qrLabel: str(fd, 'qrLabel'),
    sortOrder: num(fd, 'sortOrder') }, u));
}
export async function branchHoursSave(fd: FormData) {
  const u = await requireUser();
  const branchId = str(fd, 'branchId')!;
  const rows = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d,
    opensAt: str(fd, `opens-${d}`) ?? '11:00', closesAt: str(fd, `closes-${d}`) ?? '23:59',
    isClosed: on(fd, `closed-${d}`) }));
  await run('/admin/branches', () => saveBranchHours(branchId, rows, u));
}
export async function branchUserAssign(fd: FormData) {
  const u = await requireUser();
  await run('/admin/branches', () => assignUserToBranch(str(fd, 'userId')!, str(fd, 'branchId')!, fd.get('assign') === '1', u));
}
export async function branchMenuItemSave(fd: FormData) {
  const u = await requireUser();
  const back = `/admin/menu?branch=${str(fd, 'branchId')}`;
  await run(back, () => saveBranchMenuItem({ branchId: str(fd, 'branchId')!, menuItemId: str(fd, 'menuItemId')!,
    isEnabled: on(fd, 'isEnabled'), isPublished: on(fd, 'isPublished'), isAvailable: on(fd, 'isAvailable'),
    isFeatured: on(fd, 'isFeatured'), priceOverride: numOrNull(fd, 'priceOverride'),
    compareAtPriceOverride: numOrNull(fd, 'compareAtPriceOverride'), sortOrder: numOrNull(fd, 'sortOrder') }, u));
}
export async function branchMenuCategorySave(fd: FormData) {
  const u = await requireUser();
  const back = `/admin/menu?branch=${str(fd, 'branchId')}`;
  await run(back, () => saveBranchMenuCategory({ branchId: str(fd, 'branchId')!, categoryId: str(fd, 'categoryId')!,
    isEnabled: on(fd, 'isEnabled'), isFeatured: on(fd, 'isFeatured'), sortOrder: numOrNull(fd, 'sortOrder') }, u));
}
export async function receiptReview(fd: FormData) {
  const u = await requireUser();
  const orderId = str(fd, 'orderId');
  await run(orderId ? `/admin/orders/${orderId}` : '/admin/orders',
    () => reviewReceipt(str(fd, 'receiptId')!, fd.get('approve') === '1', str(fd, 'notes'), u));
}
export async function orderInternalNotes(fd: FormData) {
  const u = await requireUser();
  if (!hasPermission(u, 'orders.update')) throw new Error('Missing permission: orders.update');
  const orderId = str(fd, 'orderId')!;
  await run(`/admin/orders/${orderId}`, async () => {
    const { assertBranchAccess } = await import('@/server/branches');
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    await assertBranchAccess(u, order.branchId);
    await prisma.order.update({ where: { id: orderId }, data: {
      internalNotes: str(fd, 'internalNotes'),
      assignedStaffId: str(fd, 'assignedStaffId') } });
    await prisma.auditLog.create({ data: { actorId: u.id, action: 'order.internal_notes',
      entityType: 'order', entityId: orderId } }).catch(() => {});
  });
}
