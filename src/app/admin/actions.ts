'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ZodError } from 'zod';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { menuItemSchema } from '@/lib/validation/cms';
import { validateGroupRules } from '@/lib/menu';
import { uniqueSlug, updateOpeningHours, updateSiteSettings } from '@/server/cms';

async function requirePerm(key: string) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/dashboard');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
function refresh() { revalidatePath('/', 'layout'); }
async function audit(actorId: string, action: string, entityType: string, entityId?: string) {
  await prisma.auditLog.create({ data: { actorId, action, entityType, entityId } }).catch(() => {});
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string, d = 0) => { const v = Number(fd.get(k)); return Number.isFinite(v) ? v : d; };
const bool = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === 'true';
const date = (fd: FormData, k: string) => { const v = str(fd, k); const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };

/* ---------- Website settings + opening hours ---------- */
export async function saveWebsiteSettings(fd: FormData) {
  const user = await requirePerm('website.publish');
  try {
    const fields = ['name','tagline','logoPath','faviconPath','primaryColor','accentColor','phone','email','address','city','mapUrl','facebookUrl','instagramUrl','twitterUrl','youtubeUrl','tiktokUrl','whatsappNumber','seoTitle','seoDescription','ogImagePath','footerText','copyrightText'];
    const input = Object.fromEntries(fields.map((f) => [f, String(fd.get(f) ?? '')]));
    await updateSiteSettings(user.restaurantId, input);
    const hours = Array.from({ length: 7 }, (_, day) => ({
      dayOfWeek: day,
      opensAt: String(fd.get(`opens_${day}`) ?? '11:00'),
      closesAt: String(fd.get(`closes_${day}`) ?? '23:00'),
      isClosed: bool(fd, `closed_${day}`),
      note: String(fd.get(`note_${day}`) ?? ''),
    }));
    await updateOpeningHours(user.restaurantId, hours);
    await audit(user.id, 'website.settings.update', 'siteSettings');
  } catch (e) {
    const msg = e instanceof ZodError ? e.issues.map((i) => i.message).join('; ') : 'Could not save settings.';
    redirect(`/admin/website?error=${encodeURIComponent(msg)}`);
  }
  refresh();
  redirect('/admin/website?saved=1');
}

/* ---------- Generic CMS entities ---------- */
type FieldKind = 'string' | 'number' | 'bool' | 'date';
const ENTITY_FIELDS: Record<string, Record<string, FieldKind>> = {
  heroSlide: { subtitle: 'string', title: 'string', description: 'string', imagePath: 'string', mobileImagePath: 'string', ctaLabel: 'string', ctaHref: 'string', sortOrder: 'number', isActive: 'bool' },
  homepageSection: { type: 'string', subheading: 'string', heading: 'string', body: 'string', imagePath: 'string', ctaLabel: 'string', ctaHref: 'string', sortOrder: 'number', isEnabled: 'bool' },
  testimonial: { name: 'string', role: 'string', quote: 'string', rating: 'number', imagePath: 'string', isApproved: 'bool', sortOrder: 'number' },
  galleryImage: { imagePath: 'string', caption: 'string', category: 'string', sortOrder: 'number', isVisible: 'bool' },
  eventPost: { title: 'string', excerpt: 'string', body: 'string', imagePath: 'string', startsAt: 'date', endsAt: 'date', isPublished: 'bool' },
  promotion: { name: 'string', description: 'string', code: 'string', discountType: 'string', discountValue: 'number', startsAt: 'date', endsAt: 'date', isActive: 'bool' },
  menuCategory: { name: 'string', description: 'string', imagePath: 'string', sortOrder: 'number', isActive: 'bool', showOnWebsite: 'bool', dineInEnabled: 'bool', pickupEnabled: 'bool', deliveryEnabled: 'bool' },
};
const REQUIRED: Record<string, string[]> = {
  heroSlide: ['title'], homepageSection: ['heading'], testimonial: ['name', 'quote'],
  galleryImage: ['imagePath'], eventPost: ['title'], promotion: ['name'], menuCategory: ['name'],
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const delegate = (entity: string): any => (prisma as any)[entity];

export async function saveEntity(entity: string, backTo: string, fd: FormData) {
  const user = await requirePerm(entity === 'menuCategory' || entity === 'promotion' ? 'menu.manage' : 'website.publish');
  const spec = ENTITY_FIELDS[entity];
  if (!spec) throw new Error('Unknown entity.');
  const id = str(fd, 'id');
  const data: Record<string, unknown> = {};
  for (const [field, kind] of Object.entries(spec)) {
    data[field] = kind === 'number' ? num(fd, field) : kind === 'bool' ? bool(fd, field) : kind === 'date' ? date(fd, field) : str(fd, field);
  }
  for (const req of REQUIRED[entity] ?? []) {
    if (!data[req]) redirect(`${backTo}?error=${encodeURIComponent(`${req} is required.`)}`);
  }
  if (entity === 'testimonial') data.rating = Math.min(5, Math.max(1, Number(data.rating) || 5));
  if (entity === 'eventPost') {
    data.slug = await uniqueSlug('eventPost', user.restaurantId, String(data.title), id ?? undefined);
    if (data.isPublished) data.publishedAt = new Date();
  }
  if (entity === 'menuCategory') {
    data.slug = await uniqueSlug('menuCategory', user.restaurantId, String(data.name), id ?? undefined);
    const parentId = str(fd, 'parentId');
    if (parentId && parentId === id) redirect(`${backTo}?error=${encodeURIComponent('A category cannot be its own parent.')}`);
    if (parentId) {
      const parent = await prisma.menuCategory.findFirst({ where: { id: parentId, restaurantId: user.restaurantId } });
      if (!parent || parent.parentId) redirect(`${backTo}?error=${encodeURIComponent('Parent must be a top-level category.')}`);
    }
    data.parentId = parentId;
  }
  try {
    if (id) {
      const existing = await delegate(entity).findFirst({ where: { id, restaurantId: user.restaurantId } });
      if (!existing) throw new Error('Record not found.');
      await delegate(entity).update({ where: { id }, data });
      await audit(user.id, `${entity}.update`, entity, id);
    } else {
      const created = await delegate(entity).create({ data: { ...data, restaurantId: user.restaurantId } });
      await audit(user.id, `${entity}.create`, entity, created.id);
    }
  } catch {
    redirect(`${backTo}?error=${encodeURIComponent('Could not save. Check the values and try again.')}`);
  }
  refresh();
  redirect(`${backTo}?saved=1`);
}

export async function deleteEntity(entity: string, backTo: string, fd: FormData) {
  const user = await requirePerm(entity === 'menuCategory' || entity === 'promotion' ? 'menu.manage' : 'website.publish');
  const id = str(fd, 'id');
  if (!id || !ENTITY_FIELDS[entity]) redirect(`${backTo}?error=${encodeURIComponent('Nothing to delete.')}`);
  try {
    await delegate(entity).deleteMany({ where: { id, restaurantId: user.restaurantId } });
    await audit(user.id, `${entity}.delete`, entity, id!);
  } catch {
    redirect(`${backTo}?error=${encodeURIComponent('Could not delete — it may still be in use (e.g. a category with dishes).')}`);
  }
  refresh();
  redirect(`${backTo}?saved=1`);
}

/* ---------- Menu items (+ variants / add-ons as line formats) ---------- */
function parseLines(text: string): string[][] {
  return text.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0]);
}

export async function saveMenuItem(fd: FormData) {
  const user = await requirePerm('menu.manage');
  const id = str(fd, 'id');
  const csv = (k: string) => String(fd.get(k) ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  let parsed;
  try {
    parsed = menuItemSchema.parse({
      categoryId: String(fd.get('categoryId') ?? ''), name: String(fd.get('name') ?? ''),
      sku: String(fd.get('sku') ?? ''), description: String(fd.get('description') ?? ''),
      imagePath: String(fd.get('imagePath') ?? ''), price: fd.get('price'),
      compareAtPrice: str(fd, 'compareAtPrice') ? num(fd, 'compareAtPrice') : null,
      ingredients: String(fd.get('ingredients') ?? ''),
      allergens: csv('allergens'), dietary: csv('dietary'),
      prepTimeMinutes: str(fd, 'prepTimeMinutes') ? num(fd, 'prepTimeMinutes') : null,
      kitchenStation: '', kitchenStationId: String(fd.get('kitchenStationId') ?? ''), taxClass: String(fd.get('taxClass') ?? ''),
      isFeatured: bool(fd, 'isFeatured'), isPopular: bool(fd, 'isPopular'), isNew: bool(fd, 'isNew'),
      isAvailable: bool(fd, 'isAvailable'), isActive: bool(fd, 'isActive'),
      sortOrder: num(fd, 'sortOrder'),
      dineInEnabled: bool(fd, 'dineInEnabled'), pickupEnabled: bool(fd, 'pickupEnabled'), deliveryEnabled: bool(fd, 'deliveryEnabled'),
      dineInPrice: str(fd, 'dineInPrice') ? num(fd, 'dineInPrice') : null,
      pickupPrice: str(fd, 'pickupPrice') ? num(fd, 'pickupPrice') : null,
      deliveryPrice: str(fd, 'deliveryPrice') ? num(fd, 'deliveryPrice') : null,
      costPrice: str(fd, 'costPrice') ? num(fd, 'costPrice') : null,
      availableDays: fd.getAll('availableDays').map((v) => Number(v)).filter((v) => v >= 0 && v <= 6),
      availableFrom: str(fd, 'availableFrom'), availableTo: str(fd, 'availableTo'),
      soldOutUntil: date(fd, 'soldOutUntil'),
      stockManaged: bool(fd, 'stockManaged'),
      images: parseLines(String(fd.get('images') ?? '')).map((p) => ({ imagePath: p[0], altText: p[1] ?? '' })),
    });
  } catch (e) {
    const msg = e instanceof ZodError ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') : 'Invalid menu item.';
    redirect(`/admin/menu?error=${encodeURIComponent(msg)}`);
  }
  const station = parsed!.kitchenStationId
    ? await prisma.kitchenStation.findFirst({ where: { id: parsed!.kitchenStationId, restaurantId: user.restaurantId } })
    : null;
  if (parsed!.kitchenStationId && !station) redirect(`/admin/menu?error=${encodeURIComponent('Selected kitchen station does not exist.')}`);
  const slug = await uniqueSlug('menuItem', user.restaurantId, parsed!.name, id ?? undefined);
  const { images: imageRows, ...itemFields } = parsed!;
  const data = {
    ...itemFields, slug,
    sku: parsed!.sku ?? null, description: parsed!.description ?? null, imagePath: parsed!.imagePath ?? null,
    ingredients: parsed!.ingredients ?? null, kitchenStation: station?.name ?? null, kitchenStationId: station?.id ?? null, taxClass: parsed!.taxClass ?? null,
  };
  const yes = (v?: string) => v == null || v === '' || /^(y|yes|true|1)$/i.test(v);
  const variants = parseLines(String(fd.get('variants') ?? '')).map((p, i) => ({
    name: p[0], priceDelta: Number(p[1]) || 0, isAvailable: yes(p[2]),
    isDefault: p[3] != null && p[3] !== '' ? yes(p[3]) : i === 0, sortOrder: i + 1,
  }));
  const addonLines = parseLines(String(fd.get('addons') ?? ''));
  try {
    const item = id
      ? await prisma.menuItem.update({ where: { id }, data })
      : await prisma.menuItem.create({ data: { ...data, restaurantId: user.restaurantId } });
    await prisma.menuVariant.deleteMany({ where: { menuItemId: item.id } });
    if (variants.length) await prisma.menuVariant.createMany({ data: variants.map((v) => ({ ...v, menuItemId: item.id })) });
    await prisma.addOnGroup.deleteMany({ where: { menuItemId: item.id } });
    type GroupCfg = { minSelect: number; maxSelect: number; isRequired: boolean; addOns: { name: string; price: number; isAvailable: boolean }[] };
    const groups = new Map<string, GroupCfg>();
    for (const p of addonLines) {
      // New: Group | min | max | required | Add-on | price | available · Legacy: Group | Add-on | price
      const isNew = p.length >= 5 && /^\d+$/.test(p[1] ?? '');
      const [groupName, cfg, addOnName, price, avail] = isNew
        ? [p[0], { minSelect: Number(p[1]) || 0, maxSelect: Number(p[2]) || 0, isRequired: yes(p[3]) && p[3] !== '' }, p[4], Number(p[5]) || 0, yes(p[6])]
        : [p[0], { minSelect: 0, maxSelect: 0, isRequired: false }, p[1], Number(p[2]) || 0, true];
      if (!addOnName) continue;
      const g = groups.get(groupName) ?? { ...cfg, addOns: [] };
      Object.assign(g, cfg);
      g.addOns.push({ name: addOnName, price, isAvailable: avail });
      groups.set(groupName, g);
    }
    for (const [groupName, g] of groups) {
      const err = validateGroupRules({ name: groupName, ...g });
      if (err) redirect(`/admin/menu?error=${encodeURIComponent(err)}`);
      if (g.maxSelect === 0 && !g.isRequired) g.maxSelect = g.addOns.length;
    }
    await prisma.menuItemImage.deleteMany({ where: { menuItemId: item.id } });
    if (imageRows.length) await prisma.menuItemImage.createMany({
      data: imageRows.map((im, i) => ({ menuItemId: item.id, imagePath: im.imagePath, altText: im.altText ?? null, sortOrder: i + 1 })),
    });
    let gi = 0;
    for (const [groupName, g] of groups) {
      const created = await prisma.addOnGroup.create({ data: { menuItemId: item.id, name: groupName,
        minSelect: g.minSelect, maxSelect: g.maxSelect, isRequired: g.isRequired, sortOrder: ++gi } });
      await prisma.addOn.createMany({ data: g.addOns.map((a, i) => ({ groupId: created.id, name: a.name, priceDelta: a.price, isAvailable: a.isAvailable, sortOrder: i + 1 })) });
    }
    await audit(user.id, id ? 'menuItem.update' : 'menuItem.create', 'menuItem', item.id);
  } catch {
    redirect(`/admin/menu?error=${encodeURIComponent('Could not save the dish. Check category and price.')}`);
  }
  refresh();
  redirect('/admin/menu?saved=1');
}

export async function deleteMenuItem(fd: FormData) {
  const user = await requirePerm('menu.manage');
  const id = str(fd, 'id');
  if (id) {
    await prisma.menuItem.deleteMany({ where: { id, restaurantId: user.restaurantId } });
    await audit(user.id, 'menuItem.delete', 'menuItem', id);
  }
  refresh();
  redirect('/admin/menu?saved=1');
}

/* ---------- Archive / restore (Phase 3) ---------- */
export async function archiveMenuRecord(kind: 'item' | 'category', fd: FormData) {
  const user = await requirePerm('menu.manage');
  const id = str(fd, 'id'); const restore = bool(fd, 'restore');
  if (id) {
    const data = { archivedAt: restore ? null : new Date() };
    if (kind === 'item') await prisma.menuItem.updateMany({ where: { id, restaurantId: user.restaurantId }, data });
    else await prisma.menuCategory.updateMany({ where: { id, restaurantId: user.restaurantId }, data });
    await audit(user.id, `${kind}.${restore ? 'restore' : 'archive'}`, kind, id);
  }
  refresh(); redirect('/admin/menu?saved=1');
}

/* ---------- Inbox: contact messages + newsletter ---------- */
export async function markMessageRead(fd: FormData) {
  const user = await requirePerm('website.view');
  const id = str(fd, 'id');
  if (id) await prisma.contactMessage.updateMany({ where: { id, restaurantId: user.restaurantId }, data: { isRead: true } });
  redirect('/admin/website?saved=1');
}
export async function deleteInboxItem(kind: string, fd: FormData) {
  const user = await requirePerm('website.publish');
  const id = str(fd, 'id');
  if (id && kind === 'message') await prisma.contactMessage.deleteMany({ where: { id, restaurantId: user.restaurantId } });
  if (id && kind === 'subscriber') await prisma.newsletterSubscriber.deleteMany({ where: { id, restaurantId: user.restaurantId } });
  redirect('/admin/website?saved=1');
}
