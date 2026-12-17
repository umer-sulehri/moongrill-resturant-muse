import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/site/SiteChrome';
import { getSiteData } from '@/server/cms';
import { listPublicBranches } from '@/server/branches';
import BranchSelector from '@/components/site/BranchSelector';
import { MobileBottomBar } from '@/components/site/CartLink';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const data = await getSiteData().catch(() => null);
  const s = data?.settings;
  return {
    title: s?.seoTitle ?? 'Moon Grill — Amazing & Delicious Food',
    description: s?.seoDescription ?? undefined,
    icons: s?.faviconPath ? [{ rel: 'icon', url: s.faviconPath }] : undefined,
    openGraph: {
      title: s?.seoTitle ?? undefined, description: s?.seoDescription ?? undefined,
      images: s?.ogImagePath ? [s.ogImagePath] : undefined,
    },
  };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const data = await getSiteData();
  if (!data) {
    return <main className="flex min-h-screen items-center justify-center px-6 text-center">
      <p>Moon Grill is being set up. Please run the database seed, then reload.</p>
    </main>;
  }
  const branches = await listPublicBranches(data.restaurant.id).catch(() => []);
  const publicBranches = branches.map((b) => ({ id: b.id, name: b.name, city: b.city, address: b.address,
    phone: b.phone, latitude: b.latitude, longitude: b.longitude, status: b.status }));
  return (
    <div className="flex min-h-screen flex-col">
      <BranchSelector branches={publicBranches} variant="modal" />
      <SiteHeader data={data} branches={publicBranches} />
      <main className="flex-1">{children}</main>
      <SiteFooter data={data} />
      <div className="h-20 lg:hidden" aria-hidden />
      <MobileBottomBar />
    </div>
  );
}
