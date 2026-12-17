import Link from 'next/link';
// Phase 1 placeholder home. Phase 2 replaces this with the Grilli-theme public website (DB-driven CMS).
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="tracking-[0.3em] text-gold uppercase text-sm">Moon Grill</p>
      <h1 className="font-display text-5xl">Restaurant Management System</h1>
      <p className="max-w-xl text-quick-silver">Phase 1 foundation is running. The public Grilli-theme website arrives in Phase 2; staff can sign in to the admin dashboard now.</p>
      <Link href="/admin/dashboard" className="rounded border border-gold px-6 py-3 text-gold hover:bg-gold hover:text-black transition">Open Admin Dashboard</Link>
    </main>
  );
}
