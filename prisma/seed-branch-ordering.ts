import type { PrismaClient } from '@prisma/client';
import { slugify } from '../src/lib/format';

// Branch ordering demo seed — editable DB data only. Prices are DEMO prices;
// payment details are placeholders to replace in Admin → Branches.
const CATEGORIES: [string, string][] = [
  ['Desi & Karahi', 'Karahi, handi and desi favourites (demo menu)'],
  ['Steaks & Continental', 'Steaks, pasta and continental (demo menu)'],
  ['Fast Food & Pizza', 'Burgers and pizzas (demo menu)'],
  ['BBQ & Seafood', 'Sizzling BBQ and fish (demo menu)'],
  ['Sides', 'Paratha, soups and sides (demo menu)'],
  ['Desserts & Drinks', 'Kunafa, coffee and desserts (demo menu)'],
];
// name, category, demo price, variants? [name, delta][], featured?
const PRODUCTS: [string, string, number, [string, number][]?, boolean?][] = [
  ['Mutton Patyala Karahi', 'Desi & Karahi', 3200, [['Half', -1400], ['Full', 0]], true],
  ['Mutton Kabab Masala', 'Desi & Karahi', 1450],
  ['Mutton Boneless Handi', 'Desi & Karahi', 2600, [['Half', -1100], ['Full', 0]]],
  ['Moon Special Chicken Karahi', 'Desi & Karahi', 2100, [['Half', -900], ['Full', 0]], true],
  ['Desi Murgh Shorba', 'Desi & Karahi', 850],
  ['Mushroom Steak', 'Steaks & Continental', 2400, undefined, true],
  ['Alfredo Chicken Pasta', 'Steaks & Continental', 1250],
  ['Stuffed Chicken', 'Steaks & Continental', 1650],
  ['Moon Special Burger', 'Fast Food & Pizza', 650, undefined, true],
  ['Grill Special Burger', 'Fast Food & Pizza', 750],
  ['Moon Special Pizza', 'Fast Food & Pizza', 1800, [['Small', -700], ['Medium', 0], ['Large', 700]]],
  ['Chicken Tikka Pizza', 'Fast Food & Pizza', 1600, [['Small', -600], ['Medium', 0], ['Large', 600]]],
  ['Sizzling BBQ Platter', 'BBQ & Seafood', 3500, [['Half', -1500], ['Full', 0]], true],
  ['Special Finger Fish', 'BBQ & Seafood', 1550],
  ['Tawa Fish', 'BBQ & Seafood', 1350],
  ['Tandoori Paratha', 'Sides', 120],
  ['Chicken Soup', 'Sides', 450],
  ['Turkish Cheese Kunafa', 'Desserts & Drinks', 950, undefined, true],
  ['Coffee', 'Desserts & Drinks', 350],
  ['Molten Lava Cake', 'Desserts & Drinks', 550],
];
const GROUPS: [string, boolean, number, number, [string, number][]][] = [
  ['Extra Cheese', false, 0, 2, [['Extra cheese', 150], ['Double cheese', 280]]],
  ['Sauces', false, 0, 3, [['Garlic sauce', 80], ['Mint raita', 80], ['Spicy mayo', 100]]],
  ['Drinks', false, 0, 4, [['Soft drink 345ml', 120], ['Mineral water', 80], ['Mint margarita', 250]]],
  ['Toppings', false, 0, 4, [['Extra chicken', 300], ['Mushrooms', 200], ['Olives', 150], ['Jalapeños', 120]]],
];

export async function seedBranchOrdering(prisma: PrismaClient, restaurantId: string) {
  const branchDefs = [
    { name: 'Moon Grill — Zafarwal', slug: 'zafarwal', city: 'Zafarwal', isMain: true, sortOrder: 1,
      address: 'Main Bazaar Road, Zafarwal (demo address — update in admin)',
      latitude: 32.35, longitude: 74.9, deliveryFee: 150, deliveryMinOrder: 500 },
    { name: 'Moon Grill Family Restaurant — Jassar/Narowal', slug: 'jassar-narowal', city: 'Jassar, Narowal',
      isMain: false, sortOrder: 2,
      address: 'Jassar Road, Narowal (demo address — update in admin)',
      latitude: 32.1, longitude: 74.87, deliveryFee: 200, deliveryMinOrder: 700 },
  ];
  const branches = [];
  for (const b of branchDefs) {
    const branch = await prisma.branch.upsert({
      where: { restaurantId_slug: { restaurantId, slug: b.slug } },
      update: { name: b.name, city: b.city, isMain: b.isMain, sortOrder: b.sortOrder, isActive: true },
      create: { restaurantId, ...b, phone: '+92 300 0000000 (demo)',
        isAcceptingOrders: true, bankTransferEnabled: true, qrPaymentEnabled: true,
        bankName: 'DEMO BANK — update in admin', bankAccountTitle: 'Moon Grill (demo)',
        bankAccountNumber: 'DEMO — set real account in admin', bankIban: 'DEMO — set real IBAN in admin',
        qrLabel: 'Scan to pay (demo QR — upload real QR in admin)', qrImagePath: '/assets/moon-grill-logo.png' } });
    branches.push(branch);
    for (let d = 0; d < 7; d++) await prisma.branchOpeningHours.upsert({
      where: { branchId_dayOfWeek: { branchId: branch.id, dayOfWeek: d } }, update: {},
      create: { branchId: branch.id, dayOfWeek: d, opensAt: '11:00', closesAt: '23:59' } });
    const zoneName = b.slug === 'zafarwal' ? 'Zafarwal town (demo)' : 'Jassar / Narowal (demo)';
    const zone = await prisma.deliveryZone.findFirst({ where: { branchId: branch.id, name: zoneName } });
    if (!zone) await prisma.deliveryZone.create({ data: { restaurantId, branchId: branch.id,
      name: zoneName, areas: 'Demo delivery area — edit in admin', fee: b.deliveryFee,
      minOrder: b.deliveryMinOrder, estimateMinutes: 45 } });
  }
  // Only Zafarwal + Jassar/Narowal are customer branches. Deactivate any
  // other seeded/demo branches (data preserved, hidden from selector).
  await prisma.branch.updateMany({
    where: { restaurantId, OR: [{ slug: null }, { slug: { notIn: branchDefs.map((b) => b.slug) } }] },
    data: { isActive: false, isAcceptingOrders: false, isMain: false },
  });
  const catIds = new Map<string, string>();
  for (const [i, [name, description]] of CATEGORIES.entries()) {
    const slug = slugify(name);
    const cat = await prisma.menuCategory.upsert({ where: { restaurantId_slug: { restaurantId, slug } },
      update: {}, create: { restaurantId, name, slug, description, sortOrder: 10 + i } });
    catIds.set(name, cat.id);
  }
  const itemIds = new Map<string, string>();
  for (const [name, cat, price, variants, featured] of PRODUCTS) {
    const slug = slugify(name);
    const item = await prisma.menuItem.upsert({ where: { restaurantId_slug: { restaurantId, slug } },
      update: {}, create: { restaurantId, categoryId: catIds.get(cat)!, name, slug, price,
        description: `${name} — demo menu item, edit description, image and price in Admin → Menu.`,
        isFeatured: Boolean(featured), prepTimeMinutes: 25 } });
    itemIds.set(name, item.id);
    if (variants && (await prisma.menuVariant.count({ where: { menuItemId: item.id } })) === 0) {
      await prisma.menuVariant.createMany({ data: variants.map(([vName, delta], i) => ({
        menuItemId: item.id, name: vName, priceDelta: delta,
        isDefault: vName === 'Full' || vName === 'Medium', sortOrder: i })) });
    }
  }
  // Reusable add-on groups + assignments
  const groupIds = new Map<string, string>();
  for (const [name, required, min, max, options] of GROUPS) {
    let group = await prisma.addOnGroup.findFirst({ where: { restaurantId, name, isReusable: true } });
    if (!group) {
      group = await prisma.addOnGroup.create({ data: { restaurantId, isReusable: true, name,
        isRequired: required, minSelect: min, maxSelect: max,
        addOns: { create: options.map(([n, p], i) => ({ name: n, priceDelta: p, sortOrder: i })) } } });
    }
    groupIds.set(name, group.id);
  }
  const assignments: [string, string[]][] = [
    ['Extra Cheese', ['Moon Special Burger', 'Grill Special Burger', 'Moon Special Pizza', 'Chicken Tikka Pizza', 'Alfredo Chicken Pasta']],
    ['Toppings', ['Moon Special Pizza', 'Chicken Tikka Pizza', 'Moon Special Burger']],
    ['Sauces', ['Sizzling BBQ Platter', 'Special Finger Fish', 'Tawa Fish', 'Moon Special Burger']],
    ['Drinks', PRODUCTS.map((p) => p[0])],
  ];
  for (const [groupName, items] of assignments)
    for (const itemName of items)
      await prisma.addOnGroupAssignment.upsert({
        where: { groupId_menuItemId: { groupId: groupIds.get(groupName)!, menuItemId: itemIds.get(itemName)! } },
        update: {}, create: { groupId: groupIds.get(groupName)!, menuItemId: itemIds.get(itemName)! } });
  // Branch menu: everything everywhere except two branch-only proofs + price differences.
  const allCats = await prisma.menuCategory.findMany({ where: { restaurantId }, select: { id: true } });
  const allItems = await prisma.menuItem.findMany({ where: { restaurantId }, select: { id: true, name: true } });
  for (const branch of branches) {
    await prisma.branchMenuCategory.createMany({ skipDuplicates: true,
      data: allCats.map((c) => ({ branchId: branch.id, categoryId: c.id })) });
    await prisma.branchMenuItem.createMany({ skipDuplicates: true,
      data: allItems.map((i) => ({ branchId: branch.id, menuItemId: i.id })) });
  }
  const [zafarwal, jassar] = branches;
  // Tawa Fish only at Jassar; Mushroom Steak only at Zafarwal (isolation proof, editable).
  await prisma.branchMenuItem.updateMany({ where: { branchId: zafarwal.id, menuItemId: itemIds.get('Tawa Fish') },
    data: { isEnabled: false } });
  await prisma.branchMenuItem.updateMany({ where: { branchId: jassar.id, menuItemId: itemIds.get('Mushroom Steak') },
    data: { isEnabled: false } });
  // Branch price difference proof.
  await prisma.branchMenuItem.updateMany({ where: { branchId: jassar.id, menuItemId: itemIds.get('Moon Special Burger') },
    data: { priceOverride: 700, isFeatured: true } });
  await prisma.branchMenuItem.updateMany({ where: { branchId: zafarwal.id, menuItemId: itemIds.get('Moon Special Chicken Karahi') },
    data: { isFeatured: true } });
  // Assign existing tables/reservations/zones without branch to main branch.
  await prisma.diningTable.updateMany({ where: { restaurantId, branchId: null }, data: { branchId: zafarwal.id } });
  await prisma.reservation.updateMany({ where: { restaurantId, branchId: null }, data: { branchId: zafarwal.id } });
  console.log('Branch ordering demo branches + menu seeded.');
}
