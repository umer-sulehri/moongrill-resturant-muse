import Link from 'next/link';
import MenuItemCard from '@/components/site/MenuItemCard';
import type { ServiceType } from '@/lib/menu';
import { getMenu, getRestaurant } from '@/server/cms';
import { selectedBranchCookie } from '@/server/branch-cookie';

export const metadata = { title: 'Menu — Moon Grill', description: 'Browse the Moon Grill menu: BBQ, biryani, mains, desserts and drinks.' };

export default async function MenuPage({ searchParams }: {
  searchParams: Promise<{ q?: string; category?: string; dietary?: string; maxPrice?: string; available?: string; service?: string }>;
}) {
  const sp = await searchParams;
  const service = (['dine-in', 'pickup', 'delivery'] as const).includes(sp.service as ServiceType) ? sp.service as ServiceType : undefined;
  const maxPrice = sp.maxPrice && Number(sp.maxPrice) > 0 ? Number(sp.maxPrice) : undefined;
  const branchId = await selectedBranchCookie();
  const [restaurant, { categories, items, promotions, branch }] = await Promise.all([
    getRestaurant(),
    getMenu({ search: sp.q, categorySlug: sp.category, dietary: sp.dietary, maxPrice, availableOnly: sp.available === '1', service, branchId }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  const dietaryOptions = [...new Set(items.flatMap((i) => i.dietary))].sort();
  const parents = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const chip = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm uppercase tracking-wider transition ${active ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold hover:text-gold'}`;
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: sp.q, category: sp.category, dietary: sp.dietary, maxPrice: sp.maxPrice, available: sp.available, service: sp.service, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString(); return s ? `/menu?${s}` : '/menu';
  };
  const inputCls = 'rounded-full border border-orange-100 bg-eerie-1 px-3 py-2.5 text-sm outline-none focus:border-gold';
  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-gold">Special Selection</p>
        <h1 className="font-display mt-3 text-5xl">Our Menu</h1>
        <p className="mx-auto mt-4 max-w-xl text-quick-silver">{branch ? `Showing the ${branch.name} menu — prices in ${currency}.` : `Charcoal grill, dum biryani and family favourites — prices in ${currency}. Choose your branch for exact menu and prices.`}</p>
      </div>

      <form method="get" className="mx-auto mt-10 flex max-w-3xl flex-wrap items-end justify-center gap-3" role="search">
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <label className="min-w-52 flex-1 text-left text-xs uppercase tracking-widest text-quick-silver">Search
          <input name="q" defaultValue={sp.q ?? ''} placeholder="Search dishes…" className={`${inputCls} mt-1 w-full`} />
        </label>
        <label className="text-left text-xs uppercase tracking-widest text-quick-silver">Dietary
          <select name="dietary" defaultValue={sp.dietary ?? ''} className={`${inputCls} mt-1 block`}>
            <option value="">All</option>
            {dietaryOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            {sp.dietary && !dietaryOptions.includes(sp.dietary) && <option value={sp.dietary}>{sp.dietary}</option>}
          </select>
        </label>
        <label className="text-left text-xs uppercase tracking-widest text-quick-silver">Service
          <select name="service" defaultValue={sp.service ?? ''} className={`${inputCls} mt-1 block`}>
            <option value="">All services</option><option value="dine-in">Dine-in</option>
            <option value="pickup">Pickup</option><option value="delivery">Delivery</option>
          </select>
        </label>
        <label className="text-left text-xs uppercase tracking-widest text-quick-silver">Max price ({currency})
          <input name="maxPrice" type="number" min={1} defaultValue={sp.maxPrice ?? ''} placeholder="Any" className={`${inputCls} mt-1 block w-32`} />
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-quick-silver">
          <input type="checkbox" name="available" value="1" defaultChecked={sp.available === '1'} className="accent-[hsl(38,61%,73%)]" />
          Available now
        </label>
        <button className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-white">Filter</button>
      </form>

      <nav className="mt-8 flex flex-wrap justify-center gap-3" aria-label="Menu categories">
        <Link href={qs({ category: undefined })} className={chip(!sp.category)}>All</Link>
        {parents.map((c) => <Link key={c.id} href={qs({ category: c.slug })} className={chip(sp.category === c.slug)}>{c.name}</Link>)}
      </nav>
      {parents.some((p) => childrenOf(p.id).length > 0) && (
        <nav className="mt-3 flex flex-wrap justify-center gap-2" aria-label="Menu subcategories">
          {parents.flatMap((p) => childrenOf(p.id).map((c) => (
            <Link key={c.id} href={qs({ category: c.slug })} className={`${chip(sp.category === c.slug)} !px-3 !py-1 !text-xs`}>{p.name} · {c.name}</Link>
          )))}
        </nav>
      )}

      {items.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="font-display text-3xl">No dishes found</p>
          <p className="mt-2 text-quick-silver">Try a different search or filter.</p>
          <Link href="/menu" className="mt-6 inline-block rounded-full border border-gold px-6 py-2.5 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-white transition">Clear filters</Link>
        </div>
      ) : (
        <>
          <p className="mt-10 text-center text-sm text-quick-silver">{items.length} dish{items.length === 1 ? '' : 'es'}
            {sp.category ? ` in ${categories.find((c) => c.slug === sp.category)?.name ?? sp.category}` : ''}
            {sp.q ? ` matching “${sp.q}”` : ''}{service ? ` · ${service} prices` : ''}</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => <MenuItemCard key={item.id} item={item} currency={currency} promotions={promotions} service={service} />)}
          </div>
        </>
      )}
    </div>
  );
}
