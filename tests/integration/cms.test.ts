import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Integration test against the local dev database (seeded). Skipped when no DATABASE_URL.
function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    const text = readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* no .env.local — test will skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cms: any; let prisma: any; let restaurantId: string; let originalTagline: string | null;

describe.skipIf(!hasDb)('CMS service → public site data (integration)', () => {
  beforeAll(async () => {
    cms = await import('@/server/cms');
    prisma = (await import('@/lib/db/prisma')).prisma;
    const restaurant = await cms.getRestaurant();
    expect(restaurant, 'seed the database first (npm run db:seed)').toBeTruthy();
    restaurantId = restaurant.id;
    const settings = await prisma.siteSettings.findUnique({ where: { restaurantId } });
    originalTagline = settings?.tagline ?? null;
  });

  afterAll(async () => {
    if (cms && restaurantId) {
      const data = await cms.getSiteData();
      await cms.updateSiteSettings(restaurantId, { ...data.settings, tagline: originalTagline ?? '' });
      await prisma.newsletterSubscriber.deleteMany({ where: { email: 'vitest-cms@example.test' } });
      await prisma.contactMessage.deleteMany({ where: { email: 'vitest-cms@example.test' } });
      await prisma.$disconnect();
    }
  });

  it('settings update is reflected in the public site query', async () => {
    const marker = `Vitest tagline ${Date.now()}`;
    const before = await cms.getSiteData();
    await cms.updateSiteSettings(restaurantId, { ...before.settings, tagline: marker });
    const after = await cms.getSiteData();
    expect(after.settings.tagline).toBe(marker);
    expect(after.hours.length).toBe(7);
    expect(after.heroSlides.length).toBeGreaterThan(0);
    expect(after.categories.length).toBeGreaterThan(0);
  });

  it('newsletter + contact submissions persist', async () => {
    const sub = await cms.subscribeNewsletter({ email: 'Vitest-CMS@example.test', consent: true });
    expect(sub.email).toBe('vitest-cms@example.test');
    const msg = await cms.createContactMessage({ name: 'Vitest', email: 'vitest-cms@example.test', message: 'Integration test message.' });
    expect(msg.id).toBeTruthy();
  });

  it('menu search + category filter return seeded dishes with variants', async () => {
    const all = await cms.getMenu();
    expect(all.items.length).toBeGreaterThan(5);
    const biryani = await cms.getMenu({ search: 'biryani' });
    expect(biryani.items.some((i: { slug: string }) => i.slug === 'chicken-dum-biryani')).toBe(true);
    const dish = biryani.items.find((i: { slug: string }) => i.slug === 'chicken-dum-biryani');
    expect(dish.variants.length).toBeGreaterThan(0);
    expect(dish.addOnGroups.length).toBeGreaterThan(0);
    const bbq = await cms.getMenu({ categorySlug: 'bbq-grill' });
    expect(bbq.items.every((i: { category: { slug: string } }) => i.category.slug === 'bbq-grill')).toBe(true);
  });
});
