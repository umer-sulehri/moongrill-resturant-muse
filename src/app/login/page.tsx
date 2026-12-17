'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import Image from '@/components/site/SafeImage';

function LoginForm() {
  const router = useRouter(); const params = useSearchParams();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    const res = await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    setBusy(false);
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error ?? 'Login failed.'); return; }
    router.push(params.get('next') || '/admin/dashboard'); router.refresh();
  }
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-xl border border-white/10 bg-eerie-1 p-8">
        <Image src="/assets/moon-grill-logo.png" alt="Moon Grill logo" width={112} height={114} className="mx-auto mb-4 h-24 w-auto object-contain" priority />
        <h1 className="font-display text-3xl mt-2 mb-6">Staff Sign In</h1>
        <label className="block text-sm mb-1" htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mb-4 w-full rounded bg-eerie-2 border border-white/10 px-3 py-2 outline-none focus:border-gold" />
        <label className="block text-sm mb-1" htmlFor="password">Password</label>
        <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mb-4 w-full rounded bg-eerie-2 border border-white/10 px-3 py-2 outline-none focus:border-gold" />
        {error && <p role="alert" className="mb-4 text-sm text-red-400">{error}</p>}
        <button disabled={busy} className="w-full rounded bg-gold py-2.5 font-medium text-black disabled:opacity-50">{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
    </main>
  );
}
export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
