'use client';
import { useState } from 'react';
export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setState('busy');
    const res = await fetch('/api/v1/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, consent: true }) });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setState('done'); setMsg('Subscribed — welcome to Moon Grill.'); setEmail(''); }
    else { setState('error'); setMsg(d.error ?? 'Could not subscribe. Please try again.'); }
  }
  return (
    <form onSubmit={submit} className="mt-4">
      <label className="sr-only" htmlFor="newsletter-email">Email address</label>
      <div className="flex overflow-hidden rounded-full border border-orange-100 focus-within:border-gold">
        <input id="newsletter-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address" className="w-full bg-eerie-1 px-3 py-2.5 text-sm outline-none placeholder:text-quick-silver" />
        <button disabled={state === 'busy'} className="shrink-0 bg-gold px-4 text-sm font-semibold uppercase tracking-wider text-white disabled:opacity-50">
          {state === 'busy' ? '…' : 'Subscribe'}
        </button>
      </div>
      {msg && <p role="status" className={`mt-2 text-sm ${state === 'error' ? 'text-red-400' : 'text-gold'}`}>{msg}</p>}
    </form>
  );
}
