import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { formatPrice } from '@/lib/format';
import { activePromotion, discountedPrice, itemAvailability, servicePrice, type PromotionLike, type ServiceType } from '@/lib/menu';
import FavouriteButton from './FavouriteButton';

export type MenuCardItem = {
  id: string; categoryId?: string; name: string; slug?: string; description: string | null; imagePath: string | null;
  price: unknown; compareAtPrice: unknown; dineInPrice?: unknown; pickupPrice?: unknown; deliveryPrice?: unknown;
  ingredients?: string | null; isAvailable: boolean; isActive?: boolean; isFeatured: boolean;
  isPopular: boolean; isNew: boolean; dietary: string[]; allergens: string[];
  prepTimeMinutes: number | null; dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean;
  availableDays?: number[]; availableFrom?: string | null; availableTo?: string | null;
  soldOutUntil?: Date | string | null; archivedAt?: Date | string | null;
  availability?: { available: boolean; reason: string | null; services: ServiceType[] };
  category: { name: string; isActive?: boolean; showOnWebsite?: boolean; archivedAt?: Date | string | null;
    dineInEnabled?: boolean; pickupEnabled?: boolean; deliveryEnabled?: boolean };
  variants: { id: string; name: string; priceDelta: unknown }[];
  addOnGroups: { id: string; name: string; isRequired: boolean; minSelect?: number; maxSelect?: number;
    addOns: { id: string; name: string; priceDelta: unknown }[] }[];
};

export default function MenuItemCard({ item, currency, promotions = [], service }: {
  item: MenuCardItem; currency: string; promotions?: (PromotionLike & { name: string })[]; service?: ServiceType;
}) {
  const availability = item.availability ?? itemAvailability({
    price: item.price, dineInPrice: item.dineInPrice, pickupPrice: item.pickupPrice, deliveryPrice: item.deliveryPrice,
    isAvailable: item.isAvailable, isActive: item.isActive ?? true, archivedAt: item.archivedAt ?? null,
    dineInEnabled: item.dineInEnabled, pickupEnabled: item.pickupEnabled, deliveryEnabled: item.deliveryEnabled,
    availableDays: item.availableDays, availableFrom: item.availableFrom, availableTo: item.availableTo,
    soldOutUntil: item.soldOutUntil,
    category: { isActive: item.category.isActive ?? true, showOnWebsite: item.category.showOnWebsite ?? true,
      archivedAt: item.category.archivedAt ?? null, dineInEnabled: item.category.dineInEnabled ?? true,
      pickupEnabled: item.category.pickupEnabled ?? true, deliveryEnabled: item.category.deliveryEnabled ?? true },
  }, new Date(), service);
  const base = servicePrice(item, service);
  const promo = activePromotion(promotions, item.id, new Date(), { categoryId: item.categoryId,
    service: service === 'dine-in' ? 'DINE_IN' : service === 'pickup' ? 'PICKUP' : service === 'delivery' ? 'DELIVERY' : undefined });
  const final = discountedPrice(base, promo);
  const href = item.slug ? `/menu/${item.slug}` : undefined;
  return (
    <article className={`group overflow-hidden rounded-[1.75rem] border border-orange-100 bg-white shadow-[0_10px_35px_rgba(67,20,7,0.08)] transition hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(194,65,12,0.16)] ${availability.available ? '' : 'opacity-75'}`}>
      <div className="relative aspect-[4/3]">
        {item.imagePath
          ? <Image src={item.imagePath} alt={item.name} fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover" />
          : <div className="flex h-full items-center justify-center bg-eerie-2 text-quick-silver">No image</div>}
        <div className="absolute left-3 top-3 flex gap-2 text-[11px] font-semibold uppercase tracking-wider">
          {item.isPopular && <span className="rounded-full bg-gold px-2 py-1 text-white">Popular</span>}
          {item.isNew && <span className="rounded-full bg-white px-2 py-1 text-black">New</span>}
          {!availability.available && <span className="rounded-full bg-red-600 px-2 py-1 text-white">Unavailable</span>}
          {promo && <span className="rounded-full bg-gold px-2 py-1 text-white">{promo.name}</span>}
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl leading-snug">
            {href ? <Link href={href} className="hover:text-gold">{item.name}</Link> : item.name}
          </h3>
          <p className="shrink-0 text-right">
            <span className="font-semibold text-gold">{formatPrice(final, currency)}</span>
            {(promo || (item.compareAtPrice != null && Number(item.compareAtPrice) > base)) && (
              <span className="block text-xs text-quick-silver line-through">
                {formatPrice(promo ? base : item.compareAtPrice, currency)}</span>
            )}
            {service && <span className="block text-[11px] uppercase tracking-wider text-quick-silver">{service} price</span>}
          </p>
        </div>
        <p className="mt-1 text-xs uppercase tracking-widest text-quick-silver">{item.category.name}</p>
        {item.description && <p className="mt-2 text-sm text-quick-silver">{item.description}</p>}
        {item.ingredients && <p className="mt-2 text-xs text-quick-silver"><span className="text-gold">Ingredients:</span> {item.ingredients}</p>}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] uppercase tracking-wider text-quick-silver">
          {item.prepTimeMinutes != null && <span className="rounded-full border border-orange-100 px-2 py-0.5">~{item.prepTimeMinutes} min</span>}
          {item.dietary.map((d) => <span key={d} className="rounded-full border border-gold/40 px-2 py-0.5 text-gold">{d}</span>)}
          {availability.services.map((s) => <span key={s} className="rounded-full border border-orange-100 px-2 py-0.5">{s}</span>)}
        </div>
        {item.allergens.length > 0 && <p className="mt-2 text-xs text-quick-silver">Allergens: {item.allergens.join(', ')}</p>}
        {!availability.available && availability.reason && (
          <p className="mt-3 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{availability.reason}</p>
        )}
        {item.variants.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-orange-100 pt-3 text-sm">
            {item.variants.map((v) => (
              <li key={v.id} className="flex justify-between text-quick-silver">
                <span>{v.name}</span>
                <span>{Number(v.priceDelta) ? `+ ${formatPrice(v.priceDelta, currency)}` : formatPrice(base, currency)}</span>
              </li>
            ))}
          </ul>
        )}
        {item.addOnGroups.map((g) => (
          <div key={g.id} className="mt-3 border-t border-orange-100 pt-3 text-sm">
            <p className="text-xs uppercase tracking-widest text-gold">{g.name}
              {g.isRequired ? ' (required)' : ''}{g.maxSelect ? ` · choose up to ${g.maxSelect}` : ''}</p>
            <ul className="mt-1 space-y-1">
              {g.addOns.map((a) => (
                <li key={a.id} className="flex justify-between text-quick-silver">
                  <span>{a.name}</span><span>+ {formatPrice(a.priceDelta, currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {href && <Link href={href} className="inline-block rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-600/20 transition hover:bg-gold-dark">+ Add / Customise</Link>}
          <FavouriteButton menuItemId={item.id} />
        </div>
      </div>
    </article>
  );
}
