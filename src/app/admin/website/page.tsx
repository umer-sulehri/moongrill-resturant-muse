import Link from 'next/link';
import { redirect } from 'next/navigation';
import { deleteInboxItem, markMessageRead, saveWebsiteSettings } from '@/app/admin/actions';
import { Flash, FieldInput, type FieldDef } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { DAY_NAMES } from '@/lib/format';
import { DEFAULT_SETTINGS } from '@/server/cms';

const FIELDS: FieldDef[] = [
  { name: 'name', label: 'Restaurant name', required: true },
  { name: 'tagline', label: 'Tagline' },
  { name: 'logoPath', label: 'Logo', type: 'image' },
  { name: 'faviconPath', label: 'Favicon', type: 'image' },
  { name: 'primaryColor', label: 'Primary (gold) color', hint: 'CSS color, e.g. hsl(38, 61%, 73%)' },
  { name: 'accentColor', label: 'Accent color' },
  { name: 'phone', label: 'Phone' },
  { name: 'email', label: 'Email' },
  { name: 'address', label: 'Address' },
  { name: 'city', label: 'City' },
  { name: 'mapUrl', label: 'Map link (URL)' },
  { name: 'whatsappNumber', label: 'WhatsApp number' },
  { name: 'facebookUrl', label: 'Facebook URL' },
  { name: 'instagramUrl', label: 'Instagram URL' },
  { name: 'twitterUrl', label: 'X / Twitter URL' },
  { name: 'youtubeUrl', label: 'YouTube URL' },
  { name: 'tiktokUrl', label: 'TikTok URL' },
  { name: 'ogImagePath', label: 'Social share (OG) image', type: 'image' },
  { name: 'seoTitle', label: 'SEO title' },
  { name: 'seoDescription', label: 'SEO description', type: 'textarea' },
  { name: 'footerText', label: 'Footer text', type: 'textarea' },
  { name: 'copyrightText', label: 'Copyright text' },
];

export default async function WebsiteSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/website');
  if (!hasPermission(user, 'website.view')) {
    return <div><h1 className="text-2xl font-semibold">Website CMS</h1>
      <p className="mt-3 text-neutral-600">Your role does not include the <code>website.view</code> permission. Ask the owner for access.</p></div>;
  }
  const canPublish = hasPermission(user, 'website.publish');
  const [settings, hours, messages, subscribers] = await Promise.all([
    prisma.siteSettings.findUnique({ where: { restaurantId: user.restaurantId } }),
    prisma.openingHours.findMany({ where: { restaurantId: user.restaurantId } }),
    prisma.contactMessage.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.newsletterSubscriber.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { subscribedAt: 'desc' }, take: 50 }),
  ]);
  const values = { ...DEFAULT_SETTINGS, ...(settings ?? {}) } as Record<string, unknown>;
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
  const orderedDays = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Website CMS — Branding &amp; Contact</h1>
          <p className="mt-1 text-neutral-500">These values drive the public site header, footer, SEO and contact pages.</p>
        </div>
        <Link href="/admin/website/content" className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700">
          Homepage content →
        </Link>
      </div>
      <div className="mt-6"><Flash searchParams={await searchParams} /></div>
      {!canPublish && <p className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">You can view these settings; saving requires the <code>website.publish</code> permission.</p>}

      <form action={saveWebsiteSettings} className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <fieldset disabled={!canPublish} className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => <FieldInput key={f.name} field={f} value={values[f.name]} />)}
        </fieldset>
        <h2 className="mt-8 text-lg font-semibold">Opening hours</h2>
        <fieldset disabled={!canPublish} className="mt-4 space-y-3">
          {orderedDays.map((day) => {
            const h = byDay.get(day);
            return (
              <div key={day} className="grid items-end gap-3 sm:grid-cols-5">
                <span className="font-medium">{DAY_NAMES[day]}</span>
                <label className="text-sm">Opens<input type="time" name={`opens_${day}`} defaultValue={h?.opensAt ?? '11:00'} className="mt-1 w-full rounded border border-neutral-300 px-3 py-2" /></label>
                <label className="text-sm">Closes<input type="time" name={`closes_${day}`} defaultValue={h?.closesAt ?? '23:00'} className="mt-1 w-full rounded border border-neutral-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name={`closed_${day}`} defaultChecked={h?.isClosed} className="h-4 w-4" /> Closed</label>
                <label className="text-sm">Note<input name={`note_${day}`} defaultValue={h?.note ?? ''} className="mt-1 w-full rounded border border-neutral-300 px-3 py-2" /></label>
              </div>
            );
          })}
        </fieldset>
        {canPublish && <button className="mt-8 rounded bg-neutral-900 px-6 py-2.5 font-medium text-white hover:bg-neutral-700">Save website settings</button>}
      </form>

      <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Contact messages ({messages.length})</h2>
        {messages.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No messages yet. Submissions from /contact appear here.</p> : (
          <ul className="mt-4 space-y-4">
            {messages.map((m) => (
              <li key={m.id} className={`rounded-lg border p-4 ${m.isRead ? 'border-neutral-200' : 'border-amber-300 bg-amber-50'}`}>
                <p className="font-medium">{m.subject ?? '(no subject)'} <span className="text-sm font-normal text-neutral-500">— {m.name} &lt;{m.email}&gt;{m.phone ? ` · ${m.phone}` : ''} · {m.createdAt.toLocaleString('en-GB')}</span></p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{m.message}</p>
                <div className="mt-3 flex gap-2">
                  {!m.isRead && <form action={markMessageRead}><input type="hidden" name="id" value={m.id} /><button className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">Mark read</button></form>}
                  {canPublish && <form action={deleteInboxItem.bind(null, 'message')}><input type="hidden" name="id" value={m.id} /><button className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50">Delete</button></form>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Newsletter subscribers ({subscribers.length})</h2>
        {subscribers.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No subscribers yet. Sign-ups from the website footer/homepage appear here.</p> : (
          <ul className="mt-4 space-y-2 text-sm">
            {subscribers.map((sub) => (
              <li key={sub.id} className="flex items-center justify-between gap-3 rounded border border-neutral-200 px-3 py-2">
                <span>{sub.email} <span className="text-neutral-500">· {sub.isActive ? 'active' : 'unsubscribed'} · {sub.subscribedAt.toLocaleDateString('en-GB')}</span></span>
                {canPublish && <form action={deleteInboxItem.bind(null, 'subscriber')}><input type="hidden" name="id" value={sub.id} /><button className="rounded border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50">Remove</button></form>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
