import { redirect } from 'next/navigation';
import { deleteDeliveryZone, saveDeliveryZone, saveServiceSettings } from '@/app/admin/orders-actions';
import { Flash } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { getServiceSettings } from '@/server/orders';

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2 text-sm';
const card = 'rounded-lg border border-neutral-200 bg-white p-5';
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return <label className="flex items-center gap-2 text-sm">
    <input type="checkbox" name={name} defaultChecked={checked} /> {label}</label>;
}

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/settings');
  if (!hasPermission(user, 'settings.manage')) return <p>Your role does not include <code>settings.manage</code>.</p>;
  const sp = await searchParams;
  const [settings, zones, restaurant] = await Promise.all([
    getServiceSettings(user.restaurantId),
    prisma.deliveryZone.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { sortOrder: 'asc' } }),
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  return (
    <div>
      <h1 className="text-2xl font-semibold">Service Settings</h1>
      <p className="text-sm text-neutral-500">Dine-in, pickup, delivery, tax, payments and register rules (project.md §9)</p>
      <Flash searchParams={sp} />
      <form action={saveServiceSettings} className={`${card} mt-5`}>
        <div className="grid gap-6 md:grid-cols-3">
          <fieldset className="space-y-3">
            <legend className="font-semibold">Services</legend>
            <Check name="dineInEnabled" label="Dine-in ordering" checked={settings.dineInEnabled} />
            <Check name="pickupEnabled" label="Pickup / takeaway" checked={settings.pickupEnabled} />
            <Check name="deliveryEnabled" label="Delivery" checked={settings.deliveryEnabled} />
            <Check name="guestCheckoutEnabled" label="Guest checkout (website)" checked={settings.guestCheckoutEnabled} />
            <Field label="Order acceptance">
              <select name="orderAcceptanceMode" defaultValue={settings.orderAcceptanceMode} className={inputCls}>
                <option value="AUTO">Automatic confirmation</option>
                <option value="MANUAL">Manual — staff confirm first</option>
              </select></Field>
            <Field label="Payment mode">
              <select name="paymentMode" defaultValue={settings.paymentMode} className={inputCls}>
                <option value="MANUAL">Manual (pay at restaurant / on delivery)</option>
                <option value="TEST">Test mode (no live gateway)</option>
              </select></Field>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="font-semibold">Charges</legend>
            <Field label="Tax rate %"><input name="taxRatePercent" type="number" step="0.01" min="0" max="100"
              defaultValue={Number(settings.taxRatePercent)} className={inputCls} /></Field>
            <Field label="Dine-in service charge %"><input name="serviceChargePercent" type="number" step="0.01" min="0" max="100"
              defaultValue={Number(settings.serviceChargePercent)} className={inputCls} /></Field>
            <Field label={`Register variance threshold (${currency})`}>
              <input name="registerVarianceThreshold" type="number" step="0.01" min="0"
                defaultValue={Number(settings.registerVarianceThreshold)} className={inputCls} /></Field>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="font-semibold">Pickup & delivery</legend>
            <Field label="Pickup preparation (minutes)"><input name="pickupPrepMinutes" type="number" min="0"
              defaultValue={settings.pickupPrepMinutes} className={inputCls} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Slot size (min)"><input name="pickupSlotMinutes" type="number" min="1"
                defaultValue={settings.pickupSlotMinutes} className={inputCls} /></Field>
              <Field label="Max orders / slot"><input name="pickupMaxPerSlot" type="number" min="1"
                defaultValue={settings.pickupMaxPerSlot} className={inputCls} /></Field>
            </div>
            <Field label="Pickup instructions"><input name="pickupInstructions"
              defaultValue={settings.pickupInstructions ?? ''} className={inputCls} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label={`Delivery minimum (${currency})`}><input name="deliveryMinOrder" type="number" step="0.01" min="0"
                defaultValue={Number(settings.deliveryMinOrder)} className={inputCls} /></Field>
              <Field label="Delivery estimate (min)"><input name="deliveryEstimateMinutes" type="number" min="0"
                defaultValue={settings.deliveryEstimateMinutes} className={inputCls} /></Field>
            </div>
            <Field label="Delivery instructions"><input name="deliveryInstructions"
              defaultValue={settings.deliveryInstructions ?? ''} className={inputCls} /></Field>
          </fieldset>
        </div>
        <button className="mt-6 rounded bg-neutral-900 px-5 py-2.5 text-sm text-white">Save service settings</button>
      </form>
      <section className={`${card} mt-6`}>
        <h2 className="font-semibold">Delivery zones</h2>
        <div className="mt-4 space-y-4">
          {zones.map((z) => (
            <form key={z.id} action={saveDeliveryZone} className="grid items-end gap-2 rounded border border-neutral-100 p-3 sm:grid-cols-3 lg:grid-cols-7">
              <input type="hidden" name="id" value={z.id} />
              <Field label="Name"><input name="name" defaultValue={z.name} required className={inputCls} /></Field>
              <Field label="Areas"><input name="areas" defaultValue={z.areas ?? ''} className={inputCls} /></Field>
              <Field label={`Fee (${currency})`}><input name="fee" type="number" step="0.01" min="0" defaultValue={Number(z.fee)} className={inputCls} /></Field>
              <Field label="Min order"><input name="minOrder" type="number" step="0.01" min="0"
                defaultValue={z.minOrder == null ? '' : Number(z.minOrder)} className={inputCls} /></Field>
              <Field label="Estimate (min)"><input name="estimateMinutes" type="number" min="0"
                defaultValue={z.estimateMinutes ?? ''} className={inputCls} /></Field>
              <Field label="Sort"><input name="sortOrder" type="number" defaultValue={z.sortOrder} className={inputCls} /></Field>
              <div className="flex items-center gap-3 pb-2">
                <Check name="isActive" label="Active" checked={z.isActive} />
                <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Save</button>
              </div>
              <p className="text-xs text-neutral-500 sm:col-span-3 lg:col-span-7">
                Customers see: {z.name} · fee {formatPrice(z.fee, currency)}
                {z.minOrder != null ? ` · min ${formatPrice(z.minOrder, currency)}` : ''}</p>
            </form>
          ))}
          {!zones.length && <p className="text-sm text-neutral-500">No delivery zones yet — add one below so delivery checkout can work.</p>}
        </div>
        <form action={saveDeliveryZone} className="mt-5 grid items-end gap-2 border-t border-neutral-100 pt-4 sm:grid-cols-3 lg:grid-cols-7">
          <Field label="New zone name"><input name="name" required className={inputCls} /></Field>
          <Field label="Areas"><input name="areas" className={inputCls} /></Field>
          <Field label={`Fee (${currency})`}><input name="fee" type="number" step="0.01" min="0" defaultValue={0} className={inputCls} /></Field>
          <Field label="Min order"><input name="minOrder" type="number" step="0.01" min="0" className={inputCls} /></Field>
          <Field label="Estimate (min)"><input name="estimateMinutes" type="number" min="0" className={inputCls} /></Field>
          <Field label="Sort"><input name="sortOrder" type="number" defaultValue={zones.length + 1} className={inputCls} /></Field>
          <div className="flex items-center gap-3 pb-2">
            <Check name="isActive" label="Active" checked />
            <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Add zone</button>
          </div>
        </form>
        {zones.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {zones.map((z) => (
              <form key={z.id} action={deleteDeliveryZone}>
                <input type="hidden" name="id" value={z.id} />
                <button className="rounded border border-red-200 px-3 py-1.5 text-xs text-red-700">Remove {z.name}</button>
              </form>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
