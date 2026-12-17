'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

const input = 'w-full rounded-full border border-orange-100 bg-eerie-1 px-4 py-3 outline-none placeholder:text-quick-silver focus:border-gold';
const label = 'block text-xs uppercase tracking-[0.25em] text-gold mb-2';
const btn = 'w-full rounded-full bg-gold px-6 py-3.5 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark disabled:opacity-50';

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-display text-center text-4xl">{title}</h1>
      <div className="mx-auto mt-4 h-px w-24 bg-gold/60" aria-hidden />
      <div className="mt-10 rounded-3xl border border-orange-100 bg-eerie-1 p-8">{children}</div>
    </div>
  );
}
async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}

export function LoginForm() {
  const router = useRouter(); const params = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { await post('/api/v1/account/login', form);
      router.push(params.get('next') || '/account'); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Sign in failed.'); setBusy(false); }
  }
  return <Shell title="Customer Sign In">
    <form onSubmit={submit} className="space-y-5">
      <div><label className={label} htmlFor="li-email">Email</label>
        <input id="li-email" type="email" required autoComplete="email" className={input}
          value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
      <div><label className={label} htmlFor="li-pass">Password</label>
        <input id="li-pass" type="password" required autoComplete="current-password" className={input}
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button disabled={busy} className={btn}>{busy ? 'Signing in…' : 'Sign In'}</button>
      <p className="text-center text-sm text-quick-silver">
        <Link href="/account/forgot" className="text-gold hover:underline">Forgot password?</Link>
        {' · '}New here? <Link href="/account/register" className="text-gold hover:underline">Create account</Link></p>
    </form>
  </Shell>;
}

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', marketingOptIn: false });
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { await post('/api/v1/account/register', form); router.push('/account'); router.refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Registration failed.'); setBusy(false); }
  }
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  return <Shell title="Create Account">
    <form onSubmit={submit} className="space-y-5">
      <div><label className={label} htmlFor="rg-name">Full name</label>
        <input id="rg-name" required autoComplete="name" className={input} value={form.name}
          onChange={(e) => set('name', e.target.value)} /></div>
      <div><label className={label} htmlFor="rg-email">Email</label>
        <input id="rg-email" type="email" required autoComplete="email" className={input} value={form.email}
          onChange={(e) => set('email', e.target.value)} /></div>
      <div><label className={label} htmlFor="rg-phone">Phone</label>
        <input id="rg-phone" required autoComplete="tel" placeholder="+92 …" className={input} value={form.phone}
          onChange={(e) => set('phone', e.target.value)} /></div>
      <div><label className={label} htmlFor="rg-pass">Password (min 8 characters)</label>
        <input id="rg-pass" type="password" required minLength={8} autoComplete="new-password" className={input}
          value={form.password} onChange={(e) => set('password', e.target.value)} /></div>
      <label className="flex items-center gap-2 text-sm text-quick-silver">
        <input type="checkbox" checked={form.marketingOptIn} className="accent-[hsl(38,61%,73%)]"
          onChange={(e) => set('marketingOptIn', e.target.checked)} />
        Email me offers and news (optional)</label>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button disabled={busy} className={btn}>{busy ? 'Creating…' : 'Create Account'}</button>
      <p className="text-center text-sm text-quick-silver">Already have an account?{' '}
        <Link href="/account/login" className="text-gold hover:underline">Sign in</Link></p>
    </form>
  </Shell>;
}

export function ForgotForm() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { const d = await post('/api/v1/account/password/forgot', { email });
      setMessage(d.message); setDevToken(d.devToken ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Request failed.'); }
    setBusy(false);
  }
  return <Shell title="Reset Password">
    <form onSubmit={submit} className="space-y-5">
      <div><label className={label} htmlFor="fp-email">Account email</label>
        <input id="fp-email" type="email" required autoComplete="email" className={input} value={email}
          onChange={(e) => setEmail(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {message && <p className="rounded-full border border-gold/40 bg-gold/10 px-4 py-3 text-sm">{message}</p>}
      {devToken && <p className="text-sm text-quick-silver">Local development token:{' '}
        <Link href={`/account/reset?token=${encodeURIComponent(devToken)}`}
          className="break-all text-gold hover:underline">open reset form</Link></p>}
      <button disabled={busy} className={btn}>{busy ? 'Sending…' : 'Request Reset Token'}</button>
      <p className="text-center text-sm text-quick-silver">
        <Link href="/account/login" className="text-gold hover:underline">Back to sign in</Link></p>
    </form>
  </Shell>;
}

export function ResetForm() {
  const router = useRouter(); const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { await post('/api/v1/account/password/reset', { token, password });
      router.push('/account/login'); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Reset failed.'); setBusy(false); }
  }
  return <Shell title="Set New Password">
    <form onSubmit={submit} className="space-y-5">
      <div><label className={label} htmlFor="rp-token">Reset token</label>
        <input id="rp-token" required className={input} value={token}
          onChange={(e) => setToken(e.target.value)} /></div>
      <div><label className={label} htmlFor="rp-pass">New password (min 8 characters)</label>
        <input id="rp-pass" type="password" required minLength={8} autoComplete="new-password"
          className={input} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button disabled={busy} className={btn}>{busy ? 'Saving…' : 'Set Password'}</button>
    </form>
  </Shell>;
}
