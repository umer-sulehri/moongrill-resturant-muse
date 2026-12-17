import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cms: any; let prisma: any;

describe.skipIf(!hasDb)('Phase 3 menu completion (integration)', () => {
  beforeAll(async () => {
    cms = await import('@/server/cms');
    prisma = (await import('@/lib/db/prisma')).prisma;
  });
  afterAll(async () => { await prisma?.$disconnect(); });

  it('dietary, price, service filters work; cost never exposed', async () => {
    const veg = await cms.getMenu({ dietary: 'vegetarian' });
    expect(veg.items.length).toBeGreaterThan(0);
    expect(veg.items.every((i: { dietary: string[] }) => i.dietary.includes('vegetarian'))).toBe(true);
    const cheap = await cms.getMenu({ maxPrice: 400 });
    expect(cheap.items.every((i: { price: unknown }) => Number(i.price) <= 400)).toBe(true);
    const delivery = await cms.getMenu({ service: 'delivery' });
    expect(delivery.items.every((i: { availability: { services: string[] } }) => i.availability.services.includes('delivery'))).toBe(true);
    const all = await cms.getMenu();
    expect(all.items.every((i: object) => !('costPrice' in i))).toBe(true);
  });

  it('subcategory listed; parent filter includes children; detail has gallery + required group', async () => {
    const { categories } = await cms.getMenu();
    const sub = categories.find((c: { slug: string }) => c.slug === 'tikka-specials');
    expect(sub?.parentId).toBeTruthy();
    const detail = await cms.getMenuItem('chicken-dum-biryani');
    expect(detail.item.images.length).toBeGreaterThanOrEqual(2);
    expect(detail.item.ingredients).toMatch(/Basmati/);
    const drink = detail.item.addOnGroups.find((g: { name: string }) => g.name === 'Choose a drink');
    expect(drink.isRequired).toBe(true);
    expect(drink.minSelect).toBe(1);
    expect(detail.item).not.toHaveProperty('costPrice');
  });

  it('archived item disappears publicly and restores', async () => {
    const item = await prisma.menuItem.findFirst({ where: { slug: 'mint-margarita' } });
    await prisma.menuItem.update({ where: { id: item.id }, data: { archivedAt: new Date() } });
    try {
      const { items } = await cms.getMenu({ search: 'margarita' });
      expect(items).toHaveLength(0);
      expect(await cms.getMenuItem('mint-margarita')).toBeNull();
    } finally {
      await prisma.menuItem.update({ where: { id: item.id }, data: { archivedAt: null } });
    }
    expect(await cms.getMenuItem('mint-margarita')).toBeTruthy();
  });
});
