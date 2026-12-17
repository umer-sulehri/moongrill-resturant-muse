import Link from 'next/link';
import MenuItemCard from '@/components/site/MenuItemCard';
import { getMenu, getRestaurant } from '@/server/cms';

export const metadata = { title: 'Menu — Moon Grill', description: 'Browse the Moon Grill menu: BBQ, biryani, mains, desserts and drinks.' };

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q, category } = await searchParams;
  const [restaurant, { categories, items }] = await Promise.all([
    getRestaurant(), getMenu({ search: q, categorySlug: category }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  const chip = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm uppercase tracking-wider transition ${active ? 'border-gold bg-gold font-semibold text-black' : 'border-white/20 hover:border-gold hover:text-gold'}`;
  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-gold">Special Selection</p>
        <h1 className="font-display mt-3 text-5xl">Our Menu</h1>
        <p className="mx-auto mt-4 max-w-xl text-quick-silver">Charcoal grill, dum biryani and family favourites — prices in {currency}. Online ordering arrives in a later phase; call us to order today.</p>
      </div>

      <form method="get" className="mx-auto mt-10 flex max-w-xl overflow-hidden rounded-sm border border-white/15 focus-within:border-gold" role="search">
        {category && <input type="hidden" name="category" value={category} />}
        <label className="sr-only" htmlFor="menu-search">Search dishes</label>
        <input id="menu-search" name="q" defaultValue={q ?? ''} placeholder="Search dishes…"
          className="w-full bg-eerie-1 px-4 py-3 outline-none placeholder:text-quick-silver" />
        <button className="shrink-0 bg-gold px-5 text-sm font-semibold uppercase tracking-wider text-black">Search</button>
      </form>

      <nav className="mt-8 flex flex-wrap justify-center gap-3" aria-label="Menu categories">
        <Link href={q ? `/menu?q=${encodeURIComponent(q)}` : '/menu'} className={chip(!category)}>All</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/menu?category=${c.slug}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={chip(category === c.slug)}>{c.name}</Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="font-display text-3xl">No dishes found</p>
          <p className="mt-2 text-quick-silver">Try a different search or category.</p>
          <Link href="/menu" className="mt-6 inline-block rounded-sm border border-gold px-6 py-2.5 text-sm uppercase tracking-widest text-gold hover:bg-gold hover:text-black transition">Clear filters</Link>
        </div>
      ) : (
        <>
          <p className="mt-10 text-center text-sm text-quick-silver">{items.length} dish{items.length === 1 ? '' : 'es'}{category ? ` in ${categories.find((c) => c.slug === category)?.name ?? category}` : ''}{q ? ` matching “${q}”` : ''}</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => <MenuItemCard key={item.id} item={item} currency={currency} />)}
          </div>
        </>
      )}
    </div>
  );
}
