import { NextResponse } from 'next/server';
import { getMenu, getMenuItem, getRestaurant } from '@/server/cms';
import { jsonErr } from '../_helpers';
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) =>
  x && typeof x === 'object' && x.constructor?.name === 'Decimal' ? Number(x) : x));
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const slug = u.searchParams.get('slug');
    const branchId = u.searchParams.get('branchId');
    if (slug) {
      const data = await getMenuItem(slug, branchId);
      if (!data) return NextResponse.json({ error: 'Dish not found for this branch.' }, { status: 404 });
      return NextResponse.json(plain(data));
    }
    const r = await getRestaurant();
    const menu = await getMenu({ branchId, search: u.searchParams.get('q') ?? undefined,
      categorySlug: u.searchParams.get('category') ?? undefined,
      availableOnly: u.searchParams.get('available') === '1' });
    return NextResponse.json(plain({ currency: r?.currency ?? 'PKR', ...menu }));
  } catch (e) { return jsonErr(e, 'Could not load menu.'); }
}
