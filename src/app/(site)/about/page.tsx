import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { getSiteData } from '@/server/cms';

export const metadata = { title: 'About — Moon Grill', description: 'The Moon Grill story: charcoal grill, fresh ingredients and family dining.' };

export default async function AboutPage() {
  const data = await getSiteData();
  if (!data) return null;
  const about = data.sections.find((x) => x.type === 'ABOUT');
  const strengths = data.sections.find((x) => x.type === 'STRENGTHS');
  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-gold">{about?.subheading ?? 'Our Story'}</p>
        <h1 className="font-display mt-3 text-5xl">{about?.heading ?? `About ${data.settings.name}`}</h1>
      </div>
      <div className="mt-14 grid items-center gap-12 lg:grid-cols-2">
        {about?.imagePath && (
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
            <Image src={about.imagePath} alt={about.heading} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
          </div>
        )}
        <div>
          <p className="leading-relaxed text-quick-silver">{about?.body ?? data.settings.footerText ?? 'Welcome to Moon Grill.'}</p>
          <div className="mt-8 grid grid-cols-3 gap-4 text-center">
            <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-5">
              <p className="font-display text-3xl text-gold">{data.categories.length}</p><p className="mt-1 text-xs uppercase tracking-widest text-quick-silver">Menu categories</p>
            </div>
            <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-5">
              <p className="font-display text-3xl text-gold">{data.featuredItems.length}</p><p className="mt-1 text-xs uppercase tracking-widest text-quick-silver">Featured dishes</p>
            </div>
            <div className="rounded-3xl border border-orange-100 bg-eerie-1 p-5">
              <p className="font-display text-3xl text-gold">{data.testimonials.length}</p><p className="mt-1 text-xs uppercase tracking-widest text-quick-silver">Guest reviews</p>
            </div>
          </div>
          <Link href="/menu" className="mt-8 inline-block rounded-full bg-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark transition">Explore the Menu</Link>
        </div>
      </div>

      {strengths && (
        <section className="mt-20" aria-label="Our strengths">
          <h2 className="font-display text-center text-4xl">{strengths.heading}</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {(strengths.body ?? '').split('|').map((x) => x.trim()).filter(Boolean).map((x) => (
              <div key={x} className="rounded-3xl border border-orange-100 bg-eerie-1 p-7 text-center">
                <p aria-hidden className="font-display text-3xl text-gold">◆</p>
                <h3 className="font-display mt-3 text-xl">{x}</h3>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.gallery.length > 0 && (
        <section className="mt-20" aria-label="Gallery">
          <h2 className="font-display text-center text-4xl">Gallery</h2>
          <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-3">
            {data.gallery.map((g) => (
              <figure key={g.id} className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-orange-100">
                <Image src={g.imagePath} alt={g.caption ?? 'Moon Grill gallery image'} fill sizes="(min-width:1024px) 33vw, 50vw" className="object-cover" />
                {g.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-2 text-sm">{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
