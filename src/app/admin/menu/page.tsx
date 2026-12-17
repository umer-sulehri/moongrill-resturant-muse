import { redirect } from 'next/navigation';
import { deleteMenuItem, saveMenuItem } from '@/app/admin/actions';
import EntityManager, { FieldInput, Flash, type FieldDef, type Row } from '@/components/admin/EntityManager';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';

const BACK = '/admin/menu';
const CATEGORY: FieldDef[] = [
  { name: 'name', label: 'Category name', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'imagePath', label: 'Image', type: 'image' },
  { name: 'sortOrder', label: 'Display order', type: 'number' },
  { name: 'isActive', label: 'Active', type: 'checkbox' },
  { name: 'showOnWebsite', label: 'Show on website', type: 'checkbox' },
  { name: 'dineInEnabled', label: 'Dine-in', type: 'checkbox' },
  { name: 'pickupEnabled', label: 'Pickup', type: 'checkbox' },
  { name: 'deliveryEnabled', label: 'Delivery', type: 'checkbox' },
];
const PROMOTION: FieldDef[] = [
  { name: 'name', label: 'Promotion name', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'code', label: 'Code (optional)' },
  { name: 'discountType', label: 'Discount type', type: 'select', options: ['PERCENT', 'FIXED'] },
  { name: 'discountValue', label: 'Discount value (% or PKR)', type: 'number', step: '0.01' },
  { name: 'startsAt', label: 'Starts', type: 'datetime-local' },
  { name: 'endsAt', label: 'Ends', type: 'datetime-local' },
  { name: 'isActive', label: 'Active', type: 'checkbox' },
];

type ItemRow = Awaited<ReturnType<typeof loadItems>>[number];
async function loadItems(rid: string) {
  return prisma.menuItem.findMany({
    where: { restaurantId: rid },
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
    include: { category: true, variants: { orderBy: { sortOrder: 'asc' } }, addOnGroups: { include: { addOns: { orderBy: { sortOrder: 'asc' } } }, orderBy: { sortOrder: 'asc' } } },
  });
}

function ItemForm({ item, categories, currency }: { item?: ItemRow; categories: { id: string; name: string }[]; currency: string }) {
  const v = (k: keyof ItemRow) => (item ? (item[k] as unknown) : undefined);
  const fields: FieldDef[] = [
    { name: 'name', label: 'Dish name', required: true },
    { name: 'sku', label: 'SKU / code' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'imagePath', label: 'Image', type: 'image' },
    { name: 'price', label: `Price (${currency})`, type: 'number', step: '0.01', required: true },
    { name: 'compareAtPrice', label: `Compare-at price (${currency}, optional)`, type: 'number', step: '0.01' },
    { name: 'ingredients', label: 'Ingredients (display)', type: 'textarea' },
    { name: 'allergens', label: 'Allergens (comma-separated)', hint: 'e.g. dairy, gluten, nuts' },
    { name: 'dietary', label: 'Dietary labels (comma-separated)', hint: 'e.g. vegetarian, vegan, spicy' },
    { name: 'prepTimeMinutes', label: 'Prep time (minutes)', type: 'number' },
    { name: 'kitchenStation', label: 'Kitchen station' },
    { name: 'taxClass', label: 'Tax class' },
    { name: 'sortOrder', label: 'Display order', type: 'number' },
    { name: 'isAvailable', label: 'Available (not sold out)', type: 'checkbox' },
    { name: 'isActive', label: 'Active (visible)', type: 'checkbox' },
    { name: 'isFeatured', label: 'Featured', type: 'checkbox' },
    { name: 'isPopular', label: 'Popular', type: 'checkbox' },
    { name: 'isNew', label: 'New', type: 'checkbox' },
    { name: 'dineInEnabled', label: 'Dine-in', type: 'checkbox' },
    { name: 'pickupEnabled', label: 'Pickup', type: 'checkbox' },
    { name: 'deliveryEnabled', label: 'Delivery', type: 'checkbox' },
  ];
  const values: Record<string, unknown> = item ? {
    ...item,
    price: String(item.price), compareAtPrice: item.compareAtPrice != null ? String(item.compareAtPrice) : '',
    allergens: item.allergens.join(', '), dietary: item.dietary.join(', '),
  } : { isAvailable: true, isActive: true, dineInEnabled: true, pickupEnabled: true, deliveryEnabled: true };
  return (
    <form action={saveMenuItem} className="grid gap-4 sm:grid-cols-2">
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Category *</span>
        <select name="categoryId" defaultValue={item?.categoryId ?? categories[0]?.id} required className="w-full rounded border border-neutral-300 px-3 py-2">
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {fields.map((f) => <FieldInput key={f.name} field={f} value={values[f.name] ?? v(f.name as keyof ItemRow)} />)}
      <label className="block text-sm sm:col-span-2">
        <span className="mb-1 block font-medium">Variants — one per line: Name | price difference</span>
        <textarea name="variants" rows={3} className="w-full rounded border border-neutral-300 px-3 py-2 font-mono text-sm"
          placeholder={'Single | 0\nFamily (serves 4) | 1450'}
          defaultValue={item?.variants.map((x) => `${x.name} | ${x.priceDelta}`).join('\n') ?? ''} />
      </label>
      <label className="block text-sm sm:col-span-2">
        <span className="mb-1 block font-medium">Add-ons — one per line: Group | Add-on name | price</span>
        <textarea name="addons" rows={3} className="w-full rounded border border-neutral-300 px-3 py-2 font-mono text-sm"
          placeholder={'Extras | Extra raita | 80\nExtras | Shami kebab | 150'}
          defaultValue={item?.addOnGroups.flatMap((g) => g.addOns.map((a) => `${g.name} | ${a.name} | ${a.priceDelta}`)).join('\n') ?? ''} />
      </label>
      <div className="sm:col-span-2">
        <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700">{item ? 'Save dish' : 'Create dish'}</button>
      </div>
    </form>
  );
}

export default async function AdminMenuPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/menu');
  if (!hasPermission(user, 'menu.view')) {
    return <div><h1 className="text-2xl font-semibold">Menu</h1>
      <p className="mt-3 text-neutral-600">Your role does not include the <code>menu.view</code> permission.</p></div>;
  }
  const canManage = hasPermission(user, 'menu.manage');
  const [restaurant, categories, items, promotions] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
    prisma.menuCategory.findMany({ where: { restaurantId: user.restaurantId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    loadItems(user.restaurantId),
    prisma.promotion.findMany({ where: { restaurantId: user.restaurantId }, orderBy: { createdAt: 'desc' } }),
  ]);
  const currency = restaurant?.currency ?? 'PKR';
  const plain = (rows: object[]): Row[] => rows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(r)) out[k] = val instanceof Date ? val.toISOString().slice(0, 16) : val != null && typeof val === 'object' ? String(val) : val;
    return out as Row;
  });

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold">Menu Management</h1>
      <p className="mt-1 text-neutral-500">Categories, dishes, variants, add-ons and promotions shown on the public menu. Prices in {currency}.</p>
      <div className="mt-6"><Flash searchParams={await searchParams} /></div>
      {!canManage && <p className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">Read-only: editing requires the <code>menu.manage</code> permission.</p>}
      <div className="space-y-8">
        <EntityManager title="Categories" entity="menuCategory" backTo={BACK} fields={CATEGORY} rows={plain(categories)}
          summary={(r) => `${r.name} ${r.isActive ? '' : '(inactive)'}`} />
        <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Dishes <span className="text-sm font-normal text-neutral-500">({items.length})</span></h2>
          {items.length === 0 && <p className="mt-3 text-sm text-neutral-500">No dishes yet — create a category first, then add a dish below.</p>}
          <div className="mt-4 space-y-3">
            {items.map((item) => (
              <details key={item.id} className="rounded-lg border border-neutral-200 p-4">
                <summary className="cursor-pointer font-medium">
                  {item.name} <span className="text-sm font-normal text-neutral-500">
                    · {item.category.name} · {formatPrice(item.price, currency)}
                    {item.isFeatured ? ' · featured' : ''}{!item.isAvailable ? ' · sold out' : ''}{!item.isActive ? ' · hidden' : ''}
                  </span>
                </summary>
                <div className="mt-4"><ItemForm item={item} categories={categories} currency={currency} /></div>
                <form action={deleteMenuItem} className="mt-3">
                  <input type="hidden" name="id" value={item.id} />
                  <button className="rounded border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50">Delete dish</button>
                </form>
              </details>
            ))}
          </div>
          {categories.length > 0 ? (
            <details className="mt-5 rounded-lg border border-dashed border-neutral-300 p-4">
              <summary className="cursor-pointer font-medium text-neutral-700">+ Add new dish</summary>
              <div className="mt-4"><ItemForm categories={categories} currency={currency} /></div>
            </details>
          ) : <p className="mt-4 text-sm text-neutral-500">Add a category above before creating dishes.</p>}
        </section>
        <EntityManager title="Promotions" entity="promotion" backTo={BACK} fields={PROMOTION} rows={plain(promotions)}
          summary={(r) => `${r.name}${r.code ? ` (${r.code})` : ''} ${r.isActive ? '' : '(inactive)'}`} />
      </div>
    </div>
  );
}
