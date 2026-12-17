import ContactForm from '@/components/site/ContactForm';
import { DAY_NAMES, formatTime } from '@/lib/format';
import { getSiteData } from '@/server/cms';

export const metadata = { title: 'Contact — Moon Grill', description: 'Contact Moon Grill: address, phone, email, opening hours and message form.' };

export default async function ContactPage() {
  const data = await getSiteData();
  if (!data) return null;
  const s = data.settings;
  const orderedHours = [...data.hours].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7));
  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-gold">Get in Touch</p>
        <h1 className="font-display mt-3 text-5xl">Contact Us</h1>
      </div>
      <div className="mt-14 grid gap-12 lg:grid-cols-5">
        <div className="space-y-8 lg:col-span-2">
          <section aria-label="Contact details" className="rounded-3xl border border-orange-100 bg-eerie-1 p-7">
            <h2 className="font-display text-2xl">Visit us</h2>
            <ul className="mt-4 space-y-3 text-quick-silver">
              {s.address && <li>{s.address}{s.city ? `, ${s.city}` : ''}</li>}
              {s.phone && <li>Phone: <a className="text-gold hover:underline" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></li>}
              {s.email && <li>Email: <a className="text-gold hover:underline" href={`mailto:${s.email}`}>{s.email}</a></li>}
              {s.mapUrl && <li><a className="text-gold hover:underline" href={s.mapUrl} target="_blank" rel="noreferrer">Open in Maps</a></li>}
            </ul>
          </section>
          <section aria-label="Opening hours" className="rounded-3xl border border-orange-100 bg-eerie-1 p-7">
            <h2 className="font-display text-2xl">Opening hours</h2>
            {orderedHours.length === 0 ? <p className="mt-4 text-quick-silver">Hours coming soon.</p> : (
              <ul className="mt-4 space-y-1.5 text-sm text-quick-silver">
                {orderedHours.map((h) => (
                  <li key={h.id} className="flex justify-between">
                    <span>{DAY_NAMES[h.dayOfWeek]}{h.note ? ` (${h.note})` : ''}</span>
                    <span>{h.isClosed ? 'Closed' : `${formatTime(h.opensAt)} – ${formatTime(h.closesAt)}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <section aria-label="Send a message" className="lg:col-span-3">
          <h2 className="font-display text-2xl">Send us a message</h2>
          <p className="mt-2 text-sm text-quick-silver">Messages are stored securely and reviewed by our team in the admin panel.</p>
          <div className="mt-6"><ContactForm /></div>
        </section>
      </div>
    </div>
  );
}
