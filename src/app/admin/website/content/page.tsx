import Link from 'next/link';
import { redirect } from 'next/navigation';
import EntityManager, { Flash, type FieldDef, type Row } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';

const BACK = '/admin/website/content';
const plain = (rows: object[]): Row[] => rows.map((r) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) {
    out[k] = v instanceof Date ? v.toISOString().slice(0, 16) : v != null && typeof v === 'object' ? String(v) : v;
  }
  return out as Row;
});

const HERO: FieldDef[] = [
  { name: 'subtitle', label: 'Subtitle' }, { name: 'title', label: 'Title', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'imagePath', label: 'Image', type: 'image' }, { name: 'mobileImagePath', label: 'Mobile image', type: 'image' },
  { name: 'ctaLabel', label: 'Button label' }, { name: 'ctaHref', label: 'Button link', hint: 'e.g. /menu' },
  { name: 'sortOrder', label: 'Display order', type: 'number' }, { name: 'isActive', label: 'Active', type: 'checkbox' },
];
const SECTION: FieldDef[] = [
  { name: 'type', label: 'Section type', type: 'select', options: ['ABOUT', 'FEATURED_DISH', 'STRENGTHS', 'RESERVATION_CTA', 'CUSTOM'] },
  { name: 'subheading', label: 'Subheading' }, { name: 'heading', label: 'Heading', required: true },
  { name: 'body', label: 'Body', type: 'textarea', hint: 'For STRENGTHS, separate items with |' },
  { name: 'imagePath', label: 'Image', type: 'image' },
  { name: 'ctaLabel', label: 'Button label' }, { name: 'ctaHref', label: 'Button link' },
  { name: 'sortOrder', label: 'Display order', type: 'number' }, { name: 'isEnabled', label: 'Enabled', type: 'checkbox' },
];
const TESTIMONIAL: FieldDef[] = [
  { name: 'name', label: 'Guest name', required: true }, { name: 'role', label: 'Role / context' },
  { name: 'quote', label: 'Review', type: 'textarea', required: true },
  { name: 'rating', label: 'Rating (1–5)', type: 'number' },
  { name: 'imagePath', label: 'Image', type: 'image' },
  { name: 'sortOrder', label: 'Display order', type: 'number' }, { name: 'isApproved', label: 'Approved (visible)', type: 'checkbox' },
];
const GALLERY: FieldDef[] = [
  { name: 'imagePath', label: 'Image', type: 'image', required: true },
  { name: 'caption', label: 'Caption' }, { name: 'category', label: 'Category' },
  { name: 'sortOrder', label: 'Display order', type: 'number' }, { name: 'isVisible', label: 'Visible', type: 'checkbox' },
];
const EVENT: FieldDef[] = [
  { name: 'title', label: 'Title', required: true }, { name: 'excerpt', label: 'Excerpt', type: 'textarea' },
  { name: 'body', label: 'Body', type: 'textarea' }, { name: 'imagePath', label: 'Image', type: 'image' },
  { name: 'startsAt', label: 'Starts', type: 'datetime-local' }, { name: 'endsAt', label: 'Ends', type: 'datetime-local' },
  { name: 'isPublished', label: 'Published', type: 'checkbox' },
];

export default async function WebsiteContentPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/website/content');
  if (!hasPermission(user, 'website.view')) {
    return <div><h1 className="text-2xl font-semibold">Homepage Content</h1>
      <p className="mt-3 text-neutral-600">Your role does not include the <code>website.view</code> permission.</p></div>;
  }
  const rid = user.restaurantId;
  const [hero, sections, testimonials, gallery, events] = await Promise.all([
    prisma.heroSlide.findMany({ where: { restaurantId: rid }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.homepageSection.findMany({ where: { restaurantId: rid }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.testimonial.findMany({ where: { restaurantId: rid }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.galleryImage.findMany({ where: { restaurantId: rid }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.eventPost.findMany({ where: { restaurantId: rid }, orderBy: { createdAt: 'desc' } }),
  ]);
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Homepage Content</h1>
          <p className="mt-1 text-neutral-500">Hero slides, sections, testimonials, gallery and events shown on the public site. Saving requires <code>website.publish</code>.</p>
        </div>
        <Link href="/admin/website" className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100">← Branding &amp; contact</Link>
      </div>
      <div className="mt-6"><Flash searchParams={await searchParams} /></div>
      <div className="space-y-8">
        <EntityManager title="Hero slides" entity="heroSlide" backTo={BACK} fields={HERO} rows={plain(hero)}
          summary={(r) => `${r.title} ${r.isActive ? '' : '(inactive)'}`} />
        <EntityManager title="Homepage sections" entity="homepageSection" backTo={BACK} fields={SECTION} rows={plain(sections)}
          summary={(r) => `${r.type}: ${r.heading} ${r.isEnabled ? '' : '(disabled)'}`} />
        <EntityManager title="Testimonials" entity="testimonial" backTo={BACK} fields={TESTIMONIAL} rows={plain(testimonials)}
          summary={(r) => `${r.name} — ${r.rating}★ ${r.isApproved ? '' : '(unapproved)'}`} />
        <EntityManager title="Gallery images" entity="galleryImage" backTo={BACK} fields={GALLERY} rows={plain(gallery)}
          summary={(r) => `${r.caption ?? r.imagePath} ${r.isVisible ? '' : '(hidden)'}`} />
        <EntityManager title="Events / news" entity="eventPost" backTo={BACK} fields={EVENT} rows={plain(events)}
          summary={(r) => `${r.title} ${r.isPublished ? '(published)' : '(draft)'}`} />
      </div>
    </div>
  );
}
