'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
/** Live refresh for admin order lists + new-order indicator. */
export default function LiveRefresh({ intervalMs = 15000, label = 'Live' }: { intervalMs?: number; label?: string }) {
  const router = useRouter();
  const [at, setAt] = useState('');
  useEffect(() => {
    const t = setInterval(() => { router.refresh(); setAt(new Date().toLocaleTimeString('en-PK')); }, intervalMs);
    return () => clearInterval(t);
  }, [router, intervalMs]);
  return <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> {label}{at ? ` · refreshed ${at}` : ''}</span>;
}
