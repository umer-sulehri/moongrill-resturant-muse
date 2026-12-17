import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { DAY_NAMES, formatTime } from '@/lib/format';
import type { SiteData } from '@/server/cms';
import MobileNav from './MobileNav';
import NewsletterForm from './NewsletterForm';
import CartLink from './CartLink';
import BranchSelector, { type PublicBranch } from './BranchSelector';

const NAV = [
  { label: 'Home', href: '/' }, { label: 'Menu', href: '/menu' },
  { label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' },
];

export function todayHours(data: SiteData): string {
  const today = data.hours.find((h) => h.dayOfWeek === new Date().getDay());
  if (!today) return 'Opening hours in footer';
  return today.isClosed ? 'Closed today' : `Open today ${formatTime(today.opensAt)} – ${formatTime(today.closesAt)}`;
}

export function SiteHeader({ data, branches = [] }: { data: SiteData; branches?: PublicBranch[] }) {
  const s = data.settings;
  return (
    <header className="sticky top-0 z-40">
      <div className="bg-smoky-2 border-b border-white/10 text-xs text-quick-silver">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-2 sm:justify-between">
          <span>{s.address ?? 'Address coming soon'}{s.city ? `, ${s.city}` : ''}</span>
          <span className="hidden md:inline">{todayHours(data)}</span>
          <span className="flex gap-4">
            {s.phone && <a className="hover:text-gold" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a>}
            {s.email && <a className="hover:text-gold" href={`mailto:${s.email}`}>{s.email}</a>}
          </span>
        </div>
      </div>
      <div className="bg-smoky-1/95 backdrop-blur border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-3" aria-label={`${s.name} home`}>
            {s.logoPath && <Image src={s.logoPath} alt={`${s.name} logo`} width={56} height={57} className="h-12 w-auto object-contain sm:h-14" priority />}
            <span>
              <span className="font-display text-2xl tracking-wide block leading-none">{s.name}</span>
              {s.tagline && <span className="text-[11px] uppercase tracking-[0.25em] text-gold">{s.tagline}</span>}
            </span>
          </Link>
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Main">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="text-sm uppercase tracking-widest hover:text-gold transition">{n.label}</Link>)}
            {branches.length > 1 && <BranchSelector branches={branches} variant="header" />}
            <Link href="/account" className="text-sm uppercase tracking-widest hover:text-gold transition">Account</Link>
            <CartLink />
            <Link href="/reservation" className="rounded-sm bg-gold px-5 py-2.5 text-sm font-semibold uppercase tracking-widest text-black hover:bg-gold-dark transition">Find a Table</Link>
          </nav>
          <span className="flex items-center gap-3 lg:hidden">{branches.length > 1 && <BranchSelector branches={branches} variant="header" />}<CartLink /><MobileNav items={[...NAV, { label: 'Account', href: '/account' }, { label: 'Find a Table', href: '/reservation' }]} /></span>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ data }: { data: SiteData }) {
  const s = data.settings;
  const socials = [
    ['Facebook', s.facebookUrl], ['Instagram', s.instagramUrl], ['X / Twitter', s.twitterUrl],
    ['YouTube', s.youtubeUrl], ['TikTok', s.tiktokUrl],
  ].filter(([, url]) => url) as [string, string][];
  const orderedHours = [...data.hours].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7));
  return (
    <footer className="border-t border-white/10 bg-smoky-2">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div>
          {s.logoPath && <Image src={s.logoPath} alt={`${s.name} logo`} width={96} height={98} className="mb-3 h-20 w-auto object-contain" />}
          <p className="font-display text-2xl">{s.name}</p>
          <p className="mt-3 text-sm text-quick-silver">{s.footerText ?? s.tagline}</p>
          {socials.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {socials.map(([label, url]) => <li key={label}><a className="text-gold hover:underline" href={url} target="_blank" rel="noreferrer">{label}</a></li>)}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-sm uppercase tracking-[0.25em] text-gold">Contact</h3>
          <ul className="mt-4 space-y-2 text-sm text-quick-silver">
            {s.address && <li>{s.address}{s.city ? `, ${s.city}` : ''}</li>}
            {s.phone && <li><a className="hover:text-gold" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></li>}
            {s.email && <li><a className="hover:text-gold" href={`mailto:${s.email}`}>{s.email}</a></li>}
            {s.mapUrl && <li><a className="text-gold hover:underline" href={s.mapUrl} target="_blank" rel="noreferrer">View on map</a></li>}
          </ul>
          <nav className="mt-5 flex gap-4 text-sm" aria-label="Footer">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-gold">{n.label}</Link>)}
          </nav>
        </div>
        <div>
          <h3 className="text-sm uppercase tracking-[0.25em] text-gold">Opening Hours</h3>
          {orderedHours.length === 0 ? <p className="mt-4 text-sm text-quick-silver">Hours coming soon.</p> : (
            <ul className="mt-4 space-y-1.5 text-sm text-quick-silver">
              {orderedHours.map((h) => (
                <li key={h.id} className="flex justify-between gap-4">
                  <span>{DAY_NAMES[h.dayOfWeek]}</span>
                  <span>{h.isClosed ? 'Closed' : `${formatTime(h.opensAt)} – ${formatTime(h.closesAt)}`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-sm uppercase tracking-[0.25em] text-gold">Newsletter</h3>
          <p className="mt-4 text-sm text-quick-silver">Get offers and event news by email.</p>
          <NewsletterForm />
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-quick-silver">
        {s.copyrightText ?? `© ${new Date().getFullYear()} ${s.name}. All rights reserved.`}
      </div>
    </footer>
  );
}
