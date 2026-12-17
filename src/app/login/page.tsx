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
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-[#fff7ed] to-[#ffedd5] px-6 py-10">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-[2rem] border border-orange-100 bg-white p-8 shadow-[0_20px_60px_rgba(67,20,7,0.12)]">
        <Image src="/assets/moon-grill-logo.png" alt="Moon Grill logo" width={112} height={114} className="mx-auto mb-4 h-24 w-auto object-contain" priority />
        <h1 className="font-display text-3xl mt-2 mb-6">Staff Sign In</h1>
        <label className="block text-sm mb-1" htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mb-4 w-full rounded-2xl bg-white border border-orange-200 px-4 py-3 outline-none focus:border-gold focus:ring-4 focus:ring-orange-100" />
        <label className="block text-sm mb-1" htmlFor="password">Password</label>
        <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mb-4 w-full rounded-2xl bg-white border border-orange-200 px-4 py-3 outline-none focus:border-gold focus:ring-4 focus:ring-orange-100" />
        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-full bg-gold py-3.5 font-bold text-white shadow-lg shadow-orange-600/20 disabled:opacity-50">{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
    </main>
  );
}
export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
