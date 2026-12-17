import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { newsletterCampaignSend, newsletterSubscriberToggle, promotionDelete, promotionSave }
  from '@/app/admin/customers-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { listNewsletterSubscribers, listPromotionsForAdmin } from '@/server/promotions';

const inp = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
const btn = 'rounded bg-neutral-900 px-4 py-2 text-sm text-white';
const ghost = 'rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm';
const card = 'rounded-lg border border-neutral-200 bg-white p-4';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dtLocal = (d: Date | null) => d ? d.toISOString().slice(0, 16) : '';

export default async function PromotionsPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; edit?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/promotions');
  if (!hasPermission(user, 'promotions.view'))
    return <p>Promotions are restricted. Your role does not include <code>promotions.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'promotions.manage');
  const [promotions, categories, items, branches, subscribers, campaigns] = await Promise.all([
    listPromotionsForAdmin(user),
    prisma.menuCategory.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } }),
    prisma.menuItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { name: 'asc' }, select: { id: true, name: true }, take: 300 }),
    prisma.branch.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      select: { id: true, name: true } }),
    listNewsletterSubscribers(user),
    prisma.newsletterCampaign.findMany({ where: { restaurantId: user.restaurantId },
      orderBy: { createdAt: 'desc' }, take: 10 }) ]);
  const editing = sp.edit ? promotions.find((p) => p.id === sp.edit) : undefined;
  const e = editing;
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Promotions &amp; Marketing</h1>
      <p className="mb-4 text-sm text-neutral-500">Percentage, fixed, coupon and BOGO offers with
        category/item scope, limits, dates, weekday/time and service restrictions (§22).
        The server validates eligibility and calculates every discount at checkout.
        Featured dishes are managed in <Link className="underline" href="/admin/menu">Menu</Link>.</p>
      <Flash searchParams={sp} />

      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-neutral-200 text-neutral-500">
            <th className="px-4 py-3">Promotion</th><th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Scope</th><th className="px-4 py-3">Rules</th>
            <th className="px-4 py-3">Usage</th><th className="px-4 py-3">Active</th>
            {canManage && <th className="px-4 py-3">Actions</th>}
          </tr></thead>
          <tbody>
            {promotions.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 align-top">
                <td className="px-4 py-3"><span className="font-medium">{p.name}</span>
                  {p.code && <span className="block text-neutral-500">Code: {p.code}</span>}
                  {p.customer && <span className="block text-neutral-500">Personal: {p.customer.name}</span>}
                  {p.showBanner && <span className="block text-neutral-500">Banner on homepage</span>}</td>
                <td className="px-4 py-3">{p.discountType === 'BOGO'
                  ? `BOGO buy ${p.buyQuantity} get ${p.getQuantity} (${Number(p.getDiscountPercent)}% off)`
                  : p.discountType === 'PERCENT' ? `${Number(p.discountValue)}% off`
                  : `${formatPrice(p.discountValue)} off`}</td>
                <td className="px-4 py-3">{p.menuItem?.name ?? p.category?.name ?? 'Whole order'}
                  {p.branch ? <span className="block text-neutral-500">{p.branch.name} only</span> : null}</td>
                <td className="px-4 py-3 text-neutral-600">
                  {p.minOrderAmount != null && <span className="block">Min {formatPrice(p.minOrderAmount)}</span>}
                  {p.maxDiscount != null && <span className="block">Max {formatPrice(p.maxDiscount)}</span>}
                  {p.serviceTypes.length > 0 && <span className="block">{p.serviceTypes.join(', ')}</span>}
                  {p.weekdays.length > 0 && <span className="block">{p.weekdays.map((d) => DAYS[d]).join(', ')}</span>}
                  {p.timeFrom && <span className="block">{p.timeFrom}–{p.timeTo}</span>}
                  {(p.startsAt || p.endsAt) && <span className="block">
                    {p.startsAt?.toLocaleDateString() ?? '…'} → {p.endsAt?.toLocaleDateString() ?? '…'}</span>}
                </td>
                <td className="px-4 py-3">{p.usageCount}{p.usageLimit ? ` / ${p.usageLimit}` : ''}
                  {p.perCustomerLimit ? <span className="block text-neutral-500">max {p.perCustomerLimit}/customer</span> : null}
                  <span className="block text-neutral-500">{formatPrice(p.totalDiscountGiven)} given</span></td>
                <td className="px-4 py-3">{p.isActive ? 'Yes' : 'No'}</td>
                {canManage && <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <Link className={ghost} href={`/admin/promotions?edit=${p.id}#promotion-form`}>Edit</Link>
                    <form action={promotionDelete}><input type="hidden" name="id" value={p.id} />
                      <button className={ghost}>{p.usageCount ? 'Deactivate' : 'Delete'}</button></form>
                  </div></td>}
              </tr>))}
            {promotions.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-neutral-500">No promotions yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {canManage && (
        <section id="promotion-form" className={`${card} mt-6`}>
          <h2 className="mb-3 font-semibold">{e ? `Edit promotion — ${e.name}` : 'New promotion'}</h2>
          <form action={promotionSave} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {e && <input type="hidden" name="id" value={e.id} />}
            <label className={lbl}>Name *<input name="name" required defaultValue={e?.name ?? ''} className={inp} /></label>
            <label className={lbl}>Coupon code (empty = automatic)
              <input name="code" defaultValue={e?.code ?? ''} className={inp} placeholder="e.g. SAVE20" /></label>
            <label className={lbl}>Type
              <select name="discountType" defaultValue={e?.discountType ?? 'PERCENT'} className={inp}>
                <option value="PERCENT">Percentage</option><option value="FIXED">Fixed amount</option>
                <option value="BOGO">BOGO (buy X get Y)</option>
              </select></label>
            <label className={lbl}>Discount value (% or amount)
              <input name="discountValue" type="number" step="0.01" min={0}
                defaultValue={e ? Number(e.discountValue) : 10} className={inp} /></label>
            <label className={lbl}>BOGO buy quantity
              <input name="buyQuantity" type="number" min={1} defaultValue={e?.buyQuantity ?? ''} className={inp} /></label>
            <label className={lbl}>BOGO get quantity
              <input name="getQuantity" type="number" min={1} defaultValue={e?.getQuantity ?? ''} className={inp} /></label>
            <label className={lbl}>BOGO get discount %
              <input name="getDiscountPercent" type="number" min={0} max={100} step="0.01"
                defaultValue={e ? Number(e.getDiscountPercent) : 100} className={inp} /></label>
            <label className={lbl}>Item scope (optional)
              <select name="menuItemId" defaultValue={e?.menuItemId ?? ''} className={inp}>
                <option value="">— not item-specific —</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select></label>
            <label className={lbl}>Category scope (optional)
              <select name="categoryId" defaultValue={e?.categoryId ?? ''} className={inp}>
                <option value="">— not category-specific —</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
            <label className={lbl}>Branch (optional)
              <select name="branchId" defaultValue={e?.branchId ?? ''} className={inp}>
                <option value="">All branches</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></label>
            <label className={lbl}>Minimum order amount
              <input name="minOrderAmount" type="number" min={0} step="0.01"
                defaultValue={e?.minOrderAmount != null ? Number(e.minOrderAmount) : ''} className={inp} /></label>
            <label className={lbl}>Maximum discount
              <input name="maxDiscount" type="number" min={0} step="0.01"
                defaultValue={e?.maxDiscount != null ? Number(e.maxDiscount) : ''} className={inp} /></label>
            <label className={lbl}>Usage limit (total)
              <input name="usageLimit" type="number" min={1} defaultValue={e?.usageLimit ?? ''} className={inp} /></label>
            <label className={lbl}>Per-customer limit
              <input name="perCustomerLimit" type="number" min={1} defaultValue={e?.perCustomerLimit ?? ''} className={inp} /></label>
            <label className={lbl}>Starts at
              <input name="startsAt" type="datetime-local" defaultValue={dtLocal(e?.startsAt ?? null)} className={inp} /></label>
            <label className={lbl}>Ends at
              <input name="endsAt" type="datetime-local" defaultValue={dtLocal(e?.endsAt ?? null)} className={inp} /></label>
            <label className={lbl}>Time from (HH:MM)
              <input name="timeFrom" type="time" defaultValue={e?.timeFrom ?? ''} className={inp} /></label>
            <label className={lbl}>Time to (HH:MM)
              <input name="timeTo" type="time" defaultValue={e?.timeTo ?? ''} className={inp} /></label>
            <fieldset className={lbl}><legend>Services (none = all)</legend>
              <div className="mt-1 flex gap-3 text-sm text-neutral-800">
                {['DINE_IN', 'PICKUP', 'DELIVERY'].map((s) => (
                  <label key={s} className="flex items-center gap-1">
                    <input type="checkbox" name="serviceTypes" value={s}
                      defaultChecked={e?.serviceTypes.includes(s) ?? false} />{s.replace('_', '-')}</label>))}
              </div></fieldset>
            <fieldset className={lbl}><legend>Weekdays (none = every day)</legend>
              <div className="mt-1 flex flex-wrap gap-2 text-sm text-neutral-800">
                {DAYS.map((d, i) => (
                  <label key={d} className="flex items-center gap-1">
                    <input type="checkbox" name="weekdays" value={i}
                      defaultChecked={e?.weekdays.includes(i) ?? false} />{d}</label>))}
              </div></fieldset>
            <label className={`${lbl} sm:col-span-2 lg:col-span-3`}>Description
              <input name="description" defaultValue={e?.description ?? ''} className={inp} /></label>
            <label className={lbl}>Banner title
              <input name="bannerTitle" defaultValue={e?.bannerTitle ?? ''} className={inp} /></label>
            <label className={lbl}>Banner text
              <input name="bannerText" defaultValue={e?.bannerText ?? ''} className={inp} /></label>
            <label className={lbl}>Banner image path
              <input name="bannerImagePath" defaultValue={e?.bannerImagePath ?? ''} className={inp}
                placeholder="/uploads/banner.jpg" /></label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="showBanner" defaultChecked={e?.showBanner ?? false} />
              Show banner on homepage</label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={e?.isActive ?? true} /> Active</label>
            <div className="flex items-center gap-2">
              <button className={btn}>{e ? 'Save promotion' : 'Create promotion'}</button>
              {e && <Link className={ghost} href="/admin/promotions">Cancel edit</Link>}
            </div>
          </form>
        </section>)}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Newsletter subscribers ({subscribers.filter((s) => s.isActive).length} active)</h2>
          <ul className="space-y-2 text-sm">
            {subscribers.slice(0, 30).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-2">
                <span>{s.email} <span className="text-neutral-500">· {s.source} · {s.isActive ? 'active' : 'unsubscribed'}</span></span>
                {canManage && (
                  <form action={newsletterSubscriberToggle}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="isActive" value={s.isActive ? '0' : '1'} />
                    <button className={ghost}>{s.isActive ? 'Unsubscribe' : 'Reactivate'}</button>
                  </form>)}
              </li>))}
            {subscribers.length === 0 && <li className="text-neutral-500">No subscribers yet.</li>}
          </ul>
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">Send newsletter campaign</h2>
          <p className="mb-3 text-sm text-neutral-500">Local console provider: campaigns are logged
            per recipient in Notifications — no real email is sent until a provider is configured.</p>
          {canManage ? (
            <form action={newsletterCampaignSend} className="space-y-3">
              <label className={lbl}>Subject<input name="subject" required className={inp} /></label>
              <label className={lbl}>Message<textarea name="body" required rows={4} className={inp} /></label>
              <button className={btn}>Send to active subscribers (console log)</button>
            </form>
          ) : <p className="text-sm text-neutral-500">Read-only — needs <code>promotions.manage</code>.</p>}
          <ul className="mt-4 space-y-2 border-t border-neutral-100 pt-3 text-sm">
            {campaigns.map((c) => (
              <li key={c.id} className="flex justify-between gap-3">
                <span>{c.subject}</span>
                <span className="text-neutral-500">{c.recipientCount} recipients · {c.provider} · {c.createdAt.toLocaleDateString()}</span>
              </li>))}
            {campaigns.length === 0 && <li className="text-neutral-500">No campaigns sent yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
