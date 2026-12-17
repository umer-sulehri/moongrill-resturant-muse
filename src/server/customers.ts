import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { branchScope } from '@/server/branches';
import { getLoyaltySettings, loyaltySummary } from '@/server/loyalty';
import type { CurrentUser } from '@/lib/auth/session';

// Customer profiles (project.md §6.5, §20.1). Customers manage their own data;
// staff views are RBAC + branch-scope enforced, restricted notes need
// customers.notes and are never returned to the customer or public pages.

const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'customer', entityId, metadata } }).catch(() => {});
function requirePerm(actor: CurrentUser, key: string) {
  if (!actor.permissions.has(key)) throw new Error(`Missing permission: ${key}`);
}

// ---------- Customer self-service ----------
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  dateOfBirth: z.coerce.date().nullable().optional(),
  preferredBranchId: z.string().nullable().optional(),
  preferences: z.object({ dietary: z.string().max(200).optional(),
    spiceLevel: z.string().max(50).optional(), seating: z.string().max(100).optional(),
    notes: z.string().max(500).optional() }).optional(),
  notificationPrefs: z.object({ email: z.boolean().optional(), whatsapp: z.boolean().optional(),
    push: z.boolean().optional(), in_app: z.boolean().optional(), marketing: z.boolean().optional() }).optional(),
  marketingOptIn: z.boolean().optional(),
});
export async function updateProfile(customerId: string, raw: unknown) {
  const data = profileSchema.parse(raw);
  const me = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
  const phoneTaken = await prisma.customer.findFirst({ where: { restaurantId: me.restaurantId,
    phone: data.phone, id: { not: customerId } } });
  if (phoneTaken) throw new Error('That phone number is already used by another account.');
  if (data.preferredBranchId) {
    const branch = await prisma.branch.findFirst({ where: { id: data.preferredBranchId,
      restaurantId: me.restaurantId, isActive: true } });
    if (!branch) throw new Error('Selected branch is not available.');
  }
  const updated = await prisma.customer.update({ where: { id: customerId }, data: {
    name: data.name, phone: data.phone, dateOfBirth: data.dateOfBirth ?? undefined,
    preferredBranchId: data.preferredBranchId ?? undefined,
    preferences: data.preferences ?? undefined,
    notificationPrefs: data.notificationPrefs ?? undefined,
    marketingOptIn: data.marketingOptIn ?? undefined } });
  await audit(null, 'customer.profile_update', customerId);
  return updated;
}

export const addressSchema = z.object({
  id: z.string().optional(), label: z.string().trim().min(1).max(40).default('Home'),
  line1: z.string().trim().min(3).max(300), line2: z.string().trim().max(300).nullable().optional(),
  area: z.string().trim().max(100).nullable().optional(), city: z.string().trim().max(100).nullable().optional(),
  postalCode: z.string().trim().max(20).nullable().optional(),
  instructions: z.string().trim().max(300).nullable().optional(),
  branchId: z.string().nullable().optional(), isDefault: z.boolean().default(false),
});
export async function saveAddress(customerId: string, raw: unknown) {
  const data = addressSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    if (data.isDefault)
      await tx.customerAddress.updateMany({ where: { customerId }, data: { isDefault: false } });
    if (data.id) {
      const existing = await tx.customerAddress.findFirst({ where: { id: data.id, customerId } });
      if (!existing) throw new Error('Address not found.');
      return tx.customerAddress.update({ where: { id: data.id }, data: { ...data, id: undefined } });
    }
    const count = await tx.customerAddress.count({ where: { customerId } });
    return tx.customerAddress.create({ data: { ...data, id: undefined, customerId,
      isDefault: data.isDefault || count === 0 } });
  });
}
export async function deleteAddress(customerId: string, addressId: string) {
  const res = await prisma.customerAddress.deleteMany({ where: { id: addressId, customerId } });
  if (!res.count) throw new Error('Address not found.');
  return { ok: true };
}

export async function toggleFavourite(customerId: string, menuItemId: string) {
  const me = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
  const item = await prisma.menuItem.findFirst({ where: { id: menuItemId,
    restaurantId: me.restaurantId, isActive: true, archivedAt: null } });
  if (!item) throw new Error('Dish not found.');
  const existing = await prisma.customerFavourite.findUnique({
    where: { customerId_menuItemId: { customerId, menuItemId } } });
  if (existing) {
    await prisma.customerFavourite.delete({ where: { id: existing.id } });
    return { favourite: false };
  }
  await prisma.customerFavourite.create({ data: { customerId, menuItemId } });
  return { favourite: true };
}

/** Full account view: profile, addresses, favourites, history, loyalty. */
export async function getAccount(customerId: string) {
  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: customerId },
    include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
      favourites: { include: { menuItem: { include: { category: true } } },
        orderBy: { createdAt: 'desc' } },
      preferredBranch: true } });
  const [orders, reservations, loyaltyEntries, feedback, settings] = await Promise.all([
    prisma.order.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 50,
      include: { items: true, branch: { select: { name: true } } } }),
    prisma.reservation.findMany({ where: { OR: [{ customerId },
      ...(customer.email ? [{ customerEmail: customer.email }] : []),
      { customerPhone: customer.phone }] }, orderBy: { startsAt: 'desc' }, take: 50,
      include: { branch: { select: { name: true } }, table: { select: { number: true } } } }),
    prisma.loyaltyEntry.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.feedback.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    getLoyaltySettings(customer.restaurantId),
  ]);
  return { customer, orders, reservations, loyaltyEntries, feedback,
    loyalty: loyaltySummary(customer, settings), loyaltySettings: settings };
}

/** Reorder: cart lines for items still available; unavailable ones reported, not silently dropped. */
export async function reorderLines(customerId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, customerId },
    include: { items: true } });
  if (!order) throw new Error('Order not found.');
  const lines = []; const unavailable: string[] = [];
  for (const item of order.items) {
    if (!item.menuItemId || item.isAdjustment) { unavailable.push(item.nameSnapshot); continue; }
    const menuItem = await prisma.menuItem.findFirst({ where: { id: item.menuItemId,
      isActive: true, isAvailable: true, archivedAt: null } });
    if (!menuItem) { unavailable.push(item.nameSnapshot); continue; }
    lines.push({ menuItemId: menuItem.id, name: menuItem.name, quantity: item.quantity,
      imagePath: menuItem.imagePath, unitEstimate: Number(menuItem.price),
      variantId: null, variantName: null, addOnIds: [] as string[], addOnNames: [] as string[] });
  }
  if (!lines.length) throw new Error('None of the items from that order are available right now.');
  return { lines, unavailable, branchId: order.branchId };
}

/** Privacy controls (§6.5): export own data; delete = anonymise + revoke access. */
export async function exportCustomerData(customerId: string) {
  const account = await getAccount(customerId);
  const { customer } = account;
  return { exportedAt: new Date().toISOString(),
    profile: { name: customer.name, email: customer.email, phone: customer.phone,
      status: customer.status, marketingOptIn: customer.marketingOptIn,
      preferences: customer.preferences, notificationPrefs: customer.notificationPrefs,
      loyaltyPoints: customer.loyaltyPoints, lifetimePoints: customer.lifetimePoints,
      createdAt: customer.createdAt },
    addresses: customer.addresses,
    favourites: customer.favourites.map((f) => f.menuItem.name),
    orders: account.orders.map((o) => ({ number: o.number, status: o.status, service: o.service,
      grandTotal: Number(o.grandTotal), createdAt: o.createdAt,
      items: o.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity,
        lineTotal: Number(i.lineTotal) })) })),
    reservations: account.reservations.map((r) => ({ reference: r.reference, status: r.status,
      startsAt: r.startsAt, guestCount: r.guestCount })),
    loyaltyEntries: account.loyaltyEntries.map((e) => ({ type: e.type, points: e.points,
      balanceAfter: e.balanceAfter, reason: e.reason, createdAt: e.createdAt })),
    feedback: account.feedback.map((f) => ({ rating: f.rating, body: f.body, status: f.status,
      createdAt: f.createdAt })) };
}
export async function deleteCustomerAccount(customerId: string) {
  const me = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
  const anonPhone = `deleted-${customerId.slice(-8)}`;
  await prisma.$transaction([
    prisma.customerSession.deleteMany({ where: { customerId } }),
    prisma.passwordResetToken.deleteMany({ where: { customerId } }),
    prisma.customerAddress.deleteMany({ where: { customerId } }),
    prisma.customerFavourite.deleteMany({ where: { customerId } }),
    prisma.customer.update({ where: { id: customerId }, data: {
      name: 'Deleted customer', email: null, phone: anonPhone, address: null,
      passwordHash: null, dateOfBirth: null, preferences: undefined,
      notificationPrefs: undefined, marketingOptIn: false, status: 'BLOCKED' } }),
  ]);
  await audit(null, 'customer.account_deleted', customerId, { restaurantId: me.restaurantId });
  return { ok: true };
}

// ---------- Staff / admin ----------
export async function listCustomers(actor: CurrentUser,
  filters: { search?: string; status?: string; branchId?: string } = {}) {
  requirePerm(actor, 'customers.view');
  const scope = await branchScope(actor);
  const branchFilter = filters.branchId ? [filters.branchId] : scope;
  // Branch-aware: scoped staff see customers who ordered/reserved at, or prefer, their branches.
  const branchWhere = branchFilter ? { OR: [
    { preferredBranchId: { in: branchFilter } },
    { orders: { some: { branchId: { in: branchFilter } } } },
    { reservations: { some: { branchId: { in: branchFilter } } } } ] } : {};
  return prisma.customer.findMany({ where: { restaurantId: actor.restaurantId, ...branchWhere,
    ...(filters.status ? { status: filters.status as never } : {}),
    ...(filters.search ? { OR: [
      { name: { contains: filters.search, mode: 'insensitive' as const } },
      { phone: { contains: filters.search } },
      { email: { contains: filters.search, mode: 'insensitive' as const } } ] } : {}) },
    orderBy: { updatedAt: 'desc' }, take: 200,
    include: { _count: { select: { orders: true, reservations: true } },
      preferredBranch: { select: { name: true } } } });
}

export async function getCustomerForAdmin(actor: CurrentUser, customerId: string) {
  requirePerm(actor, 'customers.view');
  const scope = await branchScope(actor);
  const customer = await prisma.customer.findFirst({ where: { id: customerId,
    restaurantId: actor.restaurantId },
    include: { addresses: true, preferredBranch: true,
      favourites: { include: { menuItem: { select: { name: true } } } } } });
  if (!customer) throw new Error('Customer not found.');
  const orderWhere = { customerId, ...(scope ? { branchId: { in: scope } } : {}) };
  const [orders, reservations, loyaltyEntries, feedback, notes, settings, stats] = await Promise.all([
    prisma.order.findMany({ where: orderWhere, orderBy: { createdAt: 'desc' }, take: 50,
      include: { items: true, branch: { select: { name: true } } } }),
    prisma.reservation.findMany({ where: { customerId,
      ...(scope ? { branchId: { in: scope } } : {}) },
      orderBy: { startsAt: 'desc' }, take: 50, include: { branch: { select: { name: true } } } }),
    prisma.loyaltyEntry.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.feedback.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    // Restricted notes only with the dedicated permission; others see none.
    actor.permissions.has('customers.notes')
      ? prisma.customerNote.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' },
          include: { author: { select: { firstName: true, lastName: true } } } })
      : Promise.resolve([]),
    getLoyaltySettings(actor.restaurantId),
    prisma.order.aggregate({ where: { customerId, status: 'COMPLETED',
      ...(scope ? { branchId: { in: scope } } : {}) },
      _count: true, _sum: { grandTotal: true } }),
  ]);
  if (scope && !orders.length && !reservations.length
    && !(customer.preferredBranchId && scope.includes(customer.preferredBranchId)))
    throw new Error('This customer has no activity at your branch.');
  return { customer, orders, reservations, loyaltyEntries, feedback, notes,
    loyalty: loyaltySummary(customer, settings),
    stats: { completedOrders: stats._count, totalSpent: Number(stats._sum.grandTotal ?? 0) },
    canSeeNotes: actor.permissions.has('customers.notes') };
}

const adminUpdateSchema = z.object({ customerId: z.string().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().nullable().optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BLOCKED']).optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
  marketingOptIn: z.boolean().optional() });
export async function adminUpdateCustomer(raw: unknown, actor: CurrentUser) {
  requirePerm(actor, 'customers.manage');
  const data = adminUpdateSchema.parse(raw);
  const existing = await prisma.customer.findFirst({ where: { id: data.customerId,
    restaurantId: actor.restaurantId } });
  if (!existing) throw new Error('Customer not found.');
  const { customerId, ...patch } = data;
  const updated = await prisma.customer.update({ where: { id: customerId },
    data: { ...patch, preferences: patch.preferences as never } });
  if (patch.status && patch.status !== 'ACTIVE')
    await prisma.customerSession.deleteMany({ where: { customerId } });
  await audit(actor.id, 'customer.admin_update', customerId,
    { fields: Object.keys(patch), status: patch.status });
  return updated;
}

export async function addCustomerNote(customerId: string, body: string, actor: CurrentUser) {
  requirePerm(actor, 'customers.notes');
  const text = z.string().trim().min(1).max(2000).parse(body);
  const customer = await prisma.customer.findFirst({ where: { id: customerId,
    restaurantId: actor.restaurantId } });
  if (!customer) throw new Error('Customer not found.');
  const note = await prisma.customerNote.create({ data: { customerId, authorId: actor.id,
    body: text, isRestricted: true } });
  await audit(actor.id, 'customer.note_add', customerId, { noteId: note.id });
  return note;
}
export async function deleteCustomerNote(noteId: string, actor: CurrentUser) {
  requirePerm(actor, 'customers.notes');
  const note = await prisma.customerNote.findUnique({ where: { id: noteId },
    include: { customer: { select: { restaurantId: true } } } });
  if (!note || note.customer.restaurantId !== actor.restaurantId) throw new Error('Note not found.');
  await prisma.customerNote.delete({ where: { id: noteId } });
  await audit(actor.id, 'customer.note_delete', note.customerId, { noteId });
  return { ok: true };
}
