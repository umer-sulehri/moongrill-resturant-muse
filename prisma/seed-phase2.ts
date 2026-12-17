// Phase 2 demo CMS + menu content. CLEARLY DEMO data — replace via Admin CMS.
// Idempotent: upserts by slug / existence checks, safe to rerun.
import type { PrismaClient } from '@prisma/client';

export async function seedPhase2(prisma: PrismaClient, restaurantId: string) {
  await prisma.siteSettings.upsert({
    where: { restaurantId },
    update: {},
    create: {
      restaurantId, name: 'Moon Grill', tagline: 'Amazing & Delicious Food',
      logoPath: '/assets/moon-grill-logo.png', primaryColor: 'hsl(38, 61%, 73%)', accentColor: 'hsl(38, 45%, 52%)',
      phone: '+92 300 0000000 (demo)', email: 'demo@moongrill.example',
      address: 'Demo address — replace in Admin → Website', city: 'Lahore, Pakistan (demo)',
      seoTitle: 'Moon Grill — Amazing & Delicious Food',
      seoDescription: 'Demo content: charcoal grill, dum biryani and family dining at Moon Grill.',
      ogImagePath: '/assets/hero-grill.jpg',
      footerText: 'Demo footer text — edit in Admin → Website. Charcoal grill, biryani and family favourites.',
      copyrightText: '© Moon Grill (demo). All rights reserved.',
    },
  });

  for (let day = 0; day < 7; day++) {
    await prisma.openingHours.upsert({
      where: { restaurantId_dayOfWeek: { restaurantId, dayOfWeek: day } },
      update: {},
      create: { restaurantId, dayOfWeek: day, opensAt: day === 5 ? '14:00' : '11:00', closesAt: day === 0 || day === 6 ? '23:59' : '23:00', note: day === 5 ? 'Friday hours (demo)' : null },
    });
  }

  if ((await prisma.heroSlide.count({ where: { restaurantId } })) === 0) {
    await prisma.heroSlide.createMany({ data: [
      { restaurantId, subtitle: 'Traditional & Hygienic', title: 'For the love of delicious food', description: 'Demo hero slide — edit in Admin → Website Content.', imagePath: '/assets/hero-grill.jpg', ctaLabel: 'View Our Menu', ctaHref: '/menu', sortOrder: 1 },
      { restaurantId, subtitle: 'Delightful Experience', title: 'Flavours inspired by the seasons', description: 'Demo hero slide — charcoal grill and slow-cooked favourites.', imagePath: '/assets/hero-biryani.jpg', ctaLabel: 'Book a Table', ctaHref: '/reservation', sortOrder: 2 },
      { restaurantId, subtitle: 'Amazing & Delicious', title: 'Where every flavour tells a story', description: 'Demo hero slide — family dining, made fresh daily.', imagePath: '/assets/hero-dessert.jpg', ctaLabel: 'Our Story', ctaHref: '/about', sortOrder: 3 },
    ] });
  }

  if ((await prisma.homepageSection.count({ where: { restaurantId } })) === 0) {
    await prisma.homepageSection.createMany({ data: [
      { restaurantId, type: 'ABOUT', subheading: 'Our Story', heading: 'Every flavour tells a story', body: 'Demo about text — Moon Grill serves charcoal-grilled favourites, dum biryani and family platters, prepared fresh every day. Replace this copy in Admin → Website Content.', imagePath: '/assets/about.jpg', ctaLabel: 'Read More', ctaHref: '/about', sortOrder: 1 },
      { restaurantId, type: 'FEATURED_DISH', subheading: 'Special Selection', heading: 'Chef special mixed grill platter', body: 'Demo featured-dish text — a generous sharing platter from the charcoal grill.', imagePath: '/assets/featured.jpg', ctaLabel: 'View Menu', ctaHref: '/menu', sortOrder: 2 },
      { restaurantId, type: 'STRENGTHS', subheading: 'Why Choose Us', heading: 'Our strengths', body: 'Hygienic kitchen|Fresh ingredients daily|Skilled chefs|Family events & gatherings', sortOrder: 3 },
      { restaurantId, type: 'RESERVATION_CTA', subheading: 'Online Reservation', heading: 'Book a table', body: 'Demo reservation text — online booking arrives in Phase 4; call us to reserve today.', ctaLabel: 'Reservation Info', ctaHref: '/reservation', sortOrder: 4 },
    ] });
  }

  if ((await prisma.testimonial.count({ where: { restaurantId } })) === 0) {
    await prisma.testimonial.createMany({ data: [
      { restaurantId, name: 'Demo Guest A', role: 'Regular guest (demo)', quote: 'Demo testimonial — the mixed grill platter is generous and full of flavour.', rating: 5, sortOrder: 1 },
      { restaurantId, name: 'Demo Guest B', role: 'Family dinner (demo)', quote: 'Demo testimonial — fresh naan, smoky kebabs and friendly service.', rating: 5, sortOrder: 2 },
      { restaurantId, name: 'Demo Guest C', role: 'Food lover (demo)', quote: 'Demo testimonial — biryani with real dum aroma. We keep coming back.', rating: 4, sortOrder: 3 },
    ] });
  }

  if ((await prisma.galleryImage.count({ where: { restaurantId } })) === 0) {
    await prisma.galleryImage.createMany({ data: [1, 2, 3, 4, 5, 6].map((n) => ({
      restaurantId, imagePath: `/assets/gallery-${n}.jpg`, caption: `Demo gallery image ${n}`, category: n % 2 ? 'Dining' : 'Food', sortOrder: n,
    })) });
  }

  const events = [
    { title: 'Weekend BBQ Night (demo)', slug: 'weekend-bbq-night-demo', excerpt: 'Demo event — live charcoal grill every weekend evening.', imagePath: '/assets/event-1.jpg', body: 'Demo event body. Replace with real event details in the CMS.' },
    { title: 'Family Feast Fridays (demo)', slug: 'family-feast-fridays-demo', excerpt: 'Demo event — sharing platters for the whole family.', imagePath: '/assets/event-2.jpg', body: 'Demo event body. Replace with real event details in the CMS.' },
  ];
  for (const e of events) {
    await prisma.eventPost.upsert({
      where: { restaurantId_slug: { restaurantId, slug: e.slug } }, update: {},
      create: { restaurantId, ...e, isPublished: true, publishedAt: new Date(), startsAt: new Date(Date.now() + 7 * 864e5) },
    });
  }

  const cats = [
    { name: 'Starters', slug: 'starters', imagePath: '/assets/cat-starters.jpg', description: 'Demo category — soups, salads and small plates.' },
    { name: 'BBQ & Grill', slug: 'bbq-grill', imagePath: '/assets/cat-bbq.jpg', description: 'Demo category — charcoal-grilled classics.' },
    { name: 'Mains', slug: 'mains', imagePath: '/assets/cat-mains.jpg', description: 'Demo category — karahi, pasta and burgers.' },
    { name: 'Biryani & Rice', slug: 'biryani-rice', imagePath: '/assets/cat-biryani.jpg', description: 'Demo category — dum biryani and rice.' },
    { name: 'Desserts & Drinks', slug: 'desserts-drinks', imagePath: '/assets/cat-desserts.jpg', description: 'Demo category — sweet endings and coolers.' },
  ];
  const catId = new Map<string, string>();
  for (const [i, c] of cats.entries()) {
    const row = await prisma.menuCategory.upsert({
      where: { restaurantId_slug: { restaurantId, slug: c.slug } }, update: {},
      create: { restaurantId, ...c, sortOrder: i + 1 },
    });
    catId.set(c.slug, row.id);
  }

  type Item = { cat: string; name: string; slug: string; price: number; img: string; desc: string; featured?: boolean; popular?: boolean; isNew?: boolean; dietary?: string[]; allergens?: string[]; prep?: number };
  const items: Item[] = [
    { cat: 'starters', name: 'Hot & Sour Soup', slug: 'hot-sour-soup', price: 450, img: 'dish-soup.jpg', desc: 'Demo dish — peppery chicken soup with vegetables.', prep: 10 },
    { cat: 'starters', name: 'Fresh Garden Salad', slug: 'fresh-garden-salad', price: 550, img: 'dish-salad.jpg', desc: 'Demo dish — crisp greens, cucumber and lemon dressing.', dietary: ['vegetarian'], prep: 8 },
    { cat: 'bbq-grill', name: 'Chicken Tikka (Leg)', slug: 'chicken-tikka-leg', price: 650, img: 'dish-tikka.jpg', desc: 'Demo dish — charcoal-grilled, marinated overnight.', featured: true, popular: true, allergens: ['dairy'], prep: 25 },
    { cat: 'bbq-grill', name: 'Chicken Seekh Kebab (4 pc)', slug: 'chicken-seekh-kebab', price: 850, img: 'dish-kebab.jpg', desc: 'Demo dish — hand-minced, green chilli and coriander.', featured: true, prep: 20 },
    { cat: 'bbq-grill', name: 'Mixed Grill Platter', slug: 'mixed-grill-platter', price: 3499, img: 'dish-platter.jpg', desc: 'Demo dish — tikka, kebab, wings and naan for sharing.', featured: true, popular: true, allergens: ['dairy', 'gluten'], prep: 35 },
    { cat: 'mains', name: 'Chicken Karahi (Half)', slug: 'chicken-karahi-half', price: 1650, img: 'dish-karahi.jpg', desc: 'Demo dish — wok-tossed tomato, ginger and green chilli.', popular: true, prep: 30 },
    { cat: 'mains', name: 'Alfredo Pasta', slug: 'alfredo-pasta', price: 1150, img: 'dish-pasta.jpg', desc: 'Demo dish — creamy parmesan sauce, grilled chicken.', allergens: ['dairy', 'gluten'], prep: 18 },
    { cat: 'mains', name: 'Smash Burger', slug: 'smash-burger', price: 950, img: 'dish-burger.jpg', desc: 'Demo dish — smashed patty, cheese and house sauce.', isNew: true, allergens: ['gluten', 'dairy'], prep: 15 },
    { cat: 'biryani-rice', name: 'Chicken Dum Biryani', slug: 'chicken-dum-biryani', price: 550, img: 'dish-biryani.jpg', desc: 'Demo dish — layered basmati, saffron and raita.', featured: true, popular: true, allergens: ['dairy'], prep: 15 },
    { cat: 'biryani-rice', name: 'Garlic Naan', slug: 'garlic-naan', price: 180, img: 'dish-naan.jpg', desc: 'Demo dish — tandoor-fresh with garlic butter.', dietary: ['vegetarian'], allergens: ['gluten', 'dairy'], prep: 5 },
    { cat: 'desserts-drinks', name: 'Kulfa Falooda', slug: 'kulfa-falooda', price: 650, img: 'dish-kulfa.jpg', desc: 'Demo dish — traditional kulfa with falooda noodles.', dietary: ['vegetarian'], allergens: ['dairy', 'nuts'], prep: 10 },
    { cat: 'desserts-drinks', name: 'Mint Margarita', slug: 'mint-margarita', price: 350, img: 'dish-mint.jpg', desc: 'Demo drink — mint, lemon and soda cooler.', dietary: ['vegetarian', 'vegan'], prep: 5 },
  ];
  for (const [i, it] of items.entries()) {
    await prisma.menuItem.upsert({
      where: { restaurantId_slug: { restaurantId, slug: it.slug } }, update: {},
      create: {
        restaurantId, categoryId: catId.get(it.cat)!, name: it.name, slug: it.slug,
        description: it.desc, imagePath: `/assets/${it.img}`, price: it.price,
        isFeatured: !!it.featured, isPopular: !!it.popular, isNew: !!it.isNew,
        dietary: it.dietary ?? [], allergens: it.allergens ?? [], prepTimeMinutes: it.prep ?? null,
        sortOrder: i + 1, kitchenStation: it.cat === 'bbq-grill' ? 'Grill' : 'Main',
      },
    });
  }

  // Variants + add-ons on two demo items (only when none exist yet).
  const biryani = await prisma.menuItem.findUnique({ where: { restaurantId_slug: { restaurantId, slug: 'chicken-dum-biryani' } } });
  if (biryani && (await prisma.menuVariant.count({ where: { menuItemId: biryani.id } })) === 0) {
    await prisma.menuVariant.createMany({ data: [
      { menuItemId: biryani.id, name: 'Single', priceDelta: 0, isDefault: true, sortOrder: 1 },
      { menuItemId: biryani.id, name: 'Family (serves 4)', priceDelta: 1450, sortOrder: 2 },
    ] });
    const group = await prisma.addOnGroup.create({ data: { menuItemId: biryani.id, name: 'Extras', minSelect: 0, maxSelect: 3, sortOrder: 1 } });
    await prisma.addOn.createMany({ data: [
      { groupId: group.id, name: 'Extra raita', priceDelta: 80, sortOrder: 1 },
      { groupId: group.id, name: 'Extra chicken piece', priceDelta: 250, sortOrder: 2 },
      { groupId: group.id, name: 'Shami kebab', priceDelta: 150, sortOrder: 3 },
    ] });
  }
  const platter = await prisma.menuItem.findUnique({ where: { restaurantId_slug: { restaurantId, slug: 'mixed-grill-platter' } } });
  if (platter && (await prisma.menuVariant.count({ where: { menuItemId: platter.id } })) === 0) {
    await prisma.menuVariant.createMany({ data: [
      { menuItemId: platter.id, name: 'Regular (2–3 persons)', priceDelta: 0, isDefault: true, sortOrder: 1 },
      { menuItemId: platter.id, name: 'Large (4–6 persons)', priceDelta: 2000, sortOrder: 2 },
    ] });
  }

  const existingPromo = await prisma.promotion.findFirst({ where: { restaurantId, code: 'DEMO10' } });
  if (!existingPromo) {
    await prisma.promotion.create({ data: {
      restaurantId, name: 'Demo 10% off', description: 'Demo promotion — replace or disable in Admin → Menu.',
      code: 'DEMO10', discountType: 'PERCENT', discountValue: 10, isActive: true,
    } });
  }
  // Phase 3 demo additions: subcategory, gallery, required group, service prices, schedule.
  const bbq = await prisma.menuCategory.findUnique({ where: { restaurantId_slug: { restaurantId, slug: 'bbq-grill' } } });
  if (bbq) {
    await prisma.menuCategory.upsert({
      where: { restaurantId_slug: { restaurantId, slug: 'tikka-specials' } }, update: {},
      create: { restaurantId, parentId: bbq.id, name: 'Tikka Specials', slug: 'tikka-specials',
        description: 'Demo subcategory — tikka cuts from the charcoal grill.', sortOrder: 1 },
    });
  }
  if (biryani) {
    await prisma.menuItem.update({ where: { id: biryani.id }, data: {
      sku: 'MG-BIR-001', ingredients: 'Basmati rice, chicken, yogurt, saffron, fried onion, whole spices (demo)',
      costPrice: 260, deliveryPrice: 620, taxClass: 'standard',
    } });
    if ((await prisma.menuItemImage.count({ where: { menuItemId: biryani.id } })) === 0) {
      await prisma.menuItemImage.createMany({ data: [
        { menuItemId: biryani.id, imagePath: '/assets/dish-biryani.jpg', altText: 'Chicken dum biryani (demo)', sortOrder: 1 },
        { menuItemId: biryani.id, imagePath: '/assets/hero-biryani.jpg', altText: 'Biryani handi (demo)', sortOrder: 2 },
      ] });
    }
    const drinkGroup = await prisma.addOnGroup.findFirst({ where: { menuItemId: biryani.id, name: 'Choose a drink' } });
    if (!drinkGroup) {
      const g = await prisma.addOnGroup.create({ data: { menuItemId: biryani.id, name: 'Choose a drink', minSelect: 1, maxSelect: 1, isRequired: true, sortOrder: 2 } });
      await prisma.addOn.createMany({ data: [
        { groupId: g.id, name: 'Soft drink (can)', priceDelta: 120, sortOrder: 1 },
        { groupId: g.id, name: 'Mineral water', priceDelta: 80, sortOrder: 2 },
        { groupId: g.id, name: 'No drink', priceDelta: 0, sortOrder: 3 },
      ] });
    }
  }
  const platterRow = await prisma.menuItem.findUnique({ where: { restaurantId_slug: { restaurantId, slug: 'mixed-grill-platter' } } });
  if (platterRow) {
    await prisma.menuItem.update({ where: { id: platterRow.id }, data: {
      sku: 'MG-BBQ-001', ingredients: 'Chicken tikka, seekh kebab, wings, naan (demo)', costPrice: 1800,
      availableDays: [5, 6, 0], availableFrom: '17:00', availableTo: '23:00',
    } });
  }
  console.log('Phase 2 demo CMS + menu seeded.');
}
