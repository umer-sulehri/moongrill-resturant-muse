'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/** Polling live updates for the KDS board (§14.1) + optional new-ticket beep/flash. */
export default function KitchenLive({ ticketIds, soundEnabled, intervalMs = 10000 }:
  { ticketIds: string[]; soundEnabled: boolean; intervalMs?: number }) {
  const router = useRouter();
  const known = useRef<Set<string> | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const current = new Set(ticketIds);
    if (known.current && ticketIds.some((id) => !known.current!.has(id))) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 4000);
      if (soundEnabled) {
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator(); const gain = ctx.createGain();
          osc.frequency.value = 880; gain.gain.value = 0.08;
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(); osc.stop(ctx.currentTime + 0.35);
        } catch { /* audio needs a user gesture on some browsers; flash still shows */ }
      }
      known.current = current;
      return () => clearTimeout(t);
    }
    known.current = current;
  }, [ticketIds, soundEnabled]);

  useEffect(() => {
    const id = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs]);

  return flash
    ? <p role="status" className="animate-pulse rounded bg-amber-400 px-4 py-2 font-semibold text-black">🔔 New kitchen ticket</p>
    : <p className="text-xs text-neutral-500">Live · refreshes every {Math.round(intervalMs / 1000)}s</p>;
}
