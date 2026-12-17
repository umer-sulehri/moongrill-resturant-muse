import Link from 'next/link';
import { branchMenuCategorySave, branchMenuItemSave } from '@/app/admin/branch-actions';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { branchScope } from '@/server/branches';
import type { CurrentUser } from '@/lib/auth/session';

const inp = 'rounded border border-neutral-300 px-2 py-1 text-sm';
/** Per-branch menu: category/item enable, publish, availability, featured, branch price. */
export default async function BranchMenuSection({ user, branchId, currency }:
  { user: CurrentUser; branchId?: string; currency: string }) {
  const scope = await branchScope(user);
  const branches = await prisma.branch.findMany({
    where: { restaurantId: user.restaurantId, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  if (!branches.length) return null;
  const branch = branches.find((b) => b.id === branchId) ?? branches[0];
  const [categories, items, branchCats, branchItems, reusable] = await Promise.all([
    prisma.menuCategory.findMany({ where: { restaurantId: user.restaurantId, archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.menuItem.findMany({ where: { restaurantId: user.restaurantId, archivedAt: null },
      include: { category: { select: { name: true } } },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.branchMenuCategory.findMany({ where: { branchId: branch.id } }),
    prisma.branchMenuItem.findMany({ where: { branchId: branch.id } }),
    prisma.addOnGroup.findMany({ where: { restaurantId: user.restaurantId, isReusable: true },
      include: { addOns: true, _count: { select: { assignments: true } } } }),
  ]);
  const catMap = new Map(branchCats.map((c) => [c.categoryId, c]));
  const itemMap = new Map(branchItems.map((i) => [i.menuItemId, i]));
  const check = (name: string, label: string, def: boolean) => (
    <label className="flex items-center gap-1 text-xs"><input type="checkbox" name={name} defaultChecked={def} /> {label}</label>);
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Branch menu</h2>
      <p className="mt-1 text-sm text-neutral-500">Choose a branch, then control which categories/dishes it sells,
        branch prices, publish state and featured highlights. Website reflects this immediately.</p>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Branch">
        {branches.map((b) => (
          <Link key={b.id} href={`/admin/menu?branch=${b.id}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${b.id === branch.id ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{b.name}</Link>))}
      </nav>
      <h3 className="mt-5 font-semibold">Categories at {branch.name}</h3>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {categories.map((c) => { const bc = catMap.get(c.id); return (
          <form key={c.id} action={branchMenuCategorySave} className="flex flex-wrap items-center gap-3 rounded border border-neutral-100 p-2 text-sm">
            <input type="hidden" name="branchId" value={branch.id} /><input type="hidden" name="categoryId" value={c.id} />
            <span className="min-w-36 font-medium">{c.name}</span>
            {check('isEnabled', 'Enabled', bc?.isEnabled ?? false)}
            {check('isFeatured', 'Featured', bc?.isFeatured ?? false)}
            <input name="sortOrder" type="number" placeholder="Order" defaultValue={bc?.sortOrder ?? ''} className={`${inp} w-20`} />
            <button className="text-xs font-semibold underline">Save</button>
          </form>); })}
      </div>
      <h3 className="mt-6 font-semibold">Dishes at {branch.name}</h3>
      <div className="mt-2 grid gap-2">
        {items.map((item) => { const bi = itemMap.get(item.id); return (
          <form key={item.id} action={branchMenuItemSave} className="flex flex-wrap items-center gap-3 rounded border border-neutral-100 p-2 text-sm">
            <input type="hidden" name="branchId" value={branch.id} /><input type="hidden" name="menuItemId" value={item.id} />
            <span className="min-w-52"><span className="font-medium">{item.name}</span>
              <span className="block text-xs text-neutral-500">{item.category.name} · base {formatPrice(item.price, currency)}</span></span>
            {check('isEnabled', 'Enabled', bi?.isEnabled ?? false)}
            {check('isPublished', 'Published', bi?.isPublished ?? true)}
            {check('isAvailable', 'Available', bi?.isAvailable ?? true)}
            {check('isFeatured', 'Featured', bi?.isFeatured ?? false)}
            <input name="priceOverride" type="number" step="0.01" min="0" placeholder="Branch price"
              defaultValue={bi?.priceOverride != null ? Number(bi.priceOverride) : ''} className={`${inp} w-28`} />
            <input name="sortOrder" type="number" placeholder="Order" defaultValue={bi?.sortOrder ?? ''} className={`${inp} w-20`} />
            <button className="text-xs font-semibold underline">Save</button>
          </form>); })}
      </div>
      <h3 className="mt-6 font-semibold">Reusable add-on groups</h3>
      {reusable.length === 0 ? <p className="mt-1 text-sm text-neutral-500">None yet — seeded groups appear after db:seed.</p>
        : <ul className="mt-2 space-y-1 text-sm">{reusable.map((g) => (
          <li key={g.id}><strong>{g.name}</strong> ({g.isRequired ? 'required' : 'optional'}, {g.minSelect}–{g.maxSelect || '∞'})
            · {g.addOns.map((a) => `${a.name} +${formatPrice(a.priceDelta, currency)}`).join(', ')}
            · assigned to {g._count.assignments} dish(es)</li>))}</ul>}
      <p className="mt-2 text-xs text-neutral-500">Reusable groups (toppings/cheese/sauces/drinks) attach to many dishes;
        product-specific groups are edited inside each dish above (variants Full/Half included).</p>
    </section>
  );
}
