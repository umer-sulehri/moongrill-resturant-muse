import { prisma } from '@/lib/db/prisma';
import { slugify } from '@/lib/format';
import {
  contactSchema, newsletterSchema, openingHoursSchema, siteSettingsSchema,
  type SiteSettingsInput,
} from '@/lib/validation/cms';

/** The single restaurant tenant for this deployment (multi-branch ready schema). */
export async function getRestaurant() {
  return prisma.restaurant.findFirst({ orderBy: { createdAt: 'asc' } });
}

export const DEFAULT_SETTINGS = {
  name: 'Moon Grill', tagline: 'Amazing & Delicious Food',
  logoPath: '/assets/moon-grill-logo.png', faviconPath: '/assets/moon-grill-logo.png' as string | null,
  primaryColor: 'hsl(38, 61%, 73%)', accentColor: 'hsl(38, 45%, 52%)',
  phone: null as string | null, email: null as string | null,
  address: null as string | null, city: null as string | null, mapUrl: null as string | null,
  facebookUrl: null as string | null, instagramUrl: null as string | null,
  twitterUrl: null as string | null, youtubeUrl: null as string | null, tiktokUrl: null as string | null,
  whatsappNumber: null as string | null,
  seoTitle: 'Moon Grill — Amazing & Delicious Food',
  seoDescription: 'Moon Grill restaurant — charcoal grill, biryani and family dining.',
  ogImagePath: '/assets/hero-grill.jpg', footerText: null as string | null, copyrightText: null as string | null,
};

/** Public site data: everything the Grilli pages render, straight from the CMS tables. */
export async function getSiteData(branchId?: string | null) {
  const restaurant = await getRestaurant();
  if (!restaurant) return null;
  const rid = restaurant.id;
  const [settings, hours, heroSlides, sections, testimonials, gallery, events, categories, featuredItems, promotions] =
    await Promise.all([
      prisma.siteSettings.findUnique({ where: { restaurantId: rid } }),
      prisma.openingHours.findMany({ where: { restaurantId: rid }, orderBy: { dayOfWeek: 'asc' } }),
      prisma.heroSlide.findMany({ where: { restaurantId: rid, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.homepageSection.findMany({ where: { restaurantId: rid, isEnabled: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.testimonial.findMany({ where: { restaurantId: rid, isApproved: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.galleryImage.findMany({ where: { restaurantId: rid, isVisible: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.eventPost.findMany({ where: { restaurantId: rid, isPublished: true }, orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }] }),
      prisma.menuCategory.findMany({
        where: { restaurantId: rid, isActive: true, showOnWebsite: true, archivedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { items: { where: { isActive: true } } } } },
      }),
      prisma.menuItem.findMany({
        where: { restaurantId: rid, isActive: true, archivedAt: null, isFeatured: true, category: { isActive: true, showOnWebsite: true, archivedAt: null } },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], take: 8,
        include: { category: true, variants: { orderBy: { sortOrder: 'asc' } }, addOnGroups: { include: { addOns: true }, orderBy: { sortOrder: 'asc' } } },
      }),
      prisma.promotion.findMany({ where: { restaurantId: rid, isActive: true, customerId: null }, orderBy: { createdAt: 'desc' } }),
    ]);
  let featured = featuredItems.map((i) => mergeAddOnGroups(i));
  let branch = null;
  if (branchId) {
    branch = await prisma.branch.findFirst({ where: { id: branchId, restaurantId: rid, isActive: true } });
    if (branch) {
      const rows = await prisma.branchMenuItem.findMany({ where: { branchId: branch.id } });
      const map = new Map(rows.map((r) => [r.menuItemId, r]));
      const branchFeatured = await prisma.menuItem.findMany({
        where: { restaurantId: rid, isActive: true, archivedAt: null,
          branchMenuItems: { some: { branchId: branch.id, isEnabled: true, isPublished: true, isFeatured: true } } },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], take: 8,
        include: { category: true, variants: { orderBy: { sortOrder: 'asc' } },
          addOnGroups: { include: { addOns: true }, orderBy: { sortOrder: 'asc' } },
          addOnGroupAssignments: { include: { group: { include: { addOns: true } } } } },
      });
      const pool = branchFeatured.length ? branchFeatured : featuredItems;
      featured = pool.filter((i) => { const r = map.get(i.id); return r?.isEnabled && r.isPublished; })
        .map((i) => { const r = map.get(i.id)!; const m = mergeAddOnGroups(i);
          return { ...m, price: r.priceOverride ?? m.price, isFeatured: true }; });
    }
  }
  return {
    restaurant, branch,
    settings: { ...DEFAULT_SETTINGS, ...(settings ?? {}) },
    hours, heroSlides, sections, testimonials, gallery, events, categories, featuredItems: featured, promotions,
  };
}
export type SiteData = NonNullable<Awaited<ReturnType<typeof getSiteData>>>;

/** Public menu: search, category/subcategory, dietary, price, availability, service filters (§6.3).
 *  Cost price is never selected for public payloads. */
export type MenuFilters = { search?: string; categorySlug?: string; dietary?: string;
  maxPrice?: number; availableOnly?: boolean; service?: import('@/lib/menu').ServiceType; branchId?: string | null };
const PUBLIC_ITEM = {
  id: true, categoryId: true, name: true, slug: true, sku: true, description: true, imagePath: true,
  price: true, compareAtPrice: true, dineInPrice: true, pickupPrice: true, deliveryPrice: true,
  ingredients: true, allergens: true, dietary: true, prepTimeMinutes: true,
  isFeatured: true, isPopular: true, isNew: true, isAvailable: true, isActive: true, archivedAt: true,
  dineInEnabled: true, pickupEnabled: true, deliveryEnabled: true,
  availableDays: true, availableFrom: true, availableTo: true, soldOutUntil: true, sortOrder: true,
  category: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
  variants: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' as const } },
  addOnGroups: { orderBy: { sortOrder: 'asc' as const }, include: { addOns: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' as const } } } },
  addOnGroupAssignments: { orderBy: { sortOrder: 'asc' as const }, include: { group: { include: { addOns: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' as const } } } } } },
} as const;
/** Merge product groups + assigned reusable groups into one list. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mergeAddOnGroups(item: any) {
  const assigned = (item.addOnGroupAssignments ?? []).map((a: { group: unknown }) => a.group);
  const seen = new Set<string>(); const groups = [];
  for (const g of [...(item.addOnGroups ?? []), ...assigned]) {
    if (seen.has(g.id)) continue; seen.add(g.id); groups.push(g);
  }
  return { ...item, addOnGroups: groups };
}

export async function getMenu(opts: MenuFilters = {}) {
  const { itemAvailability, servicePrice } = await import('@/lib/menu');
  const restaurant = await getRestaurant();
  if (!restaurant) return { categories: [], items: [], promotions: [] };
  const search = opts.search?.trim();
  const branch = opts.branchId ? await prisma.branch.findFirst({
    where: { id: opts.branchId, restaurantId: restaurant.id, isActive: true } }) : null;
  const [branchCats, branchItems] = branch ? await Promise.all([
    prisma.branchMenuCategory.findMany({ where: { branchId: branch.id } }),
    prisma.branchMenuItem.findMany({ where: { branchId: branch.id } }),
  ]) : [[], []];
  const branchCatMap = new Map(branchCats.map((c) => [c.categoryId, c]));
  const branchItemMap = new Map(branchItems.map((i) => [i.menuItemId, i]));
  let categories = await prisma.menuCategory.findMany({
    where: { restaurantId: restaurant.id, isActive: true, showOnWebsite: true, archivedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  if (branch) categories = categories
    .filter((c) => branchCatMap.get(c.id)?.isEnabled !== false && branchCatMap.has(c.id))
    .map((c) => ({ ...c, sortOrder: branchCatMap.get(c.id)?.sortOrder ?? c.sortOrder,
      isFeatured: branchCatMap.get(c.id)?.isFeatured ?? false }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  let categoryIds: string[] | undefined;
  if (opts.categorySlug) {
    const cat = categories.find((c) => c.slug === opts.categorySlug);
    categoryIds = cat ? [cat.id, ...categories.filter((c) => c.parentId === cat.id).map((c) => c.id)] : [];
  }
  const [rawItems, promotions] = await Promise.all([
    prisma.menuItem.findMany({
      where: {
        restaurantId: restaurant.id, isActive: true, archivedAt: null,
        category: { isActive: true, showOnWebsite: true, archivedAt: null },
        ...(categoryIds ? { categoryId: { in: categoryIds } } : {}),
        ...(opts.dietary ? { dietary: { has: opts.dietary } } : {}),
        ...(search ? { OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { description: { contains: search, mode: 'insensitive' as const } },
          { ingredients: { contains: search, mode: 'insensitive' as const } },
        ] } : {}),
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
      select: PUBLIC_ITEM,
    }),
    prisma.promotion.findMany({ where: { restaurantId: restaurant.id, isActive: true, customerId: null }, orderBy: { createdAt: 'desc' } }),
  ]);
  const now = new Date();
  let items = rawItems.map((raw) => {
    const item = mergeAddOnGroups(raw);
    const bi = branch ? branchItemMap.get(item.id) : undefined;
    const priced = bi ? { ...item,
      price: bi.priceOverride ?? item.price,
      compareAtPrice: bi.compareAtPriceOverride ?? item.compareAtPrice,
      isFeatured: bi.isFeatured || item.isFeatured,
      isAvailable: item.isAvailable && bi.isAvailable,
      sortOrder: bi.sortOrder ?? item.sortOrder } : item;
    return { ...priced, branchItem: bi ?? null, availability: itemAvailability(priced, now, opts.service) };
  });
  if (branch) items = items.filter((i) => i.branchItem?.isEnabled && i.branchItem?.isPublished
    && categories.some((c) => c.id === i.categoryId));
  if (opts.maxPrice != null) items = items.filter((i) => servicePrice(i, opts.service) <= opts.maxPrice!);
  if (opts.availableOnly) items = items.filter((i) => i.availability.available);
  if (opts.service) items = items.filter((i) => i.availability.services.includes(opts.service!));
  return { categories, items, promotions, branch };
}

export async function getMenuItem(slug: string, branchId?: string | null) {
  const { itemAvailability } = await import('@/lib/menu');
  const restaurant = await getRestaurant();
  if (!restaurant) return null;
  const item = await prisma.menuItem.findFirst({
    where: { restaurantId: restaurant.id, slug, isActive: true, archivedAt: null,
      category: { isActive: true, showOnWebsite: true, archivedAt: null } },
    select: PUBLIC_ITEM,
  });
  if (!item) return null;
  const promotions = await prisma.promotion.findMany({ where: { restaurantId: restaurant.id, isActive: true, customerId: null } });
  let merged = mergeAddOnGroups(item);
  let branch = null;
  if (branchId) {
    branch = await prisma.branch.findFirst({ where: { id: branchId, restaurantId: restaurant.id, isActive: true } });
    if (branch) {
      const bi = await prisma.branchMenuItem.findUnique({
        where: { branchId_menuItemId: { branchId: branch.id, menuItemId: item.id } } });
      if (!bi?.isEnabled || !bi.isPublished) return null;
      merged = { ...merged, price: bi.priceOverride ?? merged.price,
        compareAtPrice: bi.compareAtPriceOverride ?? merged.compareAtPrice,
        isAvailable: merged.isAvailable && bi.isAvailable, isFeatured: bi.isFeatured || merged.isFeatured };
    }
  }
  return { item: { ...merged, availability: itemAvailability(merged) }, promotions, currency: restaurant.currency, branch };
}

/** CMS write used by the admin settings form; validated, then reflected by getSiteData(). */
export async function updateSiteSettings(restaurantId: string, input: unknown): Promise<SiteSettingsInput> {
  const data = siteSettingsSchema.parse(input);
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? null]));
  await prisma.siteSettings.upsert({
    where: { restaurantId },
    update: clean,
    create: { restaurantId, ...clean, name: data.name },
  });
  return data;
}

export async function updateOpeningHours(restaurantId: string, rows: unknown[]) {
  const parsed = rows.map((r) => openingHoursSchema.parse(r));
  await prisma.$transaction(parsed.map((r) => prisma.openingHours.upsert({
    where: { restaurantId_dayOfWeek: { restaurantId, dayOfWeek: r.dayOfWeek } },
    update: { opensAt: r.opensAt, closesAt: r.closesAt, isClosed: r.isClosed, note: r.note ?? null },
    create: { restaurantId, ...r, note: r.note ?? null },
  })));
  return parsed;
}

export async function subscribeNewsletter(input: unknown) {
  const { email, consent } = newsletterSchema.parse(input);
  const restaurant = await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  return prisma.newsletterSubscriber.upsert({
    where: { restaurantId_email: { restaurantId: restaurant.id, email: email.toLowerCase() } },
    update: { isActive: true, consent, unsubscribedAt: null },
    create: { restaurantId: restaurant.id, email: email.toLowerCase(), consent },
  });
}

export async function createContactMessage(input: unknown) {
  const data = contactSchema.parse(input);
  const restaurant = await getRestaurant();
  if (!restaurant) throw new Error('Restaurant not configured.');
  return prisma.contactMessage.create({
    data: { restaurantId: restaurant.id, ...data, phone: data.phone ?? null, subject: data.subject ?? null },
  });
}

export async function uniqueSlug(model: 'menuItem' | 'menuCategory' | 'eventPost', restaurantId: string, base: string, excludeId?: string) {
  let slug = slugify(base);
  for (let i = 2; ; i++) {
    const where = { restaurantId_slug: { restaurantId, slug } };
    const found = model === 'menuItem'
      ? await prisma.menuItem.findUnique({ where, select: { id: true } })
      : model === 'menuCategory'
        ? await prisma.menuCategory.findUnique({ where, select: { id: true } })
        : await prisma.eventPost.findUnique({ where, select: { id: true } });
    if (!found || found.id === excludeId) return slug;
    slug = `${slugify(base)}-${i}`;
  }
}
