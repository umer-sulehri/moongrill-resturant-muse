import Image from 'next/image';
import { formatPrice } from '@/lib/format';

export type MenuCardItem = {
  id: string; name: string; description: string | null; imagePath: string | null;
  price: unknown; compareAtPrice: unknown; isAvailable: boolean; isFeatured: boolean;
  isPopular: boolean; isNew: boolean; dietary: string[]; allergens: string[];
  prepTimeMinutes: number | null; dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean;
  category: { name: string };
  variants: { id: string; name: string; priceDelta: unknown }[];
  addOnGroups: { id: string; name: string; isRequired: boolean; addOns: { id: string; name: string; priceDelta: unknown }[] }[];
};

export default function MenuItemCard({ item, currency }: { item: MenuCardItem; currency: string }) {
  const services = [
    item.dineInEnabled && 'Dine-in', item.pickupEnabled && 'Pickup', item.deliveryEnabled && 'Delivery',
  ].filter(Boolean) as string[];
  return (
    <article className={`overflow-hidden rounded-md border border-white/10 bg-eerie-1 ${item.isAvailable ? '' : 'opacity-70'}`}>
      <div className="relative aspect-[4/3]">
        {item.imagePath
          ? <Image src={item.imagePath} alt={item.name} fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover" />
          : <div className="flex h-full items-center justify-center bg-eerie-2 text-quick-silver">No image</div>}
        <div className="absolute left-3 top-3 flex gap-2 text-[11px] font-semibold uppercase tracking-wider">
          {item.isPopular && <span className="rounded-sm bg-gold px-2 py-1 text-black">Popular</span>}
          {item.isNew && <span className="rounded-sm bg-white px-2 py-1 text-black">New</span>}
          {!item.isAvailable && <span className="rounded-sm bg-red-900 px-2 py-1 text-white">Sold out</span>}
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl leading-snug">{item.name}</h3>
          <p className="shrink-0 text-right">
            <span className="font-semibold text-gold">{formatPrice(item.price, currency)}</span>
            {item.compareAtPrice != null && Number(item.compareAtPrice) > Number(item.price) && (
              <span className="block text-xs text-quick-silver line-through">{formatPrice(item.compareAtPrice, currency)}</span>
            )}
          </p>
        </div>
        <p className="mt-1 text-xs uppercase tracking-widest text-quick-silver">{item.category.name}</p>
        {item.description && <p className="mt-2 text-sm text-quick-silver">{item.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] uppercase tracking-wider text-quick-silver">
          {item.prepTimeMinutes != null && <span className="rounded-full border border-white/15 px-2 py-0.5">~{item.prepTimeMinutes} min</span>}
          {item.dietary.map((d) => <span key={d} className="rounded-full border border-gold/40 px-2 py-0.5 text-gold">{d}</span>)}
          {services.map((s) => <span key={s} className="rounded-full border border-white/15 px-2 py-0.5">{s}</span>)}
        </div>
        {item.allergens.length > 0 && <p className="mt-2 text-xs text-quick-silver">Allergens: {item.allergens.join(', ')}</p>}
        {item.variants.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-sm">
            {item.variants.map((v) => (
              <li key={v.id} className="flex justify-between text-quick-silver">
                <span>{v.name}</span>
                <span>{Number(v.priceDelta) ? `+ ${formatPrice(v.priceDelta, currency)}` : formatPrice(item.price, currency)}</span>
              </li>
            ))}
          </ul>
        )}
        {item.addOnGroups.map((g) => (
          <div key={g.id} className="mt-3 border-t border-white/10 pt-3 text-sm">
            <p className="text-xs uppercase tracking-widest text-gold">{g.name}{g.isRequired ? ' (required)' : ''}</p>
            <ul className="mt-1 space-y-1">
              {g.addOns.map((a) => (
                <li key={a.id} className="flex justify-between text-quick-silver">
                  <span>{a.name}</span><span>+ {formatPrice(a.priceDelta, currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </article>
  );
}
