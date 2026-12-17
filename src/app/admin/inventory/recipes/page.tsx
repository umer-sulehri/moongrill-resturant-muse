import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { recipeDelete, recipeSave } from '@/app/admin/inventory-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { recipeCosting } from '@/server/inventory';

const inputCls = 'w-full rounded border border-neutral-300 px-2 py-1.5 text-sm';
const labelCls = 'text-xs font-medium text-neutral-600';

export default async function RecipesPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/inventory/recipes');
  if (!hasPermission(user, 'recipes.view')) return <p>Your role does not include <code>recipes.view</code>.</p>;
  const sp = await searchParams;
  const canManage = hasPermission(user, 'recipes.manage');
  const [recipes, dishes, items] = await Promise.all([
    prisma.recipe.findMany({ where: { restaurantId: user.restaurantId },
      include: { menuItem: true, lines: { include: { inventoryItem: true, subRecipe: true },
        orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ menuItemId: 'asc' }, { version: 'desc' }] }),
    prisma.menuItem.findMany({ where: { restaurantId: user.restaurantId, archivedAt: null },
      orderBy: { name: 'asc' } }),
    prisma.inventoryItem.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      orderBy: { code: 'asc' } }),
  ]);
  const costs = new Map<string, Awaited<ReturnType<typeof recipeCosting>>>();
  for (const r of recipes) costs.set(r.id, await recipeCosting(r.id));

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Recipes &amp; food cost</h1>
          <p className="text-sm text-neutral-500">{recipes.length} recipes · cost uses weighted average ingredient cost · historical order cost is snapshotted at deduction</p></div>
        <Link href="/admin/inventory" className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Back to inventory</Link>
      </div>
      <Flash searchParams={sp} />

      {recipes.length === 0 ? <p className="rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
        No recipes yet. Create the first one below.</p> : (
        <div className="space-y-4">
          {recipes.map((r) => { const c = costs.get(r.id)!; return (
            <article key={r.id} className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{r.name} <span className="text-xs font-normal text-neutral-500">
                    v{r.version} · {r.menuItem ? `dish: ${r.menuItem.name}` : 'sub-recipe'} · yield {Number(r.yieldQuantity)} {r.yieldUnit}
                    {r.isActive ? ' · active version' : ' · inactive'}</span></h2>
                  <ul className="mt-2 text-sm text-neutral-600">
                    {r.lines.map((l) => <li key={l.id}>
                      {l.inventoryItem ? `${l.inventoryItem.code} ${l.inventoryItem.name}` : `Sub-recipe: ${l.subRecipe?.name}`}
                      {' — '}{Number(l.quantity)} {l.unit}
                      {l.appliesToVariant ? ` [variant: ${l.appliesToVariant}]` : ''}
                      {l.appliesToAddOn ? ` [add-on: ${l.appliesToAddOn}]` : ''}</li>)}
                  </ul>
                  {r.prepInstructions && <p className="mt-2 text-sm text-neutral-500">{r.prepInstructions}</p>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-neutral-500">Ingredient cost</dt><dd className="text-right">{formatPrice(c.ingredientCost)}</dd>
                  <dt className="text-neutral-500">Packaging</dt><dd className="text-right">{formatPrice(c.packagingCost)}</dd>
                  <dt className="text-neutral-500">Cost / serving</dt><dd className="text-right font-medium">{formatPrice(c.costPerServing)}</dd>
                  <dt className="text-neutral-500">Selling price</dt><dd className="text-right">{c.sellingPrice ? formatPrice(c.sellingPrice) : '—'}</dd>
                  <dt className="text-neutral-500">Gross margin</dt><dd className="text-right">{c.sellingPrice ? formatPrice(c.grossMargin) : '—'}</dd>
                  <dt className="text-neutral-500">Food cost %</dt><dd className="text-right font-medium">{c.sellingPrice ? `${c.foodCostPercent}%` : '—'}</dd>
                </dl>
              </div>
              {canManage && <form action={recipeDelete} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <button className="rounded border border-red-300 px-3 py-1 text-xs text-red-700 hover:bg-red-50">Delete recipe</button>
              </form>}
            </article>); })}
        </div>
      )}

      {canManage && (
        <details className="mt-6 rounded-lg border border-neutral-200 bg-white p-4" open={recipes.length === 0}>
          <summary className="cursor-pointer font-semibold">Add / edit recipe</summary>
          <p className="mt-1 text-xs text-neutral-500">
            Lines, one per line: <code>CODE qty UNIT</code> e.g. <code>ING-CHICKEN 250 G</code>;
            optional rule <code>[variant:Large]</code> or <code>[addon:Extra cheese]</code>;
            sub-recipe: <code>sub:Recipe Name servings</code>. Codes: {items.map((i) => i.code).join(', ') || 'none yet'}.
            To edit, paste the recipe ID.</p>
          <form action={recipeSave} className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className={labelCls}>Recipe ID (edit only)<input name="id" className={inputCls} /></label>
            <label className={labelCls}>Name *<input name="name" required className={inputCls} /></label>
            <label className={labelCls}>Dish (blank = sub-recipe)<select name="menuItemId" className={inputCls}>
              <option value="">— sub-recipe —</option>
              {dishes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <label className={labelCls}>Version<input name="version" type="number" min="1" defaultValue="1" className={inputCls} /></label>
            <label className={labelCls}>Yield qty<input name="yieldQuantity" type="number" step="any" min="0" defaultValue="1" className={inputCls} /></label>
            <label className={labelCls}>Yield unit<input name="yieldUnit" defaultValue="serving" className={inputCls} /></label>
            <label className={labelCls}>Prep minutes<input name="prepTimeMinutes" type="number" min="0" className={inputCls} /></label>
            <label className={labelCls}>Packaging cost / batch<input name="packagingCost" type="number" step="any" min="0" defaultValue="0" className={inputCls} /></label>
            <label className={`${labelCls} sm:col-span-4`}>Ingredient lines *
              <textarea name="lines" required rows={5} className={inputCls}
                placeholder={'ING-CHICKEN 250 G\nING-RICE 180 G\nING-CHEESE 40 G [addon:Extra cheese]'} /></label>
            <label className={`${labelCls} sm:col-span-4`}>Preparation instructions
              <textarea name="prepInstructions" rows={2} className={inputCls} /></label>
            <label className="flex items-center gap-2 text-sm"><input name="isActive" type="checkbox" defaultChecked /> Active version</label>
            <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save recipe</button>
          </form>
        </details>
      )}
    </div>
  );
}
