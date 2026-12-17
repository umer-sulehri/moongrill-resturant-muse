'use client';
import { useState } from 'react';

type TableOption = { id: string; number: string; capacity: number; section: string | null };
const inputCls = 'w-full rounded-full border border-orange-100 bg-eerie-2 px-3 py-2.5 outline-none focus:border-gold';
const labelCls = 'block text-left text-xs uppercase tracking-widest text-quick-silver';

/** Customer booking journey (§11.1): date/time/guests → availability → table → details → confirm. */
export default function BookingForm({ maxGuests, slotInterval }: { maxGuests: number; slotInterval: number }) {
  const [date, setDate] = useState(''); const [time, setTime] = useState('19:00');
  const [guests, setGuests] = useState(2);
  const [tables, setTables] = useState<TableOption[] | null>(null);
  const [availableCount, setAvailableCount] = useState(0);
  const [tableId, setTableId] = useState('');
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState('');
  const [preference, setPreference] = useState(''); const [requests, setRequests] = useState('');
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string; status: string; table: string | null } | null>(null);
  const [cancelRef, setCancelRef] = useState(''); const [cancelPhone, setCancelPhone] = useState('');
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const startsAt = () => new Date(`${date}T${time}:00`);

  async function check() {
    setError(null);
    if (!date) { setError('Please choose a date.'); return; }
    setBusy(true);
    const res = await fetch(`/api/v1/reservations/availability?startsAt=${encodeURIComponent(startsAt().toISOString())}&guests=${guests}`);
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(data.error ?? 'Could not check availability.'); return; }
    if (!data.withinHours) { setTables([]); setAvailableCount(0); setError('That time is outside our opening hours.'); return; }
    setTables(data.tables); setAvailableCount(data.availableCount); setTableId('');
    if (data.availableCount === 0) setError('No table is available for that party size and time — try another time.');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setBusy(true);
    const res = await fetch('/api/v1/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: name, customerPhone: phone, customerEmail: email || null,
        guestCount: guests, startsAt: startsAt().toISOString(), tableId: tableId || null,
        seatingPreference: preference || null, specialRequests: requests || null }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(data.error ?? 'Could not complete the booking.'); return; }
    setDone(data);
  }

  async function cancel(e: React.FormEvent) {
    e.preventDefault(); setCancelMsg(null);
    const res = await fetch('/api/v1/reservations/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: cancelRef.trim(), phone: cancelPhone.trim() }) });
    const data = await res.json().catch(() => ({}));
    setCancelMsg(res.ok ? `Reservation ${data.reference} cancelled.` : data.error ?? 'Could not cancel.');
  }

  if (done) return (
    <div className="rounded-3xl border border-gold/40 bg-eerie-1 p-8 text-center" role="status">
      <p className="font-display text-3xl">Thank you, {name.split(' ')[0]}!</p>
      <p className="mt-3 text-quick-silver">Your reservation is <strong className="text-neutral-900">{done.status.toLowerCase()}</strong>
        {done.table ? <> at table <strong className="text-neutral-900">{done.table}</strong></> : null} for {guests} guest{guests === 1 ? '' : 's'} on {date} at {time}.</p>
      <p className="mt-3">Reference: <strong className="text-gold">{done.reference}</strong></p>
      <p className="mt-2 text-sm text-quick-silver">Keep your reference — you can cancel below with your phone number if plans change.</p>
    </div>
  );

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="rounded-3xl border border-gold/30 bg-eerie-1 p-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={labelCls}>Date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Time<input type="time" required step={slotInterval * 60} value={time} onChange={(e) => setTime(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Guests<input type="number" min={1} max={maxGuests} value={guests} onChange={(e) => setGuests(Number(e.target.value) || 1)} className={`${inputCls} mt-1`} /></label>
        </div>
        <button type="button" onClick={check} disabled={busy}
          className="mt-5 rounded-full border border-gold px-6 py-2.5 text-sm font-semibold uppercase tracking-widest text-gold transition hover:bg-gold hover:text-white disabled:opacity-50">
          Check availability</button>
        {tables && availableCount > 0 && (
          <fieldset className="mt-6 text-left">
            <legend className="text-xs uppercase tracking-widest text-gold">Choose a table (or leave for best available)</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              <label className={`cursor-pointer rounded-full border px-3 py-2 text-sm ${!tableId ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200'}`}>
                <input type="radio" name="table" className="sr-only" checked={!tableId} onChange={() => setTableId('')} /> Best available
              </label>
              {tables.map((t) => (
                <label key={t.id} className={`cursor-pointer rounded-full border px-3 py-2 text-sm ${tableId === t.id ? 'border-gold bg-gold font-semibold text-white' : 'border-orange-200 hover:border-gold'}`}>
                  <input type="radio" name="table" className="sr-only" checked={tableId === t.id} onChange={() => setTableId(t.id)} />
                  {t.number} · seats {t.capacity}{t.section ? ` · ${t.section}` : ''}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className={labelCls}>Your name<input required value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Phone<input required value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Email (optional)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Seating preference<input value={preference} onChange={(e) => setPreference(e.target.value)} placeholder="Window, terrace, quiet corner…" className={`${inputCls} mt-1`} /></label>
          <label className={`${labelCls} sm:col-span-2`}>Special requests<textarea rows={2} value={requests} onChange={(e) => setRequests(e.target.value)} className={`${inputCls} mt-1`} /></label>
        </div>
        {error && <p role="alert" className="mt-5 rounded-full border border-red-900/60 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy || availableCount === 0}
          className="mt-6 w-full rounded-full bg-gold py-3 text-sm font-semibold uppercase tracking-widest text-white transition hover:bg-gold-dark disabled:opacity-50">
          {busy ? 'Booking…' : 'Confirm reservation'}</button>
        {availableCount === 0 && <p className="mt-2 text-center text-xs text-quick-silver">Check availability first — the confirm button enables when a table is free.</p>}
      </form>
      <form onSubmit={cancel} className="rounded-3xl border border-orange-100 bg-eerie-1 p-6">
        <h3 className="font-display text-xl">Cancel a reservation</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className={labelCls}>Reference<input required value={cancelRef} onChange={(e) => setCancelRef(e.target.value)} placeholder="MG-…" className={`${inputCls} mt-1`} /></label>
          <label className={labelCls}>Phone<input required value={cancelPhone} onChange={(e) => setCancelPhone(e.target.value)} className={`${inputCls} mt-1`} /></label>
          <button className="self-end rounded-full border border-red-800 px-5 py-2.5 text-sm font-semibold uppercase tracking-widest text-red-300 hover:bg-red-950">Cancel booking</button>
        </div>
        {cancelMsg && <p role="status" className="mt-3 text-sm text-quick-silver">{cancelMsg}</p>}
      </form>
    </div>
  );
}
