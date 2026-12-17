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
  logoPath: '/assets/logo.png', faviconPath: null as string | null,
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
export async function getSiteData() {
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
        where: { restaurantId: rid, isActive: true, showOnWebsite: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { items: { where: { isActive: true } } } } },
      }),
      prisma.menuItem.findMany({
        where: { restaurantId: rid, isActive: true, isFeatured: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], take: 8,
        include: { category: true, variants: { orderBy: { sortOrder: 'asc' } }, addOnGroups: { include: { addOns: true }, orderBy: { sortOrder: 'asc' } } },
      }),
      prisma.promotion.findMany({ where: { restaurantId: rid, isActive: true }, orderBy: { createdAt: 'desc' } }),
    ]);
  return {
    restaurant,
    settings: { ...DEFAULT_SETTINGS, ...(settings ?? {}) },
    hours, heroSlides, sections, testimonials, gallery, events, categories, featuredItems, promotions,
  };
}
export type SiteData = NonNullable<Awaited<ReturnType<typeof getSiteData>>>;

/** Public menu with optional search + category slug filter. */
export async function getMenu(opts: { search?: string; categorySlug?: string } = {}) {
  const restaurant = await getRestaurant();
  if (!restaurant) return { categories: [], items: [] };
  const search = opts.search?.trim();
  const [categories, items] = await Promise.all([
    prisma.menuCategory.findMany({
      where: { restaurantId: restaurant.id, isActive: true, showOnWebsite: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.menuItem.findMany({
      where: {
        restaurantId: restaurant.id, isActive: true,
        ...(opts.categorySlug ? { category: { slug: opts.categorySlug } } : {}),
        ...(search ? { OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { description: { contains: search, mode: 'insensitive' as const } },
        ] } : {}),
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        category: true,
        variants: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' } },
        addOnGroups: { orderBy: { sortOrder: 'asc' }, include: { addOns: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' } } } },
      },
    }),
  ]);
  return { categories, items };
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
