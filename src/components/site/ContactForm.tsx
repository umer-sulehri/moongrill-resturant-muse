'use client';
import { useState } from 'react';
const input = 'w-full rounded-full border border-orange-100 bg-eerie-1 px-3 py-2.5 outline-none focus:border-gold placeholder:text-quick-silver';
export default function ContactForm() {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setState('busy');
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(['name', 'email', 'phone', 'subject', 'message'].map((k) => [k, String(fd.get(k) ?? '')]));
    const res = await fetch('/api/v1/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setState('done'); setMsg('Thank you — your message has been received. We will reply soon.'); e.currentTarget.reset(); }
    else { setState('error'); setMsg(d.error ?? 'Could not send your message. Please try again.'); }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="mb-1 block text-sm" htmlFor="c-name">Your name *</label>
          <input id="c-name" name="name" required className={input} placeholder="Full name" /></div>
        <div><label className="mb-1 block text-sm" htmlFor="c-email">Email *</label>
          <input id="c-email" name="email" type="email" required className={input} placeholder="you@example.com" /></div>
        <div><label className="mb-1 block text-sm" htmlFor="c-phone">Phone</label>
          <input id="c-phone" name="phone" className={input} placeholder="+92 …" /></div>
        <div><label className="mb-1 block text-sm" htmlFor="c-subject">Subject</label>
          <input id="c-subject" name="subject" className={input} placeholder="How can we help?" /></div>
      </div>
      <div><label className="mb-1 block text-sm" htmlFor="c-message">Message *</label>
        <textarea id="c-message" name="message" required rows={6} className={input} placeholder="Write your message…" /></div>
      {msg && <p role="status" className={`text-sm ${state === 'error' ? 'text-red-400' : 'text-gold'}`}>{msg}</p>}
      <button disabled={state === 'busy'} className="rounded-full bg-gold px-8 py-3 text-sm font-semibold uppercase tracking-widest text-white disabled:opacity-50">
        {state === 'busy' ? 'Sending…' : 'Send Message'}
      </button>
    </form>
  );
}
