import Link from 'next/link';
import { DAY_NAMES, formatTime } from '@/lib/format';
import { getSiteData } from '@/server/cms';

export const metadata = { title: 'Reservation — Moon Grill', description: 'Reserve a table at Moon Grill: opening hours and how to book.' };

export default async function ReservationPage() {
  const data = await getSiteData();
  if (!data) return null;
  const s = data.settings;
  const orderedHours = [...data.hours].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7));
  const section = data.sections.find((x) => x.type === 'RESERVATION_CTA');
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.4em] text-gold">{section?.subheading ?? 'Online Reservation'}</p>
      <h1 className="font-display mt-3 text-5xl">{section?.heading ?? 'Book a table'}</h1>
      <p className="mx-auto mt-5 max-w-2xl leading-relaxed text-quick-silver">
        {section?.body ?? 'Reserve your table with us.'}
      </p>
      <div className="mx-auto mt-10 max-w-2xl rounded-md border border-gold/30 bg-eerie-1 p-8">
        <h2 className="font-display text-2xl">How to reserve today</h2>
        <p className="mt-3 text-quick-silver">
          Online table booking is coming in <strong className="text-white">Phase 4</strong> of our new system —
          we do not take fake online reservations in the meantime. To book now
          {s.phone ? <> call us at <a className="font-semibold text-gold hover:underline" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></> : ' contact us'}
          {s.email ? <> or email <a className="text-gold hover:underline" href={`mailto:${s.email}`}>{s.email}</a></> : null},
          or send a message via our contact page and we will confirm your table.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-4">
          <Link href="/contact" className="rounded-sm bg-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-black hover:bg-gold-dark transition">Contact Us</Link>
          <Link href="/menu" className="rounded-sm border border-gold px-7 py-3 text-sm font-semibold uppercase tracking-widest text-gold hover:bg-gold hover:text-black transition">View Menu</Link>
        </div>
      </div>
      <section aria-label="Opening hours" className="mx-auto mt-10 max-w-2xl rounded-md border border-white/10 bg-eerie-1 p-8 text-left">
        <h2 className="font-display text-center text-2xl">Opening hours</h2>
        {orderedHours.length === 0 ? <p className="mt-4 text-center text-quick-silver">Hours coming soon.</p> : (
          <ul className="mt-5 space-y-1.5 text-sm text-quick-silver">
            {orderedHours.map((h) => (
              <li key={h.id} className="flex justify-between">
                <span>{DAY_NAMES[h.dayOfWeek]}{h.note ? ` (${h.note})` : ''}</span>
                <span>{h.isClosed ? 'Closed' : `${formatTime(h.opensAt)} – ${formatTime(h.closesAt)}`}</span>
              </li>
            ))}
          </ul>
        )}
        {s.address && <p className="mt-5 text-center text-sm text-quick-silver">{s.address}{s.city ? `, ${s.city}` : ''}</p>}
      </section>
    </div>
  );
}
