import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import HeroSlider from '@/components/site/HeroSlider';
import MenuItemCard from '@/components/site/MenuItemCard';
import NewsletterForm from '@/components/site/NewsletterForm';
import { formatPrice } from '@/lib/format';
import { getSiteData } from '@/server/cms';
import { selectedBranchCookie } from '@/server/branch-cookie';
import { listPromoBanners } from '@/server/promotions';
import { listPublishedFeedback } from '@/server/feedback';

function SectionHeading({ sub, title }: { sub?: string | null; title: string }) {
  return (
    <div className="text-center">
      {sub && <p className="text-xs uppercase tracking-[0.4em] text-gold">{sub}</p>}
      <h2 className="font-display mt-3 text-4xl sm:text-5xl">{title}</h2>
      <div className="mx-auto mt-4 h-px w-24 bg-gold/60" aria-hidden />
    </div>
  );
}

export default async function HomePage() {
  const data = await getSiteData(await selectedBranchCookie());
  if (!data) return null;
  const { settings: s, sections, categories, featuredItems, testimonials, gallery, events, promotions } = data;
  const about = sections.find((x) => x.type === 'ABOUT');
  const featured = sections.find((x) => x.type === 'FEATURED_DISH');
  const strengths = sections.find((x) => x.type === 'STRENGTHS');
  const reservation = sections.find((x) => x.type === 'RESERVATION_CTA');
  const custom = sections.filter((x) => x.type === 'CUSTOM');
  const featuredDish = featuredItems[0];
  const currency = data.restaurant.currency;
  const branchId = await selectedBranchCookie();
  const [banners, guestFeedback] = await Promise.all([
    listPromoBanners(data.restaurant.id, branchId).catch(() => []),
    listPublishedFeedback(data.restaurant.id, branchId).catch(() => ({ items: [], summary: { count: 0, average: 0, distribution: [0,0,0,0,0] } })),
  ]);

  return (
    <>
      <HeroSlider slides={data.heroSlides} />

      {banners.length > 0 && (
        <section aria-label="Promotions" className="bg-gold text-white">
          <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:grid-cols-2">
            {banners.map((b) => (
              <div key={b.id} className="flex items-center gap-4">
                {b.bannerImagePath && <Image src={b.bannerImagePath} alt="" width={96} height={64}
                  className="h-16 w-24 rounded-full object-cover" />}
                <div>
                  <p className="font-display text-2xl">{b.bannerTitle ?? b.name}</p>
                  {b.bannerText && <p className="text-sm">{b.bannerText}</p>}
                  {b.code && <p className="mt-1 text-xs font-semibold uppercase tracking-widest">Code: {b.code}</p>}
                </div>
              </div>))}
          </div>
        </section>
      )}

      {promotions.length > 0 && (
        <section className="border-y border-gold/30 bg-eerie-1" aria-label="Current offers">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 py-4 text-center text-sm">
            {promotions.map((p) => (
              <p key={p.id}><span className="font-semibold text-gold">{p.name}</span>
                {p.description ? <span className="text-quick-silver"> — {p.description}</span> : null}
                {p.code ? <span className="ml-2 rounded-full border border-gold/50 px-2 py-0.5 text-xs tracking-widest text-gold">{p.code}</span> : null}
              </p>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 py-20" aria-label="Food categories">
        <SectionHeading sub="Flavours for Royalty" title="We offer top notches" />
        {categories.length === 0 ? <p className="mt-10 text-center text-quick-silver">Menu categories coming soon.</p> : (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {categories.map((c) => (
              <Link key={c.id} href={`/menu?category=${c.slug}`} className="group overflow-hidden rounded-3xl border border-orange-100 bg-eerie-1 hover:border-gold/50 transition">
                <div className="relative aspect-[4/3]">
                  {c.imagePath
                    ? <Image src={c.imagePath} alt={c.name} fill sizes="(min-width:1280px) 20vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    : <div className="h-full bg-eerie-2" />}
                </div>
                <div className="p-5 text-center">
                  <h3 className="font-display text-xl">{c.name}</h3>
                  {c.description && <p className="mt-1 line-clamp-2 text-sm text-quick-silver">{c.description}</p>}
                  <p className="mt-2 text-xs uppercase tracking-widest text-gold">{c._count.items} dishes · View menu</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {about && (
        <section className="bg-smoky-2 py-20" aria-label="About us">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 lg:grid-cols-2">
            <div className="text-center lg:text-left">
              {about.subheading && <p className="text-xs uppercase tracking-[0.4em] text-gold">{about.subheading}</p>}
              <h2 className="font-display mt-3 text-4xl sm:text-5xl">{about.heading}</h2>
              {about.body && <p className="mt-5 leading-relaxed text-quick-silver">{about.body}</p>}
              {s.phone && <p className="mt-6 text-sm text-quick-silver">Book through call <a className="font-semibold text-gold" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></p>}
              {about.ctaLabel && about.ctaHref && (
                <Link href={about.ctaHref} className="mt-8 inline-block rounded-full border border-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-gold hover:bg-gold hover:text-white transition">{about.ctaLabel}</Link>
              )}
            </div>
            {about.imagePath && (
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
                <Image src={about.imagePath} alt={about.heading} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
              </div>
            )}
          </div>
        </section>
      )}

      {featured && (
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 lg:grid-cols-2" aria-label="Featured dish">
          {(featured.imagePath || featuredDish?.imagePath) && (
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
              <Image src={featured.imagePath ?? featuredDish!.imagePath!} alt={featured.heading} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
            </div>
          )}
          <div className="text-center lg:text-left">
            {featured.subheading && <p className="text-xs uppercase tracking-[0.4em] text-gold">{featured.subheading}</p>}
            <h2 className="font-display mt-3 text-4xl sm:text-5xl">{featured.heading}</h2>
            {featured.body && <p className="mt-5 leading-relaxed text-quick-silver">{featured.body}</p>}
            {featuredDish && (
              <p className="mt-6">
                {featuredDish.compareAtPrice != null && Number(featuredDish.compareAtPrice) > Number(featuredDish.price) && (
                  <span className="mr-3 text-quick-silver line-through">{formatPrice(featuredDish.compareAtPrice, currency)}</span>
                )}
                <span className="font-display text-3xl text-gold">{formatPrice(featuredDish.price, currency)}</span>
                <span className="ml-3 text-sm text-quick-silver">{featuredDish.name}</span>
              </p>
            )}
            {featured.ctaLabel && featured.ctaHref && (
              <Link href={featured.ctaHref} className="mt-8 inline-block rounded-full bg-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark transition">{featured.ctaLabel}</Link>
            )}
          </div>
        </section>
      )}

      <section className="bg-smoky-2 py-20" aria-label="Menu preview">
        <div className="mx-auto max-w-7xl px-4">
          <SectionHeading sub="Special Selection" title="Delicious menu" />
          {featuredItems.length === 0 ? <p className="mt-10 text-center text-quick-silver">Featured dishes coming soon — see the full menu.</p> : (
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredItems.slice(0, 4).map((item) => <MenuItemCard key={item.id} item={item} currency={currency} />)}
            </div>
          )}
          <div className="mt-10 text-center">
            <Link href="/menu" className="inline-block rounded-full border border-gold px-8 py-3 text-sm font-semibold uppercase tracking-widest text-gold hover:bg-gold hover:text-white transition">View Full Menu</Link>
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20" aria-label="Testimonials">
          <SectionHeading sub="Guest Reviews" title="What our guests say" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.id} className="rounded-3xl border border-orange-100 bg-eerie-1 p-7 text-center">
                <p aria-label={`Rated ${t.rating} of 5`} className="tracking-[0.3em] text-gold">{'★'.repeat(Math.min(5, Math.max(0, t.rating)))}{'☆'.repeat(5 - Math.min(5, Math.max(0, t.rating)))}</p>
                <blockquote className="font-display mt-4 text-xl leading-relaxed">“{t.quote}”</blockquote>
                <figcaption className="mt-5 text-sm">
                  <span className="font-semibold">{t.name}</span>
                  {t.role && <span className="block text-quick-silver">{t.role}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {guestFeedback.items.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20" aria-label="Guest feedback">
          <SectionHeading sub={`Rated ${guestFeedback.summary.average} of 5 from ${guestFeedback.summary.count} reviews`}
            title="Recent guest feedback" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {guestFeedback.items.slice(0, 6).map((f) => (
              <figure key={f.id} className="rounded-3xl border border-orange-100 bg-eerie-1 p-7">
                <p aria-label={`Rated ${f.rating} of 5`} className="tracking-[0.3em] text-gold">
                  {'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</p>
                {f.title && <p className="font-display mt-3 text-xl">{f.title}</p>}
                <blockquote className="mt-2 leading-relaxed text-quick-silver">“{f.body}”</blockquote>
                <figcaption className="mt-4 text-sm font-semibold">{f.displayName}</figcaption>
                {f.adminResponse && <p className="mt-3 border-t border-orange-100 pt-3 text-sm text-quick-silver">
                  <span className="text-gold">Moon Grill:</span> {f.adminResponse}</p>}
              </figure>))}
          </div>
        </section>
      )}

      {strengths && (
        <section className="bg-smoky-2 py-20" aria-label="Our strengths">
          <div className="mx-auto max-w-7xl px-4">
            <SectionHeading sub={strengths.subheading} title={strengths.heading} />
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {(strengths.body ?? '').split('|').map((x) => x.trim()).filter(Boolean).map((x) => (
                <div key={x} className="rounded-3xl border border-orange-100 bg-eerie-1 p-7 text-center hover:border-gold/50 transition">
                  <p aria-hidden className="font-display text-3xl text-gold">◆</p>
                  <h3 className="font-display mt-3 text-xl">{x}</h3>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {custom.map((sec) => (
        <section key={sec.id} className="mx-auto max-w-4xl px-4 py-16 text-center" aria-label={sec.heading}>
          <SectionHeading sub={sec.subheading} title={sec.heading} />
          {sec.body && <p className="mt-5 leading-relaxed text-quick-silver">{sec.body}</p>}
          {sec.ctaLabel && sec.ctaHref && <Link href={sec.ctaHref} className="mt-7 inline-block rounded-full bg-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-white">{sec.ctaLabel}</Link>}
        </section>
      ))}

      {gallery.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20" aria-label="Gallery">
          <SectionHeading sub="Gallery" title="Moments at Moon Grill" />
          <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-3">
            {gallery.map((g) => (
              <figure key={g.id} className="group relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
                <Image src={g.imagePath} alt={g.caption ?? 'Moon Grill gallery image'} fill sizes="(min-width:1024px) 33vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
                {g.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-2 text-sm">{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {events.length > 0 && (
        <section className="bg-smoky-2 py-20" aria-label="Events and news">
          <div className="mx-auto max-w-7xl px-4">
            <SectionHeading sub="Recent Updates" title="Upcoming events" />
            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {events.map((e) => (
                <article key={e.id} className="overflow-hidden rounded-3xl border border-orange-100 bg-eerie-1">
                  {e.imagePath && <div className="relative aspect-[16/10]"><Image src={e.imagePath} alt={e.title} fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover" /></div>}
                  <div className="p-6">
                    {e.startsAt && <p className="text-xs uppercase tracking-widest text-gold">{e.startsAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
                    <h3 className="font-display mt-2 text-2xl">{e.title}</h3>
                    {e.excerpt && <p className="mt-2 text-sm text-quick-silver">{e.excerpt}</p>}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 py-20" aria-label="Reservation and newsletter">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-gold/30 bg-eerie-1 p-10 text-center">
            <p className="text-xs uppercase tracking-[0.4em] text-gold">{reservation?.subheading ?? 'Online Reservation'}</p>
            <h2 className="font-display mt-3 text-4xl">{reservation?.heading ?? 'Book a table'}</h2>
            <p className="mx-auto mt-4 max-w-md text-quick-silver">{reservation?.body ?? 'Reserve your table with us.'}</p>
            <Link href={reservation?.ctaHref ?? '/reservation'} className="mt-7 inline-block rounded-full bg-gold px-8 py-3 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark transition">
              {reservation?.ctaLabel ?? 'Find a Table'}
            </Link>
          </div>
          <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-10 text-center">
            <p className="text-xs uppercase tracking-[0.4em] text-gold">Newsletter</p>
            <h2 className="font-display mt-3 text-4xl">Subscribe for offers</h2>
            <p className="mx-auto mt-4 max-w-md text-quick-silver">Event news and special offers, straight to your inbox.</p>
            <div className="mx-auto max-w-md text-left"><NewsletterForm /></div>
          </div>
        </div>
      </section>
    </>
  );
}
