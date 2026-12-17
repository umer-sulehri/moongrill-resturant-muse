import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DishSelector from '@/components/site/DishSelector';
import FavouriteButton from '@/components/site/FavouriteButton';
import { formatPrice } from '@/lib/format';
import { activePromotion, discountedPrice } from '@/lib/menu';
import { getMenuItem } from '@/server/cms';
import { selectedBranchCookie } from '@/server/branch-cookie';

export default async function DishPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getMenuItem(slug, await selectedBranchCookie());
  if (!data) notFound();
  const { item, promotions, currency, branch } = data;
  const promo = activePromotion(promotions, item.id, new Date(), { categoryId: item.categoryId, branchId: branch?.id ?? null });
  const base = discountedPrice(Number(item.price), promo);
  const gallery = item.images.length ? item.images : item.imagePath ? [{ id: 'primary', imagePath: item.imagePath, altText: item.name }] : [];
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link href="/menu" className="text-sm uppercase tracking-widest text-gold hover:underline">← Back to menu</Link>
      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
            {gallery[0]
              ? <Image src={gallery[0].imagePath} alt={gallery[0].altText ?? item.name} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" priority />
              : <div className="flex h-full items-center justify-center bg-eerie-2 text-quick-silver">No image</div>}
          </div>
          {gallery.length > 1 && (
            <div className="mt-4 grid grid-cols-4 gap-3">
              {gallery.map((g: { id: string; imagePath: string; altText: string | null }) => (
                <div key={g.id} className="relative aspect-square overflow-hidden rounded-full border border-orange-100">
                  <Image src={g.imagePath} alt={g.altText ?? item.name} fill sizes="25vw" className="object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.4em] text-gold">{item.category.name}{branch ? ` · ${branch.name}` : ''}</p>
          <h1 className="font-display mt-3 text-5xl">{item.name}</h1>
          <div className="mt-4"><FavouriteButton menuItemId={item.id} /></div>
          <p className="mt-4 flex items-baseline gap-3">
            <span className="font-display text-3xl text-gold">{formatPrice(base, currency)}</span>
            {promo && <span className="text-quick-silver line-through">{formatPrice(item.price, currency)}</span>}
            {promo && <span className="rounded-full bg-gold px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">{promo.name}</span>}
          </p>
          <div className="mt-3 space-y-1 text-sm text-quick-silver">
            {item.dineInPrice != null && <p>Dine-in: {formatPrice(item.dineInPrice, currency)}</p>}
            {item.pickupPrice != null && <p>Pickup: {formatPrice(item.pickupPrice, currency)}</p>}
            {item.deliveryPrice != null && <p>Delivery: {formatPrice(item.deliveryPrice, currency)}</p>}
          </div>
          {item.description && <p className="mt-5 text-quick-silver">{item.description}</p>}
          <dl className="mt-6 space-y-2 text-sm">
            {item.ingredients && <div><dt className="inline text-gold">Ingredients: </dt><dd className="inline text-quick-silver">{item.ingredients}</dd></div>}
            {item.allergens.length > 0 && <div><dt className="inline text-gold">Allergens: </dt><dd className="inline text-quick-silver">{item.allergens.join(', ')}</dd></div>}
            {item.dietary.length > 0 && <div><dt className="inline text-gold">Dietary: </dt><dd className="inline text-quick-silver">{item.dietary.join(', ')}</dd></div>}
            {item.prepTimeMinutes != null && <div><dt className="inline text-gold">Preparation: </dt><dd className="inline text-quick-silver">~{item.prepTimeMinutes} minutes</dd></div>}
            <div><dt className="inline text-gold">Available for: </dt><dd className="inline text-quick-silver">{item.availability.services.join(', ') || '—'}</dd></div>
          </dl>
          <DishSelector menuItemId={item.id} dishName={item.name} imagePath={item.imagePath}
            basePrice={base} currency={currency}
            variants={item.variants.map((v: { id: string; name: string; priceDelta: unknown; isDefault: boolean }) => ({ id: v.id, name: v.name, priceDelta: Number(v.priceDelta), isDefault: v.isDefault }))}
            groups={item.addOnGroups.map((g: { id: string; name: string; minSelect: number; maxSelect: number; isRequired: boolean; addOns: { id: string; name: string; priceDelta: unknown }[] }) => ({ id: g.id, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, isRequired: g.isRequired,
              addOns: g.addOns.map((a) => ({ id: a.id, name: a.name, priceDelta: Number(a.priceDelta) })) }))}
            available={item.availability.available} reason={item.availability.reason}
          />
        </div>
      </div>
    </div>
  );
}
