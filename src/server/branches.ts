import { createHash, randomBytes } from 'crypto';
import { sniffFileType } from '@/lib/uploads';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { branchStatus, validateReceiptFile } from '@/lib/branches';
import { slugify } from '@/lib/format';
import type { CurrentUser } from '@/lib/auth/session';

// Branch ordering service: branch config, menu assignment, scope isolation, receipts.
const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'branch', entityId, metadata } }).catch(() => {});

export async function listPublicBranches(restaurantId: string) {
  const branches = await prisma.branch.findMany({
    where: { restaurantId, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { openingHours: { orderBy: { dayOfWeek: 'asc' } },
      deliveryZones: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
  });
  return branches.map((b) => ({ ...b, status: branchStatus(b, b.openingHours) }));
}
export async function getBranch(restaurantId: string, branchId?: string | null) {
  const branches = await listPublicBranches(restaurantId);
  return branches.find((b) => b.id === branchId) ?? branches.find((b) => b.isMain) ?? branches[0] ?? null;
}

/** Branch scope: Super Admin/Owner unrestricted; Branch Manager role or any UserBranch
 *  assignment restricts the user to those branches (backend-enforced isolation). */
export async function branchScope(actor: CurrentUser): Promise<string[] | null> {
  if (actor.roles.includes('super-admin') || actor.roles.includes('owner')) return null;
  const rows = await prisma.userBranch.findMany({ where: { userId: actor.id }, select: { branchId: true } });
  if (actor.roles.includes('branch-manager') || rows.length) return rows.map((r) => r.branchId);
  return null;
}
export async function assertBranchAccess(actor: CurrentUser, branchId: string | null | undefined) {
  const scope = await branchScope(actor);
  if (scope && (!branchId || !scope.includes(branchId)))
    throw new Error('You do not have access to this branch.');
  return scope;
}

const branchSchema = z.object({
  name: z.string().min(2), address: z.string().nullable().optional(), city: z.string().nullable().optional(),
  phone: z.string().nullable().optional(), email: z.string().email().nullable().optional(),
  whatsappNumber: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  isMain: z.boolean(), isActive: z.boolean(), isAcceptingOrders: z.boolean(),
  dineInEnabled: z.boolean(), pickupEnabled: z.boolean(), deliveryEnabled: z.boolean(),
  deliveryFee: z.number().min(0), deliveryMinOrder: z.number().min(0),
  deliveryEstimateMinutes: z.number().int().min(5).max(240), prepMinutes: z.number().int().min(5).max(240),
  taxRatePercent: z.number().min(0).max(100).nullable().optional(),
  serviceChargePercent: z.number().min(0).max(100).nullable().optional(),
  codEnabled: z.boolean(), cashAtRestaurantEnabled: z.boolean(),
  bankTransferEnabled: z.boolean(), bankName: z.string().nullable().optional(),
  bankAccountTitle: z.string().nullable().optional(), bankAccountNumber: z.string().nullable().optional(),
  bankIban: z.string().nullable().optional(), qrPaymentEnabled: z.boolean(),
  qrImagePath: z.string().nullable().optional(), qrLabel: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
});
export async function saveBranch(input: z.input<typeof branchSchema> & { id?: string }, actor: CurrentUser) {
  if (!actor.permissions.has('branches.manage')) throw new Error('Missing permission: branches.manage');
  const v = branchSchema.parse(input);
  if (input.id) await assertBranchAccess(actor, input.id);
  else if ((await branchScope(actor)) !== null) throw new Error('Branch managers cannot create branches.');
  const slug = slugify(v.name);
  const branch = await prisma.$transaction(async (tx) => {
    if (v.isMain) await tx.branch.updateMany({ where: { restaurantId: actor.restaurantId }, data: { isMain: false } });
    return input.id
      ? tx.branch.update({ where: { id: input.id }, data: { ...v, slug } })
      : tx.branch.create({ data: { ...v, slug, restaurantId: actor.restaurantId } });
  });
  // New branch starts with full menu enabled so it can trade immediately; admin can trim.
  const [cats, items] = await Promise.all([
    prisma.menuCategory.findMany({ where: { restaurantId: actor.restaurantId }, select: { id: true } }),
    prisma.menuItem.findMany({ where: { restaurantId: actor.restaurantId }, select: { id: true } }),
  ]);
  await prisma.branchMenuCategory.createMany({ skipDuplicates: true,
    data: cats.map((c) => ({ branchId: branch.id, categoryId: c.id })) });
  await prisma.branchMenuItem.createMany({ skipDuplicates: true,
    data: items.map((i) => ({ branchId: branch.id, menuItemId: i.id })) });
  for (let d = 0; d < 7; d++) await prisma.branchOpeningHours.upsert({
    where: { branchId_dayOfWeek: { branchId: branch.id, dayOfWeek: d } }, update: {},
    create: { branchId: branch.id, dayOfWeek: d, opensAt: '11:00', closesAt: '23:59' } });
  await audit(actor.id, input.id ? 'branch.update' : 'branch.create', branch.id, { name: branch.name });
  return branch;
}
export async function saveBranchHours(branchId: string,
  rows: { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean }[], actor: CurrentUser) {
  if (!actor.permissions.has('branches.manage')) throw new Error('Missing permission: branches.manage');
  await assertBranchAccess(actor, branchId);
  const parsed = z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6),
    opensAt: z.string().regex(/^\d{2}:\d{2}$/), closesAt: z.string().regex(/^\d{2}:\d{2}$/),
    isClosed: z.boolean() })).parse(rows);
  await prisma.$transaction(parsed.map((r) => prisma.branchOpeningHours.upsert({
    where: { branchId_dayOfWeek: { branchId, dayOfWeek: r.dayOfWeek } },
    update: { opensAt: r.opensAt, closesAt: r.closesAt, isClosed: r.isClosed },
    create: { branchId, ...r } })));
  await audit(actor.id, 'branch.hours', branchId);
}
export async function assignUserToBranch(userId: string, branchId: string, assign: boolean, actor: CurrentUser) {
  if (!actor.permissions.has('branches.manage')) throw new Error('Missing permission: branches.manage');
  if ((await branchScope(actor)) !== null) throw new Error('Only owners/super admins assign branch access.');
  if (assign) await prisma.userBranch.upsert({ where: { userId_branchId: { userId, branchId } },
    update: {}, create: { userId, branchId } });
  else await prisma.userBranch.deleteMany({ where: { userId, branchId } });
  await audit(actor.id, assign ? 'branch.user_assign' : 'branch.user_unassign', branchId, { userId });
}

/** Branch menu assignment: enabled/published/available/featured + branch price override. */
export async function saveBranchMenuItem(input: { branchId: string; menuItemId: string;
  isEnabled: boolean; isPublished: boolean; isAvailable: boolean; isFeatured: boolean;
  priceOverride?: number | null; compareAtPriceOverride?: number | null; sortOrder?: number | null },
  actor: CurrentUser) {
  if (!actor.permissions.has('menu.manage')) throw new Error('Missing permission: menu.manage');
  await assertBranchAccess(actor, input.branchId);
  const row = await prisma.branchMenuItem.upsert({
    where: { branchId_menuItemId: { branchId: input.branchId, menuItemId: input.menuItemId } },
    update: { isEnabled: input.isEnabled, isPublished: input.isPublished, isAvailable: input.isAvailable,
      isFeatured: input.isFeatured, priceOverride: input.priceOverride ?? null,
      compareAtPriceOverride: input.compareAtPriceOverride ?? null, sortOrder: input.sortOrder ?? null },
    create: { branchId: input.branchId, menuItemId: input.menuItemId, isEnabled: input.isEnabled,
      isPublished: input.isPublished, isAvailable: input.isAvailable, isFeatured: input.isFeatured,
      priceOverride: input.priceOverride ?? null, compareAtPriceOverride: input.compareAtPriceOverride ?? null,
      sortOrder: input.sortOrder ?? null } });
  await audit(actor.id, 'branch.menu_item', input.branchId, { menuItemId: input.menuItemId });
  return row;
}
export async function saveBranchMenuCategory(input: { branchId: string; categoryId: string;
  isEnabled: boolean; isFeatured: boolean; sortOrder?: number | null }, actor: CurrentUser) {
  if (!actor.permissions.has('menu.manage')) throw new Error('Missing permission: menu.manage');
  await assertBranchAccess(actor, input.branchId);
  const row = await prisma.branchMenuCategory.upsert({
    where: { branchId_categoryId: { branchId: input.branchId, categoryId: input.categoryId } },
    update: { isEnabled: input.isEnabled, isFeatured: input.isFeatured, sortOrder: input.sortOrder ?? null },
    create: { branchId: input.branchId, categoryId: input.categoryId, isEnabled: input.isEnabled,
      isFeatured: input.isFeatured, sortOrder: input.sortOrder ?? null } });
  await audit(actor.id, 'branch.menu_category', input.branchId, { categoryId: input.categoryId });
  return row;
}

// ---- Payment receipts: private storage, staff-only verification ----
const RECEIPT_DIR = () => path.join(process.cwd(), 'uploads-private', 'receipts');
export async function storeReceipt(input: { branchId?: string | null; method: string;
  fileName: string; mimeType: string; bytes: Buffer; transactionReference?: string | null;
  customerPhone?: string | null }) {
  const err = validateReceiptFile(input.mimeType, input.bytes.length);
  if (err) throw new Error(err);
  const sniffed = sniffFileType(input.bytes);
  if (!sniffed) throw new Error('Receipt file content does not match an allowed image/PDF type.');
  if (!['BANK_TRANSFER', 'QR'].includes(input.method)) throw new Error('Receipts are for bank transfer / QR payments.');
  const token = randomBytes(24).toString('base64url');
  const ext = sniffed; // extension from content, never from client MIME
  const stored = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${ext}`;
  await mkdir(RECEIPT_DIR(), { recursive: true });
  await writeFile(path.join(RECEIPT_DIR(), stored), input.bytes);
  const receipt = await prisma.paymentReceipt.create({ data: {
    branchId: input.branchId ?? null, method: input.method,
    transactionReference: input.transactionReference ?? null,
    fileName: input.fileName.slice(0, 200), storedPath: stored, mimeType: input.mimeType,
    sizeBytes: input.bytes.length, tokenHash: createHash('sha256').update(token).digest('hex'),
    customerPhone: input.customerPhone ?? null } });
  return { receiptId: receipt.id, token };
}
export async function attachReceiptToOrder(orderId: string, token: string, amount: number) {
  const receipt = await prisma.paymentReceipt.findUnique({
    where: { tokenHash: createHash('sha256').update(token).digest('hex') } });
  if (!receipt || receipt.orderId) throw new Error('Payment receipt is invalid or already used.');
  return prisma.paymentReceipt.update({ where: { id: receipt.id },
    data: { orderId, amount, status: 'PENDING_VERIFICATION' } });
}
/** Staff verify/reject. Verified posts a real Payment (finance ledger hook fires). */
export async function reviewReceipt(receiptId: string, approve: boolean, notes: string | null, actor: CurrentUser) {
  if (!actor.permissions.has('orders.update')) throw new Error('Missing permission: orders.update');
  const receipt = await prisma.paymentReceipt.findUniqueOrThrow({ where: { id: receiptId }, include: { order: true } });
  if (!receipt.order) throw new Error('Receipt is not attached to an order.');
  await assertBranchAccess(actor, receipt.order.branchId);
  if (receipt.status === 'VERIFIED') throw new Error('Receipt already verified.');
  const updated = await prisma.paymentReceipt.update({ where: { id: receiptId },
    data: { status: approve ? 'VERIFIED' : 'REJECTED', reviewedById: actor.id,
      reviewedAt: new Date(), reviewNotes: notes } });
  await prisma.order.update({ where: { id: receipt.orderId! },
    data: { paymentVerificationStatus: approve ? 'VERIFIED' : 'REJECTED' } });
  if (approve) {
    const { recordPayment } = await import('@/server/orders');
    const outstanding = Number(receipt.order.grandTotal);
    await recordPayment(receipt.orderId!, { amount: Math.min(Number(receipt.amount ?? outstanding), outstanding),
      method: 'BANK', kind: 'PAYMENT', reference: receipt.transactionReference ?? `Receipt ${receipt.id.slice(0, 8)}` },
      { id: actor.id, restaurantId: actor.restaurantId, permissions: actor.permissions });
  }
  await audit(actor.id, approve ? 'receipt.verify' : 'receipt.reject', receiptId, { orderId: receipt.orderId });
  return updated;
}
