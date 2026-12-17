'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ZodError } from 'zod';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { menuItemSchema } from '@/lib/validation/cms';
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
      kitchenStation: String(fd.get('kitchenStation') ?? ''), taxClass: String(fd.get('taxClass') ?? ''),
      isFeatured: bool(fd, 'isFeatured'), isPopular: bool(fd, 'isPopular'), isNew: bool(fd, 'isNew'),
      isAvailable: bool(fd, 'isAvailable'), isActive: bool(fd, 'isActive'),
      sortOrder: num(fd, 'sortOrder'),
      dineInEnabled: bool(fd, 'dineInEnabled'), pickupEnabled: bool(fd, 'pickupEnabled'), deliveryEnabled: bool(fd, 'deliveryEnabled'),
    });
  } catch (e) {
    const msg = e instanceof ZodError ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') : 'Invalid menu item.';
    redirect(`/admin/menu?error=${encodeURIComponent(msg)}`);
  }
  const slug = await uniqueSlug('menuItem', user.restaurantId, parsed!.name, id ?? undefined);
  const data = {
    ...parsed!, slug,
    sku: parsed!.sku ?? null, description: parsed!.description ?? null, imagePath: parsed!.imagePath ?? null,
    ingredients: parsed!.ingredients ?? null, kitchenStation: parsed!.kitchenStation ?? null, taxClass: parsed!.taxClass ?? null,
  };
  const variants = parseLines(String(fd.get('variants') ?? '')).map((p, i) => ({
    name: p[0], priceDelta: Number(p[1]) || 0, isDefault: i === 0, sortOrder: i + 1,
  }));
  const addonLines = parseLines(String(fd.get('addons') ?? ''));
  try {
    const item = id
      ? await prisma.menuItem.update({ where: { id }, data })
      : await prisma.menuItem.create({ data: { ...data, restaurantId: user.restaurantId } });
    await prisma.menuVariant.deleteMany({ where: { menuItemId: item.id } });
    if (variants.length) await prisma.menuVariant.createMany({ data: variants.map((v) => ({ ...v, menuItemId: item.id })) });
    await prisma.addOnGroup.deleteMany({ where: { menuItemId: item.id } });
    const groups = new Map<string, { name: string; price: number }[]>();
    for (const [group, name, price] of addonLines) {
      if (!name) continue;
      groups.set(group, [...(groups.get(group) ?? []), { name, price: Number(price) || 0 }]);
    }
    let gi = 0;
    for (const [groupName, addOns] of groups) {
      const g = await prisma.addOnGroup.create({ data: { menuItemId: item.id, name: groupName, minSelect: 0, maxSelect: Math.max(1, addOns.length), sortOrder: ++gi } });
      await prisma.addOn.createMany({ data: addOns.map((a, i) => ({ groupId: g.id, name: a.name, priceDelta: a.price, sortOrder: i + 1 })) });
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
