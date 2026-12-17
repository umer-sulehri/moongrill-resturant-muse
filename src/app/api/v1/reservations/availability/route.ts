import { NextResponse } from 'next/server';
import { getRestaurant } from '@/server/cms';
import { checkAvailability } from '@/server/reservations';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const startsAt = new Date(url.searchParams.get('startsAt') ?? '');
  const guests = Math.max(1, Number(url.searchParams.get('guests')) || 2);
  if (Number.isNaN(startsAt.getTime())) return NextResponse.json({ error: 'Invalid date/time.' }, { status: 400 });
  const restaurant = await getRestaurant();
  if (!restaurant) return NextResponse.json({ error: 'Not configured.' }, { status: 503 });
  const result = await checkAvailability(restaurant.id, startsAt, guests);
  return NextResponse.json({
    withinHours: result.withinHours,
    tables: result.settings.tableSelectionEnabled
      ? result.tables.map((t) => ({ id: t.id, number: t.number, capacity: t.capacity, section: t.section?.name ?? null }))
      : [],
    availableCount: result.tables.length,
  });
}
