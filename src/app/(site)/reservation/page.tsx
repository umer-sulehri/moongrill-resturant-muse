import { DAY_NAMES, formatTime } from '@/lib/format';
import { getSiteData } from '@/server/cms';
import BookingForm from '@/components/site/BookingForm';
import { getReservationSettings } from '@/server/reservations';

export const metadata = { title: 'Reservation — Moon Grill', description: 'Reserve a table at Moon Grill online: check availability and book in minutes.' };

export default async function ReservationPage() {
  const data = await getSiteData();
  if (!data) return null;
  const s = data.settings;
  const orderedHours = [...data.hours].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7));
  const section = data.sections.find((x) => x.type === 'RESERVATION_CTA');
  const settings = await getReservationSettings(data.restaurant.id);
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.4em] text-gold">{section?.subheading ?? 'Online Reservation'}</p>
      <h1 className="font-display mt-3 text-5xl">{section?.heading ?? 'Book a table'}</h1>
      <p className="mx-auto mt-5 max-w-2xl leading-relaxed text-quick-silver">
        {section?.body ?? 'Reserve your table with us.'}
      </p>
      <div className="mx-auto mt-10 max-w-2xl text-left">
        <BookingForm maxGuests={settings.maxGuests} slotInterval={settings.slotIntervalMinutes} />
        <p className="mt-4 text-center text-sm text-quick-silver">
          Prefer to talk? {s.phone ? <>Call <a className="font-semibold text-gold hover:underline" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></> : 'Contact us'}
          {settings.noShowPolicy ? <> · {settings.noShowPolicy}</> : null}
        </p>
      </div>
      <section aria-label="Opening hours" className="mx-auto mt-10 max-w-2xl rounded-3xl border border-orange-100 bg-eerie-1 p-8 text-left">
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
